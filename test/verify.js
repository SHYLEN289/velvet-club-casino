const assert = require('assert');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const { parsePositiveBigInt, formatExactCash } = require('../server/bigint-utils');

const PORT = 3456;
const WS_URL = `ws://localhost:${PORT}`;

function connectClient() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const state = {
      ws,
      joined: null,
      room: null,
      errors: [],
      waiters: [],
    };
    ws.on('open', () => resolve(state));
    ws.on('error', reject);
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'joined') state.joined = msg;
      else if (msg.type === 'room_state') state.room = msg.state;
      else if (msg.type === 'error') state.errors.push(msg.message);

      for (let i = state.waiters.length - 1; i >= 0; i--) {
        const w = state.waiters[i];
        if (w.pred(msg, state)) {
          state.waiters.splice(i, 1);
          w.resolve(msg);
        }
      }
    });
  });
}

function waitFor(client, pred, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    if (pred({ type: 'cached' }, client)) return resolve();
    const timer = setTimeout(() => {
      reject(new Error(`Timeout waiting for condition. Last room phase: ${client.room?.currentGame}/${client.room?.gameState?.phase}`));
    }, timeoutMs);
    client.waiters.push({
      pred: (msg, st) => pred(msg, st),
      resolve: (v) => {
        clearTimeout(timer);
        resolve(v);
      },
    });
  });
}

function send(client, payload) {
  client.ws.send(JSON.stringify(payload));
}

