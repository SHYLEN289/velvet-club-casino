const { cryptoRandomInt, formatExactCash } = require('../bigint-utils');

const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

function getColor(num) {
  if (num === 0) return 'green';
  return RED_NUMBERS.has(num) ? 'red' : 'black';
}

function isValidBetSpot(spot) {
  if (typeof spot !== 'string') return false;
  if (spot.startsWith('straight:')) {
    const n = Number(spot.slice(9));
    return Number.isInteger(n) && n >= 0 && n <= 36;
  }
  return [
    'red', 'black', 'even', 'odd', 'low', 'high',
    'dozen1', 'dozen2', 'dozen3',
    'col1', 'col2', 'col3',
  ].includes(spot);
}

function evaluateBet(spot, winningNumber) {
  if (spot.startsWith('straight:')) {
    const target = Number(spot.slice(9));
    return target === winningNumber ? 35n : 0n;
  }
  if (winningNumber === 0) return 0n;

  switch (spot) {
    case 'red': return RED_NUMBERS.has(winningNumber) ? 1n : 0n;
    case 'black': return !RED_NUMBERS.has(winningNumber) ? 1n : 0n;
    case 'even': return winningNumber % 2 === 0 ? 1n : 0n;
    case 'odd': return winningNumber % 2 === 1 ? 1n : 0n;
    case 'low': return winningNumber >= 1 && winningNumber <= 18 ? 1n : 0n;
    case 'high': return winningNumber >= 19 && winningNumber <= 36 ? 1n : 0n;
    case 'dozen1': return winningNumber >= 1 && winningNumber <= 12 ? 2n : 0n;
    case 'dozen2': return winningNumber >= 13 && winningNumber <= 24 ? 2n : 0n;
    case 'dozen3': return winningNumber >= 25 && winningNumber <= 36 ? 2n : 0n;
    case 'col1': return winningNumber % 3 === 1 ? 2n : 0n;
    case 'col2': return winningNumber % 3 === 2 ? 2n : 0n;
    case 'col3': return winningNumber % 3 === 0 ? 2n : 0n;
    default: return 0n;
  }
}

function createRouletteState() {
  return {
    phase: 'betting', // betting | spinning | result
    bets: { 1: {}, 2: {} }, // seat -> { spot: BigInt }
    betHistory: { 1: [], 2: [] }, // stack of { spot, amount } for undo
    lastBets: { 1: {}, 2: {} }, // for rebet
    ready: { 1: false, 2: false },
    winningNumber: null,
    winningColor: null,
    history: [], // recent { number, color }
    roundResults: null, // seat -> { wagered, returned, net }
  };
}

function placeBet(state, player, spot, amount) {
  if (state.phase !== 'betting') return { error: 'Betting is closed for this spin.' };
  if (state.ready[player.seat]) return { error: 'Unready first before changing bets.' };
  if (!isValidBetSpot(spot)) return { error: 'Invalid roulette bet spot.' };
  if (amount <= 0n) return { error: 'Bet must be positive.' };
  if (player.cash < amount) return { error: 'Insufficient cash.' };

  player.cash -= amount;
  const seatBets = state.bets[player.seat];
  seatBets[spot] = (seatBets[spot] || 0n) + amount;
  state.betHistory[player.seat].push({ spot, amount });
  return { ok: true };
}

function undoBet(state, player) {
  if (state.phase !== 'betting') return { error: 'Betting is closed.' };
  if (state.ready[player.seat]) return { error: 'Unready first.' };
  const last = state.betHistory[player.seat].pop();
  if (!last) return { error: 'No bet to undo.' };

  const seatBets = state.bets[player.seat];
  seatBets[last.spot] -= last.amount;
  if (seatBets[last.spot] <= 0n) delete seatBets[last.spot];
  player.cash += last.amount;
  return { ok: true };
}

function clearBets(state, player) {
  if (state.phase !== 'betting') return { error: 'Betting is closed.' };
  if (state.ready[player.seat]) return { error: 'Unready first.' };
  const seatBets = state.bets[player.seat];
  let refunded = 0n;
  for (const amt of Object.values(seatBets)) refunded += amt;
  player.cash += refunded;
  state.bets[player.seat] = {};
  state.betHistory[player.seat] = [];
  return { ok: true };
}

