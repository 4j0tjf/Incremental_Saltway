// Tiny synthesized sounds (GDD 24): dry scrape, thin crack, short water, bell for the first automatic sale.
export class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;
  private last: Record<string, number> = {};

  /** Call from a key handler: browsers only start audio after a user action. */
  unlock() {
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, to?: number, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  play(name: 'hit' | 'break' | 'water' | 'sale' | 'bell' | 'error' | 'build') {
    const now = performance.now();
    if (now - (this.last[name] ?? 0) < (name === 'sale' ? 120 : 40)) return;
    this.last[name] = now;
    switch (name) {
      case 'hit': return this.tone(170, 0.05, 'square', 0.03, 120);
      case 'break': return this.tone(420, 0.09, 'triangle', 0.06, 160);
      case 'water': return this.tone(520, 0.25, 'sine', 0.07, 260);
      case 'sale': return this.tone(880, 0.07, 'square', 0.025);
      case 'build': return this.tone(300, 0.12, 'triangle', 0.07, 420);
      case 'error': return this.tone(150, 0.14, 'sawtooth', 0.04);
      case 'bell':
        this.tone(1046, 0.6, 'sine', 0.08);
        this.tone(1318, 0.6, 'sine', 0.06, undefined, 0.12);
        return this.tone(1568, 0.8, 'sine', 0.05, undefined, 0.24);
    }
  }
}
