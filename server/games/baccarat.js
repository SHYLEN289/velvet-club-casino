const { createShuffledShoe, formatExactCash } = require('../bigint-utils');

function cardValue(card) {
  if (card.rank === 'A') return 1;
  if (['10', 'J', 'Q', 'K'].includes(card.rank)) return 0;
  return Number(card.rank);
}

function handScore(cards) {
  return cards.reduce((sum, c) => sum + cardValue(c), 0) % 10;
}

function createBaccaratState() {
  return {
    phase: 'betting', // betting | dealing | result
    shoe: createShuffledShoe(8),
    bets: {
      1: { player: 0n, banker: 0n, tie: 0n },
      2: { player: 0n, banker: 0n, tie: 0n },
    },
    lastBets: {
      1: null,
      2: null,
    },
    ready: { 1: false, 2: false },
    playerCards: [],
    bankerCards: [],
    dealtPlayerCount: 0,
    dealtBankerCount: 0,
    revealedPlayerCount: 0,
    revealedBankerCount: 0,
    outcome: null, // 'player' | 'banker' | 'tie'
    isNatural: false,
    roadmap: [], // [{ outcome, playerScore, bankerScore }]
    roundResults: null,
  };
}

function drawCard(state) {
  if (state.shoe.length < 20) {
    state.shoe = createShuffledShoe(8);
  }
  return state.shoe.pop();
}

function placeBet(state, player, zone, amount) {
  if (state.phase !== 'betting') return { error: 'Betting is closed for this hand.' };
  if (state.ready[player.seat]) return { error: 'Unready first to change bets.' };
  if (!['player', 'banker', 'tie'].includes(zone)) return { error: 'Invalid Baccarat bet zone.' };
  if (amount <= 0n) return { error: 'Bet must be positive.' };
  if (player.cash < amount) return { error: 'Insufficient cash.' };

  player.cash -= amount;
  state.bets[player.seat][zone] += amount;
  return { ok: true };
}

function clearBets(state, player) {
  if (state.phase !== 'betting') return { error: 'Betting is closed.' };
  if (state.ready[player.seat]) return { error: 'Unready first.' };
  const b = state.bets[player.seat];
  const refunded = b.player + b.banker + b.tie;
  player.cash += refunded;
  state.bets[player.seat] = { player: 0n, banker: 0n, tie: 0n };
  return { ok: true };
}

function rebet(state, player) {
  if (state.phase !== 'betting') return { error: 'Betting is closed.' };
  if (state.ready[player.seat]) return { error: 'Unready first.' };
  const prev = state.lastBets[player.seat];
  if (!prev) return { error: 'No previous bet to repeat.' };
  const needed = prev.player + prev.banker + prev.tie;
  if (needed <= 0n) return { error: 'No previous bet to repeat.' };
  if (player.cash < needed) return { error: 'Not enough cash to repeat bet.' };

  player.cash -= needed;
  state.bets[player.seat].player += prev.player;
  state.bets[player.seat].banker += prev.banker;
  state.bets[player.seat].tie += prev.tie;
  return { ok: true };
}

function refundAllBets(state, players) {
  for (const seat of [1, 2]) {
    const p = players[seat];
    if (!p) continue;
    const b = state.bets[seat];
    p.cash += b.player + b.banker + b.tie;
    state.bets[seat] = { player: 0n, banker: 0n, tie: 0n };
    state.ready[seat] = false;
  }
}

/**
 * Compute full Punto Banco deal sequence and return timed narrative steps.
 */
function dealBaccaratHand(state) {
  state.phase = 'dealing';
  state.playerCards = [drawCard(state), drawCard(state)];
  state.bankerCards = [drawCard(state), drawCard(state)];
  state.dealtPlayerCount = 0;
  state.dealtBankerCount = 0;
  state.revealedPlayerCount = 0;
  state.revealedBankerCount = 0;
  state.outcome = null;
  state.isNatural = false;
  state.roundResults = null;

  const p2Score = handScore(state.playerCards);
  const b2Score = handScore(state.bankerCards);

  let playerDrew = null;
  let bankerDrew = null;

  if (p2Score >= 8 || b2Score >= 8) {
    state.isNatural = true;
  } else {
    // Player 3rd card rule
    if (p2Score <= 5) {
      playerDrew = drawCard(state);
      state.playerCards.push(playerDrew);
    }

    // Banker 3rd card rule
    if (!playerDrew) {
      if (b2Score <= 5) {
        bankerDrew = drawCard(state);
        state.bankerCards.push(bankerDrew);
      }
    } else {
      const p3 = cardValue(playerDrew);
      const shouldBankerDraw =
        b2Score <= 2 ||
        (b2Score === 3 && p3 !== 8) ||
        (b2Score === 4 && p3 >= 2 && p3 <= 7) ||
        (b2Score === 5 && p3 >= 4 && p3 <= 7) ||
        (b2Score === 6 && (p3 === 6 || p3 === 7));
      if (shouldBankerDraw) {
        bankerDrew = drawCard(state);
        state.bankerCards.push(bankerDrew);
      }
    }
  }

  const finalP = handScore(state.playerCards);
  const finalB = handScore(state.bankerCards);
  const outcome = finalP > finalB ? 'player' : finalB > finalP ? 'banker' : 'tie';

  return {
    p2Score,
    b2Score,
    playerDrew,
    bankerDrew,
    finalP,
    finalB,
    outcome,
    isNatural: state.isNatural,
  };
}

