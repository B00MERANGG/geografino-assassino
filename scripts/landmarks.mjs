// Makes the long lists of landmarks, nature and lore: src/data/landmarks.json, and a file for each question in src/data/landmarks/. Run `node scripts/landmarks-fetch.mjs FILE`
// first, then `node scripts/landmarks.mjs FILE`. The lists written by hand in src/questions.ts and src/batch-1.ts stay in front, in their own order.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import { createServer } from 'vite';
import { DROP, EXTRA, SAY } from './landmarks-names.mjs';

const { ids, kinds, facts, small, said } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const INDEX = new URL('../src/data/landmarks.json', import.meta.url);
const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
const { plain, prompts } = await vite.ssrLoadModule('/src/questions.ts'); // before `fill`, so only the answers written by hand
const { normalize } = await vite.ssrLoadModule('/src/normalize.ts');
const { countries, byId } = await vite.ssrLoadModule('/src/world.ts');
await vite.close();

const NOUN = { castle: 'Castle', palace: 'Palace', museum: 'Museum', church: 'Church', mosque: 'Mosque', temple: 'Temple', bridge: 'Bridge', tower: 'Tower', ruin: 'Archaeological site', stadium: 'Stadium', monument: 'Landmark', place: 'Place to visit', volcano: 'Volcano', waterfall: 'Waterfall', cave: 'Cave', park: 'National park', beach: 'Beach', lake: 'Lake', mountain: 'Mountain', rock: 'Rock formation', gorge: 'Gorge', glacier: 'Glacier',
  library: 'Library', market: 'Market', dam: 'Dam', island: 'Island', group: 'Group of islands', range: 'Mountain range', desert: 'Desert', gulf: 'Bay', strait: 'Strait', canal: 'Canal', canyon: 'Canyon', valley: 'Valley', peninsula: 'Peninsula', river: 'River', street: 'Street', trail: 'Trail', dish: 'Dish', drink: 'Drink', dance: 'Dance', clothes: 'Traditional clothing' };
const THE = new Set(['USA', 'GBR', 'NLD', 'ARE', 'PHL', 'BHS', 'DOM', 'MDV', 'CAF', 'GMB', 'COM', 'SLB', 'MHL', 'COG']);
const inThe = (id) => (THE.has(id) ? 'the ' : '') + byId.get(id).name;
/** Never built. */
const DREAM = new Set(['X-Seed 4000']);
/** Not something to see today, or not a sight at all. */
const SHIP = /\b(ship|liner|cruiser|destroyer|submarine(?! \w)|battleship|frigate|shipwreck|steamship)\b/i;
const GONE = /\b(demolished|destroyed|defunct|ruined stadium|planned|proposed|under construction|cancelled|unbuilt|was an?|lost|closed)\b/i;
const TOWN = /\b(municipality|human settlement|commune|town|village|city|capital|neighbou?rhood|district|suburb|comune|prefecture|province|metropolis|quarter|parish|company|organi[sz]ation|club|university|school|college|battle|event|regulator|project|camp|prison|cemetery for|list of|wikimedia|human)\b(?! (hall|gate|wall|walls|palace|park|museum|castle|center|centre|square|church|ruins?|of the dead)\b)/i;
const SIGHT = /\b(in|near|on|of|at|from)\b/i; // a place "in a city" is fine, a city is not
const isTown = (d) => TOWN.test(d.split(SIGHT)[0]);
const VAGUE = /^(cultural property|cultural heritage|geographical object|museum|castle|building|church|structure|heritage|monument|historic|property|architectural structure|tourist attraction|archaeological site|stadium|football stadium|palace|mountain|lake|bridge|tower|park|human)\b[^,]{0,18}$|cultural property|cultural heritage site|wikidata|disambiguation|^\S+( \S+)?$/i;
const LONE = new Set('castle cathedral museum palace church mosque temple bridge tower stadium lake mountain volcano park square beach cave fort fortress citadel catedral museo castillo palacio iglesia puente torre plaza parque chateau musee cathedrale eglise pont tour dom schloss museum kirche brucke turm rathaus castello palazzo duomo basilica chiesa ponte castelo igreja oldtown grandmosque greatmosque nationalmuseum royalpalace opera operahouse zoo theatre theater arena casino monastery abbey nationalpark botanicalgarden amphitheatre arboretum acropolis aqueduct aquarium observatory pantheon'.split(' '));

/** What has no place on this map. */
const BAD = /israel|tel.?aviv|zionis|mount herzl|إسرائيل|اسرائيل|تل أبيب|تل ابيب/i, bad = (t) => BAD.test(t) || /israel|telaviv/.test(normalize(t));

