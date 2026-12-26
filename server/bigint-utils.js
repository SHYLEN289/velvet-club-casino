const crypto = require('crypto');

/**
 * Parse arbitrary-precision positive integer cash input.
 * Supports commas/spaces and optional k/m/b/t/q suffixes (e.g. "10k", "2.5m", "1000000000000000000").
 */
function parsePositiveBigInt(input) {
  if (typeof input === 'bigint') return input > 0n ? input : null;
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input <= 0) return null;
    return BigInt(Math.floor(input));
  }
  if (typeof input !== 'string') return null;

  const cleaned = input.trim().toLowerCase().replace(/[$,_\s]/g, '');
  if (!cleaned) return null;

  const suffixes = {
    k: 3n,
    m: 6n,
    b: 9n,
    t: 12n,
    qa: 15n,
    qi: 18n,
  };

  const match = cleaned.match(/^(\d+(?:\.\d+)?)(k|m|b|t|qa|qi)?$/);
  if (!match) return null;

  const numPart = match[1];
  const suffix = match[2];

  if (!suffix) {
    if (numPart.includes('.')) {
      const whole = numPart.split('.')[0];
      if (!whole || BigInt(whole) <= 0n) return null;
      return BigInt(whole);
    }
    const val = BigInt(numPart);
    return val > 0n ? val : null;
  }

  const exp = suffixes[suffix];
  const [wholeStr, fracStr = ''] = numPart.split('.');
  const scale = 10n ** exp;
  const whole = BigInt(wholeStr || '0') * scale;
  let frac = 0n;
  if (fracStr.length > 0) {
    const padded = fracStr.slice(0, Number(exp)).padEnd(Number(exp), '0');
    frac = BigInt(padded);
  }
  const total = whole + frac;
  return total > 0n ? total : null;
}

function formatExactCash(val) {
  const b = typeof val === 'bigint' ? val : BigInt(val || '0');
  const neg = b < 0n;
  const abs = neg ? -b : b;
  const str = abs.toString();
  if (str.length > 24) {
    return `${neg ? '-' : ''}$${str[0]}.${str.slice(1, 4)}e+${str.length - 1}`;
  }
  const formatted = str.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${neg ? '-' : ''}$${formatted}`;
}

function formatCompactCash(val) {
  const b = typeof val === 'bigint' ? val : BigInt(val || '0');
  const neg = b < 0n;
  const abs = neg ? -b : b;
  const s = abs.toString();
  const len = s.length;

  if (len <= 4) return `${neg ? '-' : ''}$${s.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

  const tiers = [
    { minLen: 4, exp: 3, suffix: 'K' },
    { minLen: 7, exp: 6, suffix: 'M' },
    { minLen: 10, exp: 9, suffix: 'B' },
    { minLen: 13, exp: 12, suffix: 'T' },
    { minLen: 16, exp: 15, suffix: 'Qa' },
    { minLen: 19, exp: 18, suffix: 'Qi' },
  ];

  if (len > 21) {
    return `${neg ? '-' : ''}$${s[0]}.${s.slice(1, 3)}e${len - 1}`;
  }

  let chosen = tiers[0];
  for (const t of tiers) {
    if (len >= t.minLen) chosen = t;
  }

  const wholeDigits = len - chosen.exp;
  const whole = s.slice(0, wholeDigits);
  const dec = s.slice(wholeDigits, wholeDigits + 2).replace(/0+$/, '');
  return `${neg ? '-' : ''}$${whole}${dec ? '.' + dec : ''}${chosen.suffix}`;
}

function cryptoRandomInt(max) {
  if (max <= 0) return 0;
  return crypto.randomInt(0, max);
}

const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function createShuffledShoe(numDecks = 6) {
  const shoe = [];
  for (let d = 0; d < numDecks; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        shoe.push({ suit, rank });
      }
    }
  }
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = shoe[i];
    shoe[i] = shoe[j];
    shoe[j] = tmp;
  }
  return shoe;
}

module.exports = {
  parsePositiveBigInt,
  formatExactCash,
  formatCompactCash,
  cryptoRandomInt,
  createShuffledShoe,
};
