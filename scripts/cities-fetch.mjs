// Collects the cities of every country from Wikidata (CC0) for scripts/cities.mjs. Run: node scripts/cities-fetch.mjs FILE. Goes on where it stopped.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const F = process.argv[2], out = existsSync(F) ? JSON.parse(readFileSync(F, 'utf8')) : { q: {}, c: {} };
const IDS = JSON.parse(readFileSync(new URL('../src/data/countries.json', import.meta.url), 'utf8')).map((c) => c.id);
out.classes ??= {}; out.names ??= {}; out.at ??= {};
const save = () => writeFileSync(F, JSON.stringify(out)), t = Date.now(), bad = [];
async function sparql(query) {
  for (let k = 0; k < 4; k++) {
    const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': 'quiz-notes/1.0', Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query }), signal: AbortSignal.timeout(65000) }).catch(() => undefined);
    if (r?.ok) return (await r.json()).results.bindings;
    await new Promise((f) => setTimeout(f, r?.status === 429 ? 8000 : 1500));
  }
  throw new Error('no answer');
}
const pool = (jobs, f) => Promise.all([1, 2, 3, 4, 5].map(async () => { for (let x; (x = jobs.shift());) try { await f(x); } catch { bad.push(String(x).slice(0, 30)); } }));
const id = (b) => b.value.split('/').pop();
const parts = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

if (!Object.keys(out.q).length) { for (const b of await sparql('SELECT ?c ?i WHERE { ?i wdt:P298 ?c }')) out.q[b.c.value] = id(b.i); Object.assign(out.q, { UNK: 'Q1246', NLD: 'Q55', DNK: 'Q35' }); } // the countries, not the kingdoms with their islands
/** Where every village has its page in dozens of languages, only the better known places are asked for. */
const MANY = new Set('USA ITA DEU ESP GBR CHN IND RUS JPN BRA UKR POL TUR IRN MEX NLD AUT CHE ROU HUN SVK CZE BEL SWE NOR PHL IDN CAN AUS ARG'.split(' '));
await pool(IDS.filter((c) => !out.c[c] && out.q[c]), async (c) => {
  const least = c === 'FRA' ? 55 : MANY.has(c) ? 30 : 12;
  const rows = await sparql(`SELECT ?i ?n (MAX(?p0) AS ?p) (SAMPLE(?a0) AS ?a) (GROUP_CONCAT(DISTINCT ?t;separator=" ") AS ?ts) WHERE { ?i wdt:P17 wd:${out.q[c]}; wdt:P1082 ?p0; wikibase:sitelinks ?n; wdt:P31 ?t. FILTER(?n>=${least}) ?w schema:about ?i; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?a0. } GROUP BY ?i ?n`);
  out.c[c] = rows.map((b) => [id(b.i), b.a.value, +b.n.value, Math.round(+b.p.value), b.ts.value.split(' ').map((x) => x.split('/').pop())]);
  save();
});
// What kind of place each class is: a settlement or not, and what it is called.
const kinds = [...new Set(Object.values(out.c).flat().flatMap((x) => x[4]))].filter((k) => /^Q\d+$/.test(k) && !out.classes[k]);
await pool(parts(kinds, 250), async (p) => {
  const values = p.map((k) => `wd:${k}`).join(' ');
  const [names, towns] = await Promise.all([sparql(`SELECT ?t ?l WHERE { VALUES ?t { ${values} } ?t rdfs:label ?l. FILTER(LANG(?l)="en") }`), sparql(`SELECT DISTINCT ?t WHERE { VALUES ?t { ${values} } ?t wdt:P279* wd:Q486972 }`)]);
  const yes = new Set(towns.map((b) => id(b.t)));
  for (const k of p) out.classes[k] = ['', yes.has(k) ? 1 : 0];
  for (const b of names) out.classes[id(b.t)][0] = b.l.value;
});
save();
// The names in other languages, for the places that can end up in a list.
const { chosen } = await import('./cities.mjs');
const all = chosen(out).map((x) => x.q), want = all.filter((q) => !out.names[q]);
await pool(parts(want, 200), async (p) => {
  const rows = await sparql(`SELECT ?i (GROUP_CONCAT(DISTINCT ?l;separator="|") AS ?ls) WHERE { VALUES ?i { ${p.map((q) => `wd:${q}`).join(' ')} } { ?i rdfs:label ?l. FILTER(LANG(?l) IN ("en","fr","es","de","it","pt","nl","tr","pl","ar")) } UNION { ?i skos:altLabel ?l. FILTER(LANG(?l)="en") } UNION { ?i wdt:P1448 ?l } } GROUP BY ?i`);
  for (const b of rows) out.names[id(b.i)] = b.ls.value;
});
// Where they are, for the continent.
await pool(parts(all.filter((q) => !out.at[q]), 400), async (p) => {
  for (const b of await sparql(`SELECT ?i (SAMPLE(?a0) AS ?a) WHERE { VALUES ?i { ${p.map((q) => `wd:${q}`).join(' ')} } ?i wdt:P625 ?a0 } GROUP BY ?i`)) out.at[id(b.i)] = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(b.a.value)?.slice(1).map((x) => +(+x).toFixed(2));
});
save();
console.log(`${Math.round((Date.now() - t) / 1000)}s`, Object.keys(out.c).length, 'countries', Object.keys(out.classes).length, 'classes', Object.keys(out.names).length, 'of', chosen(out).length, 'places with names; failed', bad.join(', '));
