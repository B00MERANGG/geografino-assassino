// Fetches the flags of territories, states and regions from Wikimedia Commons, cleans them and writes them to public/flags.
// scripts/flags-sources.json says which file each comes from: { id: [file, licence, decimals?, slack?] }. "drawn" instead of a file: made by hand, left alone.
// Only files that ask for nothing in return (public domain, CC0) are taken. Run with: node scripts/flags.mjs [--again] [id ...]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const LIST = new URL('flags-sources.json', import.meta.url), OUT = new URL('../public/flags/', import.meta.url);
const UA = { 'User-Agent': 'quiz-notes/1.0' };
const MOST = 150 * 1024;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Cleaning ------------------------------------------------------------------------

const KEEP = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs', 'use', 'symbol', 'clipPath', 'mask', 'marker', 'linearGradient', 'radialGradient', 'stop', 'pattern', 'style',
  'filter', 'feGaussianBlur', 'feOffset', 'feBlend', 'feFlood', 'feComposite', 'feMerge', 'feMergeNode', 'feColorMatrix']);
/** A flag with one of these would need a font, a picture or a program: better none. */
const REFUSE = new Set(['script', 'image', 'text', 'textPath', 'tspan', 'flowRoot']);
const NEVER = /^(?:on|data-|aria-|xml:|xmlns|inkscape|sodipodi|font|text|letter-|word-|writing-|line-height|direction|baseline|enable-background|color-|image-rendering|shape-rendering|text-rendering|version|baseProfile|role|space|block-progression|-inkscape|solid-|shape-|isolation|mix-blend-mode$|white-space|vector-effect|paint-order|stop-color-|unicode|glyph|dominant|alignment|content|zoomAndPan|cursor|pointer-events|kerning|requiredExtensions|requiredFeatures|systemLanguage|i:|title$|desc$|label$|page|connector|nodetypes|-)/i;
/** Values that are what a shape has anyway. Only for things that children don't inherit, or nobody sets differently. */
const PLAIN = new Set(['opacity:1', 'overflow:visible', 'display:inline', 'filter:none', 'clip-path:none', 'mask:none', 'marker:none', 'marker-start:none', 'marker-mid:none', 'marker-end:none']);
const NUMERIC = new Set('d points transform gradientTransform patternTransform x y x1 y1 x2 y2 cx cy r rx ry fx fy width height stroke-width stroke-miterlimit viewBox offset stroke-dasharray opacity fill-opacity stroke-opacity stop-opacity stdDeviation'.split(' '));

const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
/** Very small numbers are the scale of something large: these need digits, not decimals. */
const short = (v, places) => {
  const n = Math.abs(v) < 0.1 && v ? Number(v.toPrecision(Math.max(places, 0) + 1)) : round(v, places), t = String(n || 0);
  return (/e/.test(t) ? n.toFixed(14).replace(/\.?0+$/, '') : t).replace(/^(-?)0\./, '$1.');
};
/** No more signs than needed between numbers. */
const joined = (list) => list.join(' ').replace(/ -/g, '-');
const numbers = (text, places) => joined((text.match(NUMBER) ?? []).map((n) => short(Number(n), places)));

