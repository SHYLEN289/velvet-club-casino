const http = require('http');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');

const { parsePositiveBigInt, formatExactCash } = require('./bigint-utils');
const dealerBot = require('./dealer-bot');
const roulette = require('./games/roulette');
const baccarat = require('./games/baccarat');
const blackjack = require('./games/blackjack');

const PORT = process.env.PORT || 3000;
const app = express();
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/vendor/three', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'build')));

app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const rooms = new Map();

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function generateToken() {
  return crypto.randomBytes(16).toString('hex');
}

function sanitizeName(name, fallback) {
  const cleaned = String(name || '').trim().slice(0, 20);
  return cleaned || fallback;
}

function addRoomTimer(room, fn, delayMs) {
  const id = setTimeout(() => {
    room.timers.delete(id);
    fn();
  }, delayMs);
  room.timers.add(id);
  return id;
}

function clearRoomTimers(room) {
  for (const id of room.timers) {
    clearTimeout(id);
  }
  room.timers.clear();
}

function pushChat(room, { senderType, senderName, seat = null, text, tag = null }) {
  const msg = {
    id: crypto.randomBytes(6).toString('hex'),
    senderType,
    senderName,
    seat,
    text,
    tag,
    timestamp: Date.now(),
  };
  room.chatLog.push(msg);
  if (room.chatLog.length > 80) room.chatLog.shift();
  return msg;
}

function isMidAction(room) {
  if (room.currentGame === 'roulette') return room.games.roulette.phase === 'spinning';
  if (room.currentGame === 'baccarat') return room.games.baccarat.phase === 'dealing';
  if (room.currentGame === 'blackjack') {
    const p = room.games.blackjack.phase;
    return p === 'dealing' || p === 'player_turns' || p === 'dealer_turn';
  }
  return false;
}

function canResetCash(room) {
  if (isMidAction(room)) return false;
  const p1 = room.players[1];
  const p2 = room.players[2];
  return Boolean((p1 && p1.cash === 0n) || (p2 && p2.cash === 0n));
}

function serializeRoom(room, viewerSeat) {
  const playersOut = {};
  for (const seat of [1, 2]) {
    const p = room.players[seat];
    playersOut[seat] = p
      ? {
          seat: p.seat,
          name: p.name,
          cash: p.cash.toString(),
          connected: p.connected,
        }
      : null;
  }

  let gameState = null;
  if (room.currentGame === 'roulette') {
    gameState = roulette.serializeRoulette(room.games.roulette);
  } else if (room.currentGame === 'baccarat') {
    gameState = baccarat.serializeBaccarat(room.games.baccarat);
  } else if (room.currentGame === 'blackjack') {
    gameState = blackjack.serializeBlackjack(room.games.blackjack, room.players);
  }

  return {
    roomCode: room.code,
    startingCash: room.startingCash.toString(),
    yourSeat: viewerSeat,
    currentGame: room.currentGame,
    canResetCash: canResetCash(room),
    isMidAction: isMidAction(room),
    players: playersOut,
    gameState,
    chatLog: room.chatLog,
    quickQuestions: dealerBot.getQuickQuestions(room.currentGame),
  };
}

function broadcastRoom(room) {
  for (const seat of [1, 2]) {
    const p = room.players[seat];
    if (p && p.ws && p.ws.readyState === 1) {
      p.ws.send(JSON.stringify({ type: 'room_state', state: serializeRoom(room, seat) }));
    }
  }
}

function sendError(ws, message) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'error', message }));
  }
}

function getSeatBetTotal(room, seat) {
  if (room.currentGame === 'roulette') {
    return Object.values(room.games.roulette.bets[seat]).reduce((a, b) => a + b, 0n);
  }
  if (room.currentGame === 'baccarat') {
    const b = room.games.baccarat.bets[seat];
    return b.player + b.banker + b.tie;
  }
  if (room.currentGame === 'blackjack') {
    return room.games.blackjack.bets[seat];
  }
  return 0n;
}