async function runTests() {
  console.log('1. Testing BigInt arbitrary cash utilities...');
  assert.strictEqual(parsePositiveBigInt('10k'), 10000n);
  assert.strictEqual(parsePositiveBigInt('999999999999999999999999'), 999999999999999999999999n);
  assert.strictEqual(formatExactCash(10000n), '$10,000');
  assert.strictEqual(parsePositiveBigInt('0'), null);
  assert.strictEqual(parsePositiveBigInt('-500'), null);

  console.log('2. Starting server on port', PORT);
  const srv = spawn('node', ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolve, reject) => {
    srv.stdout.on('data', (d) => {
      if (d.toString().includes('running')) resolve();
    });
    srv.stderr.on('data', (d) => console.error('SERVER ERR:', d.toString()));
    setTimeout(() => reject(new Error('Server start timeout')), 5000);
  });

  let p1, p2;
  try {
    p1 = await connectClient();
    p2 = await connectClient();

    console.log('3. Creating room with 10,000 starting cash and joining Seat 2...');
    send(p1, { type: 'create_room', playerName: 'Alice', startingCash: '10000' });
    await waitFor(p1, (_, s) => s.joined && s.room?.players[1]);
    const code = p1.joined.roomCode;
    assert.strictEqual(p1.room.players[1].cash, '10000');
    assert.strictEqual(p1.room.canResetCash, false);

    send(p2, { type: 'join_room', roomCode: code, playerName: 'Bob' });
    await waitFor(p2, (_, s) => s.joined && s.room?.players[2]);
    await waitFor(p1, (_, s) => Boolean(s.room?.players[2]));
    assert.strictEqual(p2.room.players[2].cash, '10000');

    console.log('4. Verifying Cash Reset is LOCKED when both > $0...');
    send(p1, { type: 'reset_cash', amount: '50000' });
    await waitFor(p1, (m) => m.type === 'error' && m.message.includes('LOCKED'));

    console.log('5. Testing Roulette + Arthur briefing + Q&A...');
    send(p1, { type: 'select_game', game: 'roulette' });
    await waitFor(p1, (_, s) => s.room?.currentGame === 'roulette');
    await waitFor(p2, (_, s) => s.room?.currentGame === 'roulette');
    assert(p1.room.chatLog.some((m) => m.senderType === 'dealer' && m.text.includes('European Roulette')));

    send(p1, { type: 'chat', text: 'What are all the payouts?', askDealer: true });
    await waitFor(p1, (_, s) => s.room.chatLog.some((m) => m.senderType === 'dealer' && m.text.includes('35 to 1')));

    // Alice bets 1000 on red, Bob bets 10000 (all-in!) on straight:0 so likely goes to 0 (or wins big!)
    send(p1, { type: 'roulette_action', action: 'bet', spot: 'red', amount: '1000' });
    send(p2, { type: 'roulette_action', action: 'bet', spot: 'straight:0', amount: '10000' });
    await waitFor(p1, (_, s) => s.room.players[2].cash === '0');

    send(p1, { type: 'set_ready', ready: true });
    send(p2, { type: 'set_ready', ready: true });
    await waitFor(p1, (_, s) => s.room.gameState?.phase === 'result', 13000);
    await waitFor(p2, (_, s) => s.room.gameState?.phase === 'result', 13000);

    const aliceCashAfterRoulette = p1.room.players[1].cash;
    const bobCashAfterRoulette = p2.room.players[2].cash;
    console.log(`   After Roulette -> Alice: $${aliceCashAfterRoulette}, Bob: $${bobCashAfterRoulette}`);

    console.log('6. Switching to Baccarat and verifying cash persistence...');
    send(p1, { type: 'select_game', game: 'baccarat' });
    await waitFor(p1, (_, s) => s.room.currentGame === 'baccarat');
    await waitFor(p2, (_, s) => s.room.currentGame === 'baccarat');
    assert.strictEqual(p1.room.players[1].cash, aliceCashAfterRoulette);
    assert.strictEqual(p2.room.players[2].cash, bobCashAfterRoulette);
    assert(p1.room.chatLog.some((m) => m.senderType === 'dealer' && m.text.includes('Punto Banco Baccarat')));

    // If Bob hit 0 on Roulette, verify Reset Cash is UNLOCKED and test infinite amount!
    if (bobCashAfterRoulette === '0') {
      assert.strictEqual(p1.room.canResetCash, true);
      console.log('   Bob hit $0 -> Reset Cash UNLOCKED! Resetting both to 1000000000000 (1 Trillion)...');
      send(p1, { type: 'reset_cash', amount: '1000000000000' });
      await waitFor(p1, (_, s) => s.room.players[1].cash === '1000000000000');
      assert.strictEqual(p1.room.players[2].cash, '1000000000000');
      assert.strictEqual(p1.room.canResetCash, false);
    }

    // Play a quick Baccarat hand
    send(p1, { type: 'baccarat_action', action: 'bet', zone: 'banker', amount: '500' });
    send(p2, { type: 'baccarat_action', action: 'bet', zone: 'player', amount: '500' });
    await waitFor(p1, (_, s) => s.room.gameState.bets[2].player === '500');
    send(p1, { type: 'set_ready', ready: true });
    send(p2, { type: 'set_ready', ready: true });
    await waitFor(p1, (_, s) => s.room.gameState?.phase === 'result', 12000);
    console.log('   Baccarat settled:', p1.room.gameState.outcome);

    console.log('7. Switching to Blackjack and playing a full hand...');
    send(p1, { type: 'select_game', game: 'blackjack' });
    await waitFor(p1, (_, s) => s.room.currentGame === 'blackjack');
    await waitFor(p2, (_, s) => s.room.currentGame === 'blackjack');
    assert(p1.room.chatLog.some((m) => m.senderType === 'dealer' && m.text.includes('Blackjack')));

    send(p1, { type: 'blackjack_action', action: 'bet', amount: '500' });
    send(p2, { type: 'blackjack_action', action: 'bet', amount: '500' });
    await waitFor(p1, (_, s) => s.room.gameState.bets[2] === '500');
    send(p1, { type: 'set_ready', ready: true });
    send(p2, { type: 'set_ready', ready: true });

    await waitFor(p1, (_, s) => ['player_turns', 'result'].includes(s.room.gameState?.phase), 10000);

    // Stand through any player turns until result
    let guard = 0;
    while (p1.room.gameState.phase === 'player_turns' && guard < 6) {
      guard++;
      const activeSeat = p1.room.gameState.activeSeat;
      const actor = activeSeat === 1 ? p1 : p2;
      send(actor, { type: 'blackjack_action', action: 'stand' });
      await waitFor(
        p1,
        (_, s) => s.room.gameState.phase !== 'player_turns' || s.room.gameState.activeSeat !== activeSeat,
        4000
      );
    }
    await waitFor(p1, (_, s) => s.room.gameState?.phase === 'result', 12000);
    console.log('   Blackjack settled! Dealer total:', p1.room.gameState.dealerEval?.total);

    console.log('ALL TESTS PASSED!');
  } finally {
    if (p1) p1.ws.close();
    if (p2) p2.ws.close();
    srv.kill();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
