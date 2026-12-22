// What an answer looks like when it lands: scraps of paper for a good one, and for the rarest the whole night sky.
import { el } from './dom';
import { HIT, hush } from './sound';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const LENGTH = 6.2; // seconds
const LATEST = 60; // never more than this many ms per frame, so a hiccup doesn't throw everything away

function canvasOn(host: HTMLElement, className: string) {
  const canvas = el('canvas', { className }), scale = Math.min(1.5, devicePixelRatio || 1), w = host.clientWidth, h = host.clientHeight;
  canvas.width = w * scale;
  canvas.height = h * scale;
  canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('2d')!;
  g.scale(scale, scale);
  return { canvas, g, w, h };
}

/** Torn paper flying off the stamp. */
export function scraps(host: HTMLElement, from: Element, colour: string, count: number) {
  if (calm() || !count) return;
  const { canvas, g, w, h } = canvasOn(host, 'scraps'), a = host.getBoundingClientRect(), b = from.getBoundingClientRect();
  const x = b.left - a.left + b.width / 2, y = b.top - a.top + b.height / 2;
  const bits = Array.from({ length: count }, (_, i) => {
    const turn = Math.random() * Math.PI * 2, v = 120 + Math.random() * 420;
    return { x, y, vx: Math.cos(turn) * v * 1.25, vy: Math.sin(turn) * v - 210, r: Math.random() * 6, spin: Math.random() * 14 - 7, s: 4 + Math.random() * 7, c: i % 4 ? colour : i % 8 ? '#24180f' : '#fffaf0' };
  });
  host.append(canvas);
  let last = performance.now(), age = 0;
  const step = (now: number) => {
    const dt = Math.min(LATEST, Math.max(0, now - last)) / 1000;
    last = now;
    age += dt;
    if (age > 1.8 || !canvas.isConnected) return canvas.remove();
    g.clearRect(0, 0, w, h);
    g.globalAlpha = Math.min(1, (1.8 - age) * 2);
    for (const p of bits) {
      p.vy += 820 * dt; p.vx *= 1 - 1.4 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.spin * dt;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.r);
      g.scale(1, Math.cos(p.r * 1.7)); // it flutters
      g.fillStyle = p.c;
      g.fillRect(-p.s / 2, -p.s / 2.6, p.s, p.s / 1.3);
      g.restore();
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * The rarest answer. Night falls over the map and every light is drawn to one point, everything stops, and it bursts.
 * Any key or click ends it early. Returns a function that takes it away at once.
 */
export function rarest(host: HTMLElement, name: string, plus: string, done: () => void): () => void {
  const still = calm(), { canvas, g, w, h } = canvasOn(host, '');
  const title = el('b', { textContent: name });
  const words = el('div', { className: 'words' }, el('i', { textContent: 'The rarest answer of them all' }), title, el('span', { textContent: plus }));
  const night = el('div', { className: still ? 'night still' : 'night' }, canvas, words);
  night.setAttribute('role', 'status');
  night.style.setProperty('--hit', `${still ? 0 : HIT}s`);
  host.append(night);
  // As large as fits on one line, down to a size where it may break.
  const room = Math.min(w - 40, 1200), size = Math.min(150, (h * 0.26), (100 * room) / measure(title));
  title.style.fontSize = `${Math.max(38, size)}px`;
  title.classList.toggle('long', size < 38);

  const cx = w / 2, cy = h * 0.46, reach = Math.hypot(w, h) / 2;
  const stars = Array.from({ length: Math.round((w * h) / 5200) }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 0.4 + Math.random() ** 3 * 1.5, p: Math.random() * 6 }));
  const drawn = Array.from({ length: 110 }, () => ({ a: Math.random() * Math.PI * 2, d: reach * (0.35 + Math.random() * 0.8), late: Math.random() * 0.5 }));
  const sparks = Array.from({ length: w < 700 ? 150 : 260 }, () => {
    const a = Math.random() * Math.PI * 2, v = 90 + Math.random() ** 2 * 1250;
    return { x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 0.8 + Math.random() * 2, life: 1.3 + Math.random() * 3, gold: Math.random() < 0.75 };
  });

  const began = performance.now();
  let frame = 0, last = began, t = still ? HIT + 1 : 0, over = false, buzzed = false;
  const paint = (dt: number) => {
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    const since = t - HIT;
    g.fillStyle = '#fff4d6';
    const lit = since < 0 ? Math.min(1, t / 0.7) * (since > -0.42 ? 0.12 : 0.7) : 1;
    for (const s of stars) { g.globalAlpha = lit * (0.55 + 0.45 * Math.sin(t * 2 + s.p)); g.fillRect(s.x, s.y, s.r, s.r); }
    g.globalCompositeOperation = 'lighter';
    if (since < -0.42) {
      const k = t / (HIT - 0.42);
      g.strokeStyle = '#ffd27a';
      g.lineWidth = 1.5;
      for (const p of drawn) {
        const q = Math.min(1, Math.max(0, (k - p.late) / (1 - p.late)));
        const r = p.d * (1 - q ** 3), tail = p.d * 0.22 * q * q;
        g.globalAlpha = Math.min(1, q * 1.6) * (r < 4 ? 0 : 0.8);
        g.beginPath();
        g.moveTo(cx + Math.cos(p.a) * r, cy + Math.sin(p.a) * r);
        g.lineTo(cx + Math.cos(p.a) * (r + tail), cy + Math.sin(p.a) * (r + tail));
        g.stroke();
      }
      glow(6 + 60 * k ** 3, 0.9 * k);
    } else if (since >= 0) {
      const fade = Math.min(1, Math.max(0, (LENGTH - t) / 0.8));
      // Bright at the hit, and once more when the music comes home.
      const swell = Math.min(1, since / 0.12) * (0.5 + 0.5 * Math.exp(-since * 1.3) + 0.4 * Math.max(0, 1 - Math.abs(since - 2.6) / 0.8));
      rose(since, swell * fade);
      glow(reach * 0.62, 0.55 * swell * fade);
      if (since < 1.1) { // the ring that runs over the map
        const k = 1 - (1 - since / 1.1) ** 3;
        g.globalAlpha = 1 - since / 1.1;
        g.strokeStyle = '#ffe3a6';
        g.lineWidth = 14 * (1 - since / 1.1) + 1;
        g.beginPath();
        g.arc(cx, cy, reach * 1.1 * k, 0, Math.PI * 2);
        g.stroke();
      }
      for (const p of sparks) {
        if (since > p.life) continue;
        if (!still) { p.vx *= 1 - 1.5 * dt; p.vy = p.vy * (1 - 1.5 * dt) + 60 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
        g.globalAlpha = Math.min(1, (p.life - since) * 1.2) * fade * (0.6 + 0.4 * Math.sin(t * 22 + p.life * 40));
        g.strokeStyle = p.gold ? '#ffc65c' : '#fff6de';
        g.lineWidth = p.s;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - p.vx * 0.03 - 0.5, p.y - p.vy * 0.03);
        g.stroke();
      }
    }
  };
  /** A compass rose, as on an old sea chart. Its needle swings before it settles, and its lines run over the whole map. */
  function rose(since: number, alpha: number) {
    const open = 1 - (1 - Math.min(1, since / 0.55)) ** 4, size = Math.min(w * 0.62, h * 0.46) * open;
    g.save();
    g.translate(cx, cy);
    g.rotate(still ? 0 : 1.1 * Math.exp(-since * 1.5) * Math.cos(since * 4.6));
    g.strokeStyle = '#e8b14f';
    g.lineWidth = 1;
    g.globalAlpha = 0.34 * alpha;
    g.beginPath();
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; g.moveTo(0, 0); g.lineTo(Math.cos(a) * reach * 1.2 * open, Math.sin(a) * reach * 1.2 * open); }
    g.stroke();
    g.globalAlpha = 0.75 * alpha;
    g.beginPath();
    for (const k of [0.68, 0.72, 0.8]) { g.moveTo(size * k, 0); g.arc(0, 0, size * k, 0, Math.PI * 2); }
    for (let i = 0; i < 120; i++) { const a = (i / 120) * Math.PI * 2, to = i % 10 ? 0.75 : 0.8; g.moveTo(Math.cos(a) * size * 0.72, Math.sin(a) * size * 0.72); g.lineTo(Math.cos(a) * size * to, Math.sin(a) * size * to); }
    g.stroke();
    for (const [first, by, long, wide] of [[1, 2, 0.5, 0.075], [2, 4, 0.7, 0.1], [0, 4, 1, 0.12]]) for (let i = first; i < 16; i += by) {
      const a = (i / 16) * Math.PI * 2, tip = [Math.cos(a) * size * long, Math.sin(a) * size * long];
      for (const side of [-1, 1]) {
        const b = a + (side * Math.PI) / (by === 2 ? 16 : 8) , at = size * wide * 1.5;
        g.globalAlpha = (side < 0 ? 0.62 : 0.2) * alpha;
        g.fillStyle = '#f0ae45';
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(b) * at, Math.sin(b) * at);
        g.lineTo(tip[0], tip[1]);
        g.fill();
      }
    }
    g.restore();
  }
  function glow(r: number, alpha: number) {
    const s = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    s.addColorStop(0, 'rgba(255,236,190,1)');
    s.addColorStop(0.25, 'rgba(255,190,90,.45)');
    s.addColorStop(1, 'rgba(255,150,50,0)');
    g.globalAlpha = Math.min(1, Math.max(0, alpha));
    g.fillStyle = s;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  const step = (now: number) => {
    const dt = Math.min(LATEST, Math.max(0, now - last)) / 1000;
    last = now;
    t = Math.max(0, now - began) / 1000; // the real time, so that a slow computer drops pictures and not the beat
    if (t >= HIT && !buzzed) { buzzed = true; try { navigator.vibrate?.([90, 50, 260]); } catch { /* not allowed here */ } }
    paint(dt);
    frame = requestAnimationFrame(step);
  };
  if (still) paint(0); else frame = requestAnimationFrame(step);

  // Real time, so that it also ends while the page is hidden and nothing is drawn.
  const timer = setTimeout(end, (still ? 3 : LENGTH) * 1000);
  /** The Enter that sent the answer must not also end the show, nor press "Next question" under it. */
  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) skip();
  };
  const skip = () => { if (performance.now() - began > 500) { hush(); end(); } };
  addEventListener('keydown', key, true);
  night.onclick = skip;
  function off() {
    clearTimeout(timer);
    removeEventListener('keydown', key, true);
    over = true;
  }
  function end() {
    if (over) return;
    off();
    night.classList.add('gone-by');
    setTimeout(() => { cancelAnimationFrame(frame); night.remove(); }, still ? 0 : 450);
    done();
  }
  return () => { if (!over) { off(); hush(); } cancelAnimationFrame(frame); night.remove(); };
}
/** How wide a text is at 100px. */
function measure(b: HTMLElement) {
  b.style.fontSize = '100px';
  return b.offsetWidth || 1; // not the rectangle: that one is still being animated
}