function checkAllReadyToStart(room) {
  const g = room.currentGame;
  if (g === 'lobby') return;
  const gs = room.games[g];
  if (!gs || gs.phase !== 'betting') return;

  let totalTableBet = 0n;
  for (const seat of [1, 2]) {
    const p = room.players[seat];
    if (!p) continue;
    const bet = getSeatBetTotal(room, seat);
    totalTableBet += bet;
    // Players with cash > 0 or an active bet must explicitly click Ready
    const mustReady = p.cash > 0n || bet > 0n;
    if (mustReady && !gs.ready[seat]) {
      return;
    }
  }

  if (totalTableBet <= 0n) {
    // Nobody placed a bet yet — don't spin an empty table; unready and prompt
    gs.ready[1] = false;
    gs.ready[2] = false;
    pushChat(room, {
      senderType: 'dealer',
      senderName: dealerBot.DEALER_NAME,
      text: 'At least one player needs to place a chip on the felt before we begin!',
    });
    broadcastRoom(room);
    return;
  }

  if (g === 'roulette') {
    startRouletteSpin(room);
  } else if (g === 'baccarat') {
    startBaccaratDeal(room);
  } else if (g === 'blackjack') {
    startBlackjackDeal(room);
  }
}

function startRouletteSpin(room) {
  const state = room.games.roulette;
  const { winningNumber, winningColor } = roulette.spinWheel(state);
  pushChat(room, {
    senderType: 'dealer',
    senderName: dealerBot.DEALER_NAME,
    text: 'No more bets! Launching the ball — watch the wheel!',
  });
  broadcastRoom(room);

  addRoomTimer(
    room,
    () => {
      const { summaryText } = roulette.settleRoulette(state, room.players);
      const colorLabel = winningColor.toUpperCase();
      pushChat(room, {
        senderType: 'dealer',
        senderName: dealerBot.DEALER_NAME,
        text: `Ball settles in ${winningNumber} ${colorLabel}! ${summaryText}`,
        tag: 'result',
      });
      checkZeroNotice(room);
      broadcastRoom(room);
    },
    8200
  );
}

function startBaccaratDeal(room) {
  const state = room.games.baccarat;
  const meta = baccarat.dealBaccaratHand(state);
  pushChat(room, {
    senderType: 'dealer',
    senderName: dealerBot.DEALER_NAME,
    text: 'No more bets! Dealing Player, Banker, Player, Banker...',
  });
  broadcastRoom(room);

  // Authentic Punto Banco alternating 4-card deal (face-down)
  addRoomTimer(room, () => { state.dealtPlayerCount = 1; broadcastRoom(room); }, 350);
  addRoomTimer(room, () => { state.dealtBankerCount = 1; broadcastRoom(room); }, 800);
  addRoomTimer(room, () => { state.dealtPlayerCount = 2; broadcastRoom(room); }, 1250);
  addRoomTimer(room, () => { state.dealtBankerCount = 2; broadcastRoom(room); }, 1700);

  // Reveal Player's 2 cards first
  addRoomTimer(
    room,
    () => {
      state.revealedPlayerCount = 2;
      pushChat(room, {
        senderType: 'dealer',
        senderName: dealerBot.DEALER_NAME,
        text: `Player shows ${meta.p2Score}.`,
      });
      broadcastRoom(room);
    },
    2450
  );

  // Reveal Banker's 2 cards next
  addRoomTimer(
    room,
    () => {
      state.revealedBankerCount = 2;
      if (meta.isNatural) {
        pushChat(room, {
          senderType: 'dealer',
          senderName: dealerBot.DEALER_NAME,
          text: `Banker shows ${meta.b2Score} — NATURAL! Both hands stand.`,
        });
        broadcastRoom(room);
        addRoomTimer(room, () => finishBaccarat(room, meta), 1150);
        return;
      }

      pushChat(room, {
        senderType: 'dealer',
        senderName: dealerBot.DEALER_NAME,
        text: `Banker shows ${meta.b2Score}. Checking third-card rules...`,
      });
      broadcastRoom(room);

      let delay = 1100;
      if (meta.playerDrew) {
        addRoomTimer(
          room,
          () => {
            state.dealtPlayerCount = 3;
            state.revealedPlayerCount = 3;
            pushChat(room, {
              senderType: 'dealer',
              senderName: dealerBot.DEALER_NAME,
              text: `Player draws a 3rd card: ${meta.playerDrew.rank} of ${meta.playerDrew.suit} (Player total: ${meta.finalP}).`,
            });
            broadcastRoom(room);
          },
          delay
        );
        delay += 1200;
      }

      if (meta.bankerDrew) {
        addRoomTimer(
          room,
          () => {
            state.dealtBankerCount = 3;
            state.revealedBankerCount = 3;
            pushChat(room, {
              senderType: 'dealer',
              senderName: dealerBot.DEALER_NAME,
              text: `Banker draws a 3rd card: ${meta.bankerDrew.rank} of ${meta.bankerDrew.suit} (Banker total: ${meta.finalB}).`,
            });
            broadcastRoom(room);
          },
          delay
        );
        delay += 1200;
      }

      addRoomTimer(room, () => finishBaccarat(room, meta), delay);
    },
    3350
  );
}

