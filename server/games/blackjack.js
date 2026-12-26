const { createShuffledShoe, formatExactCash } = require('../bigint-utils');

function cardNumericValue(card) {
  if (card.rank === 'A') return 11;
  if (['10', 'J', 'Q', 'K'].includes(card.rank)) return 10;
  return Number(card.rank);
}

function evaluateHand(cards, isSplit = false) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') {
      aces++;
      total += 11;
    } else {
      total += cardNumericValue(c);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  const isSoft = aces > 0;
  const isBust = total > 21;
  const isBlackjack = !isSplit && cards.length === 2 && total === 21;
  return { total, isSoft, isBust, isBlackjack };
}

function createBlackjackState() {
  return {
    phase: 'betting', // betting | dealing | player_turns | dealer_turn | result
    shoe: createShuffledShoe(6),
    bets: { 1: 0n, 2: 0n },
    lastBets: { 1: 0n, 2: 0n },
    ready: { 1: false, 2: false },
    hands: { 1: [], 2: [] }, // seat -> [{ cards, bet, status, isSplit, result }]
    dealerCards: [],
    dealerHoleHidden: true,
    dealtSeatCounts: { 1: 0, 2: 0 },
    dealtDealerCount: 0,
    activeSeat: null,
    activeHandIndex: 0,
    roundResults: null,
  };
}

function drawCard(state) {
  if (state.shoe.length < 25) {
    state.shoe = createShuffledShoe(6);
  }
  return state.shoe.pop();
}

function placeBet(state, player, amount) {
  if (state.phase !== 'betting') return { error: 'Betting is closed.' };
  if (state.ready[player.seat]) return { error: 'Unready first to adjust bet.' };
  if (amount <= 0n) return { error: 'Bet must be positive.' };
  if (player.cash < amount) return { error: 'Insufficient cash.' };

  player.cash -= amount;
  state.bets[player.seat] += amount;
  return { ok: true };
}

function clearBet(state, player) {
  if (state.phase !== 'betting') return { error: 'Betting is closed.' };
  if (state.ready[player.seat]) return { error: 'Unready first.' };
  player.cash += state.bets[player.seat];
  state.bets[player.seat] = 0n;
  return { ok: true };
}

function rebet(state, player) {
  if (state.phase !== 'betting') return { error: 'Betting is closed.' };
  if (state.ready[player.seat]) return { error: 'Unready first.' };
  const prev = state.lastBets[player.seat];
  if (!prev || prev <= 0n) return { error: 'No previous bet to repeat.' };
  if (player.cash < prev) return { error: 'Not enough cash to repeat bet.' };

  player.cash -= prev;
  state.bets[player.seat] += prev;
  return { ok: true };
}

function refundAllBets(state, players) {
  for (const seat of [1, 2]) {
    const p = players[seat];
    if (!p) continue;
    if (state.phase === 'betting') {
      p.cash += state.bets[seat];
    } else if (state.phase === 'player_turns' || state.phase === 'dealer_turn') {
      for (const h of state.hands[seat]) {
        p.cash += h.bet;
      }
    }
    state.bets[seat] = 0n;
    state.hands[seat] = [];
    state.ready[seat] = false;
  }
}

function dealInitialCards(state, players) {
  state.phase = 'dealing';
  state.hands = { 1: [], 2: [] };
  state.roundResults = null;
  state.dealerHoleHidden = true;
  state.dealtSeatCounts = { 1: 0, 2: 0 };
  state.dealtDealerCount = 0;

  for (const seat of [1, 2]) {
    const bet = state.bets[seat];
    if (bet > 0n && players[seat]) {
      state.lastBets[seat] = bet;
      const cards = [drawCard(state), drawCard(state)];
      const ev = evaluateHand(cards, false);
      state.hands[seat].push({
        cards,
        bet,
        isSplit: false,
        status: ev.isBlackjack ? 'blackjack' : 'playing',
        result: null,
      });
    }
  }

  state.dealerCards = [drawCard(state), drawCard(state)];
  const dealerEv = evaluateHand(state.dealerCards, false);

  if (dealerEv.isBlackjack) {
    return { dealerBlackjack: true, allDone: true };
  }

  const next = findNextActiveHand(state);
  if (!next) {
    return { dealerBlackjack: false, allDone: true };
  }

  return { dealerBlackjack: false, allDone: false, firstSeat: next.seat, firstHandIndex: next.handIndex };
}

