// Every sound is made here on the spot; there is nothing to download.
import { store } from './storage';

/** Seconds from the start of the rarest answer until it hits. The pictures in rare.ts keep to the same clock. */
export const HIT = 1.7;

let ctx: AudioContext | undefined, dry: GainNode, wet: GainNode, out: GainNode, hall: ConvolverNode;
let quiet = store.quiet(), held = false;

function hiss(c: BaseAudioContext, seconds: number, shape: (t: number) => number, channels = 1) {
  const b = c.createBuffer(channels, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  for (let ch = 0; ch < channels; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length);
  }
  return b;
}
/** Browsers only allow sound after a click or a key, so everything is set up at the first answer. */
function ready(): AudioContext | undefined {
  if (quiet || held || typeof AudioContext === 'undefined') return;
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    const squeeze = ctx.createDynamicsCompressor();
    hall = ctx.createConvolver();
    hall.buffer = hiss(ctx, 3.6, (t) => (1 - t) ** 3.2, 2);
    dry = ctx.createGain();
    wet = ctx.createGain();
    dry.connect(out);
    wet.connect(hall);
    hall.connect(out);
    out.connect(squeeze).connect(ctx.destination);
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  return ctx;
}

interface Note { to?: number; type?: OscillatorType; gain?: number; attack?: number; hall?: number; hold?: number; through?: AudioNode; bend?: number }
/** One note: `at` seconds from now, `len` seconds until it has died away. */
function note(c: AudioContext, hz: number, at: number, len: number, o: Note = {}) {
  const t = c.currentTime + 0.02 + at, osc = c.createOscillator(), g = c.createGain(), { gain = 0.2, attack = 0.005, hall = 0.25, hold = 0 } = o;
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(hz, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.bend ?? len));
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  if (hold) g.gain.setValueAtTime(gain, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(g);
  send(c, g, o.through, hall);
  osc.start(t);
  osc.stop(t + len + 0.05);
}
function send(c: AudioContext, from: AudioNode, through: AudioNode | undefined, hall: number) {
  if (through) { from.connect(through); return; }
  from.connect(dry);
  if (hall) { const w = c.createGain(); w.gain.value = hall; from.connect(w).connect(wet); }
}
/** Rushing air: noise through a filter that moves from one pitch to another. */
function air(c: AudioContext, at: number, len: number, from: number, to: number, gain: number, swell: boolean, hall = 0.3) {
  const t = c.currentTime + 0.02 + at, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  n.buffer = hiss(c, len, () => 1);
  f.type = 'bandpass';
  f.Q.value = 0.7;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(swell ? 0.0001 : gain, t);
  g.gain.exponentialRampToValueAtTime(swell ? gain : 0.0001, t + len);
  n.connect(f).connect(g);
  send(c, g, undefined, hall);
  n.start(t);
}
const bell = (c: AudioContext, hz: number, at: number, gain: number, len = 1.4) => {
  note(c, hz, at, len, { gain, hall: 0.5 });
  note(c, hz * 2.76, at, len * 0.4, { gain: gain * 0.3, hall: 0.5 });
  note(c, hz * 5.4, at, len * 0.15, { gain: gain * 0.15, hall: 0.4 });
};
const knock = (c: AudioContext, at: number, gain = 0.4) => note(c, 210, at, 0.12, { to: 90, gain, hall: 0.1 });

const D4 = 293.66;
const up = (half: number) => D4 * 2 ** (half / 12);

/** Voices singing "aah": sharp-edged waves, slightly out of tune, through the resonances of a mouth. */
function choir(c: AudioContext, halves: number[], at: number, len: number, gain: number) {
  const mix = c.createGain(), t = c.currentTime + at;
  for (const [hz, amount] of [[650, 1], [1080, 0.55], [2650, 0.22]]) {
    const f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass';
    f.frequency.value = hz;
    f.Q.value = 5;
    g.gain.value = amount;
    mix.connect(f).connect(g);
    send(c, g, undefined, 1);
  }
  mix.gain.setValueAtTime(1, t);
  for (const h of halves) for (const off of [-0.09, 0, 0.08]) note(c, up(h + off), at, len, { type: 'sawtooth', gain, attack: 0.35, hold: Math.max(0, len - 1.6), through: mix });
}

