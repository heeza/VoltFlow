/** A quiet pad and the hum of an electric motor, made here so no recording is needed. */
export class Sound {
  constructor() {
    const ctx = (this.ctx = new AudioContext());
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    const press = ctx.createDynamicsCompressor();
    this.out.connect(press);
    press.connect(ctx.destination);
    this.tape = ctx.createMediaStreamDestination();
    press.connect(this.tape);
    const length = ctx.sampleRate * 3, hall = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c += 1) { const d = hall.getChannelData(c); for (let i = 0; i < length; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3; }
    const room = ctx.createConvolver();
    room.buffer = hall;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    room.connect(wet).connect(this.out);
    this.bus = ctx.createGain();
    this.bus.connect(this.out);
    this.bus.connect(room);
    this.low = ctx.createBiquadFilter();
    this.low.frequency.value = 500;
    this.low.connect(this.bus);
    this.motor = [1, 2.01, 5.03].map((k, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i ? 'sine' : 'triangle';
      g.gain.value = 0;
      o.connect(g).connect(this.bus);
      o.start();
      return { o, g, k };
    });
    this.next = 0;
    this.step = 0;
  }

  tone(freq, at, long, gain, type = 'sawtooth', to = this.low) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = (Math.random() - 0.5) * 12;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + long * 0.25);
    g.gain.linearRampToValueAtTime(0, at + long);
    o.connect(g).connect(to);
    o.start(at);
    o.stop(at + long + 0.1);
  }

  /** `pace` and `open` run from 0 to 1: how fast the film moves and how much of the city is lit. */
  update(playing, on, pace, open) {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(playing && on ? 0.55 : 0, t, 0.25);
    this.low.frequency.setTargetAtTime(380 + open * 1900 + pace * 500, t, 0.4);
    for (const { o, g, k } of this.motor) { o.frequency.setTargetAtTime((62 + pace * 120) * k, t, 0.2); g.gain.setTargetAtTime((0.05 * pace) / k, t, 0.2); }
    if (!playing || t < this.next - 0.3) return;
    const at = Math.max(t, this.next), chords = [[57, 64, 67, 72, 76], [53, 60, 67, 69, 76], [48, 55, 64, 67, 74], [55, 62, 67, 71, 74]];
    const chord = chords[this.step % 4], hz = (n) => 440 * 2 ** ((n - 69) / 12);
    for (const n of chord) { this.tone(hz(n), at, 4.6, 0.035); this.tone(hz(n) * 1.004, at, 4.6, 0.03); }
    this.tone(hz(chord[0] - 12), at, 4.2, 0.16, 'sine', this.bus);
    for (let i = 0; i < 8; i += 1) this.tone(hz(chord[(i * 2 + this.step) % 5] + 12), at + i * 0.5, 0.5, 0.018 + open * 0.02, 'triangle', this.bus);
    this.next = at + 4;
    this.step += 1;
  }
}
