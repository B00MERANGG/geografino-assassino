// One line about every answer of the expedition that isn't a country, from Wikipedia's short descriptions.
// Run `node scripts/notes.mjs` after adding questions, then read what it prints: those answers got no line.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const OUT = new URL('../src/data/notes.json', import.meta.url);
const CACHE = process.argv[2]; // optional file to keep the answers of Wikipedia between runs
const cache = CACHE && existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
const { prompts } = await vite.ssrLoadModule('/src/questions.ts');
const { byId } = await vite.ssrLoadModule('/src/world.ts');
const { PAGES, FITS, MORE, OWN, RIGHT } = await vite.ssrLoadModule('/scripts/notes-pages.ts');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(params) {
  const url = `https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'description', redirects: '1', ...params })}`;
  if (cache[url]) return cache[url];
  for (let i = 0; i < 6; i++) {
    await sleep(1000); // one question a second: Wikipedia turns away anyone who asks faster
    const res = await fetch(url, { headers: { 'User-Agent': 'quiz-notes/1.0' } }).catch((e) => ({ status: e.message }));
    if (res.ok) {
      cache[url] = await res.json();
      if (CACHE) writeFileSync(CACHE, JSON.stringify(cache));
      return cache[url];
    }
    const wait = Number(res.headers?.get('retry-after')) || 15 * (i + 1);
    console.log(`Wikipedia said ${res.status}, waiting ${wait} s`);
    await sleep(wait * 1000);
  }
  throw new Error(`Wikipedia did not answer: ${url}`);
}
const vague = (d) => !d || /^(topics|wikimedia|index of|name list|surname|given name|list of)|same term|disambiguation|family name/i.test(d);

const own = prompts.filter((p) => p.kind.includes(' '));
const jobs = own.flatMap((p) => p.answers.map((a) => ({ kind: p.kind, id: a.id, land: a.flag && byId.get(a.flag)?.name, title: PAGES[`${p.kind}|${a.id}`] ?? PAGES[a.id] ?? a.name.replace(/’/g, "'") })));
const fits = (j, d) => !vague(d) && (RIGHT.has(`${j.kind}|${j.id}`) || (FITS.find(([k]) => j.kind.includes(k))?.[1] ?? /./).test(d));

const found = new Map();
function absorb(part, q) {
  const next = new Map([...q.normalized ?? [], ...q.redirects ?? []].map((r) => [r.from, r.to]));
  const page = new Map(q.pages.map((p) => [p.title, p.description]));
  for (const t of part) { let x = t; for (let n = 0; next.has(x) && n < 4; n++) x = next.get(x); found.set(t, page.get(x)); }
}
for (const [url, answer] of Object.entries(cache)) { // whatever was asked before need not be asked again
  const part = new URL(url).searchParams.get('titles')?.split('|');
  if (part && answer.query) absorb(part, answer.query);
}
async function look(all) {
  const titles = [...new Set(all)].filter((t) => !found.has(t));
  for (let i = 0; i < titles.length; i += 50) {
    const part = titles.slice(i, i + 50);
    absorb(part, (await ask({ titles: part.join('|') })).query);
  }
}
/** Other exact titles to try. No searching: a guess could describe the wrong thing. */
const others = (j) => (MORE.find(([k]) => j.kind.includes(k))?.[1] ?? []).map((m) => m.replace('*', j.id)).concat(j.land ? [`${j.id}, ${j.land}`, `${j.id} (${j.land})`] : []);
await look(jobs.map((j) => j.title));
await look(jobs.filter((j) => !fits(j, found.get(j.title))).flatMap(others));
const notes = {}, guessed = [], none = [];
for (const j of jobs) {
  const own = OWN[`${j.kind}|${j.id}`];
  if (own !== undefined) { if (own) (notes[j.kind] ??= {})[j.id] = own; continue; }
  const title = [j.title, ...others(j)].find((t) => fits(j, found.get(t)));
  if (!title) { none.push(`${j.kind}|${j.id} (${found.get(j.title) ?? 'no page'})`); continue; }
  let d = found.get(title);
  // "Siam: country in Southeast Asia" says nothing: tell what it is called now.
  if (j.kind.startsWith('An old name of a country') && /^(Island |African island )?country in/i.test(d) && !/\d/.test(d)) d = `Today’s ${j.land}`;
  if (title !== j.title) guessed.push(`${j.kind.slice(0, 22)}|${j.id} > ${title}: ${d}`);
  (notes[j.kind] ??= {})[j.id] = d[0].toUpperCase() + d.slice(1);
}
writeFileSync(OUT, `${JSON.stringify(notes, null, 1)}\n`);
if (CACHE) writeFileSync(CACHE, JSON.stringify(cache));
console.log(`${jobs.length} answers, ${guessed.length} found under another title, ${none.length} without a line`);
if (CACHE) writeFileSync(`${CACHE}.txt`, `${guessed.join('\n')}\n\nNONE\n${none.join('\n')}\n`);
else console.log(none.join('\n'));
await vite.close();
