class MeetSignaling {
  constructor(code) {
    this.code = code.replace(/-/g, '').toLowerCase();
    this.id = null;
    this.timer = null;
    this.polling = false;
    this.participants = [];
    this.lastEvent = 0;
    this.onParticipants = () => {};
    this.onEvent = () => {};
    this.onSignals = () => {};
    this.state = { mic: true, camera: true, screen: false, hand: false };
  }

  async request(action, extra = {}) {
    const response = await fetch('api/signal.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, code: this.code, participantId: this.id, ...extra })
    });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || 'Signaling request failed');
    return data;
  }

  async join(name, mic, camera) {
    const data = await this.request('join', { name, mic, camera });
    this.id = data.participantId;
    this.participants = data.participants || [];
    return data;
  }

  start() {
    if (this.timer) return;
    this.poll();
    this.timer = setInterval(() => this.poll(), 750);
  }

  async poll() {
    if (!this.id || this.polling) return;
    this.polling = true;
    try {
      const data = await this.request('heartbeat', this.state);
      this.participants = data.participants || [];
      this.onParticipants(this.participants);
      if (data.signals?.length) this.onSignals(data.signals);
      for (const event of data.events || []) {
        if (event.id > this.lastEvent) {
          this.lastEvent = event.id;
          this.onEvent(event);
        }
      }
    } catch (error) {
      console.warn('Signaling heartbeat failed:', error);
    } finally {
      this.polling = false;
    }
  }

  signal(to, payload) { return this.request('signal', { to, payload }); }
  event(type, data) { return this.request('event', { type, data }); }
  setState(state) { Object.assign(this.state, state); }

  async leave() {
    clearInterval(this.timer);
    this.timer = null;
    if (this.id) {
      try { await this.request('leave'); }
      finally { this.id = null; }
    }
  }
}
