// Makes the lists of cities: src/data/cities.json, and a file for each question in src/data/cities/. Run `node scripts/cities-fetch.mjs FILE` first, then
// `node scripts/cities.mjs FILE`.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Countries that people everywhere can name a few cities of. */
export const ASKED = 'ITA FRA ESP GBR DEU USA JPN CHN IND BRA RUS TUR EGY MEX CAN AUS GRC PRT NLD POL ARG SAU MAR ZAF UKR SWE CHE BEL AUT IRN IRQ PAK KOR COL IDN IRL NOR VNM'.split(' ');
const LONG = 350, SHORT = 45;
/** Known to more Wikipedias than to people. */
const OVERRATED = /^(Osasco|Siligo|Arara|Curitiba|Westerlo|Sint-Niklaas|Sint-Truiden|Uetersen|Łobez|Catalão|Monzón|Đồng Hới)/;
/** Not a city, whatever Wikidata says, or not one of today, or counted twice. */
const NOT = /^(Ruhr|Basel-Stadt|Tokyo Proper|Warsaw Ghetto|Tenochtitlan|Babylon|Didim|Elis|Gibraltar|Old Cairo|(North|South|East|West|Central) Jakarta|Đồng Nai|Quảng Ninh|City of (?!Brussels).*|.*\bMetropolitan( Municipality)?)$/;
const REGION = /\b(province|region|state|county|counties|district|prefecture|department|oblast|krai|governorate|canton|voivodeship|republic|autonomous community|territory|country|island|archipelago|people|ethnic|borough of|neighbou?rhood|quarter|arrondissement|suburb|raion|peninsula|urban area|metropolitan area|agglomeration|former|ancient|ghost|destroyed|abandoned|archaeological|settlement in the west bank)\b/i;
const TOWN = /\b(city|cities|town|municipality|commune|comune|village|capital|metropolis|megacity|gemeente|market town|resort|locality|million)\b/i;
/** Claimed by two sides: on this map it belongs to the first one, or isn't asked for by country at all. */
const FIRST = [['UKR', 'RUS'], ['UNK', 'SRB'], ['GEO', 'RUS'], ['SYR', 'TUR']];
const NOBODY = /^(Laayoune|El Aaiún|Dakhla|Smara|Boujdour|Taipei|Taichung|Kaohsiung|Tainan)/;

