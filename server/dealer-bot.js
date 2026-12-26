const { formatExactCash } = require('./bigint-utils');
const { evaluateHand } = require('./games/blackjack');

const DEALER_NAME = 'Arthur (Croupier)';

function getGameBriefing(game) {
  switch (game) {
    case 'roulette':
      return (
        `Welcome to the European Roulette table! Here's how we play:\n` +
        `• Pick a chip below (or enter a custom amount) and click any spot on the felt to bet.\n` +
        `• Inside bets: Single Number pays 35:1.\n` +
        `• Outside bets: Red/Black, Even/Odd, 1–18/19–36 pay 1:1. Dozens (1st/2nd/3rd 12) and Columns (2:1) pay 2:1.\n` +
        `• Once you've placed your bets, hit "Ready to Spin". When both seats are ready, I'll spin the wheel! Ask me anything anytime.`
      );
    case 'baccarat':
      return (
        `Welcome to Punto Banco Baccarat! Elegant and fast:\n` +
        `• Bet on PLAYER (pays 1:1), BANKER (pays 0.95:1 due to 5% house commission), or TIE (pays 8:1).\n` +
        `• Closest hand to 9 wins! Tens and face cards count as 0, Aces as 1, and only the last digit counts (e.g., 7+8 = 15 → 5).\n` +
        `• If either side starts with 8 or 9 (a Natural), nobody draws. Otherwise I handle all 3rd-card drawing rules automatically.\n` +
        `• Place your chips and click "Ready to Deal". Ask me if you'd like to know the 3rd-card rules or odds!`
      );
    case 'blackjack':
      return (
        `Welcome to the Blackjack table — you two against me!\n` +
        `• Goal: Get closer to 21 than my hand without going over (Bust).\n` +
        `• Number cards = face value, J/Q/K = 10, Aces = 1 or 11. A natural 21 on your first 2 cards is Blackjack and pays 3:2!\n` +
        `• On your turn: HIT (take a card), STAND (keep total), DOUBLE DOWN (2x bet for 1 final card), or SPLIT (split a pair into two hands).\n` +
        `• I must hit until 17 and stand on all 17s. Place your ante and click "Ready to Deal"!`
      );
    default:
      return (
        `Welcome to The Velvet Club! I'm Arthur, your host and croupier.\n` +
        `• Choose Roulette, Baccarat, or Blackjack whenever you're ready.\n` +
        `• Your cash carries across every game! Remember: Cash Reset stays locked until at least one of you hits $0.`
      );
  }
}

function getQuickQuestions(game) {
  const common = ['Why is Reset Cash locked?'];
  if (game === 'roulette') {
    return [
      'What are all the payouts?',
      'Which bet has the best odds?',
      'What happens when 0 lands?',
      ...common,
    ];
  }
  if (game === 'baccarat') {
    return [
      'Explain the 3rd-card rules',
      'Why does Banker pay 0.95:1?',
      'What happens on a Tie?',
      ...common,
    ];
  }
  if (game === 'blackjack') {
    return [
      'What should I do on my hand?',
      'How do Double & Split work?',
      'What are your dealer rules?',
      ...common,
    ];
  }
  return [
    'How does cash carry over?',
    'Which game has the best odds?',
    'Are the games fair?',
    ...common,
  ];
}

