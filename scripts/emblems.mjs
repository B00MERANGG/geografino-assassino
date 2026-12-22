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
};
const BOXES = JSON.parse(readFileSync(new URL('./emblem-boxes.json', import.meta.url), 'utf8'));

const flags = new URL('../public/flags/', import.meta.url), out = new URL('../public/emblems/', import.meta.url);
mkdirSync(out, { recursive: true });
const long = (c) => (c.length === 4 ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : c).toLowerCase();
for (const [id, { drop, cut = [], off = [] }] of Object.entries(EMBLEMS)) {
  let svg = readFileSync(new URL(`${id}.svg`, flags), 'utf8').replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->|<title>[\s\S]*?<\/title>/g, '');
  const keep = [];
  svg = svg.replace(/<(clipPath|defs)\b[\s\S]*?<\/\1>|<defs[^>]*\/>/g, (d) => { keep.push(d); return `§${keep.length - 1}§`; });
  for (let i = 0; i < drop; i++) svg = svg.replace(/<(rect|path|circle|polygon)\b[^>]*\/>/, '');
  for (const r of off) svg = svg.replace(r, '');
  svg = svg.replace(/§(\d+)§/g, (_, i) => keep[i]);
  const holes = new Set(cut.map(long));
  const paint = (c) => holes.has(long(c)) ? '#000' : '#fff';
  svg = svg.replace(/((?:fill|stroke)(?:="|:))(#[0-9a-fA-F]{3,6})/g, (_, a, c) => a + paint(c));
  const box = BOXES[id];
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/>\s+</g, '><').trim();
  const view = box ?? /viewBox="([^"]*)"/.exec(svg)[1].split(/[ ,]+/).map(Number);
  // What has no colour of its own is black in SVG.
  writeFileSync(new URL(`${id}.svg`, out), `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${view.join(' ')}" width="400" height="400" fill="${paint('#000')}">${inner}</svg>\n`);
}