/** The rarest answer: the air is sucked out, two heartbeats, nothing at all, and then everything. */
function rarest(c: AudioContext) {
  air(c, 0, HIT - 0.42, 180, 5200, 0.3, true, 0.1);
  note(c, 55, 0, HIT - 0.4, { to: 116, type: 'triangle', gain: 0.22, attack: HIT - 0.6, hall: 0 });
  for (const at of [0.25, 0.43, 0.88, 1.06]) note(c, 72, at, 0.2, { to: 40, gain: 0.75, hall: 0.05 });
  // The hit
  note(c, 130, HIT, 2.6, { to: 34, bend: 0.5, gain: 0.95, hall: 0.2 });
  note(c, 65, HIT, 0.5, { to: 30, type: 'square', gain: 0.12, hall: 0.3 });
  air(c, HIT, 1.8, 5000, 220, 0.5, false, 0.7);
  // Dark, then wider, then home in major
  choir(c, [-12, -5, 0, 3, 7], HIT, 2, 0.05);
  choir(c, [-16, -4, 3, 8, 10], HIT + 1.25, 2, 0.05);
  choir(c, [-12, -5, 0, 4, 7, 12, 16], HIT + 2.45, 4.2, 0.055);
  note(c, up(-24), HIT + 0.05, 1.6, { type: 'triangle', gain: 0.32, hold: 0.8 });
  note(c, up(-28), HIT + 1.25, 1.6, { type: 'triangle', gain: 0.32, hold: 0.8 });
  note(c, up(-24), HIT + 2.45, 4, { type: 'triangle', gain: 0.38, hold: 1.5 });
  note(c, 110, HIT + 2.45, 1.4, { to: 36, bend: 0.3, gain: 0.6, hall: 0.3 });
  [12, 16, 19, 24, 28, 31, 36].forEach((h, i) => bell(c, up(h), HIT + 2.45 + i * 0.085, 0.085, 2.6));
}

export type Tune = 'good' | 'bad' | 'late' | 'turn' | 'tick' | number;
/** `good` and `bad` for a plain answer; a number from 1 to 6 for how rare an answer of the expedition is; `late` when time ran out. */
export function play(tune: Tune) {
  const c = ready();
  if (!c) return;
  if (tune === 'good') { bell(c, up(12), 0, 0.13, 0.5); bell(c, up(19), 0.075, 0.13, 0.8); return; }
  if (tune === 'bad') { note(c, 165, 0, 0.16, { type: 'triangle', gain: 0.25, to: 150, hall: 0.05 }); note(c, 123, 0.1, 0.24, { type: 'triangle', gain: 0.25, to: 108, hall: 0.05 }); return; }
  if (tune === 'turn') { bell(c, up(7), 0, 0.15, 0.5); bell(c, up(14), 0.11, 0.17, 0.9); return; }
  if (tune === 'tick') return knock(c, 0, 0.3);
  if (tune === 'late') { [3, 0, -5].forEach((h, i) => note(c, up(h - 12), i * 0.17, 0.5, { type: 'triangle', gain: 0.26, hall: 0.4 })); return; }
  if (tune >= 6) return rarest(c);
  // The rarer, the more notes, the higher they climb and the longer the hall rings.
  knock(c, 0);
  const climb = [0, 4, 7, 12, 16, 19, 24].slice(0, tune + 1);
  if (tune === 1) { note(c, up(-5), 0.05, 0.22, { type: 'triangle', gain: 0.2 }); return; }
  climb.forEach((h, i) => bell(c, up(h), 0.05 + i * 0.075, 0.13, 0.5 + tune * 0.25));
  if (tune >= 4) {
    choir(c, [-12, 0, 4, 7], 0.05 + climb.length * 0.075, tune === 5 ? 2.6 : 1.7, tune === 5 ? 0.035 : 0.02);
    note(c, 100, 0, 0.7, { to: 42, gain: 0.5 });
  }
  if (tune === 5) { air(c, 0, 0.5, 700, 7000, 0.14, true); [24, 28, 31, 36].forEach((h, i) => bell(c, up(h), 0.62 + i * 0.07, 0.06, 1.8)); }
}
/** Hotter guesses sound higher. */
export function warm(km: number) {
  const c = ready();
  if (c) bell(c, up(Math.round(14 - 16 * Math.min(1, km / 10000))), 0, 0.16, 0.7);
}
/** Fade whatever still sounds, for a player who doesn't want to wait. What comes next gets its own way out. */
export function hush() {
  if (!ctx) return;
  const t = ctx.currentTime, old = [dry, wet];
  for (const g of old) { g.gain.setValueAtTime(1, t); g.gain.linearRampToValueAtTime(0, t + 0.6); }
  dry = ctx.createGain();
  wet = ctx.createGain();
  dry.connect(out);
  wet.connect(hall);
}

/** Behind the menu a game makes no sound, not even a match that goes on without you. */
export function hold(on: boolean) {
  if (on && !held) hush();
  held = on;
  if (!ctx) return;
  // The echo in the hall would ring on for seconds.
  const t = ctx.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setValueAtTime(out.gain.value, t);
  out.gain.linearRampToValueAtTime(on ? 0 : 1, t + (on ? 0.2 : 0.05));
}

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z"/><path class="on" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/><path class="off" d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg>';
/** The switch. There may be two on the page, so both follow. */
export function soundSwitch(b: HTMLButtonElement) {
  b.innerHTML = ICON;
  b.dataset.sound = '';
  b.setAttribute('aria-label', 'Sound');
  b.title = 'Sound';
  b.onclick = () => {
    quiet = !quiet;
    store.saveQuiet(quiet);
    // Closed for good: only suspended, the notes that were sounding would go on where they stopped.
    if (quiet) { void ctx?.close().catch(() => {}); ctx = undefined; }
    show();
    play('good');
  };
  show(b);
  return b;
}
function show(one?: HTMLElement) {
  for (const b of one ? [one] : document.querySelectorAll<HTMLElement>('[data-sound]')) {
    b.classList.toggle('muted', quiet);
    b.setAttribute('aria-pressed', String(!quiet));
  }
}