function getBlackjackAdvice(room, player) {
  const bj = room.games.blackjack;
  if (!bj || bj.phase !== 'player_turns') {
    return `Once cards are dealt and it's your turn, ask me again and I'll read your exact hand vs my upcard!`;
  }
  const hands = bj.hands[player.seat];
  if (!hands || hands.length === 0) {
    return `You don't have an active hand this round, ${player.name}.`;
  }
  const hand = bj.activeSeat === player.seat ? hands[bj.activeHandIndex] : hands[0];
  const ev = evaluateHand(hand.cards, hand.isSplit);
  const upcard = bj.dealerCards[0];
  const upVal = upcard
    ? upcard.rank === 'A'
      ? 11
      : ['10', 'J', 'Q', 'K'].includes(upcard.rank)
        ? 10
        : Number(upcard.rank)
    : 10;

  if (ev.isBust) return `Unfortunately that hand busted at ${ev.total}.`;
  if (ev.isBlackjack) return `You have a natural Blackjack! Just sit back and collect.`;

  // Basic strategy hint
  if (
    hand.cards.length === 2 &&
    hands.length === 1 &&
    (hand.cards[0].rank === hand.cards[1].rank) &&
    ['A', '8'].includes(hand.cards[0].rank)
  ) {
    return `With a pair of ${hand.cards[0].rank}s against my ${upcard.rank}, classic basic strategy says: ALWAYS SPLIT!`;
  }

  if (ev.isSoft) {
    if (ev.total >= 19) return `You have a soft ${ev.total} vs my ${upcard.rank}. STAND — 19+ is very strong.`;
    if (ev.total === 18) {
      if (upVal >= 9 || upVal === 11) return `Soft 18 vs my ${upcard.rank}: basic strategy recommends HIT (or Stand if you want to play safe).`;
      return `Soft 18 vs my ${upcard.rank}: STAND (or Double if I'm showing 3–6).`;
    }
    return `Soft ${ev.total} can't bust on one hit! Definitely HIT (or Double if I show a weak card like 5 or 6).`;
  }

  if (ev.total >= 17) {
    return `You have ${ev.total} against my ${upcard.rank}. Definitely STAND — hitting ${ev.total} risks busting.`;
  }
  if (ev.total >= 13 && ev.total <= 16) {
    if (upVal >= 2 && upVal <= 6) {
      return `You have ${ev.total} vs my ${upcard.rank} (a bust card for me). Basic strategy says STAND and let me risk busting!`;
    }
    return `You have ${ev.total} vs my ${upcard.rank}. Tough spot, but mathematically HIT is the right play against a 7+ upcard.`;
  }
  if (ev.total === 12) {
    if (upVal >= 4 && upVal <= 6) {
      return `12 vs my ${upcard.rank}: STAND and hope I bust.`;
    }
    return `12 vs my ${upcard.rank}: HIT — only a 10 busts you, and 12 is too weak to stand against ${upcard.rank}.`;
  }
  if (ev.total === 11) {
    if (hand.cards.length === 2) return `11 vs my ${upcard.rank}! Classic DOUBLE DOWN spot if you have the chips, otherwise HIT.`;
    return `You have 11 — always HIT, you cannot bust!`;
  }
  if (ev.total === 10 && hand.cards.length === 2 && upVal <= 9) {
    return `10 vs my ${upcard.rank}: Strong DOUBLE DOWN candidate, or HIT!`;
  }
  return `You have ${ev.total} vs my ${upcard.rank}. HIT — you cannot bust!`;
}

