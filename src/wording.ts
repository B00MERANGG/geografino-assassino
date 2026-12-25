// How the questions of the expedition are asked: a plain request that says what to type, "Name a landmark in Paris".
const EXACT: Record<string, string> = {
  'A country with a four-letter English name': 'Name a country with just four letters',
  'A country whose English name is more than one word': 'Name a country with more than one word in its name',
  'A country larger than 1 million km²': 'Name a huge country: more than 1 million km²',
  'A country smaller than 1,000 km²': 'Name a tiny country: less than 1,000 km²',
  'A country with seven or more land neighbours': 'Name a country with at least seven neighbours',
  'A country crossed by the Equator': 'Name a country on the Equator',
  'A country on the river Danube': 'Name a country on the Danube',
  'A country that drives on the left': 'Name a country where they drive on the left',
  'The capital of a country with no land border': 'Name the capital of a country with sea on every side',
  'The capital of a country larger than 1 million km²': 'Name the capital of a huge country: more than 1 million km²',
  'The capital of a country smaller than 1,000 km²': 'Name the capital of a tiny country: less than 1,000 km²',
  'A capital city with a name of five letters or fewer': 'Name a capital city with five letters or fewer',
  'A territory that isn’t a country of its own': 'Name a territory that belongs to another country',
  'A would-be country, or any other state that isn’t a UN member': 'Name a place that says it’s a country but isn’t a member of the UN',
  'A Caribbean island that isn’t an independent country': 'Name a Caribbean island that isn’t its own country',
  'A region with its own government inside a bigger country': 'Name a region that has its own government inside a bigger country',
  'One of the United Arab Emirates': 'Name one of the seven emirates of the UAE',
  'A region of France, from today’s map or an old one': 'Name a region of France, new or old',
  'One of the seven wonders, ancient or new': 'Name one of the Seven Wonders, ancient or new',
  'One of the fourteen mountains above 8,000 metres': 'Name one of the 14 mountains taller than 8,000 metres',
  'An island of Indonesia': 'Name an Indonesian island',
  'A mountain that isn’t in the Himalayas': 'Name a mountain outside the Himalayas',
  'A river at least 1,000 km long': 'Name a river longer than 1,000 km',
  'A strait or a canal between seas': 'Name a strait or canal that ships squeeze through',
  'A wild animal of Australia': 'Name an animal you could meet in the wild in Australia',
  'An animal of the African savanna': 'Name an animal you could see on safari in Africa',
  'A country or empire that no longer exists': 'Name a country or empire that has vanished from the map',
  'An old name of a country': 'Name a country by its old name',
  'An old name of a city': 'Name a city by its old name',
  'A place from legend that nobody has ever found': 'Name a legendary place that nobody has ever found',
  'A kind of money in use today': 'Name a currency people pay with today',
  'A country with a king, queen, emir or other monarch': 'Name a country that still has a king, queen or other monarch',
  'A country that used to be part of the Soviet Union': 'Name a country that was once part of the Soviet Union',
  'A member of the European Union': 'Name a country in the European Union',
  'A member of NATO': 'Name a country in NATO',
  'A member of the Commonwealth': 'Name a country in the Commonwealth',
  'A pirate or privateer who really lived': 'Name a real pirate, not one from the movies',
  'A dish that one country is famous for': 'Name a dish that a country is famous for',
  'A drink that comes from somewhere': 'Name a drink that a country is famous for',
  'A dance that comes from somewhere': 'Name a dance that a country is famous for',
  'A piece of clothing that belongs to one place': 'Name a piece of traditional clothing that a country is famous for',
  'A cheese': 'Name a cheese. Any cheese!',
  'A conqueror or ruler of an empire': 'Name someone who ruled or conquered an empire',
  'A language with more than 50 million speakers': 'Name a language that more than 50 million people speak',
};
const PATTERNS: [RegExp, string][] = [
  [/^Something to see in (.+)$/, 'Name a landmark in $1'],
  [/^A country whose English name starts with (.)$/, 'Name a country that starts with $1'],
  [/^A country whose English name ends in (.+)$/, 'Name a country that ends in $1'],
  [/^A country in (.+) with no land border$/, 'Name a country in $1 with sea on every side'],
  [/^A country that borders (Central .+)$/, 'Name a country that shares a border with the $1'],
  [/^A country that borders (.+)$/, 'Name a country that shares a border with $1'],
  [/^A country on the (.+ Sea)$/, 'Name a country with a coast on the $1'],
  [/^(A|An|The|One)\b/, 'Name $1'],
];

export function ask(text: string): string {
  if (EXACT[text]) return EXACT[text];
  const [from, to] = PATTERNS.find(([p]) => p.test(text))!;
  return text.replace(from, to).replace(/^Name (A|An|The|One)\b/, (s) => `Name ${s.slice(5).toLowerCase()}`);
}
/** For the tests: every special wording must belong to a question. */
export const SPECIAL = Object.keys(EXACT);
