// Makes the long lists of landmarks: src/data/landmarks.json, and a file for each question in src/data/landmarks/. Run `node scripts/landmarks-fetch.mjs FILE` first, then
// `node scripts/landmarks.mjs FILE`. The lists written by hand in src/questions.ts stay in front, in their own order.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import { createServer } from 'vite';

const { ids, info, kinds, at } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const INDEX = new URL('../src/data/landmarks.json', import.meta.url);
writeFileSync(INDEX, '{ "files": {}, "fresh": [] }\n'); // so that only the lists written by hand are read
const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
const { prompts } = await vite.ssrLoadModule('/src/questions.ts');
const { normalize } = await vite.ssrLoadModule('/src/normalize.ts');
const { countries, byId } = await vite.ssrLoadModule('/src/world.ts');
await vite.close();

const NOUN = { castle: 'Castle', palace: 'Palace', museum: 'Museum', church: 'Church', mosque: 'Mosque', temple: 'Temple', bridge: 'Bridge', tower: 'Tower', ruin: 'Archaeological site', stadium: 'Stadium', monument: 'Landmark', place: 'Place to visit', volcano: 'Volcano', waterfall: 'Waterfall', cave: 'Cave', park: 'National park', beach: 'Beach', lake: 'Lake', mountain: 'Mountain', rock: 'Rock formation', gorge: 'Gorge', glacier: 'Glacier' };
const THE = new Set(['USA', 'GBR', 'NLD', 'ARE', 'PHL', 'BHS', 'DOM', 'MDV']);
const inThe = (id) => (THE.has(id) ? 'the ' : '') + byId.get(id).name;
/** Not something to see today, or not a sight at all. */
const SHIP = /\b(ship|liner|cruiser|destroyer|submarine|battleship|frigate|shipwreck|steamship)\b/i;
const GONE = /\b(demolished|destroyed|defunct|ruined stadium|planned|proposed|under construction|cancelled|unbuilt|was an?|lost|closed)\b/i;
const TOWN = /\b(municipality|human settlement|commune|town|village|city|capital|neighbou?rhood|district|suburb|comune|prefecture|province|metropolis|quarter|parish|company|organi[sz]ation|club|university|school|college|battle|event|regulator|project|camp|prison|cemetery for|list of|wikimedia|human)\b(?! (hall|gate|wall|walls|palace|park|museum|castle|center|centre|square|church|ruins?|of the dead)\b)/i;
const SIGHT = /\b(in|near|on|of|at|from)\b/i; // a place "in a city" is fine, a city is not
const isTown = (d) => TOWN.test(d.split(SIGHT)[0]);
const VAGUE = /^(cultural property|cultural heritage|geographical object|museum|castle|building|church|structure|heritage|monument|historic|property|architectural structure|tourist attraction|archaeological site|stadium|football stadium|palace|mountain|lake|bridge|tower|park|human)\b[^,]{0,18}$|cultural property|cultural heritage site|wikidata|disambiguation|^\S+( \S+)?$/i;
const LONE = new Set('castle cathedral museum palace church mosque temple bridge tower stadium lake mountain volcano park square beach cave fort fortress citadel catedral museo castillo palacio iglesia puente torre plaza parque chateau musee cathedrale eglise pont tour dom schloss museum kirche brucke turm rathaus castello palazzo duomo basilica chiesa ponte castelo igreja oldtown grandmosque greatmosque nationalmuseum royalpalace opera operahouse zoo theatre theater arena casino monastery abbey nationalpark botanicalgarden amphitheatre arboretum acropolis aqueduct aquarium observatory pantheon'.split(' '));

