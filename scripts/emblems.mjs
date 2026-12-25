// Lifts the emblem out of a flag for Flag blender: white where the emblem is, black where the cloth shows through,
// so the game can use it as a mask and give it any colour. Run `node scripts/emblems.mjs` after changing the table.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** drop: how many shapes of the background come first. cut: colours that become holes. off: other parts to leave out.
 * box: where the emblem is, measured in a browser with getBBox(). */
const EMBLEMS = {
  ALB: { drop: 1 }, LBN: { drop: 2 }, CYP: { drop: 1 }, KAZ: { drop: 1 }, KGZ: { drop: 1, cut: ['#e8112d'] },
  IND: { drop: 3, cut: ['#fff'] }, ARG: { drop: 2, cut: ['#85340a'] }, UGA: { drop: 7 }, SWZ: { drop: 3, cut: ['#000'] },
  PNG: { drop: 2, off: [/<g fill="#fff">[\s\S]*?<\/g>/] }, MNG: { drop: 2, cut: ['#c4272f'] }, BRB: { drop: 2 },
  LKA: { drop: 4, cut: ['#000'], off: [/<path id="leaf"[^>]*>/, /<use xlink:href="#leaf"[^>]*>/g] },
  BTN: { drop: 2, cut: ['#000'] }, DMA: { drop: 7, cut: ['#000', '#d41c30'] }, ZMB: { drop: 4, cut: ['#000'] }, EGY: { drop: 3, cut: ['#fff'] },
  KHM: { drop: 2, cut: ['#000'] }, AGO: { drop: 2 }, MOZ: { drop: 6, cut: ['#000'] }, LSO: { drop: 3, cut: ['#fff'] },
  HKG: { drop: 1, cut: ['#de2910'] }, MAC: { drop: 1, cut: ['#00785e'] }, NCL: { drop: 3, cut: ['#000'] }, PYF: { drop: 2 }, IMN: { drop: 1, cut: ['#000'] },
  TKL: { drop: 1, off: [/<g fill="#fff">[\s\S]*?<\/g>/] }, CXR: { drop: 2, off: [/<g fill="#fff">[\s\S]*?<\/g>/] }, NFK: { drop: 2 },
  ASM: { drop: 3, cut: ['#000'] }, MNP: { drop: 1, cut: ['#000'] },
  // Here the box shows only the emblem and cloth, and every colour of the cloth is a hole.
  MDA: { drop: 0, cut: ['#ffd200', '#cc092f', '#0046ae', '#000'], box: [650, 200, 500, 500] },
  MNE: { drop: 0, cut: ['#c40308', '#1d5e91'], box: [190, 30, 260, 260] },
  TUR: { drop: 0, cut: ['#e30a17'], box: [200, 130, 600, 540] },
  OMN: { drop: 0, cut: ['#db161b'], box: [40, 15, 255, 255] },
  NAM: { drop: 0, cut: ['#003580'], box: [5, 5, 24, 24] },
  PHL: { drop: 0, cut: ['#fff'], box: [8, 26, 38, 38] },
  HRV: { drop: 0, cut: ['#fff', '#171796', '#000'], box: [500, 200, 200, 200] },
  SVK: { drop: 3, cut: ['#ee1c25'], box: [1.6, 1.2, 3.12, 3.6] },
  LIE: { drop: 0, cut: ['#002b7f', '#000'], box: [90, 30, 330, 230] },
  KIR: { drop: 0, cut: ['#ce1126', '#003f87', '#bd9c08'], box: [120, 10, 360, 150] },
  TJK: { drop: 0, cut: ['#fff', '#060', '#c00'], box: [545, 195, 310, 310] },
  VUT: { drop: 0, cut: ['#000', '#d21034', '#009543'], box: [40, 175, 220, 220] },
  BRN: { drop: 0, cut: ['#fff', '#000', '#f7e017'], box: [470, 90, 500, 540] },
  UNK: { drop: 0, cut: ['#244aa5'], box: [180, 80, 480, 440] },
  ATG: { drop: 0, cut: ['#000', '#fff', '#0072c6', '#ce1126'], box: [39, 8, 60, 34] },
  CHN: { drop: 0, cut: ['#de2910'], box: [1, 1, 12, 10] },
  AUS: { drop: 0, cut: ['#00008b', 'red'], box: [17000, 1200, 12000, 12800] },
  SGP: { drop: 0, cut: ['#ed2939'], box: [300, 200, 1500, 1100] },
  CPV: { drop: 0, cut: ['#003893', '#fff', '#cf2027'], box: [90, 90, 200, 200] },
  VEN: { drop: 0, cut: ['#ffcc00', '#cf142b', '#00247d'], box: [55, 38, 70, 45] },
  RWA: { drop: 0, cut: ['#00a1de'], box: [760, 30, 280, 280] },
  NPL: { drop: 0, cut: ['#003893', '#dc143c'], box: [-16, 0, 32, 78] },
  ETH: { drop: 0, cut: ['#0f47af', '#078930', '#da121a'], box: [270, 90, 180, 180] },
  MKD: { drop: 0, cut: ['#d20000'], box: [14, 0, 28, 28] },
  KOR: { drop: 0, cut: ['#fff', '#003478'], box: [-28, -22, 56, 44] },
  GEO: { drop: 0, cut: ['#fff'], box: [50, 0, 200, 200] },
  GIB: { drop: 0, cut: ['#fff', '#000'], box: [156, 12, 200, 156] },
  VIR: { drop: 0, cut: ['#fff', '#000'], box: [170, 60, 410, 380] },
  ATF: { drop: 0, cut: ['#002395', '#ed2939'], box: [330, 200, 240, 180] },
};
const BOXES = JSON.parse(readFileSync(new URL('./emblem-boxes.json', import.meta.url), 'utf8'));