export function chosen(raw) {
  const has = Object.fromEntries(Object.entries(raw.c).map(([c, l]) => [c, new Set(l.map((x) => x[0]))])), out = [];
  for (const [c, list] of Object.entries(raw.c)) {
    if (c === 'PSE') continue; // written by hand below
    const some = [];
    for (const [q, title, n, people, kinds] of list) {
      if (FIRST.some(([a, b]) => b === c && has[a]?.has(q))) continue;
      if ((NOBODY.test(title) && c !== 'TWN') || NOT.test(title.replace(/\s*\(.*?\)/g, ''))) continue;
      const known = kinds.map((k) => raw.classes[k]).filter(Boolean);
      const town = known.some(([name, yes]) => (yes || TOWN.test(name)) && !REGION.test(name)) || known.some(([name]) => /^(city|big city|capital city|largest city|municipality of [A-Z]|direct-administered municipality|federal city|city-state|metropolis)/i.test(name));
      if (known.some(([name]) => /^(borough of New York City|London borough|ceremonial county of England|British overseas territory)/i.test(name))) continue;
      if (!town || /\((state|province|region|department|governorate|county|district|island|canton|oblast|prefecture|voivodeship|Brazilian state)\)|\b(County|Province|Oblast|Prefecture|Voivodeship|Region|Governorate|District|Department|Metropolitan|Islands?|Peninsula|people)$|^(Greater|Province of|Canton of|Metropolitan City) /i.test(title)) continue;
      if (people < (n > 40 ? 3000 : 12000)) continue;
      some.push({ q, c, title, fame: n * people ** 0.25 * (OVERRATED.test(title) ? 0.35 : 1) });
    }
    some.sort((a, b) => b.fame - a.fame);
    out.push(...some.slice(0, ASKED.includes(c) ? LONG : SHORT));
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const raw = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  const { normalize } = await vite.ssrLoadModule('/src/normalize.ts');
  const { countries, byId } = await vite.ssrLoadModule('/src/world.ts');
  await vite.close();
  const strip = (t) => t.replace(/\s*\(.*?\)/g, '').replace(/^City of (?=Brussels)| Municipality$| city$/g, '').replace(/,.*$/, '').replace(/ City$/, (m, i, all) => (/^(New York|Mexico|Kansas|Oklahoma|Kuwait|Panama|Quebec|Ho Chi Minh|Salt Lake|Benin|Guatemala|Belize|Vatican|Quezon|Atlantic|Iowa|Jersey|Mexico|Carson|Jefferson|Cebu|Davao|San Pedro|Dodge|Traverse|Rapid|Sioux) City$/.test(all) ? m : '')).replace(/'/g, '’').trim();
  const lands = new Map(countries.flatMap((c) => c.keys.map((k) => [k, c.id])));
  /** The cities of Palestine by hand: the lists of Wikidata mix them with settlements. */
  const PSE = 'Jerusalem|Al-Quds|Al Quds|القدس;Gaza|Gaza City|غزة;Bethlehem|بيت لحم;Ramallah|رام الله;Haifa|حيفا;Hebron|Al-Khalil|الخليل;Nazareth|الناصرة;Jaffa|Yafa|يافا;Jericho|أريحا;Nablus|نابلس;Acre|Akka|عكا;Khan Yunis|Khan Younis|خان يونس;Rafah|رفح;Jenin|جنين;Tulkarm|طولكرم;Safed|Safad|صفد;Beersheba|Bir as-Sab|بئر السبع;Tiberias|طبريا;Qalqilya|قلقيلية;Al-Bireh'.split(';').map((s, i) => { const all = s.split('|'); return { c: 'PSE', name: all[0], also: all.slice(1), fame: 7000 * 0.86 ** i }; });
  /** What people also call them, short names included. */
  const SAID = Object.fromEntries(`New York City: NYC, New York, Big Apple; Los Angeles: LA, L.A.; Washington: DC, D.C., Washington DC; San Francisco: SF; Las Vegas: Vegas; Philadelphia: Philly; New Orleans: NOLA; Kuala Lumpur: KL
Rio de Janeiro: Rio; Ho Chi Minh City: Saigon, HCMC; Mumbai: Bombay; Kolkata: Calcutta; Chennai: Madras; Bengaluru: Bangalore; Beijing: Peking; Guangzhou: Canton; Istanbul: Constantinople; Hong Kong: HK
Saint Petersburg: St Petersburg, Leningrad; Volgograd: Stalingrad; Kyiv: Kiev; Odesa: Odessa; Kharkiv: Kharkov; Lviv: Lvov; Kraków: Cracow; Gdańsk: Danzig; Gothenburg: Göteborg; Mexico City: CDMX, Ciudad de Mexico; Yangon: Rangoon
Newcastle upon Tyne: Newcastle; Kingston upon Hull: Hull; Stoke-on-Trent: Stoke; Freiburg im Breisgau: Freiburg; Frankfurt: Frankfurt am Main; Nizhny Novgorod: Nizhny; Rostov-on-Don: Rostov; Urfa: Şanlıurfa, Sanliurfa; Gqeberha: Port Elizabeth
Palma de Mallorca: Palma; Las Palmas: Las Palmas de Gran Canaria; Santa Cruz de Tenerife: Tenerife; Brussels: Bruxelles, Brussel; Prayagraj: Allahabad; Varanasi: Benares; Astana: Nur-Sultan`.split(/[;\n]/).map((l) => l.trim().split(': ')).map(([a, b]) => [a, b.split(', ')]));
  /** Capitals of places that aren't countries of their own. */
  const FAR = [['Nuuk', 'DNK', [-51.7, 64.2]], ['San Juan', 'USA', [-66.1, 18.4]], ['Gibraltar', 'GBR', [-5.35, 36.14]], ['Tórshavn', 'DNK', [-6.8, 62]], ['Willemstad', 'NLD', [-68.9, 12.1]], ['Oranjestad', 'NLD', [-70, 12.5]]]
    .map(([name, c, at]) => ({ c, name, at, also: [], fame: 1500 }));
  const list = [...chosen(raw).map((x) => ({ ...x, name: x.title.startsWith('Washington, D.C.') ? 'Washington' : strip(x.title), also: (raw.names[x.q] ?? '').split('|') })), ...PSE];
  for (const p of list) p.also = [...(SAID[p.name] ?? []), ...p.also];
  const short = new Set(Object.values(SAID).flat().map(normalize));
  const keysOf = (p, taken) => {
    const own = lands.get(normalize(p.name));
    return [...new Set([p.name, ...p.also].flatMap((n) => [n, n.replace(/\s*\(.*?\)/g, ''), n.split(',')[0]]).map(normalize))]
      .filter((k) => (k.length > 2 || short.has(k)) && k.length < 32 && !/^\d+$/.test(k) && !taken.has(k) && (!lands.has(k) || lands.get(k) === own));
  };
  const FOLDER = new URL('../src/data/cities/', import.meta.url);
  rmSync(FOLDER, { recursive: true, force: true });
  mkdirSync(FOLDER, { recursive: true });
  /** The continents a city is on. Some countries lie on two, or have islands far away. */
  function on(p) {
    const [x, y] = p.at ?? raw.at[p.q] ?? [], own = byId.get(p.c).continent;
    if (['CYP', 'GEO', 'ARM', 'AZE'].includes(p.c)) return ['Europe', 'Asia'];
    if (x === undefined) return [own];
    if (p.name === 'Istanbul') return ['Europe', 'Asia'];
    if (p.c === 'TUR') return [x < 29 && y > 40.3 && !(x > 26.1 && y < 40.5) ? 'Europe' : 'Asia'];
    if (p.c === 'RUS') return [x > 60 || x < 0 ? 'Asia' : 'Europe'];
    if (p.c === 'KAZ') return x < 52 ? ['Europe', 'Asia'] : ['Asia'];
    if (['FRA', 'ESP', 'GBR', 'NLD', 'PRT', 'DNK'].includes(p.c) && (y < 36 || x < -45)) return [x > 150 || x < -140 ? 'Oceania' : x > -30 ? 'Africa' : y > 9 ? 'North America' : 'South America'];
    return p.c === 'USA' && x < -150 && y < 30 ? ['Oceania', own] : [own];
  }
  const files = {}, sizes = [];
  function write(text, file, places, known) {
    const names = new Map(places.map((p) => [normalize(p.name), p.fame]).sort((a, b) => a[1] - b[1])), taken = new Map(), more = [];
    const lost = [];
    for (const p of places.sort((a, b) => b.fame - a.fame)) {
      const main = normalize(p.name);
      if (!main || taken.has(main)) { if (main && normalize(taken.get(main).name) !== main) lost.push(`${p.name}→${taken.get(main).name}`); continue; }
      const keys = keysOf(p, taken).filter((k) => k !== main && !(names.get(k) * (SAID[p.name]?.some((n) => normalize(n) === k) ? 1 : 4) > p.fame));
      for (const k of [main, ...keys]) taken.set(k, p);
      more.push([p.name, '', p.c, keys.slice(0, 16).join('|')]);
    }
    const done = JSON.stringify({ also: {}, known, more });
    if (/israel|tel ?aviv|تل ?أبيب|إسرائيل/i.test(done)) throw new Error(`a name that must not appear, in ${file}`);
    writeFileSync(new URL(`${file}.json`, FOLDER), done.replace(/\],\[/g, '],\n['));
    files[text] = file;
    sizes.push(`${file} ${more.length} (${Math.round(done.length / 1024)}K): ${more.slice(0, 6).map((m) => m[0]).join(', ')}${lost.length ? ` | same name: ${lost.join(', ')}` : ''}`);
  }
  const THE = { USA: 'the United States', GBR: 'the United Kingdom', NLD: 'the Netherlands', ARE: 'the United Arab Emirates' };
  for (const c of ASKED) write(`A city in ${THE[c] ?? byId.get(c).name}`, byId.get(c).name.normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-'), list.filter((p) => p.c === c), 40);
  const known = [...list.filter((p) => p.fame > 1050), ...FAR];
  // Every capital, however small.
  for (const c of countries) for (const name of c.capital.split(' / ')) {
    const k = normalize(name), own = list.filter((p) => p.c === c.id);
    const there = own.find((p) => normalize(p.name) === k) ?? own.find((p) => c.capitalKeys.includes(normalize(p.name)) || p.also.some((n) => normalize(n) === k));
    const keys = c.capital.includes(' / ') ? [] : c.capitalKeys;
    if (!there) known.push({ c: c.id, name, also: keys, fame: 2500 });
    else { there.also.push(name, ...keys); there.fame = Math.max(there.fame, 2500); if (!known.includes(there)) known.push(there); }
  }
  const places = known.map((p) => ({ ...p }));
  write('A city anywhere in the world', 'world', places, 400);
  // The continents have lists of their own: there is a Cartagena in Spain and one in Colombia.
  for (const k of ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania']) write(`A city in ${k}`, k.toLowerCase().replace(' ', '-'), known.filter((p) => on(p).includes(k)), 120);
  writeFileSync(new URL('../src/data/cities.json', import.meta.url), `${JSON.stringify(files, null, 1)}\n`);
  console.log(sizes.join('\n'));
}
