class MeetWebRTC {
  constructor(signaling, stream, onRemote, onRemove) {
    this.sig = signaling;
    this.stream = stream;
    this.onRemote = onRemote;
    this.onRemove = onRemove;
    this.peers = new Map();
    this.names = new Map();
    this.pendingCandidates = new Map();
    this.config = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' }
      ]
    };
    this.syncTimer = setInterval(() => this.sync(), 1200);
    this.sync();
  }

  sync() {
    const active = new Set((this.sig.participants || []).map(p => p.id));
    for (const [id, pc] of this.peers) {
      if (!active.has(id)) this.removePeer(id);
    }
    for (const participant of this.sig.participants || []) {
      if (!participant.id || participant.id === this.sig.id || this.peers.has(participant.id)) continue;
      this.names.set(participant.id, participant.name || 'Participant');
      // Only one side creates the offer, preventing simultaneous-offer collisions.
      const shouldOffer = String(this.sig.id) < String(participant.id);
      this.makePeer(participant.id, shouldOffer);
    }
  }

  makePeer(id, shouldOffer) {
    const pc = new RTCPeerConnection(this.config);
    this.peers.set(id, pc);
    this.pendingCandidates.set(id, []);

    this.stream.getTracks().forEach(track => pc.addTrack(track, this.stream));
    pc.ontrack = event => {
      let remote = event.streams && event.streams[0];
      if (!remote) {
        remote = this.remoteStreams?.get(id);
        if (!remote) {
          this.remoteStreams ||= new Map();
          remote = new MediaStream();
          this.remoteStreams.set(id, remote);
        }
        if (!remote.getTracks().some(t => t.id === event.track.id)) remote.addTrack(event.track);
      }
      this.onRemote(id, this.names.get(id) || 'Participant', remote);
    };
    pc.onicecandidate = event => {
      if (event.candidate) this.sig.signal(id, { type: 'candidate', candidate: event.candidate }).catch(console.warn);
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState)) this.removePeer(id);
    };

    if (shouldOffer) {
      pc.createOffer()
        .then(offer => pc.setLocalDescription(offer))
        .then(() => this.sig.signal(id, { type: 'offer', sdp: pc.localDescription }))
        .catch(error => console.warn('WebRTC offer failed:', error));
    }
    return pc;
  }

  async handleSignal(items) {
    for (const item of items || []) {
      const { from, payload } = item;
      if (!from || !payload) continue;
      try {
        let pc = this.peers.get(from);
        if (!pc) pc = this.makePeer(from, false);

        if (payload.type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          const queued = this.pendingCandidates.get(from) || [];
          for (const candidate of queued) await pc.addIceCandidate(new RTCIceCandidate(candidate));
          this.pendingCandidates.set(from, []);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await this.sig.signal(from, { type: 'answer', sdp: pc.localDescription });
        } else if (payload.type === 'answer') {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            const queued = this.pendingCandidates.get(from) || [];
            for (const candidate of queued) await pc.addIceCandidate(new RTCIceCandidate(candidate));
            this.pendingCandidates.set(from, []);
          }
        } else if (payload.type === 'candidate' && payload.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } else {
            this.pendingCandidates.get(from).push(payload.candidate);
          }
        }
      } catch (error) {
        console.warn('WebRTC signaling error:', error);
      }
    }
  }

  async replaceTrack(kind, track) {
    for (const pc of this.peers.values()) {
      const sender = pc.getSenders().find(item => item.track && item.track.kind === kind);
      if (sender) {
        await sender.replaceTrack(track || null);
      } else if (track) {
        pc.addTrack(track, this.stream);
      }
    }
  }

  replaceVideoTrack(track) {
    return this.replaceTrack('video', track);
  }

  replaceAudioTrack(track) {
    return this.replaceTrack('audio', track);
  }

  removePeer(id) {
    const pc = this.peers.get(id);
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.close();
      this.peers.delete(id);
    }
    this.pendingCandidates.delete(id);
    this.names.delete(id);
    this.remoteStreams?.delete(id);
    this.onRemove(id);
  }

  close() {
    clearInterval(this.syncTimer);
    for (const id of [...this.peers.keys()]) this.removePeer(id);
  }
}