const flags = new URL('../public/flags/', import.meta.url), out = new URL('../public/emblems/', import.meta.url);
mkdirSync(out, { recursive: true });
const long = (c) => (c.length === 4 ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : c).toLowerCase();
for (const [id, { drop, cut = [], off = [], box = BOXES[id] }] of Object.entries(EMBLEMS)) {
  let svg = readFileSync(new URL(`${id}.svg`, flags), 'utf8').replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->|<title>[\s\S]*?<\/title>/g, '');
  const keep = [];
  svg = svg.replace(/<(clipPath|defs)\b[\s\S]*?<\/\1>|<defs[^>]*\/>/g, (d) => { keep.push(d); return `§${keep.length - 1}§`; });
  for (let i = 0; i < drop; i++) svg = svg.replace(/<(rect|path|circle|polygon)\b[^>]*\/>/, '');
  for (const r of off) svg = svg.replace(r, '');
  svg = svg.replace(/§(\d+)§/g, (_, i) => keep[i]);
  const holes = new Set(cut.map(long));
  const paint = (c) => holes.has(long(c)) ? '#000' : '#fff';
  svg = svg.replace(/((?:fill|stroke)(?:="|:))(#[0-9a-fA-F]{3,6}|red|black|white)/g, (_, a, c) => a + paint(c));
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/>\s+</g, '><').trim();
  const view = box ?? /viewBox="([^"]*)"/.exec(svg)[1].split(/[ ,]+/).map(Number);
  // What has no colour of its own is black in SVG.
  writeFileSync(new URL(`${id}.svg`, out), `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${view.join(' ')}" width="400" height="400" fill="${paint('#000')}">${inner}</svg>\n`);
}

/** The rest is drawn by a browser and traced from there, so that a whole coat of arms becomes one small path, cut to its own size.
 * Numbers are shapes in the order they are drawn, [a, b] is a range. only / off: shapes to keep or leave out. cut: colours that become holes.
 * dark / light: everything darker or lighter than this becomes one too, except the colours in on. hole / fill: shapes that do so or don't whatever their colour.
 * line: shapes of which only the outline is drawn. bare: shapes that lose it. oval: a path to cut a shape to. box: where to look, in per cent of the flag.
 * min: the smallest speck that stays, in square units of the 1000 by 1000 picture. */
