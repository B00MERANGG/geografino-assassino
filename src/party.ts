// The questions of an expedition with friends. All made by narrowing the lists of the daily trip, "a castle in France" or
// "a city that starts with C", so nothing here needs facts of its own, and none of them is ever a question of the day.
// As with the daily ones, everybody has to know a few answers.
import { normalize } from './normalize';
import { FAME, fill, plain, prompts, type Prompt, type Reply } from './questions';
import { asked } from './selection';
import { byId, type Continent } from './world';

export type Group = 'countries' | 'capitals' | 'cities' | 'sights' | 'nature' | 'lore';
export interface Ask { group: Group; text: string; /** The long list it is a part of. */ from: Prompt; /** The country it is about. */ place?: string; /** The same answer, maybe under its other name, when it fits. */ fits(a: Reply): Reply | undefined }

/** Fewer answers than this is no choice. */
export const FEWEST = 8;
const CONTINENTS: Continent[] = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
/** Often counted with either continent, so they are right for both. */
const EITHER = new Set(['TUR', 'RUS', 'CYP', 'GEO', 'ARM', 'AZE', 'KAZ']);
export const onContinent = (id: string, k: Continent) => byId.get(id)?.continent === k || ((k === 'Europe' || k === 'Asia') && EITHER.has(id));

/** Russian places beyond the Urals; its others are in Europe. */
const SIBERIA = /Baikal|Amur|^Lena|^Ob$|Yenisei|Angara|Aldan|Vilyu|Tobol|Ishim|Indigirka|Kolyma|Klyuchevskaya|Avachinsky|Koryaksky|Shiveluch|Atlasov|Antsiferov|Kronotsk|Krasheninnikov|Tolbachik|Ichinsky|Sarychev|Broutona|Akademia Nauk|Ebeko|Mutnovsky|Chikurachki|Tyatya|Taymyr|Teletskoye|Kurile|Vivi|Chany|Khasan|Kulunda|Pyasino|Labynkyr|Chebarkul|Belukha/;
/** On the border itself. */
const BORDER = /Elbrus|Kazbek|Narodnaya|Bazardüzü|Shkhara/;
/** Istanbul is on both sides; the rest of Türkiye that anybody names is in Asia. */
const ISTANBUL = /Hagia|Blue Mosque|Topkap|Dolmabah|Galata|Süleymaniye|Selimiye Mosque$|Chora|New Mosque|Fatih|Ortaköy|Rüstem|Sokollu|Bayezid|Rumelihisar|Yıldız|Çırağan|Constantinople|Boukoleon|Yedikule|Istanbul|Taksim|Beyazıt|Forum of|Zincirlikuyu|Bosphorus|Osman/;
/** Whether a place, not a whole country, is on a continent. */
const placeOn = (a: Reply, k: Continent, group: Group) => {
  const side = a.flag === 'RUS' && !BORDER.test(a.name) ? (SIBERIA.test(a.name) ? 'Asia' : 'Europe') : a.flag === 'TUR' && group !== 'lore' && !ISTANBUL.test(a.name) ? 'Asia' : undefined;
  return side ? side === k : onContinent(a.flag!, k);
};

const daily = new Set(Object.values(asked).flat());
const pool: Ask[] = [];
const fame = new Map(FAME.map((id, i) => [id, i]));
/** Whether the fourth country that comes to mind is still one that everybody knows. */
const easy = (list: Reply[]) => (list.map((a) => fame.get(a.id) ?? 999).sort((a, b) => a - b)[3] ?? 999) < 62;
const PLAIN = / in (Africa|Asia|Europe|North America|South America|Oceania)\b/;
for (const p of prompts) {
  if (/ |^either/.test(p.kind) || PLAIN.test(p.text)) continue;
  for (const k of CONTINENTS) {
    const those = p.answers.filter((a) => onContinent(a.id, k));
    if (those.length < FEWEST || those.length > p.answers.length * 0.8 || !easy(those)) continue;
    const text = p.text.replace(/^(Name (?:a|the capital of a)(?: huge| tiny| landlocked)? (?:country|capital city))/, `$1 in ${k}`).replace(' in the Commonwealth', ' that is in the Commonwealth');
    if (!daily.has(text)) pool.push({ group: p.topic === 'capitals' ? 'capitals' : 'countries', text, from: p, fits: (a) => (onContinent(a.id, k) ? a : undefined) });
  }
}

