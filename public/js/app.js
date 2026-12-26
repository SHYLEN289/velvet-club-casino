import {
  formatExactCash,
  formatCompactCash,
  formatChipLabel,
  parseClientCash,
  computeDynamicChips,
  getChipSlotIndex,
} from './utils.js';
import { audio } from './audio.js';
import { Casino3DEngine } from './scene3d/engine.js';
import { VoiceChatManager } from './voice.js';

class VelvetCasinoApp {
  constructor() {
    this.ws = null;
    this.roomState = null;
    this.selectedChip = 100n;
    this.askDealerMode = true;
    this.lastChatCount = 0;
    this.lastResultKey = null;

    this.voice = new VoiceChatManager({
      sendSignal: (sig) => this.send(sig),
      onStatusChange: (st) => this.renderVoiceStatus(st),
      onToast: (m, err) => this.showToast(m, err),
    });

    this.initEntrance();
    this.initShellEvents();
    this.connectWebSocket();
    this.startVoiceMeterLoop();

    try {
      this.engine3D = new Casino3DEngine(document.getElementById('casino-3d-container'), {
        onTableInteract: (data) => this.handle3DInteraction(data),
        onLookChange: (yaw, pitch) => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN && this.roomState) {
            this.ws.send(JSON.stringify({ type: 'look_update', yaw, pitch }));
          }
        },
      });
      this.engine3D.voiceLevelProvider = () => this.voice.getLevels();
    } catch (err) {
      console.error('3D Engine init error:', err);
      this.engine3D = null;
      this.showToast('3D graphics failed to initialize: ' + err.message, true);
    }
  }

  handle3DInteraction(data) {
    if (!this.roomState || !data) return;

    if (data.actionType === 'select_game') {
      audio.chip();
      this.send({ type: 'select_game', game: data.game });
      return;
    }

    if (data.actionType === 'roulette_bet') {
      if (!this.selectedChip || this.selectedChip <= 0n) return;
      audio.chip();
      this.send({
        type: 'roulette_action',
        action: 'bet',
        spot: data.spot,
        amount: this.selectedChip.toString(),
      });
      return;
    }

    if (data.actionType === 'baccarat_bet') {
      if (!this.selectedChip || this.selectedChip <= 0n) return;
      audio.chip();
      this.send({
        type: 'baccarat_action',
        action: 'bet',
        zone: data.zone,
        amount: this.selectedChip.toString(),
      });
      return;
    }

    if (data.actionType === 'blackjack_bet') {
      if (!this.selectedChip || this.selectedChip <= 0n) return;
      audio.chip();
      this.send({
        type: 'blackjack_action',
        action: 'bet',
        amount: this.selectedChip.toString(),
      });
    }
  }

  connectWebSocket() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}`;
    this.ws = new WebSocket(url);

    this.ws.addEventListener('open', () => {
      const savedRoom = sessionStorage.getItem('velvet_room');
      const savedToken = sessionStorage.getItem('velvet_token');
      const savedName = sessionStorage.getItem('velvet_name');
      const urlRoom = new URLSearchParams(window.location.search).get('room');
      if (savedRoom && savedToken && (!urlRoom || urlRoom.toUpperCase() === savedRoom)) {
        this.send({
          type: 'join_room',
          roomCode: savedRoom,
          token: savedToken,
          playerName: savedName || '',
        });
      }
    });

    this.ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }

      if (msg.type === 'peer_look') {
        this.engine3D?.cast.setBroLook(msg.yaw, msg.pitch);
        return;
      }

      if (['rtc_ready', 'rtc_offer', 'rtc_answer', 'rtc_ice', 'rtc_mute'].includes(msg.type)) {
        this.voice.handleSignal(msg);
        return;
      }

      if (msg.type === 'error') {
        this.showToast(msg.message, true);
        const entErr = document.getElementById('entrance-error');
        if (!document.getElementById('entrance-screen').classList.contains('hidden')) {
          entErr.textContent = msg.message;
          entErr.classList.remove('hidden');
        }
        return;
      }

      if (msg.type === 'joined') {
        sessionStorage.setItem('velvet_room', msg.roomCode);
        sessionStorage.setItem('velvet_token', msg.token);
        const newUrl = `${window.location.pathname}?room=${msg.roomCode}`;
        window.history.replaceState({}, '', newUrl);
        document.getElementById('entrance-screen').classList.add('hidden');
        document.getElementById('casino-app').classList.remove('hidden');
        return;
      }

      if (msg.type === 'room_state') {
        this.roomState = msg.state;
        const otherSeat = this.roomState.yourSeat === 1 ? 2 : 1;
        const hasOther = Boolean(this.roomState.players[otherSeat]?.connected);
        this.voice.onPresence(this.roomState.yourSeat, hasOther);
        this.renderRoom();
        this.engine3D?.syncRoomState(this.roomState);
      }
    });

    this.ws.addEventListener('close', () => {
      setTimeout(() => this.connectWebSocket(), 2000);
    });
  }

  send(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    } else {
      this.showToast('Reconnecting to casino server...', true);
    }
  }

  initEntrance() {
    const tabCreate = document.getElementById('tab-create');
    const tabJoin = document.getElementById('tab-join');
    const panelCreate = document.getElementById('panel-create');
    const panelJoin = document.getElementById('panel-join');

    const switchTab = (mode) => {
      tabCreate.classList.toggle('active', mode === 'create');
      tabJoin.classList.toggle('active', mode === 'join');
      panelCreate.classList.toggle('hidden', mode !== 'create');
      panelJoin.classList.toggle('hidden', mode !== 'join');
      document.getElementById('entrance-error').classList.add('hidden');
    };

    tabCreate.addEventListener('click', () => switchTab('create'));
    tabJoin.addEventListener('click', () => switchTab('join'));

    document.querySelectorAll('#start-cash-presets .preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#start-cash-presets .preset-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('start-cash-input').value = btn.dataset.val;
      });
    });

    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom) {
      document.getElementById('room-code-input').value = urlRoom.toUpperCase();
      switchTab('join');
    }

    document.getElementById('btn-create-room').addEventListener('click', () => {
      const name = document.getElementById('player-name-input').value.trim() || 'Player 1';
      const cash = document.getElementById('start-cash-input').value.trim();
      sessionStorage.setItem('velvet_name', name);
      this.voice.unlockRemoteAudio();
      this.send({ type: 'create_room', playerName: name, startingCash: cash });
    });

    document.getElementById('btn-join-room').addEventListener('click', () => {
      const name = document.getElementById('player-name-input').value.trim() || 'Player 2';
      const code = document.getElementById('room-code-input').value.trim().toUpperCase();
      if (!code) {
        this.showToast('Please enter a table code.', true);
        return;
      }
      sessionStorage.setItem('velvet_name', name);
      this.voice.unlockRemoteAudio();
      this.send({ type: 'join_room', roomCode: code, playerName: name });
    });
  }

  initShellEvents() {
    // Select game buttons
    document.querySelectorAll('.select-game-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.chip();
        this.send({ type: 'select_game', game: btn.dataset.game });
      });
    });

    document.getElementById('btn-back-lobby').addEventListener('click', () => {
      this.send({ type: 'select_game', game: 'lobby' });
    });

    // Camera presets
    document.querySelectorAll('.cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.engine3D?.setCameraPreset(btn.dataset.cam));
    });

    // Dealer chat toggle (start collapsed on small phone screens so 3D table is unobstructed)
    const dock = document.getElementById('dealer-dock');
    if (window.innerWidth <= 640) dock.classList.add('hidden');
    document.getElementById('btn-toggle-chat').addEventListener('click', () => dock.classList.toggle('hidden'));
    document.getElementById('btn-minimize-chat').addEventListener('click', () => dock.classList.add('hidden'));

    // Sound mute & Private Self Voice Control
    document.getElementById('btn-voice-mic').addEventListener('click', () => this.voice.toggleMyMic());
    document.getElementById('btn-voice-spk').addEventListener('click', () => this.voice.toggleSpeaker());
    document.getElementById('btn-sound-toggle').addEventListener('click', (e) => {
      audio.muted = !audio.muted;
      e.target.textContent = audio.muted ? '🔇' : '🔊';
    });

    // Reset Cash modal
    const resetModal = document.getElementById('reset-modal');
    document.getElementById('btn-reset-cash').addEventListener('click', () => {
      if (!this.roomState?.canResetCash) {
        this.showToast('Locked! At least one player must reach $0 before resetting cash.', true);
        return;
      }
      resetModal.classList.remove('hidden');
    });

    ['btn-close-reset', 'btn-cancel-reset'].forEach((id) => {
      document.getElementById(id).addEventListener('click', () => resetModal.classList.add('hidden'));
    });

    document.querySelectorAll('#reset-presets .preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#reset-presets .preset-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('reset-amount-input').value = btn.dataset.val;
      });
    });

    document.getElementById('btn-confirm-reset').addEventListener('click', () => {
      const amount = document.getElementById('reset-amount-input').value.trim();
      const parsed = parseClientCash(amount);
      if (!parsed) {
        this.showToast('Enter a valid positive cash amount.', true);
        return;
      }
      this.send({ type: 'reset_cash', amount });
      resetModal.classList.add('hidden');
    });

    // Invite modal
    const inviteModal = document.getElementById('invite-modal');
    document.getElementById('btn-invite').addEventListener('click', () => {
      document.getElementById('invite-url-input').value = window.location.href;
      const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
      document.getElementById('invite-localhost-tip').classList.toggle('hidden', !isLocal);
      inviteModal.classList.remove('hidden');
    });
    document.getElementById('btn-close-invite').addEventListener('click', () => inviteModal.classList.add('hidden'));
    document.getElementById('btn-copy-invite').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(document.getElementById('invite-url-input').value);
        this.showToast('Invite link copied!');
      } catch {
        this.showToast('Copy the link from the box above.');
      }
    });

    // Custom chip & All-In
    document.getElementById('btn-set-custom-chip').addEventListener('click', () => {
      const val = parseClientCash(document.getElementById('custom-chip-input').value);
      if (!val) {
        this.showToast('Enter a valid chip amount (e.g. 500 or 25k).', true);
        return;
      }
      this.selectedChip = val;
      this.renderChipRack();
      this.showToast(`Selected chip: ${formatExactCash(val)}`);
    });

    document.getElementById('btn-all-in-chip').addEventListener('click', () => {
      const me = this.roomState?.players?.[this.roomState.yourSeat];
      if (!me) return;
      const cash = BigInt(me.cash);
      if (cash <= 0n) {
        this.showToast('You have $0 cash right now.', true);
        return;
      }
      this.selectedChip = cash;
      document.getElementById('custom-chip-input').value = cash.toString();
      this.renderChipRack();
      this.showToast(`All-In chip armed: ${formatExactCash(cash)}`);
    });

    // Roulette HUD actions
    document.getElementById('rl-undo').addEventListener('click', () => this.send({ type: 'roulette_action', action: 'undo' }));
    document.getElementById('rl-clear').addEventListener('click', () => this.send({ type: 'roulette_action', action: 'clear' }));
    document.getElementById('rl-rebet').addEventListener('click', () => this.send({ type: 'roulette_action', action: 'rebet' }));
    document.getElementById('rl-double').addEventListener('click', () => this.send({ type: 'roulette_action', action: 'double' }));
    document.getElementById('rl-ready').addEventListener('click', () => {
      const isReady = document.getElementById('rl-ready').dataset.ready === 'true';
      this.send({ type: 'set_ready', ready: !isReady });
    });
    document.getElementById('rl-next').addEventListener('click', () => this.send({ type: 'next_round' }));

    // Baccarat HUD actions
    document.querySelectorAll('.bac-quick-bet').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.selectedChip || this.selectedChip <= 0n) return;
        audio.chip();
        this.send({
          type: 'baccarat_action',
          action: 'bet',
          zone: btn.dataset.zone,
          amount: this.selectedChip.toString(),
        });
      });
    });
    document.getElementById('bac-clear').addEventListener('click', () => this.send({ type: 'baccarat_action', action: 'clear' }));
    document.getElementById('bac-rebet').addEventListener('click', () => this.send({ type: 'baccarat_action', action: 'rebet' }));
    document.getElementById('bac-ready').addEventListener('click', () => {
      const isReady = document.getElementById('bac-ready').dataset.ready === 'true';
      this.send({ type: 'set_ready', ready: !isReady });
    });
    document.getElementById('bac-next').addEventListener('click', () => this.send({ type: 'next_round' }));

    // Blackjack HUD actions
    document.getElementById('bj-add-bet').addEventListener('click', () => {
      if (!this.selectedChip || this.selectedChip <= 0n) return;
      audio.chip();
      this.send({ type: 'blackjack_action', action: 'bet', amount: this.selectedChip.toString() });
    });
    document.getElementById('bj-clear').addEventListener('click', () => this.send({ type: 'blackjack_action', action: 'clear' }));
    document.getElementById('bj-rebet').addEventListener('click', () => this.send({ type: 'blackjack_action', action: 'rebet' }));
    document.getElementById('bj-ready').addEventListener('click', () => {
      const isReady = document.getElementById('bj-ready').dataset.ready === 'true';
      this.send({ type: 'set_ready', ready: !isReady });
    });
    document.getElementById('bj-hit').addEventListener('click', () => this.send({ type: 'blackjack_action', action: 'hit' }));
    document.getElementById('bj-stand').addEventListener('click', () => this.send({ type: 'blackjack_action', action: 'stand' }));
    document.getElementById('bj-double').addEventListener('click', () => this.send({ type: 'blackjack_action', action: 'double' }));
    document.getElementById('bj-split').addEventListener('click', () => this.send({ type: 'blackjack_action', action: 'split' }));
    document.getElementById('bj-next').addEventListener('click', () => this.send({ type: 'next_round' }));

    // Chat & Ask Arthur
    const askBtn = document.getElementById('btn-ask-mode');
    askBtn.addEventListener('click', () => {
      this.askDealerMode = !this.askDealerMode;
      askBtn.classList.toggle('active', this.askDealerMode);
      askBtn.textContent = this.askDealerMode ? 'Ask Arthur' : 'Friend Chat';
    });

    document.getElementById('chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('chat-input');
      const text = input.value.trim();
      if (!text) return;
      this.send({ type: 'chat', text, askDealer: this.askDealerMode });
      input.value = '';
    });
  }

  renderChipRack() {
    if (!this.roomState) return;
    const me = this.roomState.players[this.roomState.yourSeat];
    const cashStr = me ? me.cash : '1000';
    const denoms = computeDynamicChips(cashStr);
    const meCash = BigInt(cashStr);
    if (meCash > 0n && this.selectedChip > meCash) {
      this.selectedChip = denoms[0];
    }

    const rack = document.getElementById('chip-rack');
    rack.innerHTML = '';
    denoms.forEach((val) => {
      const slot = getChipSlotIndex(val);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `casino-chip chip-c${slot} ${this.selectedChip === val ? 'selected' : ''}`;
      btn.textContent = formatChipLabel(val);
      btn.title = formatExactCash(val);
      btn.addEventListener('click', () => {
        audio.chip();
        this.selectedChip = val;
        this.renderChipRack();
      });
      rack.appendChild(btn);
    });
  }

  renderRoom() {
    const rs = this.roomState;
    if (!rs) return;

    document.getElementById('header-room-code').textContent = rs.roomCode;

    for (const seat of [1, 2]) {
      const p = rs.players[seat];
      const pill = document.getElementById(`seat-${seat}-pill`);
      const nameEl = document.getElementById(`seat-${seat}-name`);
      const youEl = document.getElementById(`seat-${seat}-you`);
      const statusEl = document.getElementById(`seat-${seat}-status`);
      const cashEl = document.getElementById(`seat-${seat}-cash`);

      if (p) {
        nameEl.textContent = p.name;
        youEl.classList.toggle('hidden', seat !== rs.yourSeat);
        statusEl.className = `status-dot ${p.connected ? 'online' : 'offline'}`;
        const isZero = BigInt(p.cash) === 0n;
        pill.classList.toggle('busted', isZero);
        cashEl.textContent = isZero ? '$0 (BUSTED)' : formatCompactCash(p.cash);
        cashEl.title = formatExactCash(p.cash);
      } else {
        nameEl.textContent = 'Waiting...';
        youEl.classList.add('hidden');
        statusEl.className = 'status-dot offline';
        pill.classList.remove('busted');
        cashEl.textContent = '—';
      }
    }

    const resetBtn = document.getElementById('btn-reset-cash');
    const lockIcon = document.getElementById('reset-lock-icon');
    resetBtn.classList.toggle('locked', !rs.canResetCash);
    resetBtn.classList.toggle('unlocked', rs.canResetCash);
    lockIcon.textContent = rs.canResetCash ? '🔓' : '🔒';

    const backBtn = document.getElementById('btn-back-lobby');
    const chipBar = document.getElementById('chip-rack-bar');
    backBtn.classList.toggle('hidden', rs.currentGame === 'lobby');
    backBtn.disabled = rs.isMidAction;
    chipBar.classList.toggle('hidden', rs.currentGame === 'lobby');

    document.getElementById('hud-lobby-controls').classList.toggle('hidden', rs.currentGame !== 'lobby');
    document.getElementById('hud-roulette-controls').classList.toggle('hidden', rs.currentGame !== 'roulette');
    document.getElementById('hud-baccarat-controls').classList.toggle('hidden', rs.currentGame !== 'baccarat');
    document.getElementById('hud-blackjack-controls').classList.toggle('hidden', rs.currentGame !== 'blackjack');

    if (rs.currentGame !== 'lobby') this.renderChipRack();

    this.renderVoiceStatus({
      micEnabled: this.voice.micEnabled,
      micMuted: this.voice.micMuted,
      speakerMuted: this.voice.speakerMuted,
      peerConnected: this.voice.peerConnected,
    });
    this.renderGameHud(rs);
    this.renderChat(rs);
    this.playResultReactions(rs);
  }

  renderGameHud(rs) {
    const liveHud = document.getElementById('live-table-hud');
    const gs = rs.gameState;

    if (rs.currentGame === 'lobby' || !gs) {
      liveHud.classList.add('hidden');
      return;
    }

    liveHud.classList.remove('hidden');

    if (rs.currentGame === 'roulette') {
      const histEl = document.getElementById('rl-history-mini');
      histEl.innerHTML = '';
      gs.history.slice(0, 10).forEach((h) => {
        const b = document.createElement('span');
        b.className = `hist-ball ${h.color}`;
        b.textContent = h.number;
        histEl.appendChild(b);
      });

      const isReady = Boolean(gs.ready[rs.yourSeat]);
      const readyBtn = document.getElementById('rl-ready');
      const nextBtn = document.getElementById('rl-next');
      const editBtns = ['rl-undo', 'rl-clear', 'rl-rebet', 'rl-double'].map((id) => document.getElementById(id));

      if (gs.phase === 'betting') {
        liveHud.textContent = 'ROULETTE • Place chips directly on the 3D table felt';
        readyBtn.classList.remove('hidden');
        nextBtn.classList.add('hidden');
        readyBtn.dataset.ready = String(isReady);
        readyBtn.textContent = isReady ? '✓ Ready (Edit)' : 'Ready to Spin';
        editBtns.forEach((b) => (b.disabled = isReady));
      } else if (gs.phase === 'spinning') {
        liveHud.textContent = 'No more bets! Spinning the 3D wheel...';
        readyBtn.classList.add('hidden');
        nextBtn.classList.add('hidden');
        editBtns.forEach((b) => (b.disabled = true));
      } else {
        liveHud.textContent = `RESULT: ${gs.winningNumber} ${gs.winningColor.toUpperCase()}`;
        readyBtn.classList.add('hidden');
        nextBtn.classList.remove('hidden');
        editBtns.forEach((b) => (b.disabled = true));
      }
      document.getElementById('rl-ready-status').textContent = this.formatReadyStatus(rs, gs);
    }

    if (rs.currentGame === 'baccarat') {
      const suitMap = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };
      const fmtCards = (cards) =>
        cards.map((c) => (c.hidden ? '🂠' : `${c.rank}${suitMap[c.suit] || ''}`)).join(' ');
      const pCardsTxt = gs.playerCards?.length ? `[${fmtCards(gs.playerCards)}]` : '';
      const bCardsTxt = gs.bankerCards?.length ? `[${fmtCards(gs.bankerCards)}]` : '';
      const pScore = gs.playerScore !== null ? gs.playerScore : '—';
      const bScore = gs.bankerScore !== null ? gs.bankerScore : '—';
      liveHud.textContent =
        gs.phase === 'result' && gs.outcome
          ? `${gs.outcome.toUpperCase()} WINS!  Player ${pCardsTxt} (${pScore})  vs  Banker ${bCardsTxt} (${bScore})`
          : `BACCARAT • Player ${pCardsTxt} (${pScore})  |  Banker ${bCardsTxt} (${bScore})`;

      const isReady = Boolean(gs.ready[rs.yourSeat]);
      const readyBtn = document.getElementById('bac-ready');
      const nextBtn = document.getElementById('bac-next');
      const clearBtn = document.getElementById('bac-clear');
      const rebetBtn = document.getElementById('bac-rebet');

      if (gs.phase === 'betting') {
        readyBtn.classList.remove('hidden');
        nextBtn.classList.add('hidden');
        readyBtn.dataset.ready = String(isReady);
        readyBtn.textContent = isReady ? '✓ Ready (Edit)' : 'Ready to Deal';
        clearBtn.disabled = isReady;
        rebetBtn.disabled = isReady;
      } else if (gs.phase === 'dealing') {
        readyBtn.classList.add('hidden');
        nextBtn.classList.add('hidden');
        clearBtn.disabled = true;
        rebetBtn.disabled = true;
      } else {
        readyBtn.classList.add('hidden');
        nextBtn.classList.remove('hidden');
        clearBtn.disabled = true;
        rebetBtn.disabled = true;
      }
      document.getElementById('bac-ready-status').textContent = this.formatReadyStatus(rs, gs);
    }

    if (rs.currentGame === 'blackjack') {
      const suitMap = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' };
      const fmtCards = (cards) =>
        cards.map((c) => (c.hidden ? '🂠' : `${c.rank}${suitMap[c.suit] || ''}`)).join(' ');

      const dCards = gs.dealerCards?.length ? `[${fmtCards(gs.dealerCards)}] ` : '';
      const dText = gs.dealerEval
        ? gs.dealerHoleHidden
          ? `${dCards}(${gs.dealerEval.total}+?)`
          : gs.dealerEval.isBust
            ? `${dCards}(BUST ${gs.dealerEval.total})`
            : `${dCards}(${gs.dealerEval.total})`
        : '—';

      const myHands = gs.hands?.[rs.yourSeat] || [];
      const myScore = myHands.length
        ? myHands
            .map((h) => `[${fmtCards(h.cards)}] (${h.result ? `${h.result.toUpperCase()} ${h.eval.total}` : h.eval.total})`)
            .join(' / ')
        : formatCompactCash(gs.bets?.[rs.yourSeat] || '0');

      const otherSeat = rs.yourSeat === 1 ? 2 : 1;
      const broHands = gs.hands?.[otherSeat] || [];
      const broName = rs.players[otherSeat]?.name || 'Friend';
      const broScore = broHands.length
        ? broHands.map((h) => `[${fmtCards(h.cards)}] (${h.eval.total})`).join('/')
        : '—';

      liveHud.textContent = `Dealer: ${dText}  |  You: ${myScore}  |  ${broName}: ${broScore}`;

      const betCtrl = document.getElementById('bj-bet-controls');
      const playCtrl = document.getElementById('bj-play-controls');
      const resCtrl = document.getElementById('bj-result-controls');
      betCtrl.classList.add('hidden');
      playCtrl.classList.add('hidden');
      resCtrl.classList.add('hidden');

      if (gs.phase === 'betting') {
        betCtrl.classList.remove('hidden');
        const isReady = Boolean(gs.ready[rs.yourSeat]);
        const readyBtn = document.getElementById('bj-ready');
        readyBtn.dataset.ready = String(isReady);
        readyBtn.textContent = isReady ? '✓ Ready (Edit)' : 'Ready to Deal';
        document.getElementById('bj-add-bet').disabled = isReady;
        document.getElementById('bj-clear').disabled = isReady;
        document.getElementById('bj-rebet').disabled = isReady;
      } else if (gs.phase === 'player_turns' || gs.phase === 'dealer_turn') {
        playCtrl.classList.remove('hidden');
        const isMyTurn = gs.phase === 'player_turns' && gs.activeSeat === rs.yourSeat;
        const activePlayer = rs.players[gs.activeSeat];
        document.getElementById('bj-turn-indicator').textContent =
          gs.phase === 'dealer_turn'
            ? 'Arthur is playing Dealer hand...'
            : isMyTurn
              ? 'YOUR TURN — Hit, Stand, Double, or Split'
              : `Waiting for ${activePlayer ? activePlayer.name : 'friend'}...`;

        const activeHand = isMyTurn ? gs.hands[rs.yourSeat]?.[gs.activeHandIndex] : null;
        document.getElementById('bj-hit').disabled = !isMyTurn;
        document.getElementById('bj-stand').disabled = !isMyTurn;
        document.getElementById('bj-double').disabled = !(isMyTurn && activeHand?.canDouble);
        document.getElementById('bj-split').disabled = !(isMyTurn && activeHand?.canSplit);
      } else if (gs.phase === 'result') {
        resCtrl.classList.remove('hidden');
        const myRes = gs.roundResults?.[rs.yourSeat];
        let text = 'Hand settled!';
        if (myRes && BigInt(myRes.wagered) > 0n) {
          const net = BigInt(myRes.net);
          text = net > 0n ? `You won ${formatCompactCash(net)} net!` : net === 0n ? 'Push.' : `Lost ${formatCompactCash(-net)}.`;
        }
        document.getElementById('bj-result-summary').textContent = text;
      }
      document.getElementById('bj-ready-status').textContent = this.formatReadyStatus(rs, gs);
    }
  }

  formatReadyStatus(rs, gs) {
    const parts = [];
    for (const seat of [1, 2]) {
      const p = rs.players[seat];
      if (!p) continue;
      if (gs.phase === 'betting') {
        parts.push(`${gs.ready[seat] ? '✅' : '⏳'} ${p.name}`);
      } else if (gs.phase === 'result' && gs.roundResults?.[seat]) {
        const w = BigInt(gs.roundResults[seat].wagered);
        const net = BigInt(gs.roundResults[seat].net);
        if (w > 0n) parts.push(`${p.name}: ${net >= 0n ? '+' : ''}${formatCompactCash(net)}`);
      }
    }
    return parts.join('   •   ');
  }

  playResultReactions(rs) {
    const gs = rs.gameState;
    if (!gs || gs.phase !== 'result' || !gs.roundResults) {
      this.lastResultKey = null;
      return;
    }
    const key = `${rs.currentGame}:${JSON.stringify(gs.roundResults)}`;
    if (key === this.lastResultKey) return;
    this.lastResultKey = key;

    const myRes = gs.roundResults[rs.yourSeat];
    if (myRes && BigInt(myRes.wagered) > 0n) {
      const net = BigInt(myRes.net);
      if (net > 0n) audio.win();
      else if (net < 0n) audio.lose();
    }

    const otherSeat = rs.yourSeat === 1 ? 2 : 1;
    const broRes = gs.roundResults[otherSeat];
    if (broRes && BigInt(broRes.wagered) > 0n) {
      const net = BigInt(broRes.net);
      this.engine3D?.cast.triggerBroReaction(net > 0n ? 'win' : 'lose');
    }
  }

  renderChat(rs) {
    const feed = document.getElementById('chat-feed');
    if (rs.chatLog.length !== this.lastChatCount) {
      feed.innerHTML = '';
      for (const m of rs.chatLog) {
        const div = document.createElement('div');
        div.className = `chat-msg ${m.senderType} ${m.seat ? 'seat-' + m.seat : ''}`;
        const sender = document.createElement('div');
        sender.className = 'chat-sender';
        sender.textContent = m.senderName;
        const body = document.createElement('div');
        body.textContent = m.text;
        div.append(sender, body);
        feed.appendChild(div);
      }
      feed.scrollTop = feed.scrollHeight;
      this.lastChatCount = rs.chatLog.length;

      // Update floating Arthur subtitle with latest dealer line
      const latestDealer = [...rs.chatLog].reverse().find((m) => m.senderType === 'dealer');
      const subEl = document.getElementById('arthur-subtitle');
      if (latestDealer) {
        const firstLine = latestDealer.text.split('\n')[0];
        subEl.textContent = `Arthur: "${firstLine}"`;
        subEl.classList.remove('hidden');
        this.engine3D?.cast.triggerArthurGesture();
      }
    }

    const qqWrap = document.getElementById('quick-questions');
    qqWrap.innerHTML = '';
    for (const qText of rs.quickQuestions || []) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qq-btn';
      btn.textContent = qText;
      btn.addEventListener('click', () => this.send({ type: 'chat', text: qText, askDealer: true }));
      qqWrap.appendChild(btn);
    }
  }

  renderVoiceStatus(st) {
    const micBtn = document.getElementById('btn-voice-mic');
    const spkBtn = document.getElementById('btn-voice-spk');
    if (!micBtn || !spkBtn) return;

    const myName = this.roomState?.players?.[this.roomState.yourSeat]?.name || 'My';
    micBtn.classList.remove('btn-voice-live', 'btn-voice-muted', 'btn-voice-off');
    if (!st.micEnabled) {
      micBtn.classList.add('btn-voice-off');
      micBtn.textContent = `🎙️ ${myName}: Start Talking`;
    } else if (st.micMuted) {
      micBtn.classList.add('btn-voice-muted');
      micBtn.textContent = `🔇 ${myName}: Muted (Tap to Talk)`;
    } else {
      micBtn.classList.add('btn-voice-live');
      micBtn.textContent = `🎙️ ${myName}: Talking (Tap to Mute)`;
    }

    spkBtn.textContent = st.speakerMuted ? '🔇🎧' : '🎧';
    spkBtn.title = st.speakerMuted ? 'Unmute Friend Audio' : 'Mute Friend Audio';
  }

  startVoiceMeterLoop() {
    const tick = () => {
      if (this.roomState) {
        const { local, remote } = this.voice.getLevels();
        const mySeat = this.roomState.yourSeat;
        const otherSeat = mySeat === 1 ? 2 : 1;
        const myPill = document.getElementById(`seat-${mySeat}-pill`);
        const broPill = document.getElementById(`seat-${otherSeat}-pill`);
        if (myPill) myPill.classList.toggle('speaking', local > 0.06);
        if (broPill) broPill.classList.toggle('speaking', remote > 0.06);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  showToast(message, isError = false) {
    const container = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = `toast ${isError ? 'error' : ''}`;
    t.textContent = message;
    container.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new VelvetCasinoApp();
});
