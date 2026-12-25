// Makes the lists of cities: src/data/cities.json, and a file for each question in src/data/cities/. Run scripts/cities-fetch.mjs first, then
// `node scripts/cities.mjs FILE`.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

/** Countries that people everywhere can name a few cities of. */
export const ASKED = 'ITA FRA ESP GBR DEU USA JPN CHN IND BRA RUS TUR EGY MEX CAN AUS GRC PRT NLD POL ARG SAU MAR ZAF UKR SWE CHE BEL AUT IRN IRQ PAK KOR COL IDN IRL NOR VNM'.split(' ');
/** From how many people on a place counts, in a country with so many: 7,000 where there are 12 million. */
export const least = (people) => 2.1 * Math.sqrt(people);
/** Known to more Wikipedias than to people. */
const OVERRATED = /^(Osasco|Siligo|Arara|Curitiba|Westerlo|Sint-Niklaas|Sint-Truiden|Uetersen|Łobez|Catalão|Monzón|Đồng Hới)/;
/** Not a city, whatever Wikidata says, or not one of today, or counted twice. */
const NOT = /^((Old|Ancient|Round|Walled|Mosque) City of .*|Historic(al)? (Centre|Center|Inner City) of .*|Gmina .*|Rothera.*|Ruhr|Basel-Stadt|Tokyo Proper|Warsaw Ghetto|Tenochtitlan|Babylon|Didim|Elis|Gibraltar|Old Cairo|(North|South|East|West|Central) Jakarta|Đồng Nai|Quảng Ninh|Constantinople|Pontic Olbia|Randstad|Metro Manila|City of (?!Brussels).*|(Municipality|Commune|Urban Municipality|Rural Municipality) of .*|(Mukim|Comuna|Zone|Municipio|Region) .*|.* (Metropolitan|Municipality|Commune|Abbey|Partido|rayon|Paurashava|Qendër|Local|\d+|.*-(dong|gu|ku))|.*\b(metropolitan area|urban agglomeration|okrug|constituency|camp|camp-\d|refugee settlement|railway settlement|zone|city centre|building|airport.*|cantonment|Estate|urban settlement|Subdistrict|township|borough|parish|commune|municipality|division))$/i;
const AREA = /\((state|province|region|department|governorate|county|district|island|canton|oblast|prefecture|voivodeship|Brazilian state)\)|\b(County|Province|Oblast|Prefecture|Voivodeship|Region|Governorate|District|Department|Raion|Territory|Islands?|Peninsula|people)$|^(Greater|Province of|Canton of|Metropolitan City|District of|Municipal District) /i;
/** What kinds of place are no city: something larger, a part of one, or one of the past. */
const REGION = /\b(province|region|state|county|counties|district|prefecture|department|oblast|krai|governorate|canton|voivodeship|(?<!(dominican|czech|african) )republic|autonomous community|territory|country|island|archipelago|people|ethnic|borough|neighbou?rhood|quarter|arrondissement|suburb|raion|peninsula|(urban|metropolitan|statistical|community) area(?! in (sweden|norway))|agglomeration|former|ancient|ghost|destroyed|abandoned|archaeological|polis|settlement in the west bank|ward|mahalle|uzlah|upazila|thana|jamoat|ortsteil|ortschaft|locality of berlin|municipal part|rural commune|township of (illinois|indiana|missouri|pennsylvania)|subdivision|cadastral municipality|frazione|constituent|part of|imada|hamlet|constituency|diocese|kingdom|polity)\b/i;
const TOWN = /\b(city|cities|town|municipality|commune|comune|village|capital|metropolis|megacity|gemeente|market town|resort town|locality|million)\b/i;
/** "City of regional significance" and "large district town" are towns, "city district" is not. */
const STRONG = /^(?!.*\b(former|ancient|historic|lost|part|quarter|block|region|district$|area|state$)\b)((\w+[- ]){0,3}(city|town|metropolis|megacity)\b)/i;
/** A part of a city, even if somebody calls it a city as well. */
const PART = /^(borough of New York City|London borough|area of London|locality of Berlin|(special )?ward of (Japan|Tokyo)|special ward|district of (Moscow|Berlin|Bangkok|Vienna|Madrid|Barcelona)|municipal arrondissement|community area|Khwaeng|ceremonial county of England|British overseas territory)/i;
const PIECE = /\b(neighbou?rhood|suburb|ward|quarter|city district|city part|old town|mahalle|ortsteil|arrondissement of|dong|barangay|planning area|residential area|Municipi|Kreis|shanty town|municipality section|section of)\b/i;
/** Counted as towns by Wikidata, though most of them are villages with the land around them. */
const RURAL = /village|hamlet|commune of Ivory|rural commune|town of China|township|myeon|former grietenij|municipality of Venezuela/i;
/** Something larger than a city, or no place to live. */
const LARGER = /conurbation|megalopolis|port of entry|ski resort|folk village|metropolitan region/i;
/** Not even when it is the seat of a province. */
const UNFIT = /municipal district|urban district|antarctic|military|atoll|islands$|geographical|dzong|heritage|regency|department|district of (south|taiwan|seoul|busan)|subdistrict|amphoe|constituency/i;
/** What the short description of a town says when its class says something else. */
const SAYS = /^((a |the )?(LGA|local government area|sub-?prefecture|arrondissement|district|corregimiento|jamoat) and |(capital|biggest|largest|twin|planned|small|moroccan) )?(city|town)( and [\w -]+)?( (in|of|on|near)\b|\.?$)/i;
const OLD = /\b(ancient|archaeological|historical|former|ghost|abandoned|destroyed|polis)\b/i;
/** Claimed by two sides: on this map it belongs to the first one, or isn't asked for by country at all. */
const FIRST = [['UKR', 'RUS'], ['UNK', 'SRB'], ['GEO', 'RUS'], ['SYR', 'TUR']];
const NOBODY = /^(Laayoune|El Aaiún|Dakhla|Smara|Boujdour|Taipei|Taichung|Kaohsiung|Tainan)/;
const CRIMEA = (at) => at && at[0] > 32.4 && at[0] < 36.6 && at[1] > 44.3 && at[1] < 46.2;

