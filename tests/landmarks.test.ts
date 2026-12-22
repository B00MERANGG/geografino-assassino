import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { countries } from '../src/world';
import { dailyPrompts, fill, forgive, prompts, rank, read, reward, type Prompt } from '../src/questions';

const of = (kind: string) => prompts.find((p) => p.kind === kind)!;
const long = () => prompts.filter((p) => p.byHand !== undefined);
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
  it('asks about well-known places two days out of three, and repeats none for two months', () => {
    const asked = Array.from({ length: 60 }, (_, i) => dailyPrompts(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)).find((p) => p.topic === 'landmarks')!);
    expect(new Set(asked).size).toBe(60);
    const far = asked.filter((p) => /Turkmen|Zambia|Kosovo|Caribbean|Africa$|Yemen|Qatar|Jordan|Kenya|Central|Pacific/.test(p.kind)).length;
    expect(far).toBeLessThanOrEqual(20);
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
    for (const f of readdirSync(folder)) expect(/israel|tel aviv/i.test(readFileSync(new URL(f, folder), 'utf8')), f).toBe(false);
  });
  it('corrects a slip quickly', () => {
    const p: Prompt = of('Something to see in Spain'), t = performance.now();
    expect(forgive(p.answers, 'Toledo Cathedrl')?.name).toBe('Toledo Cathedral');
    expect(performance.now() - t).toBeLessThan(400);
  });
});
