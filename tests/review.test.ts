// What a full play-through of the site found, so that it stays fixed.
import { describe, expect, it } from 'vitest';
import { about } from '../src/notes';
import { prompts, read } from '../src/questions';
import { NO_CAPITAL, route, routePair } from '../src/rounds';
import { byId } from '../src/world';

const ask = (text: string) => prompts.find((p) => p.text.includes(text))!;

describe('the review', () => {
  it('takes plain Congo for the one that fits', () => {
    expect(read(ask('border with Zambia').answers, 'congo')?.id).toBe('COD');
    expect(read(ask('border with Tanzania').answers, 'Congo')?.id).toBe('COD');
    const both = prompts.find((p) => p.kind === 'neighbour' && ['COD', 'COG'].every((id) => p.answers.some((a) => a.id === id)))!;
    expect(read(both.answers, 'congo')?.id).toBe('COG');
  });
  it('has all 26 cantons and tells the halves apart', () => {
    const { answers } = ask('Swiss canton');
    expect(answers).toHaveLength(26);
    expect(read(answers, 'Basel-Landschaft')?.id).toBe('Basel-Landschaft');
    expect(read(answers, 'basel')?.id).toBe('Basel-Stadt');
    expect(read(answers, 'Appenzell Ausserrhoden')?.id).toBe('Appenzell Ausserrhoden');
  });
  it('shows the capital that has the letter', () => {
    const m = prompts.find((p) => p.kind === 'letter' && p.topic === 'capitals' && p.text.endsWith('M'))!;
    expect(m.answers.find((a) => a.id === 'GNQ')?.name).toBe('Malabo');
    expect(read(m.answers, 'Ciudad de la Paz')).toBeUndefined();
    for (const p of prompts.filter((q) => q.kind === 'letter' && q.topic === 'capitals')) {
      for (const a of p.answers) expect(a.name.normalize('NFD')[0].toUpperCase()).toBe(p.text.slice(-1));
    }
  });
  it('knows that France meets Brazil, but never sends anyone over the ocean', () => {
    expect(byId.get('BRA')!.borders).toContain('FRA');
    expect(prompts.find((p) => p.kind === 'neighbour' && p.text.includes('Brazil'))!.answers.at(-1)!.id).toBe('FRA');
    for (let i = 0; i < 400; i++) {
      const [a, b] = routePair();
      expect(route(a.id, b.id)!.join()).not.toMatch(/FRA,(BRA|SUR)|(BRA|SUR),FRA/);
    }
  });
  it('asks no capital that is disputed', () => { for (const id of NO_CAPITAL) expect(byId.has(id)).toBe(true); });
  it('gives the year of every World Cup host', () => {
    const p = prompts.find((q) => q.kind === 'worldcup')!;
    for (const a of p.answers) expect(about(p, a)).toMatch(/^Hosted in (19|20)\d\d/);
  });
  it('no longer calls French official where it is not', () => {
    for (const id of ['MLI', 'BFA', 'NER']) expect(byId.get(id)!.languages).not.toContain('French');
  });
});

describe('Palestine', () => {
  it('is one country, with its real neighbours', () => {
    expect(byId.has('ISR')).toBe(false);
    expect([...byId.get('PSE')!.borders].sort()).toEqual(['EGY', 'JOR', 'LBN', 'SYR']);
    for (const id of byId.get('PSE')!.borders) expect(byId.get(id)!.borders).toContain('PSE');
  });
  it('is the only name used anywhere in the games', () => {
    const files = import.meta.glob(['../src/**/*.ts', '../src/data/notes.json', '../src/data/countries.json', '../src/data/world-*.json', '../index.html'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(20);
    for (const [file, text] of Object.entries(files)) expect(/israel|\bISR\b|tel aviv/i.test(text), file).toBe(false);
  });
});