// Taking turns needs questions that everybody can say something about, so only countries with several sights that the whole world knows.
for (const k of CONTINENTS) {
  // The best known first, as in the questions about capitals.
  const from = prompts.find((p) => p.text === `Name a capital city in ${k}`)!;
  const country = (a: Reply): Reply => { const c = byId.get(a.id)!; return { id: c.id, name: c.name, keys: c.keys, flag: c.id }; };
  pool.push({ group: 'countries', text: `Name a country in ${k}`, from: { ...from, topic: 'maps', kind: 'continent-country' }, fits: country });
}

const THE: Record<string, string> = { USA: 'the United States', GBR: 'the United Kingdom' };
/** What stands in one country, or on one continent. Left out: whatever often lies on a border, such as the bridges to Canada. */
const STANDS: [group: Group, kind: string, name: string, countries: string, continents: Continent[]][] = [
  ['sights', 'A famous museum', 'a museum', 'FRA GBR USA', ['Europe', 'North America']],
  ['sights', 'A famous bridge', 'a bridge', 'USA GBR', ['Europe', 'North America']],
  ['sights', 'A famous tower or skyscraper', 'a tower or skyscraper', 'GBR USA', ['Asia', 'Europe', 'North America']],
  ['sights', 'A famous castle, palace or fort', 'a castle, palace or fort', 'GBR FRA', ['Asia', 'Europe']],
  ['sights', 'A famous church, mosque, temple or shrine', 'a church, mosque, temple or shrine', 'PSE ITA', ['Asia', 'Europe']],
  ['sights', 'An ancient city or ruin', 'an ancient city or ruin', 'MEX GRC', ['Asia', 'Europe', 'North America']],
  ['sights', 'A famous statue', 'a statue', 'USA', ['Europe', 'North America']],
  ['sights', 'A famous square', 'a square', '', ['Asia', 'Europe']],
  ['sights', 'A famous stadium', 'a stadium', 'GBR', ['Europe', 'North America']],
  ['sights', 'A famous tomb, mausoleum or cemetery', 'a tomb, mausoleum or cemetery', '', ['Africa', 'Asia']],
  ['nature', 'A national park', 'a national park', 'USA', ['Africa', 'North America']],
  ['nature', 'A famous beach', 'a beach', 'USA', ['North America']],
  ['nature', 'A volcano', 'a volcano', 'USA', ['Asia', 'Europe', 'North America']],
  ['nature', 'A famous waterfall', 'a waterfall', '', ['North America']],
  ['nature', 'A lake', 'a lake', '', ['Africa', 'Asia', 'North America']],
  ['nature', 'A mountain that isn’t in the Himalayas', 'a mountain', '', ['Africa', 'Europe', 'North America', 'South America']],
  ['nature', 'A river at least 1,000 km long', 'a river longer than 1,000 km', '', ['Africa', 'Asia', 'Europe', 'North America', 'South America']],
  ['nature', 'A desert', 'a desert', '', ['Africa', 'Asia']],
  ['lore', 'A dish that one country is famous for', 'a famous national dish', '', ['Asia', 'Europe', 'North America']],
  ['lore', 'A drink that comes from somewhere', 'a famous drink', '', ['Europe', 'Asia', 'North America']],
  ['lore', 'A dance that comes from somewhere', 'a famous dance', '', ['Europe', 'North America']],
  ['lore', 'A piece of clothing that belongs to one place', 'a piece of traditional clothing', '', ['Asia', 'Europe']],
  ['sights', 'A famous gate, arch or wall', 'a gate, arch or wall', '', ['Asia', 'Europe']],
  ['sights', 'A famous market, bazaar or souk', 'a market, bazaar or souk', '', ['Asia', 'Europe']],
  ['sights', 'A famous theme park or water park', 'a theme park or water park', 'USA', ['Asia', 'Europe']],
  ['sights', 'A famous park or garden in a city', 'a park or garden', 'GBR USA FRA', ['Asia', 'Europe']],
  ['sights', 'A famous theatre, opera house or concert hall', 'a theatre, opera house or concert hall', 'USA GBR', ['Europe']],
  ['sights', 'A famous airport', 'an airport', 'USA', ['Asia', 'Europe', 'South America']],
  ['nature', 'A famous forest or jungle', 'a forest or jungle', '', ['Europe']],
  ['nature', 'A famous cape', 'a cape', '', ['Africa', 'Europe']],
  ['cities', 'A city with a metro, subway or underground', 'a city with a metro, subway or underground', 'CHN DEU JPN USA', ['Asia', 'Europe', 'North America', 'South America']],
  ['cities', 'A city that used to be the capital of a country, a kingdom or an empire', 'a city that used to be a capital', 'CHN DEU ITA', ['Africa', 'Asia', 'Europe']],
  ['cities', 'A city or town on the Mediterranean Sea', 'a city or town on the Mediterranean Sea', 'ESP FRA GRC ITA TUR', ['Africa', 'Asia']],
  ['lore', 'A martial art or a sport that comes from one country', 'a martial art or a sport', 'GBR JPN USA', ['Asia', 'Europe']],
  ['lore', 'A sweet or dessert that a country is famous for', 'a sweet or dessert', 'FRA GBR ITA USA', ['Asia', 'Europe', 'South America']],
  ['lore', 'A musical instrument that a country or a people is famous for', 'a musical instrument', '', ['Africa', 'Asia', 'Europe', 'South America']],
  ['lore', 'A food or drink named after a place', 'a food or drink named after a place', 'FRA GBR ITA USA', ['Asia', 'Europe']],
  ['lore', 'A famous festival or carnival', 'a festival or carnival', 'ESP USA', ['Asia', 'Europe', 'South America']],
  ['lore', 'A famous train or railway', 'a train or railway', 'GBR', ['Asia', 'Europe', 'North America']],
];
/** In the long lists for a reason, but not quite what these questions ask for, or on an island far from the country it belongs to. */
const NOT = new Set(['Basilica Cistern', 'Ani', 'Kafes', 'Flamenco Beach', 'Fort Jesus', 'Bora Bora', 'Nereid Monument', 'Gorham’s Cave', 'Réunion National Park']);
for (const [group, kind, name, where, continents] of STANDS) {
  const from = prompts.find((p) => p.kind === kind)!, add = (text: string, place: string, there: (a: Reply) => boolean) => {
    if (!daily.has(text)) pool.push({ group, text, place, from, fits: (a) => (a.flag && there(a) && !NOT.has(a.id) ? a : undefined) });
  };
  const from_ = group === 'lore' && !/ place$|festival|train/.test(name) ? 'from' : 'in';
  for (const id of where.split(' ').filter(Boolean)) add(`Name ${name} ${from_} ${THE[id] ?? byId.get(id)!.name}`, id, (a) => a.flag === id);
  for (const k of continents) add(`Name ${name} ${from_} ${k}`, k, (a) => placeOn(a, k, group));
}

