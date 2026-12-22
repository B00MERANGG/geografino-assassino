// The line under every answer of the expedition: what it is, and a surprising fact where we have a checked one.
import { FACTS } from './facts';
import { normalize } from './normalize';
import type { Prompt, Reply } from './questions';
import { byId, type Country } from './world';

type Lines = Record<string, Record<string, string>>;
let lines: Lines = {};
/** Descriptions of everything that isn't a country. Loaded with the expedition, as no other game needs them. */
export const loadNotes = async () => { lines = (await import('./data/notes.json')).default as Lines; };

const factAbout = new Map(FACTS.map((f) => [normalize(f.place), f.text]));
const list = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
function neighbours(c: Country): string {
  if (!c.borders.length) return 'No land borders';
  const names = c.borders.map((b) => byId.get(b)!.name);
  return names.length > 5 ? `Borders ${names.length} countries` : `Borders ${list(names)}`;
}

const CUPS: Record<string, string> = {
  URY: '1930', ITA: '1934 and 1990', FRA: '1938 and 1998', BRA: '1950 and 2014', CHE: '1954', SWE: '1958', CHL: '1962', GBR: '1966, in England', MEX: '1970, 1986 and 2026',
  DEU: '1974, as West Germany, and 2006', ARG: '1978', ESP: '1982', USA: '1994 and 2026', JPN: '2002, with South Korea', KOR: '2002, with Japan', ZAF: '2010', RUS: '2018', QAT: '2022', CAN: '2026',
};
function aboutCountry(p: Prompt, c: Country): string {
  if (p.kind === 'worldcup' && CUPS[c.id]) return `Hosted in ${CUPS[c.id]}.`;
  const capital = `Capital: ${c.capital}`;
  if (p.topic === 'capitals') return `${c.capital.includes(' / ') ? 'A capital' : 'Capital'} of ${c.name}. ${neighbours(c)}.`;
  if (p.kind === 'size') return `${Math.round(c.km2).toLocaleString('en')} km². ${capital}.`;
  if (p.kind === 'language' || p.kind === 'arabic') return `${c.languages.length > 1 ? 'Languages' : 'Language'}: ${list(c.languages.slice(0, 4))}${c.languages.length > 4 ? ' and more' : ''}. ${capital}.`;
  return `${capital}. ${neighbours(c)}.`;
}

export function about(p: Prompt, a: Reply): string {
  const c = p.kind.includes(' ') ? undefined : byId.get(a.id);
  const line = c ? aboutCountry(p, c) : lines[p.kind]?.[a.id] ?? a.note ?? '';
  return line && !/[.!?]$/.test(line) ? `${line}.` : line;
}
export function factOn(p: Prompt, a: Reply): string | undefined {
  const c = p.kind.includes(' ') ? undefined : byId.get(a.id);
  return factAbout.get(normalize(a.name)) ?? (c && factAbout.get(normalize(c.name)));
}
