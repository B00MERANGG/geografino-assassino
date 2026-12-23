// Lifts the emblem out of a flag for Flag blender: white where the emblem is, black where the cloth shows through,
// so the game can use it as a mask and give it any colour. Run `node scripts/emblems.mjs` after changing the table.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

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
  BES: { drop: 0, cut: ['#fff', '#f9d90f', '#012a87'], box: [60, 90, 230, 230] },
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
