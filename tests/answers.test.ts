import { describe, expect, it } from 'vitest';
import { Matcher } from '../src/match';
import { fill, forgive, prompts, read } from '../src/questions';
import { STREAK, sizePair } from '../src/rounds';
import { seeded } from '../src/random';
import { countries } from '../src/world';

const named = (kind: string, text: string) => { const p = prompts.find((q) => q.kind === kind || q.text === kind)!; return (read(p.answers, text) ?? forgive(p.answers, text))?.name; };
describe('answers people really give', () => {
  it('takes money with its country, and more than one coin', () => {
    const kind = 'A kind of money in use today';
    for (const [text, coin] of Object.entries({ 'US dollar': 'Dollar', Euros: 'Euro', pesos: 'Peso', 'Japanese yen': 'Yen', 'swiss francs': 'Franc', 'pound sterling': 'Pound' })) expect(named(kind, text), text).toBe(coin);
  });
  it('takes in a wide question what a narrow one knows', async () => {
    await fill(prompts.filter((p) => p.topic !== 'cities'));
    const wide = { 'A cheese': ['Gouda cheese', 'Beaufort'], 'An island that isn’t a country': ['Naxos', 'Maui', 'Aruba', 'La Gomera'], 'A lake': ['Lake Braies', 'Hallstatt'],
      'A mountain that isn’t in the Himalayas': ['Dent Blanche', 'Säntis', 'Mauna Loa'], 'A river at least 1,000 km long': ['São Francisco', 'Fraser', 'Kama'],
      'A country or empire that no longer exists': ['Papal States', 'Qing Dynasty', 'Portuguese Empire'], 'A region with its own government inside a bigger country': ['Texas', 'Bavaria', 'Flanders'],
      'Name a country that starts with C': ['Congo', 'Côte d’Ivoire'], 'Name a country that starts with E': ['East Timor'] };
    for (const [kind, texts] of Object.entries(wide)) for (const t of texts) expect(named(kind, t), `${kind}: ${t}`).toBeTruthy();
    expect(named('A river at least 1,000 km long', 'Thames')).toBeUndefined();
  }, 20000); // it reads all the long lists
  it('knows who speaks German and who pays with euros', () => {
    const of = (kind: string, text: string) => prompts.find((p) => p.kind === kind && p.text.includes(text))!.answers.map((a) => a.id);
    expect(of('language', 'German')).toEqual(expect.arrayContaining(['DEU', 'AUT', 'CHE', 'LIE', 'LUX', 'BEL']));
    expect(of('money', 'euro')).toContain('BGR');
  });
});
describe('a place that is no country', () => {
  const m = new Matcher(countries);
  it('is not a slip for one', () => { for (const t of ['Wales', 'Siberia', 'Kurdistan', 'Western Sahara', 'Prague', 'Manama', 'Anguilla', 'Sint Maarten']) expect(m.fuzzy(t), t).toBeUndefined(); });
  it('real slips still count', () => { for (const [t, id] of [['Brzail', 'BRA'], ['Germny', 'DEU'], ['Tunisa', 'TUN']]) expect(m.fuzzy(t)).toBe(id); });
  it('knows a few names from home', () => { for (const [t, id] of [['Lietuva', 'LTU'], ['Hellas', 'GRC'], ['Barbuda', 'ATG']]) expect(m.match(t, () => false)).toMatchObject({ id }); });
});
it('never shows the country of the last pair again', () => {
  const random = seeded('pairs');
  for (let r = 0; r < 200; r++) { let pair = sizePair(0, undefined, random); for (let i = 1; i < STREAK; i++) { const gone = pair[0]; pair = sizePair(i, pair[1], random, gone); expect(pair[1]).not.toBe(gone); } }
});