const TRACED = {
  // Stars, moons and suns
  VNM: { only: [[1, 99]] }, SLB: { only: [[3, 99]] }, HND: { only: [[2, 6]] }, FSM: { only: [[1, 99]] }, COK: { only: [[6, 999]] }, TUV: { only: [[6, 14]] },
  WSM: { only: [[2, 6]] }, NZL: { only: [[5, 99]] }, KNA: { only: [[4, 99]] }, CUW: { only: [[2, 99]] }, STP: { only: [[3, 99]] }, BDI: { only: [[4, 999]] },
  USA: { only: [[8, 999]], cut: ['#fff'] }, JOR: { only: [4] }, MAR: { only: [1], box: [38, 32, 24, 36] }, ABW: { only: [3] }, BES: { only: [[3, 9]] }, NIU: { only: [[6, 11]], hole: [7] },
  PRK: { only: [[3, 13]], cut: ['#ed1c27'] }, NRU: { only: [2] }, MHL: { only: [[3, 99]] }, URY: { only: [[5, 99]], dark: 0.4 },
  MWI: { only: [1, [3, 36]], box: [32, 0, 36, 33.4] }, JPN: { only: [1] }, GRL: { only: [0, 1], box: [13.5, 12, 50.8, 76], cut: ['#fff'] },
  MRT: { only: [2] }, MDV: { only: [2, 3], cut: ['#007e3a'] }, COM: { only: [[5, 10]], cut: ['#3d8e33'] }, MYS: { only: [9, 10] }, UZB: { only: [[4, 999]], cut: ['#0099b5'] },
  TKM: { only: [[1, 6]] }, AZE: { only: [3, 4, 5], cut: ['#e00034'] }, PAK: { only: [2, 3, 4], cut: ['#01411c'] },
  // Plain figures
  LCA: { only: [[1, 3]], cut: ['#000'] }, VCT: { only: [3, 4, 5] }, BIH: { only: [1, [3, 9]] }, BLR: { only: [[3, 10]] }, WLF: { only: [4] },
  GRD: { only: [74, 75], cut: ['#ce1126'] }, CCK: { only: [3, 4, 5], cut: ['#008000', '#802000', '#7b3100'] }, ERI: { only: [3] }, AIA: { only: [[8, 14]] },
  GLP: { only: [[4, 99]] }, BRA: { only: [[2, 999]], cut: ['#fff'] }, ZWE: { only: [[6, 99]], dark: 0.4 },
  KEN: { only: [[3, 14]], cut: ['#000'], hole: [[10, 14]], oval: { 7: 'M0-48C22-24 26-12 26 0S22 24 0 48C-22 24-26 12-26 0S-22-24 0-48' }, box: [30, 10, 40, 80] },
  // Coats of arms and pictures. What names the country (GUAM, REPUBLICA DE NICARAGUA) and what is a cross of faith is left out.
  AND: { only: [[3, 999]], dark: 0.5 }, BLZ: { only: [[4, 999]], dark: 0.2, on: ['#782121', '#570a00', '#730000'], box: [22, 8, 56, 84] },
  BMU: { only: [[12, 999]], dark: 0.15, min: 300, cut: ['#51c757', '#71ce5b', '#4dcf4a', '#38bb26', '#7acb73', '#4cb135', '#60c85a'] },
  BOL: { only: [[3, 999]], dark: 0.35, on: ['#452c25', '#7a2e26', '#842116'] }, CYM: { only: [[6, 999]], dark: 0.4, on: ['#00493d'] },
  ECU: { only: [[3, 9999]], dark: 0.35, on: ['#452c25', '#453717', '#442c13'] }, ESP: { only: [[2, 999]], dark: 0.35 }, FJI: { only: [[12, 999]], dark: 0.4 },
  FLK: { only: [[6, 999]], dark: 0.35 }, GNQ: { only: [[4, 99]], line: [4] }, GTM: { only: [[2, 999]], dark: 0.12 },
  GUM: { only: [[3, 20]], cut: ['#009270', '#7b4800', '#fff', '#000'] }, HTI: { only: [[3, 999]], dark: 0.2, on: ['#0a328c'] },
  IOT: { only: [[20, 999]], dark: 0.12, cut: ['#cc0000', '#ce1126'] }, JEY: { only: [[2, 99]], cut: ['#f9dd16', '#000'], fill: [3] },
  MEX: { only: [[3, 999]], light: 0.62 }, MSR: { only: [[7, 99]], off: [9], dark: 0.3, cut: ['#00a2bd'] }, NIC: { only: [[129, 999]], dark: 0.3 },
  PCN: { only: [[7, 999]], dark: 0.2, cut: ['#006ec7'] }, PER: { only: [[2, 999]], cut: ['#007ea8', '#d91023'], hole: [271], dark: 0.2, bare: [336, 353] },
  PRT: { only: [[2, 999]], cut: ['#000', '#003399', '#f00'] }, PRY: { only: [[3, 999]], cut: ['#000'] }, SGS: { only: [[5, 999]], dark: 0.2 }, SHN: { only: [[12, 999]], dark: 0.3 },
  SLV: { only: [[2, 9999]], off: [[1355, 1393]], dark: 0.2 }, SMR: { only: [[2, 999]], dark: 0.3 }, SPM: { only: [[24, 999]], box: [29, 0, 71, 100], dark: 0.4, cut: ['#0092c8', '#0091c8', '#00f'] },
  SRB: { only: [[3, 999]], dark: 0.2, cut: ['#c6363c'] }, SVN: { only: [[3, 10]], cut: ['#005da4'] }, SXM: { only: [[3, 99]], dark: 0.35 },
  TCA: { only: [[6, 99]], cut: ['#ff9e3d', '#ff927f', '#ff9ee1', '#b95a1e', '#00a728', '#ef072d', '#000'] }, VGB: { only: [[6, 999]], dark: 0.3 },
  BLM: { only: [[1, 999]], off: [420, [18, 25]], dark: 0.35 },
  // Territories, states and regions
  'GE-AB': { only: [[5, 12]] }, 'GG-SRK': { only: [[2, 99]], dark: 0.5, cut: ['#377bc8'] }, 'KN-NEV': { only: [1, 2, 3], hole: [3] }, 'PT-20': { only: [[122, 999]], dark: 0.35 },
  'CL-RN': { only: [[1, 7]] }, 'ES-IB': { only: [[6, 999]], dark: 0.2 }, 'FM-KSA': { only: [[1, 99]] }, 'FM-PNI': { only: [[1, 99]] }, 'FM-YAP': { only: [[1, 9]], cut: ['#006aa9'] },
  'IQ-KR': { only: [3] }, 'IT-82': { only: [[2, 999]], dark: 0.2 }, 'PG-NSB': { only: [[1, 99]], hole: [[5, 6], [9, 10]], cut: ['#000', '#009901'] }, 'SH-AC': { only: [[6, 999]], dark: 0.3 }, 'VE-O': { only: [[3, 9]] },
  'PF-TU': { only: [[3, 18]] }, 'PF-AU': { only: [[2, 7]] }, 'PF-GA': { only: [[1, 99]], cut: ['#fff'] }, MYT: { only: [[10, 44]], cut: ['#38549d', '#f5e60a'], bare: [[36, 44]] },
  'GB-BAT': { only: [[6, 999]], dark: 0.35 }, 'GB-IOW': { only: [[1, 9]], cut: ['#012a87', '#5881bb'] }, 'GB-AGY': { only: [[1, 999]], cut: ['#e22739', '#881211', '#231f20'] },
  'RS-VO': { only: [[3, 9]] }, 'UZ-QR': { only: [[5, 99]], cut: ['#008eb7'] }, 'MD-GA': { only: [[3, 99]] }, 'ES-MA': { only: [[6, 999]], dark: 0.2 },
  'ES-FV': { only: [[2, 9999]], dark: 0.3, cut: ['#ed1c24'] }, 'ES-LZ': { only: [[2, 999]], dark: 0.3, cut: ['#ed1c24'] }, 'ES-GC': { only: [[2, 999]], dark: 0.3, cut: ['#ed1c24'] },
};

