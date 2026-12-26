const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export class VoiceChatManager {
  constructor({ sendSignal, onStatusChange, onToast }) {
    this.sendSignal = sendSignal;
    this.onStatusChange = onStatusChange;
    this.onToast = onToast;

    this.pc = null;
    this.audioTransceiver = null;
    this.localStream = null;
    this.remoteStream = null;

    this.remoteAudio = new Audio();
    this.remoteAudio.autoplay = true;
    this.remoteAudio.playsInline = true;

    this.micEnabled = false;
    this.micMuted = true; // Starts muted until player clicks their private Talk button
    this.speakerMuted = false;
    this.peerConnected = false;

    this.audioCtx = null;
    this.localAnalyser = null;
    this.remoteAnalyser = null;
    this.localBuf = null;
    this.remoteBuf = null;

    this.mySeat = null;
    this.hasPeer = false;
    this.makingOffer = false;
    this.ignoreOffer = false;
    this.pendingIce = [];
  }

  ensureAudioCtx() {
    if (!this.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.audioCtx = new AC();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  unlockRemoteAudio() {
    this.ensureAudioCtx();
    if (this.remoteStream && !this.speakerMuted) {
      this.remoteAudio.muted = false;
      this.remoteAudio.play().catch(() => {});
    }
  }

  setupLocalAnalyser() {
    const ctx = this.ensureAudioCtx();
    if (!ctx || !this.localStream) return;
    try {
      const src = ctx.createMediaStreamSource(this.localStream);
      this.localAnalyser = ctx.createAnalyser();
      this.localAnalyser.fftSize = 256;
      src.connect(this.localAnalyser);
      this.localBuf = new Uint8Array(this.localAnalyser.frequencyBinCount);
    } catch {}
  }

  setupRemoteAnalyser(stream) {
    const ctx = this.ensureAudioCtx();
    if (!ctx || !stream) return;
    try {
      const src = ctx.createMediaStreamSource(stream);
      this.remoteAnalyser = ctx.createAnalyser();
      this.remoteAnalyser.fftSize = 256;
      src.connect(this.remoteAnalyser);
      this.remoteBuf = new Uint8Array(this.remoteAnalyser.frequencyBinCount);
    } catch {}
  }

  createPeerConnection() {
    if (this.pc) {
      try {
        this.pc.close();
      } catch {}
    }

    this.pc = new RTCPeerConnection(RTC_CONFIG);
    this.pendingIce = [];
    this.makingOffer = false;
    this.ignoreOffer = false;

    // Always pre-allocate a sendrecv transceiver so clicking Talk sends audio immediately via replaceTrack!
    this.audioTransceiver = this.pc.addTransceiver('audio', { direction: 'sendrecv' });
    if (this.localStream) {
      const track = this.localStream.getAudioTracks()[0];
      if (track) {
        track.enabled = !this.micMuted;
        this.audioTransceiver.sender.replaceTrack(track).catch(() => {});
      }
    }

    this.pc.onnegotiationneeded = async () => {
      if (!this.hasPeer || this.mySeat !== 1) return;
      await this.sendOffer();
    };

    this.pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal({ type: 'rtc_ice', candidate: e.candidate });
      }
    };

    this.pc.ontrack = (e) => {
      const [stream] = e.streams;
      this.remoteStream = stream || new MediaStream([e.track]);
      this.remoteAudio.srcObject = this.remoteStream;
      this.remoteAudio.muted = this.speakerMuted;
      this.remoteAudio.play().catch(() => {});
      this.setupRemoteAnalyser(this.remoteStream);
      this.peerConnected = true;
      this.emitStatus();
    };

    this.pc.onconnectionstatechange = () => {
      const st = this.pc?.connectionState;
      this.peerConnected = st === 'connected';
      if (st === 'failed' && this.mySeat === 1 && this.hasPeer) {
        this.sendOffer(true);
      }
      this.emitStatus();
    };
  }

  async sendOffer(iceRestart = false) {
    if (!this.pc || this.makingOffer) return;
    try {
      this.makingOffer = true;
      const offer = await this.pc.createOffer({ iceRestart });
      if (this.pc.signalingState !== 'stable') return;
      await this.pc.setLocalDescription(offer);
      this.sendSignal({ type: 'rtc_offer', sdp: this.pc.localDescription });
    } catch (err) {
      console.warn('Voice offer error:', err);
    } finally {
      this.makingOffer = false;
    }
  }

  onPresence(mySeat, hasOtherPlayer) {
    this.mySeat = mySeat;
    const prevPeer = this.hasPeer;
    this.hasPeer = Boolean(hasOtherPlayer);

    if (this.hasPeer && !this.pc) {
      this.createPeerConnection();
      if (this.mySeat === 1) {
        this.sendOffer();
      } else {
        this.sendSignal({ type: 'rtc_ready' });
      }
    } else if (!this.hasPeer && prevPeer && this.pc) {
      try {
        this.pc.close();
      } catch {}
      this.pc = null;
      this.audioTransceiver = null;
      this.peerConnected = false;
      this.emitStatus();
    }
  }

  async handleSignal(msg) {
    if (msg.type === 'rtc_ready') {
      if (!this.pc && this.hasPeer) this.createPeerConnection();
      if (this.mySeat === 1 && this.pc) {
        await this.sendOffer();
      }
      return;
    }

    if (msg.type === 'rtc_offer') {
      if (!this.pc) this.createPeerConnection();
      const polite = this.mySeat === 2;
      const offerCollision = this.makingOffer || this.pc.signalingState !== 'stable';
      this.ignoreOffer = !polite && offerCollision;
      if (this.ignoreOffer) return;

      try {
        await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const c of this.pendingIce) {
          await this.pc.addIceCandidate(new RTCIceCandidate(c));
        }
        this.pendingIce = [];
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        this.sendSignal({ type: 'rtc_answer', sdp: this.pc.localDescription });
      } catch (err) {
        console.warn('Voice offer error:', err);
      }
      return;
    }

    if (msg.type === 'rtc_answer') {
      if (!this.pc || this.pc.signalingState === 'stable') return;
      try {
        await this.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        for (const c of this.pendingIce) {
          await this.pc.addIceCandidate(new RTCIceCandidate(c));
        }
        this.pendingIce = [];
      } catch (err) {
        console.warn('Voice answer error:', err);
      }
      return;
    }

    if (msg.type === 'rtc_ice' && msg.candidate) {
      if (this.pc && this.pc.remoteDescription) {
        try {
          await this.pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } catch {}
      } else {
        this.pendingIce.push(msg.candidate);
      }
    }
  }

  async toggleMyMic() {
    this.unlockRemoteAudio();

    if (!this.localStream) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.onToast?.('Live voice requires HTTPS (like the Cloudflare link) or localhost.', true);
        return;
      }
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        this.micEnabled = true;
        this.micMuted = false;
        this.setupLocalAnalyser();

        const track = this.localStream.getAudioTracks()[0];
        if (track && this.audioTransceiver) {
          track.enabled = true;
          await this.audioTransceiver.sender.replaceTrack(track);
        }
        if (this.hasPeer && !this.peerConnected) {
          if (this.mySeat === 1) await this.sendOffer();
          else this.sendSignal({ type: 'rtc_ready' });
        }
        this.emitStatus();
      } catch {
        this.onToast?.('Microphone permission denied — allow mic in browser settings.', true);
      }
      return;
    }

    this.micMuted = !this.micMuted;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = !this.micMuted;
    }
    this.emitStatus();
  }

  toggleSpeaker() {
    this.speakerMuted = !this.speakerMuted;
    this.remoteAudio.muted = this.speakerMuted;
    if (!this.speakerMuted) this.unlockRemoteAudio();
    this.emitStatus();
  }

  getLevels() {
    const readLevel = (analyser, buf) => {
      if (!analyser || !buf) return 0;
      analyser.getByteFrequencyData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i];
      return Math.min(1, sum / (buf.length * 42));
    };
    const local = this.localStream && !this.micMuted ? readLevel(this.localAnalyser, this.localBuf) : 0;
    const remote = !this.speakerMuted ? readLevel(this.remoteAnalyser, this.remoteBuf) : 0;
    return { local, remote };
  }

  emitStatus() {
    this.onStatusChange?.({
      micEnabled: this.micEnabled,
      micMuted: this.micMuted,
      speakerMuted: this.speakerMuted,
      peerConnected: this.peerConnected,
    });
  }
}