function finishBaccarat(room, meta) {
  const state = room.games.baccarat;
  const { summaryText } = baccarat.settleBaccarat(state, room.players, meta);
  const outcomeLabel =
    meta.outcome === 'player'
      ? `PLAYER wins (${meta.finalP} to ${meta.finalB})`
      : meta.outcome === 'banker'
        ? `BANKER wins (${meta.finalB} to ${meta.finalP})`
        : `TIE (${meta.finalP} - ${meta.finalB})`;

  pushChat(room, {
    senderType: 'dealer',
    senderName: dealerBot.DEALER_NAME,
    text: `${outcomeLabel}! ${summaryText}`,
    tag: 'result',
  });
  checkZeroNotice(room);
  broadcastRoom(room);
}

function startBlackjackDeal(room) {
  const state = room.games.blackjack;
  const info = blackjack.dealInitialCards(state, room.players);

  pushChat(room, {
    senderType: 'dealer',
    senderName: dealerBot.DEALER_NAME,
    text: 'Dealing clockwise from the shoe...',
  });
  broadcastRoom(room);

  // Build clockwise dealing sequence: Round 1 (Seat1, Seat2, Dealer Upcard), Round 2 (Seat1, Seat2, Dealer Hole Card)
  const steps = [];
  for (const round of [1, 2]) {
    for (const seat of [1, 2]) {
      if (state.hands[seat].length > 0) {
        steps.push(() => {
          state.dealtSeatCounts[seat] = round;
          broadcastRoom(room);
        });
      }
    }
    steps.push(() => {
      state.dealtDealerCount = round;
      broadcastRoom(room);
    });
  }

  let delay = 350;
  for (const stepFn of steps) {
    addRoomTimer(room, stepFn, delay);
    delay += 480;
  }

  addRoomTimer(
    room,
    () => {
      blackjack.finalizeInitialDeal(state, info);

      if (info.dealerBlackjack) {
        pushChat(room, {
          senderType: 'dealer',
          senderName: dealerBot.DEALER_NAME,
          text: 'Dealer peeks and reveals Natural Blackjack!',
        });
        const { summaryText } = blackjack.settleBlackjack(state, room.players);
        pushChat(room, {
          senderType: 'dealer',
          senderName: dealerBot.DEALER_NAME,
          text: `Round settled. ${summaryText}`,
          tag: 'result',
        });
        checkZeroNotice(room);
        broadcastRoom(room);
        return;
      }

      if (info.allDone) {
        pushChat(room, {
          senderType: 'dealer',
          senderName: dealerBot.DEALER_NAME,
          text: 'Natural Blackjack at the table! Revealing my hole card...',
        });
        broadcastRoom(room);
        addRoomTimer(room, () => runBlackjackDealerTurn(room), 900);
        return;
      }

      const activePlayer = room.players[state.activeSeat];
      pushChat(room, {
        senderType: 'dealer',
        senderName: dealerBot.DEALER_NAME,
        text: `Cards dealt! ${activePlayer ? activePlayer.name : 'Seat ' + state.activeSeat}, your move first.`,
      });
      broadcastRoom(room);
    },
    delay + 200
  );
}