function finalizeInitialDeal(state, dealInfo) {
  state.dealtSeatCounts = {
    1: state.hands[1].length ? 2 : 0,
    2: state.hands[2].length ? 2 : 0,
  };
  state.dealtDealerCount = 2;

  if (dealInfo.dealerBlackjack) {
    state.dealerHoleHidden = false;
    return;
  }
  if (dealInfo.allDone) {
    state.dealerHoleHidden = false;
    state.phase = 'dealer_turn';
    return;
  }
  state.phase = 'player_turns';
  state.activeSeat = dealInfo.firstSeat;
  state.activeHandIndex = dealInfo.firstHandIndex;
}

function findNextActiveHand(state) {
  for (const seat of [1, 2]) {
    const hands = state.hands[seat];
    for (let i = 0; i < hands.length; i++) {
      if (hands[i].status === 'playing') {
        return { seat, handIndex: i };
      }
    }
  }
  return null;
}

function advanceTurn(state) {
  const next = findNextActiveHand(state);
  if (next) {
    state.activeSeat = next.seat;
    state.activeHandIndex = next.handIndex;
    return { finishedPlayerTurns: false, activeSeat: next.seat, activeHandIndex: next.handIndex };
  }
  state.activeSeat = null;
  state.activeHandIndex = 0;
  state.phase = 'dealer_turn';
  return { finishedPlayerTurns: true };
}

function playerAction(state, player, action) {
  if (state.phase !== 'player_turns') return { error: 'Not in player turns phase.' };
  if (state.activeSeat !== player.seat) return { error: 'It is not your turn.' };

  const hands = state.hands[player.seat];
  const hand = hands[state.activeHandIndex];
  if (!hand || hand.status !== 'playing') return { error: 'No active hand.' };

  if (action === 'hit') {
    const card = drawCard(state);
    hand.cards.push(card);
    const ev = evaluateHand(hand.cards, hand.isSplit);
    if (ev.isBust) {
      hand.status = 'bust';
    } else if (ev.total === 21) {
      hand.status = 'stood';
    }
    const turnInfo = hand.status === 'playing' ? { finishedPlayerTurns: false, activeSeat: state.activeSeat, activeHandIndex: state.activeHandIndex } : advanceTurn(state);
    state.dealtSeatCounts[player.seat] = hand.cards.length;
    return { ok: true, action: 'hit', card, eval: ev, handStatus: hand.status, ...turnInfo };
  }

  if (action === 'stand') {
    hand.status = 'stood';
    const turnInfo = advanceTurn(state);
    return { ok: true, action: 'stand', ...turnInfo };
  }

  if (action === 'double') {
    if (hand.cards.length !== 2) return { error: 'Double Down is only allowed on 2 cards.' };
    if (player.cash < hand.bet) return { error: 'Insufficient cash to Double Down.' };

    player.cash -= hand.bet;
    hand.bet *= 2n;
    const card = drawCard(state);
    hand.cards.push(card);
    const ev = evaluateHand(hand.cards, hand.isSplit);
    hand.status = ev.isBust ? 'bust' : 'stood';
    const turnInfo = advanceTurn(state);
    state.dealtSeatCounts[player.seat] = hand.cards.length;
    return { ok: true, action: 'double', card, eval: ev, handStatus: hand.status, ...turnInfo };
  }

  if (action === 'split') {
    if (hands.length >= 2) return { error: 'Maximum 2 hands per seat.' };
    if (hand.cards.length !== 2) return { error: 'Can only split a 2-card hand.' };
    if (cardNumericValue(hand.cards[0]) !== cardNumericValue(hand.cards[1])) {
      return { error: 'Cards must have equal value to split.' };
    }
    if (player.cash < hand.bet) return { error: 'Insufficient cash to Split.' };

    player.cash -= hand.bet;
    const [c1, c2] = hand.cards;
    const newHand1 = {
      cards: [c1, drawCard(state)],
      bet: hand.bet,
      isSplit: true,
      status: 'playing',
      result: null,
    };
    const newHand2 = {
      cards: [c2, drawCard(state)],
      bet: hand.bet,
      isSplit: true,
      status: 'playing',
      result: null,
    };
    if (evaluateHand(newHand1.cards, true).total === 21) newHand1.status = 'stood';
    if (evaluateHand(newHand2.cards, true).total === 21) newHand2.status = 'stood';

    state.hands[player.seat] = [newHand1, newHand2];
    const turnInfo = findNextActiveHand(state)
      ? (() => {
          const n = findNextActiveHand(state);
          state.activeSeat = n.seat;
          state.activeHandIndex = n.handIndex;
          return { finishedPlayerTurns: false, activeSeat: n.seat, activeHandIndex: n.handIndex };
        })()
      : advanceTurn(state);

    return { ok: true, action: 'split', ...turnInfo };
  }

  return { error: 'Unknown Blackjack action.' };
}

