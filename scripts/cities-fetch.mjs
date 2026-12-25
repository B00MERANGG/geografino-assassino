// Collects the cities and towns of every country from Wikidata (CC0) for scripts/cities.mjs. Run: node scripts/cities-fetch.mjs FILE [SECONDS], until it says that it is done: it goes on where it stopped.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const F = process.argv[2], out = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : {};
const IDS = JSON.parse(readFileSync(new URL('../src/data/countries.json', import.meta.url), 'utf8')).map((c) => c.id);
/** q: country → item. people: how many live there. found: what came of each search. places: item → [title in the English Wikipedia, English name, classes, gone, position]. */
for (const k of ['q', 'people', 'found', 'places', 'classes', 'about', 'names']) out[k] ??= {};
const t = Date.now(), bad = [];
let saved = t;
const save = () => { writeFileSync(F, JSON.stringify(out)); saved = Date.now(); };
async function sparql(query) {
  for (let k = 0; k < 4 && Date.now() - t < LONGEST + 15000; k++) {
    const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': 'quiz-notes/1.0', Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query }), signal: AbortSignal.timeout(40000) }).catch(() => undefined);
    if (r?.ok) { const j = await r.json().catch(() => undefined); if (j) return j.results.bindings; }
    await new Promise((f) => setTimeout(f, r?.status === 429 ? 1000 * (+r.headers.get('retry-after') || 10) : 1500));
  }
  throw new Error('no answer');
}
/** Stops in time, so that a run is never cut off in the middle; the next one goes on. */
const LONGEST = 1000 * (process.argv[3] ?? 45);
const pool = (jobs, f) => Promise.all([1, 2, 3, 4].map(async () => { for (let x; Date.now() - t < LONGEST && (x = jobs.shift());) try { await f(x); if (Date.now() - saved > 9000) save(); } catch { bad.push(String(x).slice(0, 30)); } }));
const id = (b) => b.value.split('/').pop(), PLAN = 'hint:Query hint:optimizer "None".';
const parts = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const items = (list) => list.map((q) => `wd:${q}`).join(' ');

if (!Object.keys(out.q).length) {
  for (const b of await sparql('SELECT ?c ?i ?p WHERE { ?i wdt:P298 ?c; wdt:P1082 ?p }')) if (IDS.includes(b.c.value)) { out.q[b.c.value] = id(b.i); out.people[b.c.value] = +b.p.value; }
  Object.assign(out.q, { UNK: 'Q1246', NLD: 'Q55', DNK: 'Q35' }); // the countries, not the kingdoms with their islands
}
for (const [c, n] of Object.entries({ UNK: 1.6e6, NLD: 1.8e7, DNK: 6e6 })) out.people[c] ??= n;
const country = Object.fromEntries(Object.entries(out.q).map(([c, q]) => [q, c]));