const world = JSON.parse(readFileSync(new URL('../src/data/world-2.json', import.meta.url), 'utf8'));
const shapes = new Map(world.objects.countries.geometries.map((g) => [g.properties.c, feature(world, g)])), syria = shapes.get('SYR');
/** Nationalities that don't look like the name of the country. */
const PEOPLE = { FRA: 'french|paris', GBR: 'british|english|england|scottish|scotland|welsh|wales|uk', USA: 'american|united states|u\\.?s\\.?|hawaii(an)?', NLD: 'dutch|netherlands|holland', DEU: 'german|bavarian', CHE: 'swiss', DNK: 'danish', SWE: 'swedish', NOR: 'norwegian', FIN: 'finnish', POL: 'polish', ESP: 'spanish|catalan|basque|galician|andalusian', PRT: 'portuguese', IRL: 'irish', GRC: 'greek|crete', TUR: 'turkish|turkey|türkiye', HUN: 'hungarian', CZE: 'czech', SVK: 'slovak', UKR: 'ukrainian', BEL: 'belgian', ITA: 'italian|sicilian|venetian|neapolitan', ISL: 'icelandic', PHL: 'filipino|philippine|philippines', THA: 'thai', LAO: 'lao|laotian', MMR: 'burmese|burma', CHN: 'chinese|cantonese|tibetan|tibet|hong kong', TWN: 'taiwanese', KOR: 'korean', PRK: 'north korean', JPN: 'japanese|okinawan', VNM: 'vietnamese', PSE: 'palestinian', IRQ: 'iraqi', YEM: 'yemeni', SAU: 'saudi', ARE: 'emirati', AFG: 'afghan', UZB: 'uzbek', KAZ: 'kazakh', KGZ: 'kyrgyz', TJK: 'tajik', TKM: 'turkmen', CIV: 'ivorian|ivory coast', COD: 'democratic republic of the congo', COG: 'republic of the congo', CPV: 'cape verdean', ARG: 'argentine|argentinian', PER: 'peruvian', MEX: 'mexican', BRA: 'brazilian', CUB: 'cuban', NZL: 'māori|maori', DOM: 'dominican republic', MDG: 'malagasy', LSO: 'basotho', BGD: 'bengali', UNK: 'kosovo' };
const naming = countries.map((c) => [c.id, new RegExp(`\\b(${c.name.replace(/\W/g, '.')}(n|an|ian|i|ese|ish)?${PEOPLE[c.id] ? `|${PEOPLE[c.id]}` : ''})(?![\\p{L}])`, 'iu')]);
/** Countries named in a description, in the order it names them. */
const named = (t) => naming.map(([id, re]) => [id, t.search(re)]).filter(([, at]) => at >= 0).sort((a, b) => a[1] - b[1]).map(([id]) => id);
const exact = new Map(), kindsOf = new Map(), classes = new Map();
const note = (map, i, x) => (map.get(i) ?? map.set(i, new Set()).get(i)).add(x);
for (const [k, list] of Object.entries(kinds)) for (const q of list) for (const [i] of ids[q] ?? []) {
  if (!/^(wide|heritage|icons)/.test(q)) note(exact, i, k);
  note(kindsOf, i, k);
  note(classes, i, q);
}
/** What people say, looked up in Wikipedia: question → item → the ways they say it. */
const saidOf = new Map(Object.entries(said).map(([kind, list]) => { const m = new Map(); for (const [text, i] of Object.entries(list)) if (i) note(m, i, text); return [kind, m]; }));
const wanted = new Set([...saidOf.values()].flatMap((m) => [...m.keys()]));
/** Loved by the people who write Wikipedia more than by anybody else. */
const OVERRATED = /^(Wikipedia Monument|Château de Montsoreau|Ain-Diab Circuit)/;
const HERITAGE = new Set(ids.heritage.map(([q]) => q)), ICONS = new Set([...ids.icons.map(([q]) => q), ...wanted, ...Object.keys(facts).filter((i) => ['Ctesiphon', 'Casbah of Algiers', 'Dead Sea', 'Jericho'].includes(facts[i].t))]);
/** Places of mourning have no business in a game that jokes. */
const GRIEF = /kurapaty|bab[iy]n? yar|concentration camp|extermination|massacre|genocide|killing field|holocaust|execution|nazi|war crime|victims|persecuted|train bombing|mass grave|slave market|slave trade/i;
/** Names people really type that Wikidata doesn't list as such. */
const ALSO = { 'Kutubiyya Mosque': 'Koutoubia|Koutoubia Mosque', 'Cité de Carcassonne': 'Carcassonne', 'Hobbiton Movie Set': 'Hobbiton', 'Obelisco de Buenos Aires': 'Obelisco|Obelisk', 'The Little Mermaid': 'Little Mermaid', 'Wawel Castle': 'Wawel', 'Ha Long Bay': 'Halong Bay|Ha Long' };
/** Kinds that aren't sights: nature, food, people. The rules for sights (still standing, not a town) are not for them. */
const WILD = new Set(['sea', 'island', 'group', 'range', 'desert', 'gulf', 'strait', 'canal', 'canyon', 'valley', 'peninsula', 'river', 'street', 'explorer', 'former', 'dish', 'drink', 'dance', 'clothes', 'trail', 'alps']);
const MADE = new Set(['dish', 'drink', 'dance', 'clothes']);
const MODERN = new Set(['stadium', 'tower', 'museum', 'place', 'palace', 'monument', 'park', 'library', 'market', 'dam', 'street', 'former', 'trail', 'bridge', ...MADE]);
const upper = (t) => t && t[0].toUpperCase() + t.slice(1);
/** Local names are the ones in the language of the country. */
const LOCAL = { TUR: 'tr', IDN: 'id', POL: 'pl', ROU: 'ro', MDA: 'ro', SWE: 'sv', NOR: 'nb', DNK: 'da', CZE: 'cs', SVK: 'cs', HUN: 'hu', HRV: 'hr', SRB: 'hr', BIH: 'hr', MNE: 'hr', FIN: 'fi', VNM: 'vi', ESP: 'ca', AND: 'ca', MYS: 'ms', BRN: 'ms' };
/** Descriptions are short lines, but some people write whole sentences, or worse. */
/** Things of the internet, shops and brands that Wikidata calls a place. */
const NOWHERE = new Set(["Sci-Hub", "The Pirate Bay", "KickassTorrents", "Newgrounds", "Academia.edu", "GitHub", "EBay", "ResearchGate", "Kaufland", "Shein", "Joom", "Havaianas", "Milo", "Filmfare Awards", "Around the World in Eighty Days", "Calpis", "Hamoud Boualem", "Cerveza Quilmes", "Almdudler", "Spectacles", "Semba"]);
/** Where Wikidata has a wrong line. */
const RIGHT = {"Saka-saka": "Stew of cassava leaves from Central Africa", "Maraya": "Concert hall covered in mirrors in the desert of AlUla, Saudi Arabia", "Riandahy Falls": "Waterfall in Madagascar", "XXXX": "Australian beer", "Hamat Gader": "Hot springs near the Yarmouk River", "Ferrocarril Chihuahua al Pacífico": "Railway through the Copper Canyon in Mexico"};
const tidy = (d) => (/[[\]{}]|https?:|wikipedia/i.test(d) || /[\u0400-\u04ff]/.test(d) ? '' : d.replace(/\s*\(.*?\)/g, '').split(/\. (?=[A-Z])/)[0].replace(/^(.{0,60}? )?(is|was) (an?|the) (?=\S+ )/i, '')
  .replace(/(the )?Judea and Samaria( Area)?(, Palestine)?/g, 'Palestine')
  .replace(/^(ancient |historical )?human settlement/i, (_, a) => `${a ?? ''}place`).replace(/\bPalestian\b/g, 'Palestinian').replace(/(the Palestinian Authority, |the occupied |the )?West Bank(, Palestine)?/g, (t) => (/[wW]est bank/.test(t) ? t : 'Palestine')).trim());