const ARGS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
/** To so many decimals; -1 is to tens. */
const round = (v, places) => (places < 0 ? Math.round(v / 10) * 10 : Number(v.toFixed(places)));
/** Rounds a path and writes every step in the shorter way, from the corner or from the last point. What is lost on one step is made up for on the next, so that long shapes still close. */
function path(d, places) {
  let out = '', last = '', x = 0, y = 0, rx = 0, ry = 0, sx = 0, sy = 0, srx = 0, sry = 0;
  const say = (v) => String(round(v, Math.max(places, 0)) || 0).replace(/^(-?)0\./, '$1.');
  for (const [, c, rest] of d.matchAll(/([mlhvcsqtaz])((?:[^mlhvcsqtaz])*)/gi)) {
    const k = c.toLowerCase(), rel = c === k, n = ARGS[k], v = [];
    let s = rest;
    // The two flags of an arc may be glued to what follows them ("a1 1 0 01.5.5").
    for (;;) {
      s = s.replace(/^[\s,]+/, '');
      const m = (k === 'a' && [3, 4].includes(v.length % 7) ? /^[01]/ : /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i).exec(s);
      if (!m) break;
      v.push(Number(m[0]));
      s = s.slice(m[0].length);
    }
    if (s) throw new Error(`strange path: ${s.slice(0, 20)}`);
    if (!n) { if (last !== 'z') out += 'z'; last = 'z'; x = sx; y = sy; rx = srx; ry = sry; continue; }
    if (!v.length || v.length % n) throw new Error('unfinished path');
    for (let i = 0; i < v.length; i += n) {
      const p = v.slice(i, i + n), first = k === 'm' && !i;
      // Where every point of this step is, exactly and rounded.
      const ax = [], ay = [];
      if (k === 'h') ax.push(p[0] + (rel ? x : 0)); else if (k === 'v') ay.push(p[0] + (rel ? y : 0));
      else for (let j = k === 'a' ? 5 : 0; j < n; j += 2) { ax.push(p[j] + (rel ? x : 0)); ay.push(p[j + 1] + (rel ? y : 0)); }
      const X = ax.map((q) => round(q, places)), Y = ay.map((q) => round(q, places));
      const arc = k === 'a' ? [short(p[0], Math.max(places, 2)), short(p[1], Math.max(places, 2)), short(p[2], 2), String(p[3]), String(p[4])] : [];
      const write = (ox, oy) => joined([...arc, ...(k === 'h' ? X.map((q) => say(q - ox)) : k === 'v' ? Y.map((q) => say(q - oy)) : X.flatMap((q, j) => [say(q - ox), say(Y[j] - oy)]))]);
      const letter = k === 'm' && i ? 'l' : k;
      const make = (l, t) => (l === last && !first ? (t.startsWith('-') ? t : ` ${t}`) : l + t);
      const near = make(letter, write(rx, ry)), far = make(letter.toUpperCase(), write(0, 0));
      const from = near.length <= far.length && out;
      out += from ? near : far;
      last = from ? letter : letter.toUpperCase();
      if (first) last = from ? 'l' : 'L'; // more points after a move are lines
      x = ax.at(-1) ?? x; y = ay.at(-1) ?? y; rx = X.at(-1) ?? rx; ry = Y.at(-1) ?? ry;
      if (first) { sx = x; sy = y; srx = rx; sry = ry; }
    }
  }
  return out;
}