function settleBaccarat(state, players, dealMeta) {
  const { finalP, finalB, outcome } = dealMeta;
  state.outcome = outcome;
  state.phase = 'result';
  state.dealtPlayerCount = state.playerCards.length;
  state.dealtBankerCount = state.bankerCards.length;
  state.revealedPlayerCount = state.playerCards.length;
  state.revealedBankerCount = state.bankerCards.length;

  const results = {};
  for (const seat of [1, 2]) {
    const p = players[seat];
    const b = state.bets[seat];
    const wagered = b.player + b.banker + b.tie;
    let returned = 0n;

    if (wagered > 0n) {
      state.lastBets[seat] = { ...b };
    }

    if (outcome === 'player') {
      returned += b.player * 2n;
    } else if (outcome === 'banker') {
      if (b.banker > 0n) {
        let profit = (b.banker * 95n + 50n) / 100n;
        if (profit < 1n) profit = 1n;
        returned += b.banker + profit;
      }
    } else {
      // Tie: Tie pays 8:1, Player & Banker bets push
      returned += b.tie * 9n + b.player + b.banker;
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
  state.roadmap.push({ outcome, playerScore: finalP, bankerScore: finalB });
  if (state.roadmap.length > 48) state.roadmap.shift();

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
  return { results, summaryText: summaryParts.join(' ') };
}

function nextBaccaratRound(state) {
  state.phase = 'betting';
  state.bets = {
    1: { player: 0n, banker: 0n, tie: 0n },
    2: { player: 0n, banker: 0n, tie: 0n },
  };
  state.ready = { 1: false, 2: false };
  state.playerCards = [];
  state.bankerCards = [];
  state.dealtPlayerCount = 0;
  state.dealtBankerCount = 0;
  state.revealedPlayerCount = 0;
  state.revealedBankerCount = 0;
  state.outcome = null;
  state.isNatural = false;
  state.roundResults = null;
}

function serializeBaccarat(state) {
  const betsOut = {};
  for (const seat of [1, 2]) {
    betsOut[seat] = {
      player: state.bets[seat].player.toString(),
      banker: state.bets[seat].banker.toString(),
      tie: state.bets[seat].tie.toString(),
    };
  }

  const visiblePlayerCards = state.playerCards
    .slice(0, state.dealtPlayerCount)
    .map((c, idx) => (idx < state.revealedPlayerCount ? c : { hidden: true }));
  const visibleBankerCards = state.bankerCards
    .slice(0, state.dealtBankerCount)
    .map((c, idx) => (idx < state.revealedBankerCount ? c : { hidden: true }));

  const revealedP = state.playerCards.slice(0, state.revealedPlayerCount);
  const revealedB = state.bankerCards.slice(0, state.revealedBankerCount);

  return {
    phase: state.phase,
    bets: betsOut,
    ready: state.ready,
    playerCards: visiblePlayerCards,
    bankerCards: visibleBankerCards,
    totalPlayerCards: state.playerCards.length,
    totalBankerCards: state.bankerCards.length,
    playerScore: revealedP.length ? handScore(revealedP) : null,
    bankerScore: revealedB.length ? handScore(revealedB) : null,
    outcome: state.outcome,
    isNatural: state.isNatural,
    roadmap: state.roadmap,
    roundResults: state.roundResults,
  };
}

module.exports = {
  createBaccaratState,
  placeBet,
  clearBets,
  rebet,
  refundAllBets,
  dealBaccaratHand,
  settleBaccarat,
  nextBaccaratRound,
  serializeBaccarat,
  handScore,
};