/** Runs in the browser. */
async function trace(text, o) {
  const NS = 'http://www.w3.org/2000/svg', LINK = 'http://www.w3.org/1999/xlink';
  const doc = new DOMParser().parseFromString(text.replace(/<!DOCTYPE[^>]*>/, ''), 'image/svg+xml'), svg = document.importNode(doc.documentElement, true);
  document.body.replaceChildren(svg);
  document.body.style.margin = 0;
  const [vx, vy, vw, vh] = svg.getAttribute('viewBox')?.split(/[ ,]+/).map(Number) ?? [0, 0, parseFloat(svg.getAttribute('width')), parseFloat(svg.getAttribute('height'))];
  for (const [k, v] of Object.entries({ viewBox: `${vx} ${vy} ${vw} ${vh}`, width: 900, height: 900 * vh / vw })) svg.setAttribute(k, v);
  // Every <use> becomes a copy, so that each shape has its own number and colour.
  const originals = new Map();
  for (const e of doc.querySelectorAll('[id]')) if (!originals.has(e.id)) originals.set(e.id, document.importNode(e, true));
  for (let u; (u = [...svg.querySelectorAll('use')].find((x) => !x.closest('defs,clipPath,mask,symbol,pattern')) ?? svg.querySelector('use'));) {
    const t = originals.get((u.getAttribute('href') || u.getAttributeNS(LINK, 'href') || '').slice(1));
    if (!t) { u.remove(); continue; }
    const single = u.closest('clipPath') && t.tagName !== 'g', g = document.createElementNS(NS, single ? t.tagName : 'g');
    for (const a of u.attributes) if (!/href$|^(x|y|width|height|id)$/.test(a.name)) g.setAttribute(a.name, a.value);
    const move = (by) => g.setAttribute('transform', `${g.getAttribute('transform') ?? ''} ${by}`), [x, y] = ['x', 'y'].map((k) => parseFloat(u.getAttribute(k) || 0));
    if (x || y) move(`translate(${x} ${y})`);
    if (single) for (const a of t.attributes) { if (a.name === 'transform') move(a.value); else if (a.name !== 'id') g.setAttribute(a.name, a.value); }
    else {
      let c = t.cloneNode(true);
      if (c.tagName === 'symbol') { const s = document.createElementNS(NS, 'svg'); for (const a of c.attributes) s.setAttribute(a.name, a.value); s.append(...c.childNodes); for (const k of ['width', 'height']) if (u.getAttribute(k)) s.setAttribute(k, u.getAttribute(k)); c = s; }
      c.removeAttribute('id');
      g.append(c);
    }
    u.replaceWith(g);
  }

  const long = (c) => (c.length === 4 ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : c).toLowerCase();
  /** The colour as #rrggbb, of a gradient the middle one. Nothing for what can hardly be seen. */
  const hex = (c, opacity) => {
    if (c === 'none' || opacity < 0.3) return undefined;
    const id = /url\(["']?#([^"')]*)/.exec(c)?.[1];
    if (id) {
      let e = svg.querySelector(`#${CSS.escape(id)}`);
      for (let i = 0; i < 4 && e && !e.querySelector('stop'); i++) { const h = e.getAttribute('href') || e.getAttributeNS(LINK, 'href'); e = h && svg.querySelector(h); }
      const stops = e?.querySelectorAll('stop') ?? [];
      if (!stops.length) return '#808080';
      c = getComputedStyle(stops[stops.length >> 1]).stopColor;
    }
    const [r, g, b, a = 1] = c.match(/[\d.]+/g).map(Number);
    return a < 0.3 ? undefined : `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  };
  const has = (list, i) => list?.some((x) => Array.isArray(x) ? i >= x[0] && i <= x[1] : x === i);
  const cut = new Set(o.cut?.map(long)), on = new Set(o.on?.map(long));
  const ink = (c, i) => {
    const l = [0.3, 0.59, 0.11].reduce((s, w, k) => s + w * parseInt(c.slice(1 + 2 * k, 3 + 2 * k), 16) / 255, 0);
    return has(o.fill, i) || !has(o.hole, i) && (on.has(c) || !cut.has(c) && !(l < o.dark) && !(l > o.light)) ? '#fff' : '#000';
  };
  const all = svg.getBoundingClientRect(), near = (v) => Math.min(100, Math.max(0, v));
  let [x0, y0, x1, y1] = [100, 100, 0, 0];
  const shapes = [...svg.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line')].filter((e) => !e.closest('defs,clipPath,mask,symbol,pattern,marker')).map((e) => {
    const s = getComputedStyle(e);
    let opacity = 1;
    for (let p = e; p !== svg; p = p.parentElement) opacity *= getComputedStyle(p).opacity;
    return { e, opacity, fill: hex(s.fill, s.fillOpacity), stroke: parseFloat(s.strokeWidth) ? hex(s.stroke, s.strokeOpacity) : undefined, at: e.getBoundingClientRect() };
  });
  shapes.forEach(({ e, opacity, fill, stroke, at }, i) => {
    if (has(o.off, i) || o.only && !has(o.only, i) || opacity < 0.4) return e.remove();
    const line = has(o.line, i), style = { fill: fill && !line ? ink(fill, i) : 'none', stroke: line ? '#fff' : stroke && !has(o.bare, i) ? ink(stroke, i) : 'none', opacity: 1, fillOpacity: 1, strokeOpacity: 1 };
    Object.assign(e.style, style);
    if (o.oval?.[i]) {
      const clip = document.createElementNS(NS, 'clipPath'), p = document.createElementNS(NS, 'path');
      clip.id = `own${i}`; p.setAttribute('d', o.oval[i]); clip.append(p); svg.append(clip); e.style.clipPath = `url(#own${i})`;
    }
    if (style.fill !== '#fff' && style.stroke !== '#fff') return;
    const x = (at.x - all.x) / all.width * 100, y = (at.y - all.y) / all.height * 100;
    x0 = Math.min(x0, near(x - 1)); y0 = Math.min(y0, near(y - 1.5)); x1 = Math.max(x1, near(x + at.width / all.width * 100 + 1)); y1 = Math.max(y1, near(y + at.height / all.height * 100 + 1.5));
  });
  svg.querySelectorAll('filter,metadata,title,desc').forEach((e) => e.remove());
  svg.querySelectorAll('[filter]').forEach((e) => e.removeAttribute('filter'));
  const [bx, by, bw, bh] = o.box ?? [x0, y0, x1 - x0, y1 - y0], W = vw * bw / 100, H = vh * bh / 100, big = 1000 / Math.max(W, H), cw = Math.ceil(W * big), ch = Math.ceil(H * big);
  for (const [k, v] of Object.entries({ viewBox: `${vx + vw * bx / 100} ${vy + vh * by / 100} ${W} ${H}`, width: cw, height: ch, preserveAspectRatio: 'none' })) svg.setAttribute(k, v);
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  await img.decode();
  const P = 4, w = cw + 2 * P, h = ch + 2 * P, c = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
  c.fillRect(0, 0, w, h);
  c.drawImage(img, P, P, cw, ch);
  URL.revokeObjectURL(img.src);
  const v = Float32Array.from({ length: w * h }, (_, i) => i), px = c.getImageData(0, 0, w, h).data;
  for (let i = 0; i < v.length; i++) v[i] = px[4 * i] / 255 - 0.5;

  // Follow the edge from square to square, the emblem on the same hand all the way. An edge is 2 * dot, plus 1 when it goes down.
  const next = new Map(), dot = (e) => { const s = e >> 1, t = v[s] / (v[s] - v[s + (e & 1 ? w : 1)]); return [s % w + (e & 1 ? 0 : t), Math.floor(s / w) + (e & 1 ? t : 0)]; };
  const TURNS = { 8: 'TL', 4: 'RT', 2: 'BR', 1: 'LB', 12: 'RL', 6: 'BT', 3: 'LR', 9: 'TB', 14: 'BL', 13: 'RB', 11: 'TR', 7: 'LT', 10: 'TLBR', 5: 'RTLB' };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const s = y * w + x, turn = TURNS[(v[s] > 0) * 8 + (v[s + 1] > 0) * 4 + (v[s + w + 1] > 0) * 2 + (v[s + w] > 0)], side = { T: 2 * s, R: 2 * s + 3, B: 2 * (s + w), L: 2 * s + 1 };
    for (let i = 0; turn && i < turn.length; i += 2) next.set(side[turn[i]], side[turn[i + 1]]);
  }
  const loops = [];
  while (next.size) {
    const loop = [];
    for (let e = next.keys().next().value; next.has(e);) { loop.push(dot(e)); const to = next.get(e); next.delete(e); e = to; }
    const area = loop.reduce((s, [x, y], i) => { const [X, Y] = loop[(i + 1) % loop.length]; return s + (x * Y - X * y) / 2; }, 0);
    if (Math.abs(area) >= (o.min ?? 60)) loops.push(loop);
  }
  // Fit it into the square and leave out every point that a straight line passes close enough.
  const xs = loops.flat().map(([x]) => x), ys = loops.flat().map(([, y]) => y), least = (a) => a.reduce((m, x) => Math.min(m, x)), most = (a) => a.reduce((m, x) => Math.max(m, x));
  const [l, t, r, b] = [least(xs), least(ys), most(xs), most(ys)], z = 980 / Math.max(r - l, b - t);
  const thin = (p, from, to, keep) => {
    const [ax, ay] = p[from], ex = p[to][0] - ax, ey = p[to][1] - ay, n = Math.hypot(ex, ey);
    let far = 0.9, at = 0;
    for (let i = from + 1; i < to; i++) { const [qx, qy] = p[i], d = n ? Math.abs((qx - ax) * ey - (qy - ay) * ex) / n : Math.hypot(qx - ax, qy - ay); if (d > far) { far = d; at = i; } }
    if (at) { keep.add(at); thin(p, from, at, keep); thin(p, at, to, keep); }
  };
  const d = loops.map((loop) => {
    const p = loop.map(([x, y]) => [(x - l) * z + 500 - (r - l) * z / 2, (y - t) * z + 500 - (b - t) * z / 2]), away = p.map(([x, y]) => Math.hypot(x - p[0][0], y - p[0][1])), half = away.indexOf(most(away));
    p.push(p[0]);
    const keep = new Set([0, half]);
    thin(p, 0, half, keep); thin(p, half, p.length - 1, keep);
    const q = [...keep].sort((a, z) => a - z).map((i) => p[i].map(Math.round)), steps = q.slice(1).map(([x, y], i) => [x - q[i][0], y - q[i][1]]).filter(([x, y]) => x || y);
    return `M${q[0].join(' ')}l${steps.flat().join(' ').replace(/ -/g, '-')}z`;
  }).join('');
  return { d, cut: [l <= P + 1 && 'left', t <= P + 1 && 'top', r >= w - P - 2 && 'right', b >= h - P - 2 && 'bottom'].filter(Boolean), box: [bx, by, bw, bh].map((n) => +n.toFixed(1)) };
}