function runBlackjackDealerTurn(room) {
  const state = room.games.blackjack;
  state.phase = 'dealer_turn';
  const { drawnCards, dealerEval } = blackjack.playDealerHand(state);

  // Step 1: Flip hole card first (first 2 cards)
  state.dealtDealerCount = 2;
  pushChat(room, {
    senderType: 'dealer',
    senderName: dealerBot.DEALER_NAME,
    text: 'Dealer flips the hole card...',
  });
  broadcastRoom(room);

  // Step 2: Draw additional dealer cards one-by-one
  let delay = 900;
  for (let i = 0; i < drawnCards.length; i++) {
    const countNow = 3 + i;
    const cardObj = drawnCards[i];
    addRoomTimer(
      room,
      () => {
        state.dealtDealerCount = countNow;
        pushChat(room, {
          senderType: 'dealer',
          senderName: dealerBot.DEALER_NAME,
          text: `Dealer draws ${cardObj.rank} of ${cardObj.suit}...`,
        });
        broadcastRoom(room);
      },
      delay
    );
    delay += 950;
  }

  addRoomTimer(
    room,
    () => {
      const { summaryText } = blackjack.settleBlackjack(state, room.players);
      pushChat(room, {
        senderType: 'dealer',
        senderName: dealerBot.DEALER_NAME,
        text: `Dealer finishes at ${dealerEval.isBust ? 'BUST (' + dealerEval.total + ')' : dealerEval.total}. ${summaryText}`,
        tag: 'result',
      });
      checkZeroNotice(room);
      broadcastRoom(room);
    },
    delay + 250
  );
}

function checkZeroNotice(room) {
  const p1 = room.players[1];
  const p2 = room.players[2];
  const busted = [p1, p2].filter((p) => p && p.cash === 0n);
  if (busted.length > 0) {
    const names = busted.map((p) => p.name).join(' & ');
    pushChat(room, {
      senderType: 'dealer',
      senderName: dealerBot.DEALER_NAME,
      text: `${names} hit $0! Cash Reset is now UNLOCKED — click "Reset Cash" whenever you both want to reload to any new amount.`,
      tag: 'unlock',
    });
  }
}