// Every place with so many people, wherever it is: [item, people, languages, country]. Smaller ones only where the country is small.
const slices = [];
for (let a = 5000; a < 5e7; a = Math.ceil(a * 1.12)) slices.push([a, Math.ceil(a * 1.12)]);
const jobs = [...slices.map(([a, b]) => [`${a}`, `?i wdt:P1082 ?p. hint:Prior hint:rangeSafe true. FILTER(?p>="${a}"^^xsd:decimal && ?p<"${b}"^^xsd:decimal) ?i wikibase:sitelinks ?n. FILTER(?n>=2) ?i wdt:P17 ?c.`]),
  ...IDS.filter((c) => out.people[c] < 5e7).map((c) => [c, `VALUES ?c { wd:${out.q[c]} } ?i wdt:P17 ?c; wdt:P1082 ?p. FILTER(?p>=300 && ?p<5000) ?i wikibase:sitelinks ?n. FILTER(?n>=3)`]),
  // Small and famous.
  ...[300, 600, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500].map((a, i, all) => [`small${a}`, `?i wdt:P1082 ?p. hint:Prior hint:rangeSafe true. FILTER(?p>="${a}"^^xsd:decimal && ?p<"${all[i + 1] ?? 5000}"^^xsd:decimal) ?i wikibase:sitelinks ?n. FILTER(?n>=40) ?i wdt:P17 ?c.`]),
  // Its capitals, of every level, and whatever is called a city, also when nobody wrote down how many people live there.
  ['first', '?t wdt:P279* wd:Q10864048. ?d wdt:P31 ?t. ?d wdt:P36 ?i. ?d wdt:P17 ?c. FILTER NOT EXISTS { ?d wdt:P576 [] } ?i wikibase:sitelinks ?n.'],
  ['first2', `VALUES ?c { ${items(Object.values(out.q))} } ?c wdt:P150 ?d. FILTER NOT EXISTS { ?d wdt:P576 [] } ?d wdt:P36 ?i. ?i wikibase:sitelinks ?n.`],
  ...[['Q13220204', 2], ['Q13221722', 3]].map(([k, n]) => [`second${n}`, `?t wdt:P279* wd:${k}. ?d wdt:P31 ?t. ?d wdt:P36 ?i. FILTER NOT EXISTS { ?d wdt:P576 [] } ?i wikibase:sitelinks ?n. FILTER(?n>=${n}) ?i wdt:P17 ?c. OPTIONAL { ?i wdt:P1082 ?p }`]),
];
await pool(jobs.filter(([k]) => !out.found[k]), async ([k, where]) => {
  const rows = await sparql(`SELECT ?i ?n ?p ?c WHERE { ${PLAN} ${where} }`), best = new Map();
  for (const b of rows) {
    const c = country[id(b.c)], key = `${id(b.i)} ${c}`;
    if (c && !(best.get(key)?.[1] > +(b.p?.value ?? 0))) best.set(key, [id(b.i), Math.round(+(b.p?.value ?? 0)), +b.n.value, c]);
  }
  out.found[k] = [...best.values()];
});
// The same for whatever is called a town, a village and so on, once those classes are known: the second time this runs.
const towns = Object.keys(out.classes).filter((k) => out.classes[k][1] && !out.found[`no people ${k}`]);
await pool(parts(towns, 30), async (p) => {
  const rows = await sparql(`SELECT ?i ?n ?c ?t WHERE { ${PLAN} VALUES ?t { ${items(p)} } ?i wdt:P31 ?t. ?i wikibase:sitelinks ?n. FILTER(?n>=6) FILTER NOT EXISTS { ?i wdt:P1082 [] } ?i wdt:P17 ?c. }`);
  for (const k of p) out.found[`no people ${k}`] = [];
  for (const b of rows) if (country[id(b.c)]) out.found[`no people ${id(b.t)}`].push([id(b.i), 0, +b.n.value, country[id(b.c)]]);
});
save();
console.log('searches', Object.keys(out.found).length, 'of', jobs.length, 'found', Object.values(out.found).reduce((n, l) => n + l.length, 0), 'failed', bad.join(', '));

