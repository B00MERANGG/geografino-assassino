// The questions of an expedition against a friend. All made by narrowing the lists of the daily trip, "a castle in Germany" or
// "a cheese that starts with C", so nothing here needs facts of its own, and none of them is ever a question of the day.
import { normalize } from './normalize';
import { fill, plain, prompts, type Prompt, type Reply } from './questions';
import { shuffle, type Random } from './random';
import { byId, type Continent } from './world';

export type Group = 'countries' | 'capitals' | 'sights' | 'nature' | 'lore';
export interface Ask { group: Group; text: string; /** The long list it is a part of. */ from: Prompt; /** The country it is about. */ place?: string; /** The same answer, maybe under its other name, when it fits. */ fits(a: Reply): Reply | undefined }

/** Fewer answers than this is no choice. */
export const FEWEST = 6;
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

const THE: Record<string, string> = { USA: 'the United States', GBR: 'the United Kingdom', NLD: 'the Netherlands', ARE: 'the United Arab Emirates', PHL: 'the Philippines' };
/** What stands in one country. Left out: whatever often lies on a border, such as the mountains of the Alps or the bridges to Canada. */
const STANDS: [group: Group, kind: string, name: string, countries: string][] = [
  ['sights', 'A famous museum', 'a museum', 'USA GBR FRA DEU ITA NLD RUS TUR JPN'],
  ['sights', 'A famous bridge', 'a bridge', 'GBR ITA JPN TUR CHN'],
  ['sights', 'A famous tower or skyscraper', 'a tower or skyscraper', 'USA CHN ARE GBR JPN RUS DEU ESP FRA ITA IRN'],
  ['sights', 'A famous castle, palace or fort', 'a castle, palace or fort', 'GBR FRA DEU ITA RUS ESP TUR UKR IND CZE AUT DNK POL'],
  ['sights', 'A famous church, mosque, temple or shrine', 'a church, mosque, temple or shrine', 'ITA FRA TUR DEU IND JPN ESP IRN GBR PSE EGY ARM CHN'],
  ['sights', 'An ancient city or ruin', 'an ancient city or ruin', 'ITA TUR EGY GRC IRQ IND MEX IRN SYR PSE CHN PER'],
  ['sights', 'A famous statue', 'a statue', 'ITA GBR USA FRA GRC RUS DEU ESP'],
  ['sights', 'A famous square', 'a square', 'ITA FRA DEU ESP GBR RUS USA UKR HUN'],
  ['sights', 'A famous stadium', 'a stadium', 'GBR USA DEU BRA FRA RUS ZAF ESP ITA QAT'],
  ['sights', 'A famous tomb, mausoleum or cemetery', 'a tomb, mausoleum or cemetery', 'EGY IRN CHN ITA FRA IND RUS PSE'],
  ['nature', 'A national park', 'a national park', 'USA IND CAN NZL ESP TZA BRA KEN FRA AUS SWE ARG NPL'],
  ['nature', 'A famous cave', 'a cave', 'IND ESP GRC PSE BGR FRA ZAF RUS ITA USA MEX SVK'],
  ['nature', 'A famous beach', 'a beach', 'ESP IND BRA USA GRC AUS THA'],
  ['nature', 'A volcano', 'a volcano', 'IDN USA JPN RUS ISL PHL'],
  ['nature', 'A famous waterfall', 'a waterfall', 'IND ISL NOR AUS JPN LKA'],
  ['nature', 'A lake', 'a lake', 'ISL GBR'],
];
/** In the long lists for a reason, but not quite what these questions ask for, or on an island far away. */
const NOT = new Set(['Basilica Cistern', 'Ani', 'Kafes', 'Flamenco Beach', 'Fort Jesus']);
for (const [group, kind, name, where] of STANDS) for (const id of where.split(' ')) {
  pool.push({ group, text: `Name ${name} in ${THE[id] ?? byId.get(id)!.name}`, place: id, from: prompts.find((p) => p.kind === kind)!, fits: (a) => (a.flag === id && !NOT.has(a.id) ? a : undefined) });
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
}
export const asks: readonly Ask[] = pool;

/** What a match is made of: something of everything. */
const COURSE: Group[] = ['countries', 'countries', 'capitals', 'sights', 'sights', 'nature', 'lore'];
export function dealAsks(random: Random): Ask[] {
  const bag = shuffle([...pool], random), out: Ask[] = [];
  for (const g of COURSE) out.push(bag.find((q) => q.group === g && !out.some((o) => o.from.kind === q.from.kind || (q.place && o.place === q.place)))!);
  return shuffle(out, random);
}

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
