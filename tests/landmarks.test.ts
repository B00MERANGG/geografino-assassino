import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { countries } from '../src/world';
import { batch2 } from '../src/batch-2';
import { fill, forgive, prompts, rank, read, reward, type Prompt } from '../src/questions';

const of = (kind: string) => prompts.find((p) => p.kind === kind)!;
/** Those lists only name the country. */
const hand = new Set(batch2.map((b) => b[1]));
const long = () => prompts.filter((p) => p.byHand !== undefined && p.topic !== 'cities' && !hand.has(p.kind));
beforeAll(() => fill(prompts));

describe('the long lists of landmarks', () => {
  it('has hundreds of answers for Spain, and plenty for every question', () => {
    expect(of('Something to see in Spain').answers.length).toBeGreaterThan(300);
    for (const p of long()) expect(p.answers.length, p.kind).toBeGreaterThanOrEqual(35);
    for (const p of prompts) expect(p.answers.length, p.kind).toBeGreaterThanOrEqual(5);
  });
  it('has a landmark in every single country', () => {
    const seen = new Set(prompts.filter((p) => p.topic === 'landmarks').flatMap((p) => p.answers.map((a) => a.flag)));
    expect(countries.filter((c) => !seen.has(c.id)).map((c) => c.name)).toEqual([]);
  });
  it('takes the usual names, in more than one language', () => {
    const spain = of('Something to see in Spain').answers;
    for (const [said, meant] of [['Toledo Cathedral', 'Toledo Cathedral'], ['Catedral de Toledo', 'Toledo Cathedral'], ['tower of hercules', 'Tower of Hercules'], ['Altamira', 'Altamira'], ['Cave of Altamira', 'Altamira'], ['Alhambra', 'Alhambra'], ['Generalife', 'Generalife'], ['Casa Vicens', 'Casa Vicens']]) expect(read(spain, said)?.name, said).toBe(meant);
    expect(read(spain, 'Eiffel Tower')).toBeUndefined();
    expect(read(spain, 'cathedral')).toBeUndefined();
    expect(read(spain, 'Spain')).toBeUndefined();
  });
  it('never has one spelling for two answers', () => {
    for (const p of long()) {
      const seen = new Map<string, string>(), twice: string[] = [];
      for (const a of p.answers.slice(p.byHand)) for (const k of a.keys) { if (seen.has(k) && seen.get(k) !== a.id) twice.push(`${k}: ${seen.get(k)} / ${a.id}`); seen.set(k, a.id); }
      expect(twice, p.kind).toEqual([]);
      expect(new Set(p.answers.map((a) => a.id)).size, p.kind).toBe(p.answers.length);
    }
  });
  it('says something about every new answer', () => { for (const p of long()) for (const a of p.answers.slice(p.byHand)) expect(a.note, `${p.kind}: ${a.name}`).toMatch(/^\S.{5,}/); });
  it('keeps the famous ones cheap and has several rarest answers', () => {
    const p = of('Something to see in Spain'), all = p.answers.map((a) => reward(p, a.id));
    expect(all[0]).toBe(100);
    expect([...all].sort((a, b) => a - b)).toEqual(all);
    expect(all[p.byHand! - 1]).toBeLessThan(560);
    expect(all.filter((n) => n === 1000).length).toBeGreaterThan(5);
    expect(new Set(all.map((n) => rank(n).name)).size).toBe(6);
  });
  it('never names the country that is not on this map', () => {
    const folder = new URL('../src/data/landmarks/', import.meta.url);
    for (const f of readdirSync(folder)) expect(/israel|tel aviv|judea and samaria/i.test(readFileSync(new URL(f, folder), 'utf8')), f).toBe(false);
  });
  it('corrects a slip quickly', () => {
    const p: Prompt = of('Something to see in Spain'), t = performance.now();
    expect(forgive(p.answers, 'Toledo Cathedrl')?.name).toBe('Toledo Cathedral');
    expect(performance.now() - t).toBeLessThan(400);
  });

  it('knows what people say about every part of the world', () => {
    const says: [string, string][] = [
      ['A famous church, mosque, temple or shrine', 'Kiyomizu-dera; Shwedagon; Hassan II; Djinguereber; Al-Aqsa; Las Lajas; Lalibela; Borobudur; Golden Temple; المسجد الأقصى'],
      ['An ancient city or ruin', 'Great Zimbabwe; Kuelap; Mitla; Ghadames; Mohenjo-daro; Leptis Magna; Tiwanaku; Merv; Nan Madol; Bagan'],
      ['A dish that one country is famous for', 'Moi moi; Nsima; Musakhan; Pelau; Ajiaco; Manti; Kokoda; Burek; Thieboudienne; Bunny chow'],
      ['A country or empire that no longer exists', 'Oyo; Kushan; Luba; Tiwanaku; Safavid; Kilwa Sultanate; Champa; Gran Colombia'],
      ['A famous waterfall', 'Kaieteur; Epupa; Blue Nile Falls; Kuang Si; Sutherland Falls'],
      ['A famous street, avenue or road', 'Omotesando; Calle Ocho; Khao San Road; La Croisette; Avenida da Liberdade'],
      ['An old name of a country', 'Hellas; Portuguese East Africa; British Guiana; Taprobane; Cathay; Friendly Islands'],
      ['An old name of a city', 'Alma-Ata; Karl-Marx-Stadt; Poona; Tananarive; Stettin; Bytown'],
      ['A region of France, from today’s map or an old one', 'La Réunion; Martinique; Guyane; Mayotte; Béarn; Haute-Normandie'],
      ['One of the seven wonders, ancient or new', 'Cheops; Zeus; Ephesus; Halicarnassus'],
    ];
    for (const [kind, list] of says) for (const t of list.split('; ')) expect(read(of(kind).answers, t), `${kind}: ${t}`).toBeDefined();
  });
  it('leaves out what is not an answer', () => {
    for (const [kind, t] of [['A mountain in the Alps', 'Lake Geneva'], ['A gulf or a bay', 'Malmö'], ['A country or empire that no longer exists', 'Hamburg'], ['A piece of clothing that belongs to one place', 'Order of the Garter'], ['A river in Asia', 'Lake Biwa']]) expect(read(of(kind).answers, t), t).toBeUndefined();
  });
});
