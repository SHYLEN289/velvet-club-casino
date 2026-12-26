export function formatExactCash(val) {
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

export function formatCompactCash(val) {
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
  const dec = s.slice(wholeDigits, wholeDigits + 1).replace(/0+$/, '');
  return `${neg ? '-' : ''}$${whole}${dec ? '.' + dec : ''}${chosen.suffix}`;
}

export function formatChipLabel(val) {
  const b = typeof val === 'bigint' ? val : BigInt(val || '0');
  const s = b.toString();
  const len = s.length;
  if (len <= 3) return s;
  const tiers = [
    { minLen: 4, exp: 3, suffix: 'K' },
    { minLen: 7, exp: 6, suffix: 'M' },
    { minLen: 10, exp: 9, suffix: 'B' },
    { minLen: 13, exp: 12, suffix: 'T' },
    { minLen: 16, exp: 15, suffix: 'Qa' },
    { minLen: 19, exp: 18, suffix: 'Qi' },
  ];
  if (len > 21) return `${s[0]}e${len - 1}`;
  let chosen = tiers[0];
  for (const t of tiers) {
    if (len >= t.minLen) chosen = t;
  }
  const wholeDigits = len - chosen.exp;
  const whole = s.slice(0, wholeDigits);
  const dec = s.slice(wholeDigits, wholeDigits + 1).replace(/0+$/, '');
  return `${whole}${dec ? '.' + dec : ''}${chosen.suffix}`;
}

export function parseClientCash(input) {
  const cleaned = String(input || '').trim().toLowerCase().replace(/[$,_\s]/g, '');
  if (!cleaned) return null;
  const suffixes = { k: 3n, m: 6n, b: 9n, t: 12n, qa: 15n, qi: 18n };
  const match = cleaned.match(/^(\d+(?:\.\d+)?)(k|m|b|t|qa|qi)?$/);
  if (!match) return null;
  const [, numPart, suffix] = match;
  if (!suffix) {
    const whole = numPart.split('.')[0];
    if (!whole) return null;
    const v = BigInt(whole);
    return v > 0n ? v : null;
  }
  const exp = suffixes[suffix];
  const [wholeStr, fracStr = ''] = numPart.split('.');
  const scale = 10n ** exp;
  const whole = BigInt(wholeStr || '0') * scale;
  const frac = fracStr ? BigInt(fracStr.slice(0, Number(exp)).padEnd(Number(exp), '0')) : 0n;
  const total = whole + frac;
  return total > 0n ? total : null;
}

/**
 * Generate 6 sensible chip denominations dynamically scaled to any bankroll (from $1 to infinity).
 */
export function computeDynamicChips(cashStr) {
  let cash = BigInt(cashStr || '0');
  if (cash <= 0n) cash = 1000n;

  const digits = cash.toString().length;
  const topExp = Math.max(0, digits - 1);
  const minExp = Math.max(0, topExp - 2);

  const candidates = [];
  for (let e = minExp; e <= topExp; e++) {
    const p = 10n ** BigInt(e);
    candidates.push(p);
    candidates.push(p * 5n);
  }

  const unique = [];
  for (const c of candidates) {
    if (c <= cash && !unique.includes(c)) unique.push(c);
  }
  if (unique.length === 0) return [1n];
  return unique.slice(-6);
}

export const CHIP_COLORS = [
  '#2563eb', // 0: Blue ($10, $10K...)
  '#dc2626', // 1: Red ($50, $50K...)
  '#16a34a', // 2: Green ($100, $100K...)
  '#7c3aed', // 3: Purple ($500, $500K...)
  '#d97706', // 4: Amber/Gold ($1K, $1M...)
  '#111827', // 5: Black/Gold ($5K, $5M...)
];

const CHIP_PALETTE_HEX = [0x2563eb, 0xdc2626, 0x16a34a, 0x7c3aed, 0xd97706, 0x111827];

export function getChipSlotIndex(denomBigInt) {
  const s = denomBigInt.toString();
  const isFive = s.startsWith('5');
  const exp = s.length - 1;
  // Anchor $10 (exp=1, isFive=false) -> slot 0 (Blue), $50 -> 1 (Red), $100 -> 2 (Green), $500 -> 3 (Purple), $1K -> 4 (Amber), $5K -> 5 (Black)
  const raw = (exp - 1) * 2 + (isFive ? 1 : 0);
  return ((raw % 6) + 6) % 6;
}

export function getChipColorForDenom(denomBigInt) {
  return CHIP_PALETTE_HEX[getChipSlotIndex(denomBigInt)];
}

/**
 * Decompose an arbitrary BigInt bet amount into exact casino denomination stacks:
 * e.g. 3700 -> [{ denom: 1000n, count: 3, label: '1K' }, { denom: 500n, count: 1, label: '500' }, { denom: 100n, count: 2, label: '100' }]
 */
export function decomposeAmountToChips(amountInput) {
  let rem = typeof amountInput === 'bigint' ? amountInput : BigInt(amountInput || '0');
  if (rem <= 0n) return [];

  const maxExp = Math.max(4, rem.toString().length);
  const ladder = [];
  for (let e = maxExp; e >= 0; e--) {
    const p = 10n ** BigInt(e);
    ladder.push(p * 5n);
    ladder.push(p);
  }

  const stacks = [];
  for (const d of ladder) {
    if (rem < d) continue;
    const count = Number(rem / d);
    rem = rem % d;
    if (count > 0) {
      stacks.push({
        denom: d,
        count: Math.min(12, count),
        exactCount: count,
        label: formatChipLabel(d),
        color: getChipColorForDenom(d),
      });
    }
    if (rem === 0n || stacks.length >= 5) break;
  }
  return stacks;
}

const SUIT_SYMBOLS = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export function createCardElement(card) {
  const el = document.createElement('div');
  if (card.hidden) {
    el.className = 'playing-card back';
    return el;
  }
  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const sym = SUIT_SYMBOLS[card.suit] || '♠';
  el.className = `playing-card ${isRed ? 'red' : 'black'}`;
  el.innerHTML = `
    <div class="card-corner"><span>${card.rank}</span><span>${sym}</span></div>
    <div class="card-center-suit">${sym}</div>
    <div class="card-corner bottom"><span>${card.rank}</span><span>${sym}</span></div>
  `;
  return el;
}
