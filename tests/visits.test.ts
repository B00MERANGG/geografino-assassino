import { afterEach, expect, it, vi } from 'vitest';
import { asksToSkip, counted, countVisit } from '../src/visits';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('counts visits only where the counter exists', () => {
  expect(['geografino-assassino.vercel.app', 'geografinoassassino.com'].map(counted)).toEqual([true, true]);
  expect(['localhost', 'check.localhost', '127.0.0.1', '[::1]', 'b00merangg.github.io'].map(counted)).toEqual([false, false, false, false, false]);
});
it('leaves a browser out only when its own link asks for it', () => {
  expect(['#my-device', '#count-me', '', '#', '#my-devices'].map(asksToSkip)).toEqual([true, false, undefined, undefined, undefined]);
});
it('sends nothing from a browser that is left out, until it is counted again', () => {
  const kept = new Map<string, string>(), loaded: string[] = [];
  const element = () => ({ append() {}, showModal() {}, close() {}, remove() {} });
  const location = { hostname: 'geografino-assassino.vercel.app', pathname: '/', search: '', hash: '' };
  vi.stubEnv('PROD', true);
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
  vi.stubGlobal('location', location);
  vi.stubGlobal('history', { state: null, replaceState: () => { location.hash = ''; } });
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('document', { createElement: element, body: { append() {} }, head: { append: (s: { src: string }) => loaded.push(s.src) } });
  const open = (hash = '') => { loaded.length = 0; location.hash = hash; countVisit(); return loaded.length; };
  expect(open()).toBe(1);
  expect(open('#my-device')).toBe(0);
  expect(location.hash).toBe('');
  expect(open()).toBe(0);
  expect(open('#count-me')).toBe(1);
  expect(open()).toBe(1);
});