function rebet(state, player) {
  if (state.phase !== 'betting') return { error: 'Betting is closed.' };
  if (state.ready[player.seat]) return { error: 'Unready first.' };
  const prev = state.lastBets[player.seat];
  const entries = Object.entries(prev);
  if (entries.length === 0) return { error: 'No previous bets to repeat.' };

  let needed = 0n;
  for (const [, amt] of entries) needed += amt;
  if (player.cash < needed) return { error: 'Not enough cash to repeat last bets.' };

  for (const [spot, amt] of entries) {
    player.cash -= amt;
    state.bets[player.seat][spot] = (state.bets[player.seat][spot] || 0n) + amt;
    state.betHistory[player.seat].push({ spot, amount: amt });
  }
  return { ok: true };
}

function doubleBets(state, player) {
  if (state.phase !== 'betting') return { error: 'Betting is closed.' };
  if (state.ready[player.seat]) return { error: 'Unready first.' };
  const entries = Object.entries(state.bets[player.seat]);
  if (entries.length === 0) return { error: 'Place a bet first.' };

  let needed = 0n;
  for (const [, amt] of entries) needed += amt;
  if (player.cash < needed) return { error: 'Not enough cash to double bets.' };

  for (const [spot, amt] of entries) {
    player.cash -= amt;
    state.bets[player.seat][spot] += amt;
    state.betHistory[player.seat].push({ spot, amount: amt });
  }
  return { ok: true };
}

function refundAllBets(state, players) {
  for (const seat of [1, 2]) {
    const p = players[seat];
    if (!p) continue;
    let total = 0n;
    for (const amt of Object.values(state.bets[seat])) total += amt;
    p.cash += total;
    state.bets[seat] = {};
    state.betHistory[seat] = [];
    state.ready[seat] = false;
  }
}

function spinWheel(state) {
  const winningNumber = cryptoRandomInt(37);
  const winningColor = getColor(winningNumber);
  state.phase = 'spinning';
  state.winningNumber = winningNumber;
  state.winningColor = winningColor;
  state.roundResults = null;
  return { winningNumber, winningColor };
}

function settleRoulette(state, players) {
  const winNum = state.winningNumber;
  const winColor = state.winningColor;
  const results = {};

  for (const seat of [1, 2]) {
    const p = players[seat];
    const seatBets = state.bets[seat];
    let wagered = 0n;
    let returned = 0n;

    for (const [spot, amt] of Object.entries(seatBets)) {
      wagered += amt;
      const mult = evaluateBet(spot, winNum);
      if (mult > 0n) {
        returned += amt + amt * mult;
      }
    }

    if (wagered > 0n) {
      state.lastBets[seat] = { ...seatBets };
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

  state.history.unshift({ number: winNum, color: winColor });
  if (state.history.length > 18) state.history.pop();
  state.phase = 'result';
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
      else if (ret === w) summaryParts.push(`${p.name} broke even.`);
      else summaryParts.push(`${p.name} lost ${formatExactCash(w - ret)}.`);
    }
  }
  return { results, summaryText: summaryParts.join(' ') };
}

function nextRouletteRound(state) {
  state.phase = 'betting';
  state.bets = { 1: {}, 2: {} };
  state.betHistory = { 1: [], 2: [] };
  state.ready = { 1: false, 2: false };
  state.winningNumber = null;
  state.winningColor = null;
  state.roundResults = null;
}

function serializeRoulette(state) {
  const betsOut = { 1: {}, 2: {} };
  for (const seat of [1, 2]) {
    for (const [k, v] of Object.entries(state.bets[seat])) {
      betsOut[seat][k] = v.toString();
    }
  }
  return {
    phase: state.phase,
    bets: betsOut,
    ready: state.ready,
    winningNumber: state.winningNumber,
    winningColor: state.winningColor,
    history: state.history,
    roundResults: state.roundResults,
    wheelOrder: WHEEL_ORDER,
  };
}

module.exports = {
  createRouletteState,
  placeBet,
  undoBet,
  clearBets,
  rebet,
  doubleBets,
  refundAllBets,
  spinWheel,
  settleRoulette,
  nextRouletteRound,
  serializeRoulette,
  getColor,
};