const places = [];
for (const [i, x] of Object.entries(facts)) {
  if (!x?.t || !kindsOf.has(i)) continue;
  let lands = [...new Set(x.c ?? [])], text = RIGHT[x.t] ?? tidy(x.d);
  if (NOWHERE.has(x.t) && !['dish', 'drink', 'dance', 'clothes'].some((k) => [...kindsOf.get(i)].includes(k))) continue;
  const kind = [...kindsOf.get(i)], wild = kind.some((k) => WILD.has(k)), told = kind.includes('said');
  if (x.o && (kind.some((k) => MADE.has(k)) || (told && !lands.length))) lands = [...new Set(x.o)];
  if (GRIEF.test(`${x.t} ${x.d}`) || bad(x.t) || DROP.has(x.t)) continue;
  // Ruins ended long ago and are still there to see; a stadium that was pulled down is not. A living city is not a sight.
  const old = kind.includes('ruin') || HERITAGE.has(i);
  let sight = kind.some((k) => !WILD.has(k)) && !(SHIP.test(x.d) && !ICONS.has(i) && !kind.includes('museum'));
  if (!ICONS.has(i)) {
    if (isTown(text) && !/ancient|archaeolog|ruin|abandoned|roman|inca|maya|medieval|historical city|fortified/i.test(x.d)) sight = false;
    if (!old && (x.g || GONE.test(x.d) || (/\bformer\b/i.test(x.d) && !kind.some((k) => ['castle', 'palace', 'church', 'mosque', 'temple'].includes(k))))) sight = false;
    if (HERITAGE.has(i) && (x.t.length > 45 || lands.length > 2)) sight = false;
  }
  if (/^(List of|History of|University|Architecture of)/.test(x.t) || (!sight && !wild && !told)) continue;
  // One country on this map.
  if (lands.includes('ISR')) {
    if (lands.includes('SYR') || (x.p && geoContains(syria, x.p))) lands = ['SYR'];
    else { lands = kind.some((k) => MADE.has(k)) ? lands.filter((l) => l !== 'ISR') : ['PSE', ...lands.filter((l) => l !== 'ISR' && l !== 'PSE')]; if (!lands.length || (!ICONS.has(i) && kind.some((k) => MODERN.has(k)) && kind.every((k) => MODERN.has(k)))) continue; }
  }
  if (lands[0] === 'PSE' && /settlement/i.test(`${x.t} ${text}`)) continue;
  if (bad(text)) text = '';
  if (/^(Visoki Dečani|Gračanica Monastery|Prizren Fortress|Newborn monument|National Library of Kosovo|Our Lady of Ljeviš|Patriarch.* of Pe)/.test(x.t)) lands = ['UNK'];
  if (lands.includes('UKR')) lands = lands.filter((l) => l !== 'RUS');
  lands = lands.filter((l) => byId.has(l));
  if (!lands.length && sight && !wild && !told) continue;
  if (lands[0] === 'SYR' && /palestin/i.test(text)) text = '';
  const first = kind.find((k) => NOUN[k] && x.t.toLowerCase().includes(NOUN[k].toLowerCase())) ?? kind.find((k) => NOUN[k]);
  // The country to show first: the one the description names, else the one the place stands in. Food and dances of several countries, and states that are gone, show none.
  const names = named(x.d), made = kind.some((k) => MADE.has(k));
  let flags = lands;
  if (made && names.length) lands = names;
  if (!text || (VAGUE.test(text) && lands.length && first && !kind.some((k) => MADE.has(k) || k === 'explorer' || k === 'former')) || text.length > 95 || text.length < 9) text = first && lands.length && (!made || names.length) ? `${NOUN[first]} ${lands.length > 3 ? `shared by ${lands.length} countries` : `in ${lands.map(inThe).join(', ').replace(/, ([^,]*)$/, ' and $1')}`}` : text;
  if (made) flags = names.length === 1 ? names : [];
  else if (kind.includes('former')) flags = names.length === 1 && lands.includes(names[0]) ? names : [];
  else if (lands.length > 1) { const first = names.find((l) => lands.includes(l)) ?? (x.p && lands.find((l) => shapes.has(l) && geoContains(shapes.get(l), x.p))); if (first) lands = flags = [first, ...lands.filter((l) => l !== first)]; }
  else if (!lands.length && x.p && !kind.includes('sea')) { const at = [...shapes].find(([l, shape]) => byId.has(l) && geoContains(shape, x.p)); if (at) lands = flags = [at[0]]; }
  const full = x.t.replace(/'/g, '’').replace(/\s*\((?!.*(?:19|20)\d\d).*?\)$/, '').replace(/\s*\(.*?\)$/, '');
  const short = full.includes(', ') && !/\b(and|&)\b.*(museum|gallery)/i.test(full) ? full.split(', ')[0] : full, set = new Set(kind);
  places.push({ i, full, short, lands, sure: !made || names.length > 0, flag: flags[0] ?? '', sight, note: SAY[full] ?? upper(text).replace(/\.$/, '').replace(/, ([^,]+), \1$/, ', $1'), kind: set, exact: exact.get(i) ?? new Set(), cls: classes.get(i), n: x.n * (OVERRATED.test(x.t) ? 0.3 : kind.every((k) => k === 'stadium') ? 0.7 : 1), raw: x.d, text: `${x.t} ${x.d}`, at: x.p, km: (x.l ?? 0) / 1000, x: x.x, k: new Set(x.k) });
}
places.sort((a, b) => b.n - a.n || a.full.localeCompare(b.full));

const cityOf = (re) => (p) => re.test(`${p.raw} ${p.full}`) && !/\bnear\b/.test(p.raw);
const NYC = /New York City|Manhattan|Brooklyn|\bQueens\b|the Bronx|Staten Island/;
/** Of the right class, and called so in its name or description where the class is a loose one. */
const LOOKS = {
  museum: /museum|muse[eou]|galler|pinacot|collection|hermitage|kunst/i,
  castle: /castle|palace|fort|citadel|ch[aâ]teau|schloss|burg|alc[aá]zar|casbah|residence|kremlin|palac|palazzo|manor|hisar|qal|ksar|kasbah/i,
  church: /church|cathedral|basilica|chapel|abbey|monaster|convent|mosque|temple|shrine|pagoda|synagogue|sanctuary|stupa|\bwat\b|priory|minster|masjid|gurd|mission|oratory|lavra|hermitage|cloister|vihara|-ji\b|jinja|worship|pilgrim|baptist/i,
  bridge: /bridge|viaduct|aqueduct|\bpont\b|puente|ponte|\bmost\b|causeway|crossing/i,
  tower: /tower|skyscraper|building|high-rise|campanile|belfry|minaret|spire|cent(er|re)\b|torre/i,
  statue: /statue|sculpt|monument|bust|colossus|buddha|christ|memorial/i,
  square: /square|plaza|piazza|\bplace\b|platz|plein|maidan|praça|\btrg\b|meydan|circus|campo/i,
  tomb: /tomb|mausole|cemeter|necropol|burial|catacomb|grave|pyramid|crypt|pantheon|dargah|kofun|tumulus|memorial/i,
  stadium: /stadium|arena|ground|park|venue|velodrome|court|dome|coliseum|circuit/i,
};
const every = (...ks) => (p) => p.sight && ks.some((k) => p.exact.has(k));
const looks = (what, ...ks) => (p) => every(...ks)(p) && LOOKS[what].test(p.text);
const inLand = (id) => (p) => p.sight && p.lands.includes(id);
/** Small football grounds would crowd out the rest. */
const land = (id) => (p) => p.sight && p.lands.includes(id) && !(p.n < (small[id] ? 6 : 20) && [...p.kind].every((k) => k === 'stadium'));
const both = (...all) => (p) => all.every((f) => f(p));
const cls = (what, ...qs) => (p) => p.sight && qs.some((q) => p.cls.has(q)) && LOOKS[what].test(p.text);
const HIMALAYA = new Set(['NPL', 'BTN', 'IND', 'PAK', 'CHN']);
/** Not on this planet, or only in a book. */
const FAR_OFF = /\b(moon|lunar|mars|martian|venus|titan|mercury|fictional|mythical|legendary|hypothetical|submerged|submarine|undersea|seamount)\b/i;
const is = (...ks) => (p) => ks.some((k) => p.kind.has(k)) && !FAR_OFF.test(p.raw);
const not = (re) => (p) => !re.test(p.text);
/** Where a river or an island is: France is in Europe, French Guiana is not. */
function continents(p) {
  const [lon, lat] = p.at ?? [], own = p.lands.map((l) => byId.get(l).continent), out = new Set();
  for (const [j, l] of p.lands.entries()) {
    if (l === 'RUS' && lon !== undefined) out.add(lon > 60 || lon < -160 ? 'Asia' : 'Europe');
    else if (['FRA', 'NLD', 'GBR', 'DNK', 'ESP', 'PRT'].includes(l) && lon !== undefined && (lon < -25 || lat < 30)) { if (lon < -25) out.add(lat < 12 ? 'South America' : 'North America'); }
    else out.add(own[j]);
  }
  return out;
}
const on = (...cs) => (p) => cs.some((c) => continents(p).has(c));
const inBox = (w, e, s, n) => (p) => p.at && p.at[0] > w && p.at[0] < e && p.at[1] > s && p.at[1] < n;
const AFLOAT = /\b(river|lake|danube|tiber|lagoon island)\b/i;
const MED = 'ESP FRA MCO ITA SVN HRV BIH MNE ALB GRC TUR SYR LBN PSE EGY LBY TUN DZA MAR MLT CYP'.split(' ');
const mediterranean = both((p) => p.lands.some((l) => MED.includes(l)), inBox(-5.6, 36.3, 30.5, 45.9), (p) => !(p.at[0] < 3 && p.at[1] > 42.6) && !(p.at[0] > 26.6 && p.at[1] > 40.2) && !(p.at[0] > 27.3 && p.at[1] > 39.9) && !AFLOAT.test(p.raw));
const caribbean = both(inBox(-88.9, -59, 9.05, 23.4), (p) => !(p.at[0] < -84 && p.at[1] < 13) && !(p.at[0] < -86.5 && p.at[1] < 14.5), not(/\b(lake|river|pacific)\b/i));
const home = (id) => (p) => p.lands.includes(id);
/** Roads that are only a number. */
const NUMBER = /motorway|expressway|freeway|autobahn|autostrada|autoroute|highway in|interstate|national road|federal road|european route|[A-Z]?-?\d+\b|ring road|railway|metro/i;
const WATER = (p) => /lake|lagoon|reservoir|\bsea\b|loch|lough|tarn|pond|mere\b|laguna|\bsee\b|\btso\b|jezero|järv/i.test(p.text) && !/harbou?r|\bbay\b|inlet|salt flat/i.test(p.full);
const RULES_OF_FOOD = not(/\b(company|brand of|manufacturer|restaurant|chain|person|cuisine|ingredient|genus|species|plant|breed|cultivar|variety of|film|song|album|utensil|festival|food store)\b/i);
/** question: [which places, how famous at least, how many at most] */
const RULES = {
  'Something to see in Paris': [both(inLand('FRA'), cityOf(/\bParis\b/)), 7, 350],
  'Something to see in London': [both(inLand('GBR'), cityOf(/\bLondon\b/)), 7, 350],
  'Something to see in Rome or the Vatican': [(p) => p.sight && (p.lands.includes('VAT') || (p.lands.includes('ITA') && cityOf(/\bRome\b(?! metropolitan)/)(p))), 7, 350],
  'Something to see in New York City': [both(inLand('USA'), cityOf(NYC)), 6, 350],
  'A famous museum': [looks('museum', 'museum'), 12, 650],
  'A famous bridge': [both(looks('bridge', 'bridge'), (p) => !p.k.has('Q474') || p.k.has('Q12280')), 11, 450],
  'A famous tower or skyscraper': [both(looks('tower', 'tower'), (p) => !p.k.has('Q39715')), 13, 500],
  'A famous castle, palace or fort': [looks('castle', 'castle', 'palace'), 16, 650],
  'A famous church, mosque, temple or shrine': [looks('church', 'church', 'mosque', 'temple'), 19, 750],
  'An ancient city or ruin': [both(every('ruin'), not(/nuclear|ghost town|peace memorial|castle in england/i)), 18, 600],
  'A famous stadium': [looks('stadium', 'stadium'), 20, 350],
  'A famous statue': [both(cls('statue', 'Q179700', 'w_statue', 'w_sculpture'), (p) => !/\b(mask|museum|square|tiananmen|cemetery)\b/i.test(p.full)), 7, 350],
  'A famous square': [cls('square', 'Q174782', 'w_square'), 7, 350],
  'A famous tomb, mausoleum or cemetery': [cls('tomb', 'Q162875', 'Q39614', 'Q381885', 'w_tomb', 'w_tomb2', 'w_cemetery'), 9, 350],
  'A volcano': [every('volcano'), 13, 400],
  'A famous waterfall': [every('waterfall'), 7, 300],
  'A famous cave': [every('cave'), 10, 200],
  'A national park': [every('park'), 11, 600],
  'A lake': [both(every('lake'), WATER), 20, 500],
  'A lake in Europe': [both(every('lake'), WATER, (p) => p.lands.every((l) => byId.get(l).continent === 'Europe') && on('Europe')(p)), 15, 350],
  'A famous beach': [every('beach'), 5, 300],
  'A mountain that isn’t in the Himalayas': [both(every('mountain', 'volcano'), (p) => !/^(île|isle|temple)|\bisland$/i.test(p.full) && !/^island|\brock in\b/i.test(p.raw), (p) => !p.lands.some((l) => HIMALAYA.has(l))), 27, 450],
};
const FAR = {
  'A mountain in the Alps': [both(is('alps'), (p) => /mountain|peak|summit|massif/i.test(p.text), not(/\b(range|massif|pass|group|valley|glacier|alps in|subdivision|hut|ski)\b/i), (p) => p.lands.some((l) => ['FRA', 'CHE', 'ITA', 'AUT', 'DEU', 'SVN', 'LIE'].includes(l))), 14, 350],
  'A mountain range': [both(is('range'), not(/\b(hill|city|peak|summit|geological)\b/i)), 15, 350],
  'A desert': [is('desert'), 7, 200],
  'A sea': [both(is('sea'), not(/ancient|former|prehistoric|ocean$|lake in|glacial|ice age|pleistocene|proposed/i)), 8, 130],
  'A gulf or a bay': [both(is('gulf'), (p) => !/fjord|harbou?r|port in|town|lagoon|naval base/i.test(p.text) && !isTown(p.raw) && !/settlement|whaling/i.test(p.raw)), 11, 350],
  'A strait or a canal between seas': [both(is('strait', 'canal'), not(/irrigation|aqueduct|proposed|planned|neighbou?rhood|street|crater|^amstel|\briver\b(?!.*(strait|connect))/i)), 9, 250],
  'A canyon, gorge or famous valley': [both(is('canyon', 'valley', 'gorge'), (p) => /canyon|gorge|valley|ravine|wadi|cirque|glen|gap|vale|fjord|\bval\b/i.test(p.text), (p) => !/^(town|city|municipality|commune)\b/i.test(p.raw)), 9, 250],
  'A peninsula': [both(is('peninsula'), not(/\b(cape|town|village|city|municipality|headland|islet|nazi|landing|memorial)\b/i), (p) => !/^(isle|island)|\bisland$|^island\b|-kelmes/i.test(p.full) && !/^(an? )?island\b/i.test(p.raw)), 11, 300],
  'An archipelago': [both(is('group'), not(/\b(country|sovereign|city|town|former|ring of fire|continent|volcanic belt)\b/i)), 13, 350],
  'An island that isn’t a country': [both(is('island'), not(/\b(country|sovereign|artificial peninsula|city|town|former island|neighbou?rhood|airport|reef|platform|micronation|self-proclaimed|de facto)\b/i)), 22, 700],
  'A Greek island': [both(is('island'), home('GRC'), not(AFLOAT)), 8, 200],
  'A Spanish island': [both(is('island'), home('ESP'), not(AFLOAT)), 7, 150],
  'An Italian island': [both(is('island'), home('ITA'), not(/\btiber\b/i)), 8, 150],
  'An island of Indonesia': [both(is('island'), home('IDN')), 7, 200],
  'A Caribbean island': [both(is('island'), caribbean, not(/\breef\b/i)), 7, 250],
  'A Mediterranean island': [both(is('island'), mediterranean), 9, 350],
  'A river at least 1,000 km long': [both(is('river'), (p) => p.km >= 1000 && p.km < 7300, not(/underground|former|proposed/i)), 9, 250],
  'A river in Europe': [both(is('river'), on('Europe')), 22, 450],
  'A river in Africa': [both(is('river'), on('Africa')), 9, 350],
  'A river in Asia': [both(is('river'), on('Asia'), not(/^lake|wadi rum|\blake in/i)), 15, 450],
  'A river in the Americas': [both(is('river'), on('North America', 'South America')), 16, 450],
  'A river in France': [both(is('river'), home('FRA'), on('Europe')), 13, 350],
  'A river in the United Kingdom': [both(is('river'), home('GBR'), on('Europe')), 8, 300],
  'A river in the United States': [both(is('river'), home('USA')), 10, 400],
  'A famous street, avenue or road': [both(is('street', 'trail'), (p) => !NUMBER.test(p.raw) && !/\b[A-Z]{0,2}-?\d{1,3}\b/.test(p.full), not(/\b(wall|palace|fort|fortifications?|archaeolog\w*|borough|area in|area of|tunnel|port in|neighbou?rhood|district|square in|plaza in|bridge|station|quarter|city|town|route of|hiking|footpath|long-distance)\b/i)), 9, 300],
  'A famous route or journey': [both(is('trail'), not(/footbridge|tunnel|scale model|solar system/i)), 11, 150],
  'A famous explorer or traveller': [both(is('explorer'), (p) => /explor|navigat|travel|seafar|conquist|mountaineer|astronaut|cosmonaut|circumnav|missionar|naturalist|geographer|discover|adventur|expedition|sailor|captain|oceanograph|voyag|pilgrim|alpinist/i.test(p.raw), not(/fiction|criminal/i)), 24, 400],
  'A country or empire that no longer exists': [both(is('former'), (p) => !p.lands.includes('PSE') && /empire|kingdom|former|historic|state|republic|caliphate|sultanate|khanate|duchy|principality|dynasty|ancient|confedera|union|emirate|country|\d{3}/i.test(p.raw), not(/islamic state|current|sovereign state in|puppet|occup|state of germany|county in|unrecognized|protectorate of bohemia|government in exile|unrecogni|mandat/i)), 27, 500],
  'A dish that one country is famous for': [both(is('dish'), (p) => p.lands.length > 0, RULES_OF_FOOD), 10, 650],
  'A drink that comes from somewhere': [both(is('drink'), (p) => p.lands.length > 0, RULES_OF_FOOD, not(/\b(cream|sauce|soup|well)\b/i)), 9, 350],
  'A dance that comes from somewhere': [both(is('dance'), (p) => /danc|ballet|waltz/i.test(p.text), (p) => p.lands.length > 0, not(/\b(company|troupe|competition|festival|film|song by|festival|dancer|music genre)\b/i)), 5, 250],
  'A piece of clothing that belongs to one place': [both(is('clothes'), (p) => p.lands.length > 0, not(/\b(company|brand|military|armou?r|uniform|jewel|worn by (pope|soldier)|crown|order of|chivalr|knighthood|medal|award|clock|decoration|honou?rs?|merit|title|tattoo\w*|henna|baronet|awards?|brooch|bracteates?|relic|egg|instrument|prize|jersey|rapper|swimwear|textile|person|specific|single|dress worn|dress of|famous dress)\b/i)), 6, 250],
};
Object.assign(RULES, FAR);
const SEEN = { Egypt: 'EGY', Türkiye: 'TUR', Spain: 'ESP', China: 'CHN', India: 'IND', Germany: 'DEU', Greece: 'GRC', Japan: 'JPN', Mexico: 'MEX', Australia: 'AUS', Brazil: 'BRA', Portugal: 'PRT', 'the United Arab Emirates': 'ARE', 'the Netherlands': 'NLD' };
for (const [name, id] of Object.entries(SEEN)) RULES[prompts.find((p) => p.kind.endsWith(` in ${name}`) && /^(Something to see|A landmark)/.test(p.kind)).kind] = [land(id), 7, 550, id];
RULES['A landmark in the United States, but not in New York'] = [both(land('USA'), (p) => !NYC.test(p.raw) && !/New York/.test(`${p.raw} ${p.full}`)), 11, 550, 'USA'];
/** The countries and regions with a question of their own, from the index: trips from before draw from exactly these, so they stay as they are. */
const { fresh } = JSON.parse(readFileSync(INDEX, 'utf8'));
for (const c of countries) { const text = `A landmark in ${inThe(c.id)}`; if (fresh.some(([t]) => t === text)) RULES[text] = [land(c.id), 3, 450, c.id]; }
/** So that every country has a place in the game: the smaller ones share a question with their region. */
const REGIONS = {
  'A landmark in a Caribbean country': 'ATG BHS BRB CUB DMA DOM GRD HTI JAM KNA LCA VCT TTO',
  'A landmark in a Pacific island country': 'FJI PNG SLB VUT KIR MHL FSM NRU PLW WSM TON TUV',
  'A landmark in West Africa': 'BEN BFA CPV GMB GHA GIN GNB CIV LBR MLI MRT NER NGA SEN SLE TGO',
  'A landmark in Central Africa': 'AGO CMR CAF TCD COD GNQ GAB COG STP',
  'A landmark in East Africa': 'BDI COM DJI ERI ETH KEN MDG MUS RWA SYC SOM SSD TZA UGA',
  'A landmark in southern Africa': 'BWA SWZ LSO NAM ZAF ZMB ZWE MOZ MWI',
  'A landmark in Central America': 'BLZ CRI SLV GTM HND NIC PAN',
  'A landmark in Central Asia': 'KAZ KGZ TJK TKM UZB',
  'A landmark in Southeast Asia': 'BRN KHM IDN LAO MYS MMR PHL SGP THA TLS VNM',
  'A landmark on the Arabian Peninsula': 'BHR KWT OMN QAT SAU YEM ARE',
  'A landmark in one of Europe’s smallest countries': 'AND LIE LUX MLT MCO SMR VAT',
  'A landmark in Bhutan, Nepal, Sri Lanka or the Maldives': 'BTN NPL LKA MDV',
  'A landmark in Guyana, Suriname, Paraguay or Uruguay': 'GUY SUR PRY URY',
};
for (const [text, list] of Object.entries(REGIONS)) {
  const set = list.split(' ');
  RULES[text] = [(p) => set.some((id) => land(id)(p)), 3, 400];
}
const homeless = countries.filter((c) => !Object.values(RULES).some(([, , , home]) => home === c.id) && !Object.values(REGIONS).some((l) => l.includes(c.id)));
if (homeless.length) throw new Error(`no landmark question for ${homeless.map((c) => c.name)}`);

const FOLDER = new URL('../src/data/landmarks/', import.meta.url);
const files = {}, sizes = [], made = [];
/** "Château de Chenonceau" is Chenonceau, "Blarney Castle" is Blarney. */
const HEAD = /^(the |le |la |il |el )?(château|chateau|castle|palace|fort|fortress|castello|castillo|castell|castelo|palazzo|palacio|palácio|palau|schloss|burg|cathedral|catedral|cathédrale|basilica|basilique|church|église|iglesia|chiesa|igreja|abbey|abbaye|monastery|museum|museo|museu|musée|temple|mosque|shrine|tomb|mausoleum|lake|mount|pont|ponte|puente|bridge|gulf|bay|strait|isle|island|isla|île|isola|ilha|river|rio|río|valley|canyon|plaza|piazza|statue|cave|caves|grotte|playa|praia|plage|spiaggia|cemetery|volcán|cerro|monte|nevado|laguna|lago|lac)( of the| of| de la| de l’| de los| de las| des| du| de| d’| del| della| dello| dell’| degli| di| do| da)? ?/i;
const TAIL = / (castle|palace|fort|fortress|citadel|abbey|monastery|cathedral|basilica|church|chapel|mosque|temple|shrine|pagoda|museum|gallery|bridge|viaduct|aqueduct|tower|building|stadium|arena|square|street|avenue|road|boulevard|beach|national park|national reserve|waterfalls?|falls|caves?|caverns?|gorge|canyon|valley|peninsula|archipelago|volcano|crater|statue|monument|memorial|cemetery|mausoleum|tomb|glacier|gulf|bay|strait|channel|canal|desert|islands?|sea|river|mountains?|range|reef|market|library|gardens?)$/i;
/** What is left of "National Museum" or "Old Bridge" means nothing. */
const HALF = new Set('royal national nacional old new great grand central modern city natural naturalhistory history finearts science art arts war stone state imperial public main north south east west upper lower big little long high saint holy sacred jewish maritime military archaeological archeological archaeology folk contemporary contemporaryart modernart appliedarts decorativearts technology transport railway naval aviation independence liberty victory freedom peace republic revolution university botanical sun moon water sky world international metropolitan regional municipal county town market opera summer winter golden iron crystal children first second third inner outer middle black white red blue green yellow twin double king queen prince president presidential government parliament friday jami jame juma jama ulu cityhall wooden glass bronze silver olympic general catholic orthodox buddhist hindu sikh islamic islamicart christian roman ancientart nationalart nationalhistory asianart artandhistory rainbow friendship millennium unknownsoldier women money police fire bank hotel tourist'.split(' '));
const capitals = new Set(countries.flatMap((c) => [...c.keys, ...c.capitalKeys]));
/** Cities, by country: "Barcelona" is no name for its cathedral where the question is about a whole country. */
const towns = new Map();
for (const [name, , flag, keys] of JSON.parse(readFileSync(new URL('../src/data/cities/world.json', import.meta.url), 'utf8')).more) for (const k of [normalize(name), ...keys.split('|')]) (towns.get(flag) ?? towns.set(flag, new Set()).get(flag)).add(k);
const fair = (k) => k.length > 2 && !LONE.has(k) && !capitals.has(k) && !bad(k);
const LANGS = ['en', 'mul', 'local', 'ar', 'fr', 'es', 'de', 'it', 'pt', 'nl'];
/** Every way to say it that the reader (see `read` in questions.ts) wouldn't find by itself, the most useful first. `says` are the ways people really say it. */
function spellings(p, says, place) {
  const labels = [p.full, p.short, ...says, ...(ALSO[p.full] ?? '').split('|')], cut = [];
  for (const l of LANGS) for (const t of p.x[l === 'local' ? LOCAL[p.lands[0]] : l] ?? []) { labels.push(t.replace(/\s*\(.*?\)/g, '')); if (t.includes(', ')) labels.push(t.split(', ')[0]); }
  const sure = new Set(says.map(normalize));
  for (const t of [p.full, p.short, ...p.x.en ?? [], ...p.x.mul ?? [], ...p.x[LOCAL[p.lands[0]]] ?? [], ...p.x.fr ?? []]) { const u = t.replace(/'/g, '’').split(', ')[0], a = normalize(u.replace(TAIL, '')), b = normalize(u.replace(HEAD, '')); cut.push(a, b); }
  const short = (k) => fair(k) && k.length > 3 && !HALF.has(k) && !(place && towns.get(p.lands[0])?.has(k));
  const out = [];
  for (const t of labels.filter(Boolean)) {
    const whole = normalize(t), half = plain(t);
    if (sure.has(whole) ? !bad(whole) : fair(whole)) out.push(whole);
    if (half !== whole && short(half)) out.push(half);
  }
  return [...new Set([...[...sure].filter((k) => k && !bad(k)), ...out.slice(0, 2), ...cut.filter(short), ...out])];
}
/** What to say where Wikidata has nothing to say. */
const THING = { bridge: 'Bridge', tower: 'Tower', castle: 'Castle, palace or fort', church: 'Place of worship', square: 'Square', tomb: 'Tomb', statue: 'Statue', museum: 'Museum', stadium: 'Stadium', street: 'Street', waterfall: 'Waterfall', beach: 'Beach', cave: 'Cave', 'national park': 'National park', volcano: 'Volcano', peninsula: 'Peninsula', gulf: 'Bay', canyon: 'Valley or gorge', route: 'Route', desert: 'Desert', lake: 'Lake', island: 'Island', sea: 'Sea', dish: 'Dish', drink: 'Drink', dance: 'Dance', clothing: 'Clothing' };
const about = (p, text) => { const thing = Object.keys(THING).find((k) => text.includes(k)); return thing && p.sure && p.lands.length && (!p.note || p.note.length < 9 || VAGUE.test(p.note)) ? `${THING[thing]} ${/dish|drink|dance|clothing/.test(thing) ? 'from' : 'in'} ${p.lands.slice(0, 3).map(inThe).join(' and ')}` : p.note; };
for (const [text, [test, least, most, home]] of Object.entries(RULES)) {
  const also = {}, pins = saidOf.get(text) ?? new Map(), place = /^(Something to see|A landmark) (in|on) /.test(text);
  const prompt = prompts.find((p) => p.kind === text), byHand = prompt?.answers ?? [];
  const hands = new Map(byHand.map((a) => [a.id, a]));
  const owner = new Map(byHand.flatMap((a) => a.keys.map((k) => [k, a.id]))), merged = new Set(), out = [];
  const list = places.filter((p) => pins.has(p.i) || (p.n >= least && test(p)));
  // What people are known to say comes before what is only famous in Wikipedia, where there is no room for all.
  let room = most - Math.round(list.filter((p) => pins.has(p.i)).length / 2);
  /** What the reader makes of a spelling: the same key twice would be of no use. */
  const add = (keys, id, most) => { const got = []; for (const k of keys) if (!owner.has(k) && got.length < most) { owner.set(k, id); got.push(k); } return got; };
  for (const p of list) {
    const says = [...pins.get(p.i) ?? []], pinned = pins.has(p.i);
    if (!pinned && room <= 0) continue;
    const keys = spellings(p, says, place), many = (p.n >= 40 ? 14 : 9) + says.length, name0 = normalize(p.full);
    const fits = (h) => !h.flag || !p.lands.length || p.lands.includes(h.flag) || normalize(h.name) === name0 || pinned;
    const hand = [...keys, normalize(p.short.replace(/^(cave|cathedral|palace|castle|monastery|museum|temple|basilica|church|city|ruins) of (the )?/i, ''))].map((k) => owner.get(k)).find((id) => hands.has(id) && fits(hands.get(id)));
    if (hand && !merged.has(hand)) { // the same place: keep the answer we had, and take its other spellings
      merged.add(hand);
      const more = add(keys, hand, many);
      if (more.length) also[hand] = more.join('|');
      continue;
    }
    const a = normalize(p.short), b = name0, free = (k) => !owner.has(k) && !LONE.has(k) && !capitals.has(k);
    const name = free(a) ? p.short : free(b) ? p.full : says.length && free(normalize(says[0])) ? upper(says[0]) : undefined;
    if (!name) { if (hand) { const more = add(says.map(normalize), hand, 9); if (more.length) also[hand] = [also[hand], ...more].filter(Boolean).join('|'); } else if (pinned) console.log(`no name left for ${p.full} (${text})`); continue; }
    const note = about(p, text);
    if (!note || note.length < 6) { if (pinned) console.log(`nothing to say about ${p.full} (${text}): ${p.raw} ${p.lands}`); continue; }
    if (!pinned) room--;
    owner.set(normalize(name), p.i);
    out.push([name, note, home ?? p.flag, add(keys, p.i, many).join('|')]);
  }
  // Written by hand, best known first: spread over the second half.
  const extra = (EXTRA[text] ?? '').split(';').map((s) => s.trim()).filter(Boolean);
  for (const [i, line] of extra.entries()) {
    const [rest, note] = line.split('='), [names, flag] = rest.split('@'), all = names.split('|').map((s) => s.trim());
    const keys = [...new Set(all.flatMap((t) => [normalize(t), plain(t)]))].filter(Boolean), has = keys.map((k) => owner.get(k)).find(Boolean);
    if (has) { // only more ways to say it
      const more = add(keys, has, 20), at = out.find((a) => normalize(a[0]) === normalize(has) || owner.get(normalize(a[0])) === has);
      if (more.length && hands.has(has)) also[has] = [also[has], ...more].filter(Boolean).join('|');
      else if (more.length && at) at[3] = [at[3], ...more].filter(Boolean).join('|');
      continue;
    }
    if (!note) throw new Error(`nothing to say about ${all[0]} (${text})`);
    for (const k of keys) owner.set(k, all[0]);
    out.splice(Math.round((0.4 + (0.5 * (i + 1)) / (extra.length + 1)) * out.length), 0, [all[0], note.trim(), flag?.trim() || home || '', keys.filter((k) => k !== normalize(all[0])).join('|')]);
  }
  const file = text.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/^(a|an) |something to see in |landmark (in|on) |famous /g, '').trim().replace(/ +/g, '-');
  if (Object.values(files).includes(file)) throw new Error(`two files called ${file}`);
  const done = JSON.stringify({ also, more: out });
  if (bad(done)) throw new Error(`a name that must not appear, in ${file}: ${JSON.stringify([...out, ...Object.entries(also)].find((a) => bad(JSON.stringify(a))))}`);
  made.push([file, done.replace(/\],\[/g, '],\n[')]);
  files[text] = file;
  sizes.push([file, byHand.length, byHand.length + out.length, Buffer.byteLength(done)]);
}
const lost = Object.keys({ ...said, ...EXTRA }).filter((k) => !RULES[k]);
if (lost.length) throw new Error(`no list for ${lost}`);
rmSync(FOLDER, { recursive: true, force: true });
mkdirSync(FOLDER, { recursive: true });
for (const [file, text] of made) writeFileSync(new URL(`${file}.json`, FOLDER), text);
writeFileSync(INDEX, `${JSON.stringify({ files, fresh }, null, 1)}\n`);
console.log(sizes.map(([f, a, b, n]) => `${f} ${a}>${b} (${Math.round(n / 1024)}K)`).join(', '));
console.log(`${sizes.length} lists, ${fresh.length} new questions, ${sizes.reduce((n, x) => n + x[2] - x[1], 0)} answers added, ${Math.round(sizes.reduce((n, x) => n + x[3], 0) / 1024)}K`);