/** The letters that a few famous cities start with. */
for (const l of 'ABCDFGHIJKLMNOPRSTVW') {
  const from = prompts.find((p) => p.kind === 'A city anywhere in the world')!;
  pool.push({ group: 'cities', text: `Name a city that starts with ${l}`, from, fits: (a) => (normalize(a.name)[0] === l.toLowerCase() ? a : undefined) });
}
for (const [k, ls] of [['Europe', 'ABCLMPSV'], ['Asia', 'BDHKMST'], ['Africa', 'ACKM'], ['North America', 'BCMST']] as const) for (const l of ls) {
  pool.push({ group: 'cities', text: `Name a city in ${k} that starts with ${l}`, place: k, from: prompts.find((p) => p.kind === `A city in ${k}`)!, fits: (a) => (normalize(a.name)[0] === l.toLowerCase() ? a : undefined) });
}
/** Whole lists that are never asked on a day. */
const WHOLE: [group: Group, kind: string, place: string][] = [
  ['cities', 'A city or town in Florida', 'USA'], ['cities', 'A city or town in Texas', 'USA'], ['nature', 'An island of Thailand', 'THA'], ['nature', 'A lake in Italy', 'ITA'], ['nature', 'A river in Spain', 'ESP'],
];
for (const [group, kind, place] of WHOLE) { const from = prompts.find((p) => p.kind === kind)!; pool.push({ group, text: from.text, place, from, fits: (a) => a }); }
for (const p of prompts) if (/^either/.test(p.kind) && !daily.has(p.text)) pool.push({ group: 'countries', text: p.text, from: p, fits: (a) => a });
for (const k of CONTINENTS) pool.push({ group: 'cities', text: `Name a city in ${k}`, place: k, from: prompts.find((p) => p.kind === `A city in ${k}`)!, fits: (a) => a });