if (bad.length || !jobs.every(([k]) => out.found[k])) { console.log(`${Math.round((Date.now() - t) / 1000)}s, run it again`); process.exit(); }
const { least, chosen } = await import('./cities.mjs');
const wide = [...new Set(Object.entries(out.found).flatMap(([k, l]) => l.filter(([, people, n, c]) => !people || people >= least(out.people[c]) * 0.6 || n >= 40 || (n >= 20 && people >= 3000) || /^(first|second)/.test(k))).map((x) => x[0]))];
await pool(parts(wide.filter((q) => !out.places[q]), 250), async (p) => {
  const rows = await sparql(`SELECT ?i (SAMPLE(?a0) AS ?a) (SAMPLE(?l0) AS ?l) (GROUP_CONCAT(DISTINCT ?t;separator=" ") AS ?ts) (SAMPLE(?x0) AS ?x) (SAMPLE(?e0) AS ?e) WHERE { VALUES ?i { ${items(p)} } ?i wdt:P31 ?t. OPTIONAL { ?w schema:about ?i; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?a0. } OPTIONAL { ?i rdfs:label ?l0. FILTER(LANG(?l0)="en") } OPTIONAL { ?i wdt:P625 ?x0 } OPTIONAL { ?i wdt:P576 ?e0 } } GROUP BY ?i`);
  for (const q of p) out.places[q] = ['', '', []];
  for (const b of rows) out.places[id(b.i)] = [b.a?.value ?? '', b.l?.value ?? '', b.ts.value.split(' ').map((x) => x.split('/').pop()), b.e ? 1 : 0, /Point\(([-\d.]+) ([-\d.]+)\)/i.exec(b.x?.value ?? '')?.slice(1).map((x) => +(+x).toFixed(2))];
});
save();
console.log('places', wide.filter((q) => out.places[q]).length, 'of', wide.length);
// What kind of place each class is: a settlement or not, and what it is called.
const kinds = [...new Set(Object.values(out.places).flatMap((x) => x[2]))].filter((k) => /^Q\d+$/.test(k) && !out.classes[k]);
await pool(parts(kinds, 250), async (p) => {
  const [names, towns] = await Promise.all([sparql(`SELECT ?t ?l WHERE { VALUES ?t { ${items(p)} } ?t rdfs:label ?l. FILTER(LANG(?l)="en") }`), sparql(`SELECT DISTINCT ?t WHERE { VALUES ?t { ${items(p)} } ?t wdt:P279* wd:Q486972 }`)]);
  const yes = new Set(towns.map((b) => id(b.t)));
  for (const k of p) out.classes[k] = ['', yes.has(k) ? 1 : 0];
  for (const b of names) out.classes[id(b.t)][0] = b.l.value;
});
save();
// What the rest of them are in a few words: "town and local government area in Nigeria".
const unsure = [];
chosen(out, unsure);
await pool(parts([...new Set(unsure)].filter((q) => out.about[q] === undefined), 400), async (p) => {
  const rows = await sparql(`SELECT ?i ?d WHERE { VALUES ?i { ${items(p)} } ?i schema:description ?d. FILTER(LANG(?d) = "en") }`);
  for (const q of p) out.about[q] = '';
  for (const b of rows) out.about[id(b.i)] = b.d.value;
});
save();
// The names in other languages, for the places that end up in a list: "en:Rome|it:Roma|own:Roma|or:Eternal City".
const all = chosen(out).map((x) => x.q), LANGS = 'en fr es de it pt ar nl tr pl';
await pool(parts(all.filter((q) => out.names[q] === undefined), 200), async (p) => {
  const rows = await sparql(`SELECT ?i (GROUP_CONCAT(DISTINCT ?x;separator="|") AS ?xs) WHERE { VALUES ?i { ${items(p)} } { ?i rdfs:label ?l. FILTER(LANG(?l) IN (${LANGS.split(' ').map((l) => `"${l}"`).join(',')})) BIND(CONCAT(LANG(?l), ":", STR(?l)) AS ?x) } UNION { ?i skos:altLabel ?l. FILTER(LANG(?l) = "en") BIND(CONCAT("or:", STR(?l)) AS ?x) } UNION { ?i wdt:P1448|wdt:P1705 ?l. BIND(CONCAT("own:", STR(?l)) AS ?x) } } GROUP BY ?i`);
  for (const q of p) out.names[q] = '';
  for (const b of rows) out.names[id(b.i)] = b.xs.value;
});
save();
console.log(`${Math.round((Date.now() - t) / 1000)}s`, Object.keys(out.classes).length, 'classes', all.filter((q) => out.names[q] !== undefined).length, 'of', all.length, 'places with names', bad.length || all.some((q) => out.names[q] === undefined) ? `run it again ${bad.join(', ')}` : 'done');