function playDealerHand(state) {
  state.dealerHoleHidden = false;
  state.dealtDealerCount = state.dealerCards.length;
  const drawnCards = [];

  // Only draw if at least one player hand is alive (neither bust nor natural blackjack)
  let needsDealerPlay = false;
  for (const seat of [1, 2]) {
    for (const h of state.hands[seat]) {
      if (h.status === 'stood') needsDealerPlay = true;
    }
  }

  if (needsDealerPlay) {
    while (evaluateHand(state.dealerCards, false).total < 17) {
      const card = drawCard(state);
      state.dealerCards.push(card);
      drawnCards.push(card);
    }
  }

  return {
    drawnCards,
    dealerEval: evaluateHand(state.dealerCards, false),
  };
}

function settleBlackjack(state, players) {
  state.dealerHoleHidden = false;
  state.phase = 'result';
  const dealerEv = evaluateHand(state.dealerCards, false);
  const results = {};

  for (const seat of [1, 2]) {
    const p = players[seat];
    const hands = state.hands[seat];
    let wagered = 0n;
    let returned = 0n;

    for (const h of hands) {
      wagered += h.bet;
      const ev = evaluateHand(h.cards, h.isSplit);

      if (ev.isBust) {
        h.result = 'bust';
      } else if (dealerEv.isBlackjack) {
        if (ev.isBlackjack) {
          h.result = 'push';
          returned += h.bet;
        } else {
          h.result = 'lose';
        }
      } else if (ev.isBlackjack) {
        h.result = 'blackjack';
        returned += h.bet + (h.bet * 3n + 1n) / 2n;
      } else if (dealerEv.isBust || ev.total > dealerEv.total) {
        h.result = 'win';
        returned += h.bet * 2n;
      } else if (ev.total === dealerEv.total) {
        h.result = 'push';
        returned += h.bet;
      } else {
        h.result = 'lose';
      }
    }

    if (p && returned > 0n) {
      p.cash += returned;
    }

    results[seat] = {
      wagered: wagered.toString(),
      returned: returned.toString(),
      net: (returned - wagered).toString(),
    };
  }

  state.roundResults = results;

  const summaryParts = [];
  for (const seat of [1, 2]) {
    const p = players[seat];
    if (!p) continue;
    const r = results[seat];
    const w = BigInt(r.wagered);
    const ret = BigInt(r.returned);
    if (w > 0n) {
      if (ret > w) summaryParts.push(`${p.name} won ${formatExactCash(ret - w)} net!`);
      else if (ret === w) summaryParts.push(`${p.name} pushed.`);
      else summaryParts.push(`${p.name} lost ${formatExactCash(w - ret)}.`);
    }
  }
  return { results, dealerEval: dealerEv, summaryText: summaryParts.join(' ') };
}