/** Lists that are only asked for a part of the alphabet, which comes where the # is. The letters that are asked alone are those with enough that everybody knows. */
const LETTERS: [group: Group, kind: string, text: string, alone: string][] = [
  ['nature', 'An island that isn’t a country', 'Name an island that isn’t a country and starts with #', 'bcmst'],
  ['nature', 'A Mediterranean island', 'Name a Mediterranean island that starts with #', 'cms'],
  ['nature', 'A river at least 1,000 km long', 'Name a river longer than 1,000 km that starts with #', 'm'],
  ['nature', 'A sea', 'Name a sea that starts with #', 'abc'],
  ['nature', 'A mountain range', 'Name a mountain range that starts with #', 'a'],
  ['lore', 'A country or empire that no longer exists', 'Name a vanished country or empire that starts with #', ''],
  ['lore', 'An old name of a city', 'Name a city by its old name, starting with #', ''],
  ['lore', 'A kind of money in use today', 'Name a currency that starts with #', 'dr'],
  ['lore', 'A US state', 'Name a US state that starts with #', 'mn'],
  ['lore', 'The capital of a US state', 'Name the capital of a US state that starts with #', ''],
  ['lore', 'A territory that isn’t a country of its own', 'Name a territory that belongs to another country and starts with #', ''],
];
/** Where the alphabet begins in a name: "Mount Etna" is under E. */
const letter = (name: string) => plain(name)[0];
for (const [group, kind, text, alone] of LETTERS) {
  const from = prompts.find((p) => p.kind === kind)!;
  for (const l of alone) {
    /** Where "Isle of Man" or "Sea of Japan" could be under two letters, neither is asked. */
    if (from.answers.some((a) => [a.name, ...a.also ?? []].some((n) => normalize(n.replace(/^the /i, ''))[0] === l && letter(n) !== l))) continue;
    const fits = (a: Reply) => {
      const name = [a.name, ...a.also ?? []].find((n) => letter(n) === l);
      return name === undefined ? undefined : name === a.name ? a : { ...a, name };
    };
    if (from.answers.filter(fits).length >= FEWEST) pool.push({ group, text: text.replace('#', l.toUpperCase()), from, fits });
  }
  stretches(group, text, from);
}
/** One letter is not enough for a big party: a stretch of the alphabet is. */
function stretches(group: Group, text: string, from: Prompt) {
  const names = (a: Reply) => [a.name, ...a.also ?? []].filter((n) => /^[a-z]/.test(plain(n)));
  for (const [a, z] of ['af', 'gl', 'mr', 'sz']) {
    const within = (l: string) => l >= a && l <= z;
    const fits = (r: Reply) => {
      // "Isle of Man" could be looked for under two letters, so it is right in both places.
      const name = names(r).find((n) => within(letter(n)) || within(normalize(n.replace(/^the /i, ''))[0]));
      return name === undefined ? undefined : name === r.name ? r : { ...r, name };
    };
    if (from.answers.filter(fits).length >= 14) pool.push({ group, text: text.replace('#', `a letter from ${a.toUpperCase()} to ${z.toUpperCase()}`), from, fits });
  }
}
{
  const all = CONTINENTS.map((k) => prompts.find((p) => p.text === `Name a capital city in ${k}`)!), known = new Map(FAME.map((id, i) => [id, i])), of = (a: Reply) => known.get(a.flag ?? a.id) ?? 999;
  stretches('capitals', 'Name a capital city that starts with #', { ...all[0], kind: 'capital-letters', answers: all.flatMap((p) => p.answers).sort((a, b) => of(a) - of(b)) });
}
export const asks: readonly Ask[] = pool;

const made = new Map<string, Prompt>();
const filled = new Set<Prompt>();
/** Fetch the long lists that these questions are a part of. */
export async function prepareAsks(list: Ask[]): Promise<void> {
  await fill(list.map((q) => q.from));
  for (const q of list) filled.add(q.from);
}
/** The question with all its answers, or undefined while its list is still on the way. */
export function promptOf(q: Ask): Prompt | undefined {
  if (!filled.has(q.from)) return undefined;
  let p = made.get(q.text);
  if (!p) {
    const { answers, byHand } = q.from, take = (list: Reply[]) => list.map(q.fits).filter((a) => a !== undefined);
    p = { ...q.from, text: q.text, answers: take(answers), byHand: byHand === undefined ? undefined : take(answers.slice(0, byHand)).length };
    made.set(q.text, p);
  }
  return p;
}