// BROWSER=<path to a Chrome or Edge> node scripts/emblems.mjs trace [id ...]
if (process.argv[2] === 'trace') {
  const port = +(process.env.PORT ?? 9391), ids = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(TRACED), home = mkdtempSync(join(tmpdir(), 'emblems-'));
  const browser = spawn(process.env.BROWSER, ['--headless', `--remote-debugging-port=${port}`, `--user-data-dir=${home}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let page;
  for (let i = 0; !page && i < 60; i++) { await new Promise((r) => setTimeout(r, 250)); page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page'), () => undefined); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  const run = (expression) => new Promise((r) => { ws.onmessage = (e) => r(JSON.parse(e.data).result); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
  for (const id of ids) {
    if (!existsSync(new URL(`${id}.svg`, flags))) { console.error(id, 'has no flag'); continue; }
    const svg = readFileSync(new URL(`${id}.svg`, flags), 'utf8'), { result, exceptionDetails: wrong } = await run(`(${trace})(${JSON.stringify(svg)}, ${JSON.stringify(TRACED[id])})`);
    if (wrong) { console.error(id, wrong.exception?.description); process.exitCode = 1; continue; }
    const { d, cut, box } = result.value;
    writeFileSync(new URL(`${id}.svg`, out), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="400" height="400"><path fill="#fff" d="${d}"/></svg>\n`);
    console.log(id, box.join(' '), `${(d.length / 1024).toFixed(1)} KB`, cut.length ? `runs to the edge: ${cut}` : '');
  }
  ws.close();
  browser.kill();
}