wss.on('connection', (ws) => {
  ws.roomCode = null;
  ws.seat = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const { type } = msg;

    if (type === 'create_room') {
      const name = sanitizeName(msg.playerName, 'Player 1');
      const startingCash = parsePositiveBigInt(msg.startingCash || '10000');
      if (!startingCash) {
        return sendError(ws, 'Please enter a valid positive starting cash amount.');
      }

      const code = generateRoomCode();
      const token = generateToken();
      const room = {
        code,
        startingCash,
        currentGame: 'lobby',
        players: {
          1: { seat: 1, token, name, cash: startingCash, connected: true, ws },
          2: null,
        },
        games: {
          roulette: roulette.createRouletteState(),
          baccarat: baccarat.createBaccaratState(),
          blackjack: blackjack.createBlackjackState(),
        },
        chatLog: [],
        timers: new Set(),
      };

      pushChat(room, {
        senderType: 'dealer',
        senderName: dealerBot.DEALER_NAME,
        text: dealerBot.getGameBriefing('lobby'),
      });
      pushChat(room, {
        senderType: 'system',
        senderName: 'Table',
        text: `${name} opened table ${code} with ${formatExactCash(startingCash)} starting cash per seat.`,
      });

      rooms.set(code, room);
      ws.roomCode = code;
      ws.seat = 1;

      ws.send(JSON.stringify({ type: 'joined', roomCode: code, seat: 1, token }));
      broadcastRoom(room);
      return;
    }

    if (type === 'join_room') {
      const code = String(msg.roomCode || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        return sendError(ws, `Table "${code}" was not found. Check the code and try again.`);
      }

      // Check reconnection token first
      if (msg.token) {
        for (const seat of [1, 2]) {
          const p = room.players[seat];
          if (p && p.token === msg.token) {
            p.ws = ws;
            p.connected = true;
            if (msg.playerName) p.name = sanitizeName(msg.playerName, p.name);
            ws.roomCode = code;
            ws.seat = seat;
            ws.send(JSON.stringify({ type: 'joined', roomCode: code, seat, token: p.token }));
            broadcastRoom(room);
            return;
          }
        }
      }

      if (!room.players[2]) {
        const name = sanitizeName(msg.playerName, 'Player 2');
        const token = generateToken();
        room.players[2] = {
          seat: 2,
          token,
          name,
          cash: room.startingCash,
          connected: true,
          ws,
        };
        ws.roomCode = code;
        ws.seat = 2;

        pushChat(room, {
          senderType: 'dealer',
          senderName: dealerBot.DEALER_NAME,
          text: `Welcome to Seat 2, ${name}! Both players start with ${formatExactCash(room.startingCash)}. Pick Roulette, Baccarat, or Blackjack to begin!`,
        });

        ws.send(JSON.stringify({ type: 'joined', roomCode: code, seat: 2, token }));
        broadcastRoom(room);
        return;
      }

      // If seat 1 or 2 is disconnected and no matching token, allow takeover? No, keep seats protected; check if disconnected slot
      return sendError(ws, 'This table already has 2 players seated.');
    }

    // All subsequent actions require an active room & seat
    const room = rooms.get(ws.roomCode);
    if (!room) return sendError(ws, 'Not connected to a table.');
    const player = room.players[ws.seat];
    if (!player) return sendError(ws, 'Seat not found.');

    if (type === 'look_update') {
      const otherSeat = player.seat === 1 ? 2 : 1;
      const peer = room.players[otherSeat];
      if (peer && peer.ws && peer.ws.readyState === 1) {
        const yaw = Number(msg.yaw) || 0;
        const pitch = Number(msg.pitch) || 0;
        peer.ws.send(JSON.stringify({ type: 'peer_look', seat: player.seat, yaw, pitch }));
      }
      return;
    }

    if (['rtc_ready', 'rtc_offer', 'rtc_answer', 'rtc_ice', 'rtc_mute'].includes(type)) {
      const otherSeat = player.seat === 1 ? 2 : 1;
      const peer = room.players[otherSeat];
      if (peer && peer.ws && peer.ws.readyState === 1) {
        peer.ws.send(JSON.stringify({ ...msg, fromSeat: player.seat }));
      }
      return;
    }

    if (type === 'select_game') {
      const target = msg.game;
      if (!['lobby', 'roulette', 'baccarat', 'blackjack'].includes(target)) {
        return sendError(ws, 'Invalid game selection.');
      }
      if (isMidAction(room)) {
        return sendError(ws, 'Wait for the current round to finish before switching tables.');
      }

      // Refund any pending bets on current table before switching
      if (room.currentGame === 'roulette' && room.games.roulette.phase === 'betting') {
        roulette.refundAllBets(room.games.roulette, room.players);
      } else if (room.currentGame === 'baccarat' && room.games.baccarat.phase === 'betting') {
        baccarat.refundAllBets(room.games.baccarat, room.players);
      } else if (room.currentGame === 'blackjack' && room.games.blackjack.phase === 'betting') {
        blackjack.refundAllBets(room.games.blackjack, room.players);
      }

      clearRoomTimers(room);
      room.currentGame = target;

      if (target === 'roulette') roulette.nextRouletteRound(room.games.roulette);
      if (target === 'baccarat') baccarat.nextBaccaratRound(room.games.baccarat);
      if (target === 'blackjack') blackjack.nextBlackjackRound(room.games.blackjack);

      if (target === 'lobby') {
        const p1 = room.players[1];
        const p2 = room.players[2];
        const summary = [p1, p2]
          .filter(Boolean)
          .map((p) => `${p.name}: ${formatExactCash(p.cash)}`)
          .join(' | ');
        pushChat(room, {
          senderType: 'dealer',
          senderName: dealerBot.DEALER_NAME,
          text: `Back in the lounge! Current bankrolls — ${summary}. Pick our next table anytime.`,
          tag: 'lobby',
        });
      } else {
        pushChat(room, {
          senderType: 'dealer',
          senderName: dealerBot.DEALER_NAME,
          text: dealerBot.getGameBriefing(target),
          tag: 'briefing',
        });
      }
      broadcastRoom(room);
      return;
    }

    if (type === 'reset_cash') {
      if (!canResetCash(room)) {
        return sendError(
          ws,
          'Cash Reset is LOCKED until at least one player reaches $0 (and no round is mid-spin).'
        );
      }
      const newAmount = parsePositiveBigInt(msg.amount);
      if (!newAmount) {
        return sendError(ws, 'Enter a valid positive cash amount to reset to.');
      }

      // Refund any unspun betting-phase bets first so balances stay exact
      if (room.currentGame === 'roulette' && room.games.roulette.phase === 'betting') {
        roulette.refundAllBets(room.games.roulette, room.players);
      } else if (room.currentGame === 'baccarat' && room.games.baccarat.phase === 'betting') {
        baccarat.refundAllBets(room.games.baccarat, room.players);
      } else if (room.currentGame === 'blackjack' && room.games.blackjack.phase === 'betting') {
        blackjack.refundAllBets(room.games.blackjack, room.players);
      }

      room.startingCash = newAmount;
      for (const seat of [1, 2]) {
        if (room.players[seat]) room.players[seat].cash = newAmount;
      }

      if (room.currentGame === 'roulette') roulette.nextRouletteRound(room.games.roulette);
      if (room.currentGame === 'baccarat') baccarat.nextBaccaratRound(room.games.baccarat);
      if (room.currentGame === 'blackjack') blackjack.nextBlackjackRound(room.games.blackjack);

      pushChat(room, {
        senderType: 'dealer',
        senderName: dealerBot.DEALER_NAME,
        text: `${player.name} reset the bankroll! Both players now have ${formatExactCash(newAmount)}. Fresh stack — good luck!`,
        tag: 'reset',
      });
      broadcastRoom(room);
      return;
    }

    if (type === 'chat') {
      const text = String(msg.text || '').trim().slice(0, 400);
      if (!text) return;

      pushChat(room, {
        senderType: 'player',
        senderName: player.name,
        seat: player.seat,
        text,
      });

      if (dealerBot.isDirectedAtDealer(text, Boolean(msg.askDealer))) {
        const reply = dealerBot.answerPlayerQuestion(room, player, text);
        pushChat(room, {
          senderType: 'dealer',
          senderName: dealerBot.DEALER_NAME,
          text: reply,
        });
      }

      broadcastRoom(room);
      return;
    }

    if (type === 'set_ready') {
      const g = room.currentGame;
      if (g === 'lobby') return;
      const gs = room.games[g];
      if (!gs || gs.phase !== 'betting') return sendError(ws, 'Cannot change ready state right now.');
      gs.ready[player.seat] = Boolean(msg.ready);
      broadcastRoom(room);
      if (gs.ready[player.seat]) {
        checkAllReadyToStart(room);
      }
      return;
    }

    if (type === 'next_round') {
      const g = room.currentGame;
      if (g === 'lobby') return;
      const gs = room.games[g];
      if (!gs || gs.phase !== 'result') return;

      if (g === 'roulette') roulette.nextRouletteRound(gs);
      if (g === 'baccarat') baccarat.nextBaccaratRound(gs);
      if (g === 'blackjack') blackjack.nextBlackjackRound(gs);

      pushChat(room, {
        senderType: 'dealer',
        senderName: dealerBot.DEALER_NAME,
        text: 'New round open — place your bets!',
      });
      broadcastRoom(room);
      return;
    }

    // --- ROULETTE ACTIONS ---
    if (type === 'roulette_action') {
      if (room.currentGame !== 'roulette') return;
      const state = room.games.roulette;
      let res;
      if (msg.action === 'bet') {
        const amt = parsePositiveBigInt(msg.amount);
        if (!amt) return sendError(ws, 'Invalid bet amount.');
        res = roulette.placeBet(state, player, msg.spot, amt);
      } else if (msg.action === 'undo') {
        res = roulette.undoBet(state, player);
      } else if (msg.action === 'clear') {
        res = roulette.clearBets(state, player);
      } else if (msg.action === 'rebet') {
        res = roulette.rebet(state, player);
      } else if (msg.action === 'double') {
        res = roulette.doubleBets(state, player);
      } else {
        return sendError(ws, 'Unknown roulette action.');
      }
      if (res && res.error) return sendError(ws, res.error);
      broadcastRoom(room);
      return;
    }

    // --- BACCARAT ACTIONS ---
    if (type === 'baccarat_action') {
      if (room.currentGame !== 'baccarat') return;
      const state = room.games.baccarat;
      let res;
      if (msg.action === 'bet') {
        const amt = parsePositiveBigInt(msg.amount);
        if (!amt) return sendError(ws, 'Invalid bet amount.');
        res = baccarat.placeBet(state, player, msg.zone, amt);
      } else if (msg.action === 'clear') {
        res = baccarat.clearBets(state, player);
      } else if (msg.action === 'rebet') {
        res = baccarat.rebet(state, player);
      } else {
        return sendError(ws, 'Unknown baccarat action.');
      }
      if (res && res.error) return sendError(ws, res.error);
      broadcastRoom(room);
      return;
    }

    // --- BLACKJACK ACTIONS ---
    if (type === 'blackjack_action') {
      if (room.currentGame !== 'blackjack') return;
      const state = room.games.blackjack;
      let res;
      if (msg.action === 'bet') {
        const amt = parsePositiveBigInt(msg.amount);
        if (!amt) return sendError(ws, 'Invalid bet amount.');
        res = blackjack.placeBet(state, player, amt);
      } else if (msg.action === 'clear') {
        res = blackjack.clearBet(state, player);
      } else if (msg.action === 'rebet') {
        res = blackjack.rebet(state, player);
      } else if (['hit', 'stand', 'double', 'split'].includes(msg.action)) {
        res = blackjack.playerAction(state, player, msg.action);
        if (res && !res.error) {
          if (res.action === 'hit' && res.handStatus === 'bust') {
            pushChat(room, {
              senderType: 'dealer',
              senderName: dealerBot.DEALER_NAME,
              text: `${player.name} drew ${res.card.rank} and BUSTED at ${res.eval.total}!`,
            });
          } else if (res.action === 'double') {
            pushChat(room, {
              senderType: 'dealer',
              senderName: dealerBot.DEALER_NAME,
              text: `${player.name} doubled down and drew ${res.card.rank} (${res.eval.isBust ? 'BUST ' : ''}${res.eval.total}).`,
            });
          } else if (res.action === 'split') {
            pushChat(room, {
              senderType: 'dealer',
              senderName: dealerBot.DEALER_NAME,
              text: `${player.name} split into two hands!`,
            });
          }

          if (res.finishedPlayerTurns) {
            broadcastRoom(room);
            addRoomTimer(room, () => runBlackjackDealerTurn(room), 600);
            return;
          } else if (res.activeSeat !== player.seat) {
            const nextP = room.players[res.activeSeat];
            if (nextP) {
              pushChat(room, {
                senderType: 'dealer',
                senderName: dealerBot.DEALER_NAME,
                text: `${nextP.name}, your turn!`,
              });
            }
          }
        }
      } else {
        return sendError(ws, 'Unknown blackjack action.');
      }
      if (res && res.error) return sendError(ws, res.error);
      broadcastRoom(room);
      return;
    }
  });

  ws.on('close', () => {
    const room = rooms.get(ws.roomCode);
    if (!room) return;
    const p = room.players[ws.seat];
    if (p && p.ws === ws) {
      p.connected = false;
      p.ws = null;
      broadcastRoom(room);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Velvet Club Casino running at http://localhost:${PORT}`);
});