const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1] ?? 0;

/** `unsure` collects the places that are no town by their class, but may be one by their description. */
export function chosen(raw, unsure = []) {
  const by = {}, out = [];
  for (const [k, list] of Object.entries(raw.found)) for (const [q, people, n, c0] of list) {
    const c = c0 === 'RUS' && CRIMEA(raw.places[q]?.[4]) ? 'UKR' : c0, all = (by[c] ??= new Map()), p = all.get(q) ?? { q, c, people: 0, n };
    p.people = Math.max(p.people, people);
    if (k.startsWith('first')) p.first = true;
    if (k.startsWith('second')) p.seat = true;
    all.set(q, p);
  }
  for (const [c, all] of Object.entries(by)) {
    if (c === 'PSE') continue; // written by hand below
    const min = least(raw.people[c]), some = [];
    for (const p of all.values()) {
      const [page, label, kinds, gone] = raw.places[p.q] ?? ['', '', []], title = page || label;
      if (!title || FIRST.some(([a, b]) => b === c && by[a]?.has(p.q)) || (NOBODY.test(title) && c !== 'TWN')) continue;
      const plain = title.replace(/\s*\((?!state|province|region|department|governorate|county|district|island|canton|oblast|prefecture|voivodeship).*?\)/g, '').replace(/,.*$/, '');
      if (AREA.test(plain) || NOT.test(c === 'NOR' || c === 'SWE' ? plain.replace(/ Municipality$/, '') : plain)) continue;
      const known = kinds.map((k) => raw.classes[k]).filter(Boolean), told = SAYS.test(raw.about?.[p.q] ?? ''), strong = told || known.some(([name]) => STRONG.test(name) && !RURAL.test(name)), rural = !strong && known.some(([name]) => RURAL.test(name)), old = known.some(([name]) => OLD.test(name));
      if (known.some(([name]) => PART.test(name) || /israeli|moshav|kibbutz/i.test(name)) || (c === 'SGP' && p.people < 2e6)) continue;
      if (!strong && !p.first && known.some(([name]) => LARGER.test(name))) continue;
      const town = strong || known.some(([name, yes]) => (yes || TOWN.test(name)) && !REGION.test(name));
      if (!town && !(p.first && !known.some(([name]) => UNFIT.test(name)))) { if (p.people >= min || p.first || p.seat || p.n >= 20) unsure.push(p.q); continue; }
      if (!strong && !p.first && known.some(([name]) => PIECE.test(name))) continue;
      if (gone && !(strong || p.n >= 40)) continue;
      if (/ (North|South|East|West|Central|Northeast|Southeast)$/.test(title) && known.some(([name]) => /local government area/.test(name))) continue;
      if (!p.people && old && !p.first) continue;
      some.push({ q: p.q, c, title, n: p.n, people: p.people, first: p.first, seat: p.seat, strong, rural, fame: p.n * (p.people || min / 2) ** 0.25 * (OVERRATED.test(title) ? 0.35 : 1) });
    }
    // All that are large enough, the smaller ones that are as well known as those, and the seats of districts. Villages have to be larger.
    some.sort((a, b) => b.n * (b.people || min / 4) ** 0.5 - a.n * (a.people || min / 4) ** 0.5);
    const many = Math.sqrt(raw.people[c] / 1e6), best = [...some].sort((a, b) => b.fame - a.fame), top = new Set(best.slice(0, 55 * many + 40)), usual = middle(some.filter((p) => p.people >= min && p.people < 2 * min).map((p) => p.fame)), kept = [];
    // Where everybody can name a few, also the small ones that are known abroad: Taormina, Grindelwald.
    if (ASKED.includes(c)) for (const p of best.slice(0, 350)) if (p.n > 40 ? p.people >= 3000 : p.n >= 30 && p.people >= 12000) p.known = true;
    for (const p of some) {
      const large = p.people >= min * (p.rural ? 4 : p.strong ? 1 : 1.3) || p.fame > usual * (p.rural ? 1.5 : 0.9) || (p.strong && p.people >= 12000 && p.n >= 30);
      const seat = p.seat && (p.people ? p.people >= min / 4 : p.n >= 5), next = !p.rural && kept.length < 34 * many + 20 && p.n >= (many < 2.3 ? 3 : 5);
      if (p.first || p.known || (top.has(p) && large) || ((large || seat || next) && kept.length < 62 * many + 50)) kept.push(p);
    }
    out.push(...kept);
  }
  return out.sort((a, b) => b.fame - a.fame);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const raw = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
  const { normalize } = await vite.ssrLoadModule('/src/normalize.ts');
  const { typos } = await vite.ssrLoadModule('/src/match.ts');
  const { countries, byId } = await vite.ssrLoadModule('/src/world.ts');
  await vite.close();
  const strip = (t, c) => t.replace(/\s*\(.*?\)/g, '').replace(/^City of (?=Brussels)|^City and County (Borough )?of | Municipality$| city$/g, '').replace(/,.*$/, '').replace(c === 'CHN' ? / Town$/ : /^$/, '').replace(/ City$/, (m, i, all) => (/^(New York|Mexico|Kansas|Oklahoma|Kuwait|Panama|Quebec|Ho Chi Minh|Salt Lake|Benin|Guatemala|Belize|Vatican|Quezon|Atlantic|Iowa|Jersey|Mexico|Carson|Jefferson|Cebu|Davao|San Pedro|Dodge|Traverse|Rapid|Sioux) City$/.test(all) ? m : '')).replace(/'/g, '’').trim();
  const lands = new Map(countries.flatMap((c) => c.keys.map((k) => [k, c.id])));
  const hand = (c, text) => text.split(/[;\n]/).map((s) => s.trim()).filter(Boolean).map((s) => { const all = s.split('|'); return { c, name: all[0], hand: all.slice(1) }; });
  /** The cities of Palestine by hand: the lists of Wikidata mix them with settlements. */
  const PSE = hand('PSE', `Jerusalem|Al-Quds|Al Quds|القدس;Gaza|Gaza City|غزة;Bethlehem|بيت لحم;Ramallah|رام الله;Haifa|حيفا;Hebron|Al-Khalil|الخليل;Nazareth|الناصرة;Jaffa|Yafa|يافا;Jericho|أريحا;Nablus|نابلس;Acre|Akka|عكا;Khan Yunis|Khan Younis|خان يونس;Rafah|رفح;Jenin|جنين;Tulkarm|Tulkarem|طولكرم;Safed|Safad|صفد;Beersheba|Bir as-Sab|Bir al-Saba|بئر السبع;Tiberias|Tabariyya|طبريا;Qalqilya|Qalqilyah|قلقيلية;Al-Bireh|El Bireh|البيرة
    Jabalia|Jabalya|جباليا;Beit Lahia|Beit Lahiya|بيت لاهيا;Deir al-Balah|دير البلح;Beit Hanoun|بيت حانون;Lydda|Lod|Al-Lidd|اللد;Ramla|Ramle|الرملة;Asqalan|Ashkelon|Al-Majdal|عسقلان;Umm al-Fahm|أم الفحم;Beit Jala|بيت جالا;Beit Sahour|بيت ساحور;Tubas|طوباس;Salfit|سلفيت;Yatta|يطا;Dura|دورا;Halhul|حلحول;Rahat|رهط;Sakhnin|سخنين;Shefa-Amr|Shefa Amr|Shafa Amr|شفاعمرو;Tamra|طمرة;Tayibe|Taibeh|الطيبة;Tira|Tireh|الطيرة;Baqa al-Gharbiyye|Baqa|باقة الغربية;Kafr Qasim|كفر قاسم;Qalansawe|Qalansuwa|قلنسوة;Beisan|Baysan|بيسان;Isdud|Ashdod|أسدود
    Birzeit|Bir Zeit|بيرزيت;Rawabi|روابي;Beitunia|بيتونيا;Abu Dis|أبو ديس;Al-Eizariya|Bethany|العيزرية;Al-Ram|الرام;Ad-Dhahiriya|Dhahiriya|الظاهرية;As-Samu|السموع;Idhna|إذنا;Sa’ir|سعير;Bani Na’im|بني نعيم;Beit Ummar|بيت أمر;Tarqumiyah|ترقوميا;Qabatiya|قباطية;Ya’bad|يعبد;Arraba|Arrabeh|عرابة;Al-Yamun|اليامون;Burqin|برقين;Tammun|طمون;Anabta|عنبتا;Attil|عتيل;Azzun|عزون;Biddya|بديا;Silwad|سلواد;Huwara|حوارة;Beita|بيتا;Aqraba|عقربا;Asira ash-Shamaliya|عصيرة الشمالية;Deir al-Ghusun|دير الغصون;Al-Khader|الخضر;Beit Fajjar|بيت فجار;Sebastia|سبسطية;Taybeh
    Bani Suheila|بني سهيلا;Abasan al-Kabira|Abasan|عبسان الكبيرة;Khuza’a|خزاعة;Al-Qarara|القرارة;Al-Zawayda|الزوايدة;Kafr Kanna|Cana|كفر كنا;Maghar|المغار;Daliyat al-Karmel|دالية الكرمل;Kafr Qara|كفر قرع;Ar’ara|عرعرة;Jisr az-Zarqa|جسر الزرقاء;Fureidis|الفريديس;Majd al-Krum|مجد الكروم;Reineh|الرينة;Iksal|إكسال;Kafr Yasif|كفر ياسيف;Abu Ghosh|أبو غوش;Hura|حورة;Lakiya|اللقية;Kuseife|Kseife|كسيفة;Deir Hanna|دير حنا;Deir al-Asad|دير الأسد;Beit Furik|بيت فوريك;Anata|عناتا;Ubeidiya|العبيدية;Taffuh|تفوح;Tuqu|Taqu|تقوع;Qaffin|قفين;Silat al-Harithiya|سيلة الحارثية;Nahalin|نحالين;Beit Awwa|بيت عوا;Silat ad-Dhahr|سيلة الظهر;Sinjil|سنجل;Zababdeh|الزبابدة;Ni’lin|نعلين;Deir Dibwan|دير دبوان`).map((p, i) => ({ ...p, fame: 7000 * (i < 20 ? 0.86 ** i : 0.86 ** 20 * 0.96 ** (i - 20)) }));
  /** What people also call them, short names included. */
  const SAID = Object.fromEntries(`New York City: NYC, New York, Big Apple; Los Angeles: LA, L.A.; Washington: DC, D.C., Washington DC; San Francisco: SF; Las Vegas: Vegas; Philadelphia: Philly; New Orleans: NOLA; Kuala Lumpur: KL
Rio de Janeiro: Rio; Ho Chi Minh City: Saigon, HCMC; Mumbai: Bombay; Kolkata: Calcutta; Chennai: Madras; Bengaluru: Bangalore; Beijing: Peking; Guangzhou: Canton; Istanbul: Constantinople; Hong Kong: HK
Saint Petersburg: St Petersburg, Leningrad; Volgograd: Stalingrad; Kyiv: Kiev; Odesa: Odessa; Kharkiv: Kharkov; Lviv: Lvov; Kraków: Cracow; Gdańsk: Danzig; Gothenburg: Göteborg; Mexico City: CDMX, Ciudad de Mexico; Yangon: Rangoon
Newcastle upon Tyne: Newcastle; Kingston upon Hull: Hull; Stoke-on-Trent: Stoke; Freiburg im Breisgau: Freiburg; Frankfurt: Frankfurt am Main; Nizhny Novgorod: Nizhny; Rostov-on-Don: Rostov; Urfa: Şanlıurfa, Sanliurfa; Gqeberha: Port Elizabeth
Palma de Mallorca: Palma; Las Palmas: Las Palmas de Gran Canaria; Santa Cruz de Tenerife: Tenerife; Brussels: Bruxelles, Brussel; Prayagraj: Allahabad; Varanasi: Benares; Astana: Nur-Sultan; Dessau-Roßlau: Dessau; Houmt El Souk: Houmt Souk, Djerba, Jerba; Marsa Matrouh: Marsa Matruh`.split(/[;\n]/).map((l) => l.trim().split(': ')).map(([a, b]) => [a, b.split(', ')]));
  /** Towns of places that aren't countries of their own: under the country they belong to, on the continent where they lie. */
  const FAR = `DNK -51.7 64.2 Nuuk|Godthab; DNK -6.8 62 Tórshavn; DNK -51.1 69.2 Ilulissat; DNK -53.7 66.9 Sisimiut; DNK -6.6 62.2 Klaksvík; USA -66.1 18.4 San Juan; USA -66.6 18 Ponce; USA 144.8 13.5 Hagåtña|Agana; USA 144.8 13.5 Dededo; USA 145.7 15.2 Saipan; USA -170.7 -14.3 Pago Pago; USA -64.9 18.3 Charlotte Amalie
GBR -5.35 36.14 Gibraltar; GBR -64.8 32.3 Hamilton; GBR -81.4 19.3 George Town; GBR -71.1 21.5 Cockburn Town; GBR -72.3 21.8 Providenciales; GBR -64.6 18.4 Road Town; GBR -63.1 18.2 The Valley; GBR -57.9 -51.7 Stanley|Port Stanley; GBR -5.7 -15.9 Jamestown; GBR -4.5 54.15 Douglas; GBR -2.1 49.2 Saint Helier|St Helier; GBR -2.5 49.5 Saint Peter Port|St Peter Port
NLD -68.9 12.1 Willemstad; NLD -70 12.5 Oranjestad; NLD -69.9 12.4 San Nicolaas; NLD -63 18 Philipsburg; NLD -68.3 12.2 Kralendijk; FRA -63.1 18.1 Marigot; FRA -62.9 17.9 Gustavia; FRA -61.7 16 Basse-Terre; FRA -61.5 16.2 Pointe-à-Pitre; FRA -61.1 14.6 Fort-de-France; FRA -52.3 4.9 Cayenne; FRA -52.6 5.2 Kourou; FRA -54 5.5 Saint-Laurent-du-Maroni; FRA -56.2 46.8 Saint-Pierre
FRA 55.4 -20.9 Saint-Denis; FRA 55.5 -21.3 Saint-Pierre; FRA 45.2 -12.8 Mamoudzou; FRA 166.4 -22.3 Nouméa; FRA -149.6 -17.5 Papeete; NZL -159.8 -21.2 Avarua; NOR 15.6 78.2 Longyearbyen; FIN 19.9 60.1 Mariehamn`.split(/[;\n]/).map((s) => { const [, c, x, y, names] = /^(\w+) (\S+) (\S+) (.+)$/.exec(s.trim()); return { ...hand(c, names)[0], at: [+x, +y], fame: 1500, far: true }; });
  /** Not asked for by country, but still cities in Africa. */
  const SAHARA = hand('', 'Laayoune|El Aaiún|Laâyoune|El Aaiun|Al-Ayun|العيون;Dakhla|Ad-Dakhla|Villa Cisneros|الداخلة;Smara|Semara|السمارة;Boujdour|Bojador|بوجدور').map((p) => ({ ...p, note: 'Western Sahara', fame: 600 }));
  const ARAB = new Set('DZA BHR COM TCD DJI EGY IRQ JOR KWT LBN LBY MRT MAR OMN PSE QAT SAU SOM SDN SYR TUN ARE YEM '.split(' '));
  const list = [...chosen(raw).map((p) => ({ ...p, at: raw.places[p.q][4], name: p.title.startsWith('Washington, D.C.') ? 'Washington' : strip(p.title, p.c) })), ...PSE].filter((p) => normalize(p.name));
  /** Real ones that Wikidata has as an island, a district or a camp. */
  for (const s of 'GRC Samos;TUR Side;CAN Fort McMurray;IDN Merauke;IDN Nabire;IDN Wamena;KHM Ta Khmau;KHM Pailin;CRI Desamparados;KWT Fahaheel'.split(';')) if (!list.some((p) => p.c === s.slice(0, 3) && p.name === s.slice(4))) list.push({ ...hand(s.slice(0, 3), s.slice(4))[0], fame: 300 });
  for (const p of list) if (p.name.includes('/')) p.hand = [...p.name.split('/'), ...p.hand ?? []];
  /** The ones that count in the wider lists too. */
  const wide = [...list, ...SAHARA];
  for (const p of FAR) { const there = list.find((x) => x.c === p.c && x.name === p.name); if (there) there.fame = Math.max(there.fame, p.fame); else wide.push(p); }
  // Every capital, however small.
  for (const c of countries) for (const name of c.capital.split(' / ')) {
    const k = normalize(name), own = list.filter((p) => p.c === c.id), keys = c.capital.includes(' / ') ? [] : c.capitalKeys;
    const there = own.find((p) => normalize(p.name) === k) ?? own.find((p) => c.capitalKeys.includes(normalize(p.name)) || namesOf(p).some(([, n]) => normalize(n) === k));
    if (!there) wide.push({ c: c.id, name, hand: keys, fame: 2500 });
    else { there.hand = [name, ...keys, ...there.hand ?? []]; there.fame = Math.max(there.fame, 2500); }
  }
  /** The names of a place in order of use, each with its language, "or" for another English one and "own" for the local one. */
  function namesOf(p) {
    const all = (raw.names[p.q] || '').split('|').filter(Boolean).map((s) => [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 1)]), order = 'hand en own fr ar es de it pt or nl tr pl'.split(' ');
    // "Diwaniyah" for Al Diwaniyah.
    const bare = ARAB.has(p.c) ? [p.name, ...all.map(([, n]) => n)].map((n) => /^(?:al|el|an|as|ash|at|ad|ar|az)[- ](.{3,})$/i.exec(n)?.[1]).filter(Boolean).slice(0, 2) : [];
    return [...[...SAID[p.name] ?? [], ...p.hand ?? []].map((n) => ['hand', n]), ...bare.map((n) => ['en', n]), ...all].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  }
  const short = new Set(Object.values(SAID).flat().map(normalize));
  wide.sort((a, b) => b.fame - a.fame);
  // The other spellings: many for the famous places, for the small ones only those that aren't forgiven as a slip anyway.
  wide.forEach((p, i) => {
    const main = normalize(p.name), own = lands.get(main), famous = i < 1500, keys = new Map();
    for (const [how, name] of namesOf(p)) for (const n of [name.replace(/\s*\(.*?\)/g, '').split(',')[0], how === 'hand' ? name : '']) {
      const k = normalize(n);
      if (!k || k === main || keys.has(k) || k.length > 31 || /^\d+$/.test(k) || (k.length < 3 && !short.has(k)) || (lands.has(k) && lands.get(k) !== own)) continue;
      if (how !== 'hand') {
        if (k.startsWith(main) && (lands.has(k.slice(main.length)) || /capital|^city.*[^y]$/.test(k.slice(main.length)))) continue;
        if (/^(municipality|cityof|city.*of|desa|distrett|gmina|municipio|municipiode|kotaadmin|commune)|(municipality|microdistrict|atoll|town|village|district)$/.test(k) && !k.startsWith(main + 'city')) continue;
        if (!famous) {
          if (/[^a-z0-9]/.test(k) && !(ARAB.has(p.c) && /[\u0600-\u06ff]/.test(k))) continue;
          const size = Math.min(k.length, main.length);
          if ([main, ...keys.keys()].some((x) => typos(x, k, size >= 9 ? 2 : size >= 5 ? 1 : 0) < 3)) continue;
        }
      }
      keys.set(k, how === 'hand' ? 1 : how === 'or' ? 25 : 4);
    }
    p.keys = [...keys].slice(0, famous ? 14 : i < 6000 ? 4 : 1);
  });
  const FOLDER = new URL('../src/data/cities/', import.meta.url);
  rmSync(FOLDER, { recursive: true, force: true });
  mkdirSync(FOLDER, { recursive: true });
  /** The continents a city is on. Some countries lie on two, or have islands far away. */
  function on(p) {
    if (!p.c) return ['Africa'];
    const [x, y] = p.at ?? [], own = byId.get(p.c).continent;
    if (['CYP', 'GEO', 'ARM', 'AZE'].includes(p.c)) return ['Europe', 'Asia'];
    if (x === undefined) return [own];
    if (p.name === 'Istanbul') return ['Europe', 'Asia'];
    if (p.c === 'TUR') return [x < 29 && y > 40.3 && !(x > 26.1 && y < 40.5) ? 'Europe' : 'Asia'];
    if (p.c === 'RUS') return [x > 60 || x < 0 ? 'Asia' : 'Europe'];
    if (p.c === 'KAZ') return x < 52 ? ['Europe', 'Asia'] : ['Asia'];
    if (['FRA', 'ESP', 'GBR', 'NLD', 'PRT', 'DNK'].includes(p.c) && (y < 36 || x < -45)) return [x > 150 || x < -140 ? 'Oceania' : x > -30 ? 'Africa' : y > 9 ? 'North America' : 'South America'];
    return p.c === 'USA' && y < 30 && (x < -150 || x > 100) ? ['Oceania', own] : [own];
  }
  const files = {}, sizes = [], MOST = 8000;
  function write(text, file, places, known) {
    const names = new Map(places.map((p) => [normalize(p.name), p.fame]).sort((a, b) => a[1] - b[1])), taken = new Map(), more = [], lost = [];
    for (const p of [...places].sort((a, b) => b.fame - a.fame)) {
      const main = normalize(p.name);
      if (taken.has(main)) { if (normalize(taken.get(main).name) !== main) lost.push(`${p.name}→${taken.get(main).name}`); continue; }
      const keys = p.keys.filter(([k, least]) => !taken.has(k) && !(names.get(k) * least > p.fame)).map(([k]) => k);
      for (const k of [main, ...keys]) taken.set(k, p);
      more.push([p.name, p.note ?? '', p.c, keys.join('|')]);
    }
    // The long tail of the world as text, "TUNTataouine|foumtataouine;KENWote", or it is a third larger.
    const line = (p) => p[2] + p[0] + (p[3] && `|${p[3]}`), top = more.filter((p, i) => i < MOST || p[1]), tail = file === 'world' ? more.filter((p, i) => i >= MOST && !p[1]) : [];
    const rest = Array.from({ length: Math.ceil(tail.length / 100) }, (_, i) => tail.slice(i * 100, i * 100 + 100).map(line).join(';'));
    const done = JSON.stringify({ also: {}, known, more: tail.length ? top : more, ...(tail.length ? { rest } : {}) });
    if (/israel|tel ?aviv|تل ?أبيب|إسرائيل/i.test(done)) throw new Error(`a name that must not appear, in ${file}`);
    // A line for every hundred, so that a change can be read and the file stays small.
    let n = 0;
    writeFileSync(new URL(`${file}.json`, FOLDER), done.replace(/\],\[/g, () => (++n % 100 ? '],[' : '],\n[')));
    files[text] = file;
    sizes.push(`${file} ${more.length} (${Math.round(Buffer.byteLength(done) / 1024)}K, ${Math.round(gzipSync(done).length / 1024)}K packed): ${more.slice(0, 6).map((m) => m[0]).join(', ')}${lost.length ? ` | ${lost.length} are another name of a better known one: ${lost.slice(0, 25).join(', ')}` : ''}`);
  }
  const THE = { USA: 'the United States', GBR: 'the United Kingdom', NLD: 'the Netherlands', ARE: 'the United Arab Emirates' };
  for (const c of ASKED) write(`A city in ${THE[c] ?? byId.get(c).name}`, byId.get(c).name.normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-'), wide.filter((p) => p.c === c && !p.far), 40);
  write('A city anywhere in the world', 'world', wide, 400);
  // The continents have lists of their own: there is a Cartagena in Spain and one in Colombia.
  for (const k of ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania']) write(`A city in ${k}`, k.toLowerCase().replace(' ', '-'), wide.filter((p) => on(p).includes(k)), 120);
  writeFileSync(new URL('../src/data/cities.json', import.meta.url), `${JSON.stringify(files, null, 1)}\n`);
  console.log(sizes.join('\n'));
}