/** Leaves out the points that nobody can see: steps shorter than `tol`, curves and corners that are flatter. For seals with thousands of them. */
function thin(d, tol) {
  let x = 0, y = 0, sx = 0, sy = 0, cx, cy, qx, qy;
  const subs = [];
  for (const [, c, rest] of d.matchAll(/([mlhvcsqtaz])([^mlhvcsqtaz]*)/gi)) {
    const k = c.toLowerCase(), v = [...rest.matchAll(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)].map(Number), n = ARGS[k];
    if (k === 'z') { subs.at(-1).shut = true; x = sx; y = sy; cx = qx = undefined; continue; }
    for (let i = 0; i < v.length; i += n) {
      const ox = c === k ? x : 0, oy = c === k ? y : 0, p = v.slice(i, i + n);
      let q = k === 'h' ? [p[0] + ox, y] : k === 'v' ? [x, p[0] + oy] : k === 'a' ? [p[5] + ox, p[6] + oy] : p.map((t, j) => t + (j % 2 ? oy : ox));
      if (k === 'a') q.arc = p.slice(0, 5);
      if (k === 't') q.unshift(qx === undefined ? x : 2 * x - qx, qx === undefined ? y : 2 * y - qy);
      [qx, qy] = k === 'q' || k === 't' ? q : [];
      if (qx !== undefined) q = [x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, q[2] + (qx - q[2]) * 2 / 3, q[3] + (qy - q[3]) * 2 / 3, q[2], q[3]];
      if (k === 's') q.unshift(cx === undefined ? x : 2 * x - cx, cx === undefined ? y : 2 * y - cy);
      if (k === 'm' && !i) { subs.push({ from: q, steps: [] }); sx = q[0]; sy = q[1]; }
      else { if (!subs.length || (subs.at(-1).shut)) subs.push({ from: [x, y], steps: [] }); subs.at(-1).steps.push(q); }
      [cx, cy] = q.length === 6 && qx === undefined ? [q[2], q[3]] : [undefined, undefined];
      [x, y] = q.slice(-2);
    }
  }
  const off = ([px, py], [ax, ay], [bx, by]) => {
    const l = Math.hypot(bx - ax, by - ay), t = l ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l ** 2)) : 0;
    return Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay));
  };
  return subs.map(({ from, steps, shut }) => {
    const all = [from, ...steps].flatMap((q) => q.flatMap((t, i) => (i % 2 ? [] : [[t, q[i + 1]]])));
    if (steps.length && !steps.some((q) => q.arc && q.arc[0] > tol) && all.every(([a, b]) => Math.abs(a - from[0]) < tol && Math.abs(b - from[1]) < tol)) return '';
    const out = [{ at: from }];
    steps.forEach((q, i) => {

      const last = out.at(-1), at = q.slice(-2), mids = q.length === 6 ? [q.slice(0, 2), q.slice(2, 4)] : [];
      if (i < steps.length - 1 && [...mids, at].every(([a, b]) => Math.hypot(a - last.at[0], b - last.at[1]) < tol)) return;
      if (q.arc && (q.arc[3] || q.arc[0] - Math.sqrt(Math.max(0, q.arc[0] ** 2 - Math.hypot(at[0] - last.at[0], at[1] - last.at[1]) ** 2 / 4)) > tol / 3)) { out.push({ at, q }); return; }
      if (mids.some((m) => off(m, last.at, at) > tol / 3)) { out.push({ at, q }); return; }
      const gone = [...last.gone ?? [], last.at];
      if (out.length > 1 && !last.q && gone.every((m) => off(m, out.at(-2).at, at) < tol / 3)) out[out.length - 1] = { at, gone };
      else out.push({ at });
    });
    return `M${from}${out.slice(1).map((o) => (o.q ? (o.q.arc ? `A${o.q.arc.join(' ')} ${o.q}` : `C${o.q}`) : `L${o.at}`)).join('')}${shut ? 'Z' : ''}`;
  }).join('');
}