function nextBlackjackRound(state) {
  state.phase = 'betting';
  state.bets = { 1: 0n, 2: 0n };
  state.ready = { 1: false, 2: false };
  state.hands = { 1: [], 2: [] };
  state.dealerCards = [];
  state.dealerHoleHidden = true;
  state.dealtSeatCounts = { 1: 0, 2: 0 };
  state.dealtDealerCount = 0;
  state.activeSeat = null;
  state.activeHandIndex = 0;
  state.roundResults = null;
}

function serializeBlackjack(state, players) {
  const betsOut = {
    1: state.bets[1].toString(),
    2: state.bets[2].toString(),
  };

  const handsOut = { 1: [], 2: [] };
  for (const seat of [1, 2]) {
    const limit = state.phase === 'dealing' ? state.dealtSeatCounts[seat] : 99;
    handsOut[seat] = state.hands[seat].map((h, idx) => {
      const visibleCards = h.cards.slice(0, limit);
      const ev = evaluateHand(visibleCards, h.isSplit);
      const p = players[seat];
      const canDouble =
        state.phase === 'player_turns' &&
        state.activeSeat === seat &&
        state.activeHandIndex === idx &&
        h.status === 'playing' &&
        h.cards.length === 2 &&
        p &&
        p.cash >= h.bet;
      const canSplit =
        state.phase === 'player_turns' &&
        state.activeSeat === seat &&
        state.activeHandIndex === idx &&
        h.status === 'playing' &&
        state.hands[seat].length === 1 &&
        h.cards.length === 2 &&
        cardNumericValue(h.cards[0]) === cardNumericValue(h.cards[1]) &&
        p &&
        p.cash >= h.bet;

      return {
        cards: visibleCards,
        bet: h.bet.toString(),
        isSplit: h.isSplit,
        status: h.status,
        result: h.result,
        eval: ev,
        canDouble,
        canSplit,
      };
    });
  }

  const dealerSlice = state.dealerCards.slice(
    0,
    state.phase === 'dealing' || state.phase === 'dealer_turn' ? state.dealtDealerCount : state.dealerCards.length
  );
  let visibleDealerCards = dealerSlice;
  let dealerEval = null;
  if (dealerSlice.length > 0) {
    if (state.dealerHoleHidden && dealerSlice.length >= 2) {
      visibleDealerCards = [dealerSlice[0], { hidden: true }];
      dealerEval = evaluateHand([dealerSlice[0]], false);
    } else if (state.dealerHoleHidden && dealerSlice.length === 1) {
      visibleDealerCards = [dealerSlice[0]];
      dealerEval = evaluateHand([dealerSlice[0]], false);
    } else {
      dealerEval = evaluateHand(dealerSlice, false);
    }
  }

  return {
    phase: state.phase,
    bets: betsOut,
    ready: state.ready,
    hands: handsOut,
    dealerCards: visibleDealerCards,
    dealerHoleHidden: state.dealerHoleHidden,
    dealerEval,
    activeSeat: state.activeSeat,
    activeHandIndex: state.activeHandIndex,
    roundResults: state.roundResults,
  };
}

module.exports = {
  createBlackjackState,
  placeBet,
  clearBet,
  rebet,
  refundAllBets,
  dealInitialCards,
  finalizeInitialDeal,
  playerAction,
  playDealerHand,
  settleBlackjack,
  nextBlackjackRound,
  serializeBlackjack,
  evaluateHand,
};
