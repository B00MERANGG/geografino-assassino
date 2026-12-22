import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import countries from '../src/data/countries.json';
import { Matcher, withinOneTypo } from '../src/match';
import { normalize } from '../src/normalize';
import { Typer, SWALLOW_MS, WAIT_MS } from '../src/typer';

const matcher = new Matcher(countries);

function setup(found: string[] = [], outside: string[] = []) {
  const closed = new Set([...found, ...outside]);
  const log = { accepted: [] as string[], repeats: [] as string[], rejected: [] as string[], value: '' };
  const typer = new Typer(matcher, {
    open: (id) => !closed.has(id),
    accept: (id) => { closed.add(id); log.accepted.push(id); },
    repeat: (id) => log.repeats.push(id),
    reject: (t) => log.rejected.push(t),
    setValue: (t) => { log.value = t; },
  });
  const type = (text: string, gap = 80) => {
    for (const ch of text) {
      log.value += ch;
      typer.input(log.value);
      vi.advanceTimersByTime(gap);
    }
  };
  return { log, type, typer };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('normalize', () => {
  it('ignores case, accents, hyphens, spaces and apostrophes', () => {
    expect(normalize("  CÔTE-d’Ivoire ")).toBe('cotedivoire');
    expect(normalize('São Tomé & Príncipe')).toBe('saotomeandprincipe');
  });
  it('unifies Arabic letter variants and drops vowel marks', () => {
    expect(normalize('أَلْمَانيا')).toBe(normalize('المانيا'));
    expect(normalize('سورية')).toBe(normalize('سوريه'));
  });
});

describe('whole names', () => {
  const cases: [string, string][] = [
    ['USA', 'USA'], ['uk', 'GBR'], ['U.A.E.', 'ARE'], ['DRC', 'COD'], ['rdc', 'COD'], ['Allemagne', 'DEU'], ['Pays-Bas', 'NLD'],
    ["cote d'ivoire", 'CIV'], ['États-Unis', 'USA'], ['Corée du Sud', 'KOR'], ['north korea', 'PRK'], ['Turkey', 'TUR'],
    ['st lucia', 'LCA'], ['Ste Lucie', 'LCA'], ['saint kitts & nevis', 'KNA'], ['Cap-Vert', 'CPV'], ['Birmanie', 'MMR'],
    ['تونس', 'TUN'], ['مصر', 'EGY'], ['المغرب', 'MAR'], ['مغرب', 'MAR'], ['الأردن', 'JOR'], ['الاردن', 'JOR'], ['المكسيك', 'MEX'],
    ['صربيا', 'SRB'], ['النيجر', 'NER'], ['نيجيريا', 'NGA'], ['غينيا بيساو', 'GNB'], ['كوسوفو', 'UNK'], ['فلسطين', 'PSE'],
    ['الكونغو', 'COG'], ['جمهورية الكونغو الديمقراطية', 'COD'], ['Congo Brazzaville', 'COG'], ['Congo Kinshasa', 'COD'],
    ['République du Congo', 'COG'], ['République démocratique du Congo', 'COD'], ['Dominique', 'DMA'], ['République dominicaine', 'DOM'],
    ['Guinée-Bissau', 'GNB'], ['Guinée équatoriale', 'GNQ'], ['Papua New Guinea', 'PNG'],
  ];
  it.each(cases)('%s is %s', (text, id) => {
    expect(matcher.match(text, () => true)).toMatchObject({ type: 'hit', id });
  });
});

describe('one name inside another', () => {
  const pairs: [string, string, string, string][] = [
    ['niger', 'NER', 'nigeria', 'NGA'],
    ['guinea', 'GIN', 'guinea-bissau', 'GNB'],
    ['guinée', 'GIN', 'guinée équatoriale', 'GNQ'],
    ['congo', 'COG', 'congo kinshasa', 'COD'],
    ['dominica', 'DMA', 'dominican republic', 'DOM'],
    ['sudan', 'SDN', 'sudan', 'SDN'],
    ['الهند', 'IND', 'الهند', 'IND'],
    ['uk', 'GBR', 'ukraine', 'UKR'],
    ['مالي', 'MLI', 'ماليزيا', 'MYS'],
  ];
  it.each(pairs)('%s waits, then counts', (short, id) => {
    const { log, type } = setup();
    type(short);
    vi.advanceTimersByTime(WAIT_MS);
    expect(log.accepted).toEqual([id]);
    expect(log.value).toBe('');
  });
  it.each(pairs)('typing past %s (%s) reaches %s', (_s, _i, long, id) => {
    const { log, type } = setup();
    type(long);
    vi.advanceTimersByTime(WAIT_MS);
    expect(log.accepted).toEqual([id]);
  });
  it('holds "niger" back until the wait is over', () => {
    const { log, type } = setup();
    type('niger', 10);
    vi.advanceTimersByTime(WAIT_MS - 100);
    expect(log.accepted).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(log.accepted).toEqual(['NER']);
  });
  it('Enter skips the wait', () => {
    const { log, type, typer } = setup();
    type('niger', 0);
    typer.enter();
    expect(log.accepted).toEqual(['NER']);
  });
  it('does not wait once the longer one is found', () => {
    const { log, type } = setup(['NGA']);
    type('niger', 0);
    expect(log.accepted).toEqual(['NER']);
  });
  it('accepts names with no longer rival at once', () => {
    const { log, type } = setup();
    type('france', 0);
    expect(log.accepted).toEqual(['FRA']);
  });
});

describe('leftover letters', () => {
  it('swallows the final e of "egypte"', () => {
    const { log, type } = setup();
    type('egypte');
    expect(log.accepted).toEqual(['EGY']);
    vi.advanceTimersByTime(SWALLOW_MS);
    expect(log.value).toBe('');
  });
  it('still lets me type a word starting with e straight after', () => {
    const { log, type } = setup();
    type('egypteritrea');
    expect(log.accepted).toEqual(['EGY', 'ERI']);
  });
  it('and after the swallowed e', () => {
    const { log, type } = setup();
    type('egypteestonia');
    expect(log.accepted).toEqual(['EGY', 'EST']);
  });
  it('drops the swallowed e when the next word shows it was not part of it', () => {
    const { log, type } = setup();
    type('egyptetunisie');
    expect(log.accepted).toEqual(['EGY', 'TUN']);
  });
  it('but keeps it for egypt + ethiopia', () => {
    const { log, type } = setup();
    type('egyptethiopia');
    expect(log.accepted).toEqual(['EGY', 'ETH']);
  });
  it('swallows a longer tail', () => {
    const { log, type } = setup();
    type('timor-leste');
    vi.advanceTimersByTime(SWALLOW_MS);
    expect(log.accepted).toEqual(['TLS']);
    expect(log.value).toBe('');
  });
  it('gives back letters that never complete a name', () => {
    const { log, type } = setup(['NGA']);
    type('nigeri');
    vi.advanceTimersByTime(SWALLOW_MS);
    expect(log.accepted).toEqual(['NER']);
    expect(log.value).toBe('i');
    type('ran');
    expect(log.accepted).toEqual(['NER', 'IRN']);
  });
  it('keeps an e typed after a pause', () => {
    const { log, type } = setup();
    type('egypt');
    vi.advanceTimersByTime(SWALLOW_MS);
    type('e');
    expect(log.value).toBe('e');
  });
  it('waits on ambiguous names typed straight after another answer', () => {
    const { log, type } = setup();
    type('chadniger');
    expect(log.accepted).toEqual(['TCD']);
    vi.advanceTimersByTime(WAIT_MS);
    expect(log.accepted).toEqual(['TCD', 'NER']);
  });
});

describe('typos on Enter', () => {
  it('spots one-letter slips', () => {
    expect(withinOneTypo('portgal', 'portugal')).toBe(true);
    expect(withinOneTypo('protugal', 'portugal')).toBe(true);
    expect(withinOneTypo('portxgal', 'portugal')).toBe(true);
    expect(withinOneTypo('potgal', 'portugal')).toBe(false);
  });
  it('accepts a unique near miss, only on Enter', () => {
    const { log, type, typer } = setup();
    type('portugsl');
    vi.advanceTimersByTime(5000);
    expect(log.accepted).toEqual([]);
    typer.enter();
    expect(log.accepted).toEqual(['PRT']);
  });
  it('refuses when two countries are equally close', () => {
    const { log, type, typer } = setup();
    // slovania is one letter from both Slovenia and Slovakia
    for (const t of ['nigera', 'irap', 'slovania']) {
      type(t); typer.enter(); log.value = '';
    }
    expect(log.accepted).toEqual([]);
    expect(log.rejected).toEqual(['nigera', 'irap', 'slovania']);
  });
  it('reports countries that are already found', () => {
    const { log, type } = setup(['FRA']);
    type('france');
    vi.advanceTimersByTime(WAIT_MS);
    expect(log.repeats).toEqual(['FRA']);
  });
});

it('every accepted spelling leads to its own country', () => {
  for (const c of countries) for (const k of c.keys) {
    expect(matcher.match(k, () => true)).toMatchObject({ type: 'hit', id: c.id });
  }
});