function parse(text) {
  const entities = new Map([...text.matchAll(/<!ENTITY\s+(\S+)\s+["']([^"']*)["']\s*>/g)].map((m) => [m[1], m[2]]));
  text = text.replace(/^\uFEFF/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[^[>]*(?:\[[\s\S]*?\]\s*)?>/i, '');
  text = text.replace(/&([\w.]+);/g, (all, n) => entities.get(n) ?? all).replace(/&#(?:9|10|13|x0?[9ad]);/gi, ' ').replace(/<text\b[^>]*\/>/g, '');
  const root = { name: '', attrs: {}, kids: [] }, open = [root];
  const tag = /<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([^\s/>]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let at = 0;
  for (let m; (m = tag.exec(text)); at = tag.lastIndex) {
    if (m.index !== at) throw new Error(`unreadable near ${text.slice(at, at + 60)}`);
    const top = open.at(-1);
    if (m[1] !== undefined || m[6] !== undefined) { if (top.name === 'style') top.text = (top.text ?? '') + (m[1] ?? m[6]); continue; }
    const name = m[3].replace(/^svg:/, '');
    if (m[2]) { if (open.pop().name !== name) throw new Error(`crossed tags: ${name}`); continue; }
    const attrs = Object.fromEntries([...m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((a) => [a[1], a[2] ?? a[3]]));
    const node = { name, attrs, kids: [] };
    top.kids.push(node);
    if (!m[5]) open.push(node);
  }
  if (at !== text.length || open.length !== 1) throw new Error('unreadable to the end');
  return root.kids.find((k) => k.name === 'svg');
}

const escape = (s) => s.replace(/&(?!\w+;|#)/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** `slack`: how much may be lost, in pixels of a flag that is 900 wide; for the few files that are too large without it. */
export function clean(text, places = 3, slack = 0) {
  const svg = parse(text);
  if (!svg) throw new Error('no svg');
  const used = new Set();
  /** Attributes and style as one list; style wins, as it does in a browser. */
  function tidy(n, scale) {
    const out = {};
    for (let [k, v] of Object.entries(n.attrs)) {
      if (k === 'xlink:href') k = 'href';
      if (k === 'style' || k.includes(':') || (NEVER.test(k) && k !== 'offset')) continue;
      out[k] = v;
    }
    for (const rule of (n.attrs.style ?? '').split(/;(?![^(]*\))/)) {
      const [, k, v] = /^\s*([\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(rule) ?? [];
      if (!k || NEVER.test(k) || k.startsWith('-')) continue;
      out[k] = v.replace(/\s*!important/, '');
    }
    for (const [k, v] of Object.entries(out)) {
      if (PLAIN.has(`${k}:${v}`)) { delete out[k]; continue; }
      if (/javascript:|data:/i.test(v) || (k === 'href' && !v.startsWith('#')) || /url\(\s*["']?(?!["']?#)/i.test(v)) throw new Error(`points outside: ${k}`);
      if (k === 'href') used.add(v.slice(1));
      for (const m of v.matchAll(/url\(\s*["']?#([^"')]+)["']?\s*\)/g)) used.add(m[1]);
      if (k === 'd') { out[k] = slack ? path(thin(path(v, 5), slack / scale), Math.max(-1, Math.ceil(Math.log10((3 * scale) / slack)))) : path(v, places); if (!out[k]) delete out[k]; }
      else if (/ransform$/.test(k)) out[k] = v.replace(/(\w+)\s*\(([^)]*)\)/g, (_, f, a) => `${f}(${numbers(a, Math.max(places, 0) + (f === 'translate' ? 0 : 3))})`).replace(/\)[\s,]+/g, ')').trim();
      else if (NUMERIC.has(k) && !/%|none|[a-df-z]/i.test(v.replace(/px/g, ''))) out[k] = numbers(v, k === 'viewBox' ? 4 : /opacity|offset/.test(k) ? 3 : Math.max(places, 2));
      else if (/^(fill|stroke|stop-color)$/.test(k)) out[k] = v.trim().replace(/^#(\w)\1(\w)\2(\w)\3$/, '#$1$2$3');
    }
    if (out.stroke === 'none') for (const k of Object.keys(out)) if (/^stroke-/.test(k)) delete out[k];
    return out;
  }
  function walk(n, scale) {
    if (REFUSE.has(n.name)) throw new Error(`has <${n.name}>`);
    for (const [, f, a] of (n.attrs.transform ?? '').matchAll(/(matrix|scale)\s*\(([^)]*)\)/g)) {
      const v = a.trim().split(/[\s,]+/).map(Number);
      scale *= Math.sqrt(Math.abs(f === 'scale' ? v[0] * (v[1] ?? v[0]) : v[0] * v[3] - v[1] * v[2])) || 1;
    }
    n.attrs = tidy(n, scale);
    if (n.text) {
      if (/@import|javascript:|expression|url\(\s*["']?(?!["']?#)/i.test(n.text)) throw new Error('style points outside');
      n.text = n.text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
      for (const m of n.text.matchAll(/#([\w-]+)/g)) used.add(m[1]);
    }
    n.kids = n.kids.filter((k) => KEEP.has(k.name) || REFUSE.has(k.name));
    n.kids.forEach((k) => walk(k, scale));
  }
  walk(svg, 900 / (Number(svg.attrs.viewBox?.trim().split(/[\s,]+/)[2]) || parseFloat(svg.attrs.width)));
  const styled = JSON.stringify(svg).includes('"name":"style"');
  const drawn = (n) => {
    if (n.name === 'path' && !n.attrs.d && !n.attrs.id) return false;
    if (n.attrs.id && !used.has(n.attrs.id)) delete n.attrs.id;
    if (!styled) delete n.attrs.class;
    if (n.attrs.display === 'none' && !n.attrs.id) return false;
    n.kids = n.kids.filter(drawn);
    // A group that says nothing gives way to what is in it.
    n.kids = n.kids.flatMap((k) => (k.name === 'g' && !Object.keys(k.attrs).length ? k.kids : [k]));
    return n.attrs.id || n.kids.length || n.text || !['g', 'defs', 'clipPath', 'style'].includes(n.name);
  };
  const { attrs } = svg;
  const size = (s) => (/%/.test(s ?? '%') ? undefined : parseFloat(s) * ({ mm: 3.7795, cm: 37.795, in: 96, pt: 1.3333 }[/[a-z]+$/.exec(s)?.[0]] ?? 1));
  const box = attrs.viewBox?.split(/[\s,]+/).map(Number);
  const w = size(attrs.width) ?? box?.[2], h = size(attrs.height) ?? box?.[3];
  if (!w || !h) throw new Error('no size');
  attrs.viewBox ??= numbers(`0 0 ${w} ${h}`, 4);
  drawn(svg);
  // All of them 900 wide, as sizes of 50 or 5000 would look blurred or odd while a page is still loading its style.
  Object.assign(attrs, { width: '900', height: String(Math.round((900 * h) / w)) });
  delete attrs.x; delete attrs.y; delete attrs.id;
  const print = (n) => {
    const inside = (n.text ? n.text.replace(/</g, '&lt;') : '') + n.kids.map(print).join('');
    const all = `${n.name}${n === svg ? ' xmlns="http://www.w3.org/2000/svg"' : ''}${Object.entries(n.attrs).map(([k, v]) => ` ${k}="${escape(v)}"`).join('')}`;
    return inside ? `<${all}>${inside}</${n.name}>` : `<${all}/>`;
  };
  return print(svg);
}

// ---- Fetching --------------------------------------------------------------------------

async function ask(url) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) return r;
    if (r.status !== 429 && r.status < 500) throw new Error(`${r.status} ${url}`);
    await wait(1000 * (Number(r.headers.get('retry-after')) || 5 * (i + 1)));
  }
  throw new Error(`no answer: ${url}`);
}
const isFree = (m) => m.AttributionRequired?.value !== 'true' && /^(public domain|cc0|pd\b|copyrighted free use)/i.test(m.LicenseShortName?.value ?? '');

export async function run(ids, { again = false, out = OUT, keep } = {}) {
  const list = JSON.parse(readFileSync(LIST, 'utf8')), left = [];
  const todo = Object.entries(list).filter(([id, [file]]) => file !== 'drawn' && (!ids.length || ids.includes(id)) && (again || !existsSync(new URL(`${id}.svg`, out))));
  for (let i = 0; i < todo.length; i += 50) {
    const some = todo.slice(i, i + 50);
    const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'imageinfo', iiprop: 'url|extmetadata', iiextmetadatafilter: 'LicenseShortName|AttributionRequired', titles: some.map(([, [f]]) => `File:${f}`).join('|') });
    const { query } = await (await ask(`https://commons.wikimedia.org/w/api.php?${q}`)).json();
    const real = (t) => { for (const x of [...query.normalized ?? [], ...query.redirects ?? []]) if (x.from === t) t = x.to; return t; };
    for (const [id, [file, , places, slack]] of some) {
      try {
        const info = query.pages.find((p) => p.title === real(`File:${file}`))?.imageinfo?.[0];
        if (!info) throw new Error('no such file');
        const m = info.extmetadata;
        if (!isFree(m)) throw new Error(`not free: ${m.LicenseShortName?.value}`);
        const raw = await (await ask(info.url)).text();
        keep?.(id, raw);
        const svg = clean(raw, places, slack);
        if (svg.length > MOST) throw new Error(`${Math.round(svg.length / 1024)} KB`);
        writeFileSync(new URL(`${id}.svg`, out), svg);
        list[id][1] = m.LicenseShortName.value;
      } catch (e) { left.push(`${id} (${file}): ${e.message}`); }
      await wait(20000); // the server of the pictures asks programs to go slowly
    }
    writeFileSync(LIST, `{\n${Object.entries(list).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
  }
  return left;
}

if (process.argv[1]?.endsWith('flags.mjs')) {
  const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const left = await run(ids, { again: process.argv.includes('--again') });
  console.log(left.length ? `Left out:\n${left.join('\n')}` : 'All flags are there');
}
