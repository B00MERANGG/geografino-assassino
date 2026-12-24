// The questions of an expedition with friends. All made by narrowing the lists of the daily trip, "a castle in Germany" or
// "a cheese that starts with C", so nothing here needs facts of its own, and none of them is ever a question of the day.
import { normalize } from './normalize';
import { FAME, fill, plain, prompts, type Prompt, type Reply } from './questions';
import { byId, type Continent } from './world';

export type Group = 'countries' | 'capitals' | 'sights' | 'nature' | 'lore';
export interface Ask { group: Group; text: string; /** The long list it is a part of. */ from: Prompt; /** The country it is about. */ place?: string; /** The same answer, maybe under its other name, when it fits. */ fits(a: Reply): Reply | undefined }

/** Fewer answers than this is no choice. */
export const FEWEST = 8;
const CONTINENTS: Continent[] = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
/** Often counted with either continent, so they are right for both. */
const EITHER = new Set(['TUR', 'RUS', 'CYP', 'GEO', 'ARM', 'AZE', 'KAZ']);
export const onContinent = (id: string, k: Continent) => byId.get(id)?.continent === k || ((k === 'Europe' || k === 'Asia') && EITHER.has(id));

const pool: Ask[] = [];
const PLAIN = / in (Africa|Asia|Europe|North America|South America|Oceania)\b/;
for (const p of prompts) {
  if (p.kind.includes(' ') || PLAIN.test(p.text)) continue;
  for (const k of CONTINENTS) {
    const n = p.answers.filter((a) => onContinent(a.id, k)).length;
    if (n < FEWEST || n > p.answers.length * 0.8) continue;
    const text = p.text.replace(/^(Name (?:a|the capital of a)(?: huge| tiny| landlocked)? (?:country|capital city))/, `$1 in ${k}`).replace(' in the Commonwealth', ' that is in the Commonwealth');
    pool.push({ group: p.topic === 'capitals' ? 'capitals' : 'countries', text, from: p, fits: (a) => (onContinent(a.id, k) ? a : undefined) });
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
  ['sights', 'A famous museum', 'a museum', 'FRA GBR USA NLD', ['Asia', 'Europe', 'North America']],
  ['sights', 'A famous bridge', 'a bridge', 'USA GBR FRA', ['Asia', 'Europe', 'North America']],
  ['sights', 'A famous tower or skyscraper', 'a tower or skyscraper', 'GBR USA', ['Asia', 'Europe', 'North America']],
  ['sights', 'A famous castle, palace or fort', 'a castle, palace or fort', 'GBR FRA', ['Asia', 'Europe']],
  ['sights', 'A famous church, mosque, temple or shrine', 'a church, mosque, temple or shrine', 'PSE ITA', ['Africa', 'Asia', 'Europe']],
  ['sights', 'An ancient city or ruin', 'an ancient city or ruin', 'TUR IRQ MEX GRC', ['Africa', 'Asia', 'Europe', 'North America']],
  ['sights', 'A famous statue', 'a statue', 'USA ITA GBR', ['Asia', 'Europe', 'North America']],
  ['sights', 'A famous square', 'a square', 'ITA', ['Asia', 'Europe']],
  ['sights', 'A famous stadium', 'a stadium', 'GBR ITA USA', ['Asia', 'Europe', 'North America']],
  ['sights', 'A famous tomb, mausoleum or cemetery', 'a tomb, mausoleum or cemetery', 'FRA', ['Africa', 'Asia', 'Europe']],
  ['nature', 'A national park', 'a national park', 'USA', ['Africa', 'Asia', 'Europe', 'North America', 'South America']],
  ['nature', 'A famous cave', 'a cave', '', ['Asia', 'Europe']],
  ['nature', 'A famous beach', 'a beach', 'USA FRA', ['Asia', 'Europe', 'North America']],
  ['nature', 'A volcano', 'a volcano', 'IDN USA ISL', ['Africa', 'Asia', 'Europe', 'North America']],
  ['nature', 'A famous waterfall', 'a waterfall', 'ISL', ['Africa', 'Asia', 'Europe', 'North America']],
  ['nature', 'A lake', 'a lake', 'GBR', ['Africa', 'Asia', 'Europe', 'North America']],
  ['nature', 'A mountain that isn’t in the Himalayas', 'a mountain', '', ['Africa', 'Europe', 'North America', 'South America']],
  ['nature', 'A river at least 1,000 km long', 'a river longer than 1,000 km', '', ['Africa', 'Asia', 'Europe', 'North America', 'South America']],
  ['nature', 'A desert', 'a desert', '', ['Africa', 'Asia']],
];
/** In the long lists for a reason, but not quite what these questions ask for, or on an island far from the country it belongs to. */
const NOT = new Set(['Basilica Cistern', 'Ani', 'Kafes', 'Flamenco Beach', 'Fort Jesus', 'Bora Bora', 'Nereid Monument', 'Gorham’s Cave', 'Réunion National Park']);
const daily = new Set(prompts.map((p) => p.text));
for (const [group, kind, name, where, continents] of STANDS) {
  const from = prompts.find((p) => p.kind === kind)!, add = (text: string, place: string, there: (flag: string) => boolean) => {
    if (!daily.has(text)) pool.push({ group, text, place, from, fits: (a) => (a.flag && there(a.flag) && !NOT.has(a.id) ? a : undefined) });
  };
  for (const id of where.split(' ').filter(Boolean)) add(`Name ${name} in ${THE[id] ?? byId.get(id)!.name}`, id, (f) => f === id);
  for (const k of continents) add(`Name ${name} in ${k}`, k, (f) => onContinent(f, k));
}

/** Lists that are only asked for one letter, which comes where the # is. */
const LETTERS: [group: Group, kind: string, text: string][] = [
  ['nature', 'An island that isn’t a country', 'Name an island that isn’t a country and starts with #'],
  ['nature', 'A Greek island', 'Name a Greek island that starts with #'],
  ['nature', 'An Italian island', 'Name an Italian island that starts with #'],
  ['nature', 'A river at least 1,000 km long', 'Name a river longer than 1,000 km that starts with #'],
  ['nature', 'A sea', 'Name a sea that starts with #'],
  ['nature', 'A mountain range', 'Name a mountain range that starts with #'],
  ['lore', 'A country or empire that no longer exists', 'Name a vanished country or empire that starts with #'],
  ['lore', 'An old name of a city', 'Name a city by its old name, starting with #'],
  ['lore', 'A kind of money in use today', 'Name a currency that starts with #'],
  ['lore', 'A creature from legend or folklore', 'Name a creature from legend that starts with #'],
  ['lore', 'A dish that one country is famous for', 'Name a famous national dish that starts with #'],
  ['lore', 'A cheese', 'Name a cheese that starts with #'],
  ['lore', 'A famous battle', 'Name a battle that starts with #, leaving out “Battle of”'],
  ['lore', 'An ancient people or civilisation', 'Name an ancient people that starts with #'],
  ['lore', 'A conqueror or ruler of an empire', 'Name a conqueror or ruler of an empire whose name starts with #'],
  ['lore', 'A dance that comes from somewhere', 'Name a dance that starts with #'],
  ['lore', 'A Greek god or goddess', 'Name a Greek god or goddess that starts with #'],
  ['lore', 'A piece of clothing that belongs to one place', 'Name a traditional piece of clothing that starts with #'],
  ['lore', 'A drink that comes from somewhere', 'Name a drink that starts with #'],
  ['lore', 'A US state', 'Name a US state that starts with #'],
  ['lore', 'The capital of a US state', 'Name the capital of a US state that starts with #'],
  ['lore', 'A territory that isn’t a country of its own', 'Name a territory that belongs to another country and starts with #'],
];
/** Where the alphabet begins in a name: "Battle of the Bulge" is under B, "Ancient Egypt" under E. */
const letter = (name: string) => plain(name.replace(/^(battle|siege) of |^ancient /i, ''))[0];
for (const [group, kind, text] of LETTERS) {
  const from = prompts.find((p) => p.kind === kind)!;
  for (const l of 'abcdefghijklmnoprstuvwyz') {
    /** Where "Isle of Man" or "Sea of Japan" could be under two letters, neither is asked. */
    if (from.answers.some((a) => [a.name, ...a.also ?? []].some((n) => !/^(battle|siege|ancient) /i.test(n) && normalize(n.replace(/^the /i, ''))[0] === l && letter(n) !== l))) continue;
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