function answerPlayerQuestion(room, player, rawQuestion) {
  const q = rawQuestion.toLowerCase().trim();
  const game = room.currentGame;

  // Cash / Reset / Bankroll rules
  if (q.includes('reset') || q.includes('zero') || q.includes('broke') || q.includes('0')) {
    const p1 = room.players[1];
    const p2 = room.players[2];
    const unlocked = (p1 && p1.cash === 0n) || (p2 && p2.cash === 0n);
    return (
      `Cash Reset Rule: Neither player can reset the bankroll while both still have chips above $0. ` +
      `Once at least one player hits $0, the "Reset Cash" button unlocks and you can set both seats to ANY amount (10k, 100k, or a billion!). ` +
      (unlocked
        ? `Good news — at least one seat is at $0 right now, so Reset Cash is UNLOCKED!`
        : `Right now both players still have chips, so keep playing!`)
    );
  }

  if (q.includes('carry') || q.includes('switch') || q.includes('leave') || q.includes('lobby')) {
    return `Your chips always stay with you! Whatever balance you leave one table with is the exact cash you bring into the next game.`;
  }

  if (q.includes('fair') || q.includes('rigged') || q.includes('cheat') || q.includes('random') || q.includes('rng')) {
    return `100% fair, I promise on my tuxedo! Every spin and card shuffle uses Node's cryptographic random number generator (crypto.randomInt), computed on the server before animations run.`;
  }

  if (q.includes('standings') || q.includes('winning') || q.includes('who is ahead') || q.includes('balance') || q.includes('score')) {
    const p1 = room.players[1];
    const p2 = room.players[2];
    if (p1 && p2) {
      const lead = p1.cash > p2.cash ? `${p1.name} leads` : p2.cash > p1.cash ? `${p2.name} leads` : `You're tied`;
      return `Table Standings: ${p1.name} has ${formatExactCash(p1.cash)} and ${p2.name} has ${formatExactCash(p2.cash)}. ${lead}!`;
    }
    return `Currently ${player.name} has ${formatExactCash(player.cash)}.`;
  }

  // Roulette Q&A
  if (game === 'roulette' || q.includes('roulette') || q.includes('wheel') || q.includes('dozen') || q.includes('straight')) {
    if (q.includes('0') || q.includes('zero') || q.includes('green')) {
      return `Green 0 is the house pocket! If 0 lands, only bets placed directly on 0 win (paying 35:1). Red/Black, Even/Odd, Dozens, and Columns all lose on 0.`;
    }
    if (q.includes('odd') || q.includes('best') || q.includes('edge') || q.includes('strategy') || q.includes('tip')) {
      return `In European Roulette (single 0), every single bet actually has the exact same house edge of 2.70%! Red/Black or Even/Odd give the steadiest ~48.6% win rate (1:1), while Straight numbers are high-risk, high-reward (35:1).`;
    }
    if (q.includes('payout') || q.includes('pay') || q.includes('win') || q.includes('rule') || q.includes('how')) {
      return (
        `European Roulette Payouts:\n` +
        `• Straight Up (single number 0–36): 35 to 1\n` +
        `• Dozens (1st/2nd/3rd 12) & Columns (2:1): 2 to 1\n` +
        `• Red/Black, Even/Odd, 1–18/19–36: 1 to 1`
      );
    }
  }

  // Baccarat Q&A
  if (game === 'baccarat' || q.includes('baccarat') || q.includes('banker') || q.includes('punto') || q.includes('3rd') || q.includes('third')) {
    if (q.includes('3rd') || q.includes('third') || q.includes('draw')) {
      return (
        `Baccarat 3rd-Card Rules:\n` +
        `• Natural 8 or 9 on first two cards: Both stand immediately.\n` +
        `• Player draws a 3rd card on 0–5, stands on 6–7.\n` +
        `• If Player stood, Banker draws on 0–5. If Player drew, Banker draws based on Banker's total vs Player's 3rd card (e.g., Banker 3 draws unless Player drew 8; Banker 6 draws only if Player drew 6 or 7). Don't worry — I handle this automatically!`
      );
    }
    if (q.includes('0.95') || q.includes('commission') || q.includes('5%') || q.includes('why banker')) {
      return `Because Banker acts second with information from Player's 3rd card, Banker wins slightly more often (~45.86% vs ~44.62%). To balance that edge, casinos charge a 5% commission on winning Banker bets (paying 0.95:1). Even with that, Banker has the best odds at the table (1.06% house edge)!`;
    }
    if (q.includes('tie') || q.includes('push')) {
      return `If Player and Banker finish with the exact same score, it's a TIE! Tie bets win 8:1, and any Player or Banker bets are safely refunded (pushed) back to you.`;
    }
    if (q.includes('odd') || q.includes('best') || q.includes('edge') || q.includes('strategy')) {
      return `Mathematically: Banker (1.06% edge) is slightly better than Player (1.24% edge). Tie pays a tempting 8:1, but carries a steep ~14.4% house edge!`;
    }
    return `In Baccarat, bet on PLAYER (1:1), BANKER (0.95:1), or TIE (8:1). Card values: A=1, 2–9=face value, 10/J/Q/K=0. Closest total (mod 10) to 9 wins!`;
  }

  // Blackjack Q&A
  if (game === 'blackjack' || q.includes('blackjack') || q.includes('hit') || q.includes('stand') || q.includes('double') || q.includes('split') || q.includes('should i')) {
    if (q.includes('should i') || q.includes('my hand') || q.includes('advice') || q.includes('do i') || q.includes('suggest')) {
      return getBlackjackAdvice(room, player);
    }
    if (q.includes('double') || q.includes('split')) {
      return (
        `• DOUBLE DOWN: Available on your first 2 cards — doubles your bet, deals exactly ONE more card, and ends your turn.\n` +
        `• SPLIT: If your first 2 cards have equal value (e.g. two 8s or K+10), split them into two separate hands by matching your original bet!`
      );
    }
    if (q.includes('dealer') || q.includes('17') || q.includes('rule')) {
      return `Dealer Rules: I reveal my hidden hole card after both players finish. I must HIT on 16 or less, and I STAND on all 17s (including soft 17). Natural Blackjack pays 3:2!`;
    }
    return `In Blackjack, try to beat my hand without crossing 21. Face cards = 10, Aces = 1 or 11. Click HIT for another card, STAND to hold, DOUBLE to 2x bet for 1 card, or SPLIT on a pair!`;
  }

  if (q.includes('best game') || q.includes('best odds') || q.includes('which game')) {
    return `Odds comparison: Blackjack with basic strategy has the lowest house edge (~0.5%), followed by Baccarat Banker bets (1.06%), and European Roulette (2.70%).`;
  }

  if (q.includes('hi') || q.includes('hello') || q.includes('hey') || q.includes('arthur')) {
    return `Good evening, ${player.name}! Pleasure having you at The Velvet Club. Ask me about Roulette, Baccarat, Blackjack rules, odds, or your hand anytime!`;
  }

  return (
    `Great question, ${player.name}! Right now we're in ${
      game === 'lobby' ? 'the Casino Lounge' : game.charAt(0).toUpperCase() + game.slice(1)
    }. Try asking me about payouts, odds, 3rd-card rules, "what should I do on my hand?", or why Reset Cash is locked!`
  );
}

function isDirectedAtDealer(text, forceAskDealer) {
  if (forceAskDealer) return true;
  const lower = text.toLowerCase().trim();
  if (lower.startsWith('@dealer') || lower.startsWith('@arthur') || lower.startsWith('dealer:') || lower.startsWith('arthur:')) {
    return true;
  }
  if (lower.endsWith('?')) return true;
  const triggers = [
    'how ', 'what ', 'why ', 'when ', 'should i', 'can i', 'explain',
    'rule', 'payout', 'odds', 'reset', 'help', 'strategy', 'advice',
  ];
  return triggers.some((t) => lower.includes(t));
}

module.exports = {
  DEALER_NAME,
  getGameBriefing,
  getQuickQuestions,
  answerPlayerQuestion,
  isDirectedAtDealer,
};