const world = JSON.parse(readFileSync(new URL('../src/data/world-2.json', import.meta.url), 'utf8'));
const syria = feature(world, world.objects.countries.geometries.find((g) => g.properties.c === 'SYR'));
const exact = new Map(), kindsOf = new Map(), classes = new Map(), fame = new Map();
for (const [k, list] of Object.entries(kinds)) for (const q of list) for (const [i, n] of ids[q] ?? []) {
  if (!/^(wide|heritage|icons)/.test(q)) (exact.get(i) ?? exact.set(i, new Set()).get(i)).add(k);
  (kindsOf.get(i) ?? kindsOf.set(i, new Set()).get(i)).add(k);
  (classes.get(i) ?? classes.set(i, new Set()).get(i)).add(q);
  fame.set(i, n);
}
/** Loved by the people who write Wikipedia more than by anybody else. */
const OVERRATED = /^(Wikipedia Monument|Château de Montsoreau|Ain-Diab Circuit)/;
const HERITAGE = new Set(ids.heritage.map(([q]) => q)), ICONS = new Set([...ids.icons.map(([q]) => q), ...Object.keys(info).filter((i) => ['Ctesiphon', 'Casbah of Algiers', 'Dead Sea', 'Jericho'].includes(info[i]?.t))]);
/** Places of mourning have no business in a game that jokes. */
const GRIEF = /concentration camp|extermination|massacre|genocide|killing field|holocaust|execution|nazi|war crime|victims|persecuted|train bombing|mass grave|slave market/i;
/** Names people really type that Wikidata doesn't list as such. */
const ALSO = { 'Kutubiyya Mosque': 'Koutoubia|Koutoubia Mosque', 'Cité de Carcassonne': 'Carcassonne', 'Hobbiton Movie Set': 'Hobbiton', 'Obelisco de Buenos Aires': 'Obelisco|Obelisk', 'The Little Mermaid': 'Little Mermaid', 'Wawel Castle': 'Wawel', 'Ha Long Bay': 'Halong Bay|Ha Long' };
const upper = (t) => t && t[0].toUpperCase() + t.slice(1);
const places = [];
for (const [i, x] of Object.entries(info)) {
  if (!x || !kindsOf.has(i)) continue;
  let lands = x.c.split(' '), note = x.d.replace(/\s*\(.*?\)/g, '').trim();
  const kind = [...kindsOf.get(i)];
  if (SHIP.test(x.d) && !kind.includes('museum')) continue;
  if (GRIEF.test(`${x.t} ${x.d}`)) continue;
  // Ruins ended long ago and are still there to see; a stadium that was pulled down is not. A living city is not a sight.
  const old = kind.includes('ruin') || HERITAGE.has(i);
  if (!ICONS.has(i)) {
    if (isTown(note) && !/ancient|archaeolog|ruin|abandoned|roman|inca|maya|medieval|historical city|fortified/i.test(x.d)) continue;
    if (!old && (x.g || GONE.test(x.d) || (/\bformer\b/i.test(x.d) && !kind.some((k) => ['castle', 'palace', 'church', 'mosque', 'temple'].includes(k))))) continue;
    if (HERITAGE.has(i) && (x.t.length > 45 || lands.length > 2)) continue;
  }
  if (/^(List of|History of|University|Architecture of)/.test(x.t)) continue;
  // One country on this map.
  if (lands.includes('ISR')) {
    if (lands.includes('SYR') || (at[i] && geoContains(syria, at[i]))) lands = ['SYR'];
    else { lands = ['PSE', ...lands.filter((l) => l !== 'ISR' && l !== 'PSE')]; if (!ICONS.has(i) && kind.every((k) => ['stadium', 'tower', 'museum', 'place', 'palace', 'monument', 'park'].includes(k))) continue; }
  }
  if (/israel|tel aviv|settlement/i.test(x.t)) continue;
  if (/israel|tel aviv/i.test(note)) note = '';
  if (lands.includes('UKR')) lands = lands.filter((l) => l !== 'RUS');
  lands = lands.filter((l) => byId.has(l));
  if (!lands.length) continue;
  if (lands[0] === 'SYR' && /palestin/i.test(note)) note = '';
  if (!note || VAGUE.test(note) || note.length > 95 || note.length < 9) note = `${NOUN[kind.find((k) => x.t.toLowerCase().includes(NOUN[k].toLowerCase())) ?? kind[0]]} in ${inThe(lands[0])}`;
  const full = x.t.replace(/'/g, '’').replace(/\s*\((?!.*(?:19|20)\d\d).*?\)$/, '').replace(/\s*\(.*?\)$/, '');
  const short = full.includes(', ') ? full.split(', ')[0] : full;
  places.push({ i, full, short, lands, note: upper(note).replace(/\.$/, ''), kind: new Set(kind), exact: exact.get(i) ?? new Set(), cls: classes.get(i), n: fame.get(i) * (OVERRATED.test(x.t) ? 0.3 : kind.every((k) => k === 'stadium') ? 0.7 : 1), raw: x.d, also: `${ALSO[x.t] ?? ''}|${x.x}`.split('|').filter((a) => a && !/israel/.test(normalize(a))) });
}
places.sort((a, b) => b.n - a.n || a.full.localeCompare(b.full));

const cityOf = (re) => (p) => re.test(`${p.raw} ${p.full}`) && !/\bnear\b/.test(p.raw);
const NYC = /New York City|Manhattan|Brooklyn|\bQueens\b|the Bronx|Staten Island/;
const every = (...ks) => (p) => ks.some((k) => p.exact.has(k));
const inLand = (id) => (p) => p.lands.includes(id);
/** Small football grounds would crowd out the rest. */
const land = (id) => (p) => p.lands.includes(id) && !(p.n < 20 && [...p.kind].every((k) => k === 'stadium'));
const both = (a, b) => (p) => a(p) && b(p);
const cls = (...qs) => (p) => qs.some((q) => p.cls.has(q));
const HIMALAYA = new Set(['NPL', 'BTN', 'IND', 'PAK', 'CHN']);
/** question: [which places, how famous at least, how many at most] */
const RULES = {
  'Something to see in Paris': [both(inLand('FRA'), cityOf(/\bParis\b/)), 8, 250],
  'Something to see in London': [both(inLand('GBR'), cityOf(/\bLondon\b/)), 8, 250],
  'Something to see in Rome or the Vatican': [(p) => p.lands.includes('VAT') || (p.lands.includes('ITA') && cityOf(/\bRome\b(?! metropolitan)/)(p)), 8, 250],
  'Something to see in New York City': [both(inLand('USA'), cityOf(NYC)), 8, 250],
  'A famous museum': [both(every('museum'), (p) => /museum|muse[eou]|galler|pinacot|collection|hermitage|kunst/i.test(`${p.full} ${p.raw}`)), 20, 250],
  'A famous bridge': [both(every('bridge'), (p) => !p.cls.has('Q474') || p.cls.has('Q12280')), 15, 250],
  'A famous tower or skyscraper': [both(every('tower'), (p) => !p.cls.has('Q39715')), 18, 250],
  'A famous castle, palace or fort': [every('castle', 'palace'), 22, 300],
  'A famous church, mosque, temple or shrine': [every('church', 'mosque', 'temple'), 25, 300],
  'An ancient city or ruin': [every('ruin'), 22, 300],
  'A famous stadium': [every('stadium'), 28, 250],
  'A famous statue': [cls('Q179700'), 8, 200],
  'A famous square': [cls('Q174782'), 10, 200],
  'A famous tomb, mausoleum or cemetery': [cls('Q162875', 'Q39614', 'Q381885'), 12, 200],
  'A volcano': [every('volcano'), 15, 250],
  'A famous waterfall': [every('waterfall'), 10, 200],
  'A famous cave': [every('cave'), 10, 200],
  'A national park': [every('park'), 15, 300],
  'A lake': [every('lake'), 22, 300],
  'A lake in Europe': [both(every('lake'), (p) => p.lands.every((l) => byId.get(l).continent === 'Europe' && l !== 'RUS')), 18, 250],
  'A famous beach': [every('beach'), 8, 150],
  'A mountain that isn’t in the Himalayas': [both(every('mountain'), (p) => !p.lands.some((l) => HIMALAYA.has(l))), 32, 300],
};
const SEEN = { Egypt: 'EGY', Türkiye: 'TUR', Spain: 'ESP', China: 'CHN', India: 'IND', Germany: 'DEU', Greece: 'GRC', Japan: 'JPN', Mexico: 'MEX', Australia: 'AUS', Brazil: 'BRA', Portugal: 'PRT', 'the United Arab Emirates': 'ARE', 'the Netherlands': 'NLD' };
for (const [name, id] of Object.entries(SEEN)) RULES[prompts.find((p) => p.kind.endsWith(` in ${name}`) && /^(Something to see|A landmark)/.test(p.kind)).kind] = [land(id), 8, 400];
RULES['A landmark in the United States, but not in New York'] = [both(land('USA'), (p) => !NYC.test(p.raw) && !/New York/.test(`${p.raw} ${p.full}`)), 14, 400];
const covered = new Set([...Object.values(SEEN), 'USA']);
const fresh = [];
for (const c of countries) {
  if (covered.has(c.id) || places.filter(inLand(c.id)).length < 90) continue;
  const text = `A landmark in ${inThe(c.id)}`;
  fresh.push([text, c.id]);
  RULES[text] = [land(c.id), 8, 400];
}

const FOLDER = new URL('../src/data/landmarks/', import.meta.url);
rmSync(FOLDER, { recursive: true, force: true });
mkdirSync(FOLDER, { recursive: true });
const files = {}, sizes = [];
const GENERIC_TEXT = /^(the|mount|mt|lake) /i;
const bare = (t) => normalize(t.replace(GENERIC_TEXT, ''));
/** Every spelling, the shown name first. */
const spellings = (p) => [...new Set([p.full, p.short, ...p.also, ...p.also.filter((a) => a.includes(', ')).map((a) => a.split(', ')[0])].flatMap((a) => [normalize(a.replace(/\s*\(.*?\)/g, '')), bare(a.replace(/\s*\(.*?\)/g, ''))]))].filter((k) => k.length > 2 && !LONE.has(k));
const cities = new Set(countries.flatMap((c) => [...c.keys, ...c.capitalKeys]));
for (const [text, [test, least, most]] of Object.entries(RULES)) {
  const also = {};
  const prompt = prompts.find((p) => p.kind === text), byHand = prompt?.answers ?? [];
  const names = new Map(byHand.map((a) => [normalize(a.name), a.id]));
  const owner = new Map(byHand.flatMap((a) => a.keys.map((k) => [k, a.id]))), merged = new Set(), out = [];
  for (const p of places) {
    if (p.n < least || out.length >= most || !test(p)) continue;
    const keys = spellings(p).filter((k) => !cities.has(k));
    const hand = keys.map((k) => owner.get(k)).find((id) => id && names.has(normalize(id)))
      ?? names.get(normalize(p.short.replace(/^(cave|cathedral|palace|castle|monastery|museum|temple|basilica|church|city|ruins) of (the )?/i, '')));
    if (hand && !merged.has(hand)) { // the same place: keep the answer we had, and take its other spellings
      merged.add(hand);
      const more = keys.filter((k) => !owner.has(k));
      for (const k of more) owner.set(k, hand);
      if (more.length) also[hand] = more.join('|');
      continue;
    }
    const a = normalize(p.short), b = normalize(p.full);
    const name = !owner.has(a) && !LONE.has(a) && !cities.has(a) ? p.short : !owner.has(b) && !LONE.has(b) && !cities.has(b) ? p.full : undefined;
    if (!name) continue;
    const free = keys.filter((k) => !owner.has(k));
    for (const k of new Set([normalize(name), ...free])) owner.set(k, p.i);
    out.push([name, p.note, p.lands[0], free.filter((k) => k !== normalize(name)).slice(0, 40).join('|')]);
  }
  const file = text.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/^(a|an) |something to see in |landmark in |famous /g, '').trim().replace(/ +/g, '-');
  if (Object.values(files).includes(file)) throw new Error(`two files called ${file}`);
  const done = JSON.stringify({ also, more: out });
  if (/israel|tel aviv/i.test(done)) throw new Error(`a name that must not appear, in ${file}`);
  writeFileSync(new URL(`${file}.json`, FOLDER), done.replace(/\],\[/g, '],\n['));
  files[text] = file;
  sizes.push([file, byHand.length, byHand.length + out.length, done.length]);
}
writeFileSync(INDEX, `${JSON.stringify({ files, fresh }, null, 1)}\n`);
console.log(sizes.map(([f, a, b, n]) => `${f} ${a}>${b} (${Math.round(n / 1024)}K)`).join(', '));
console.log(`${sizes.length} lists, ${fresh.length} new questions, ${sizes.reduce((n, x) => n + x[2] - x[1], 0)} answers added`);
