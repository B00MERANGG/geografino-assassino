// Two players in one test: a bare page, a clock that can be turned and a line that can lose, delay and double messages.
import { AsyncLocalStorage } from 'node:async_hooks';
import { vi } from 'vitest';
import type { Arena } from '../src/arena';
export const als = new AsyncLocalStorage<Peer>();
class Cls { s = new Set<string>(); add(...a: string[]) { a.forEach((x) => this.s.add(x)); } remove(...a: string[]) { a.forEach((x) => this.s.delete(x)); } contains(x: string) { return this.s.has(x); } toggle(x: string, on?: boolean) { (on ?? !this.s.has(x)) ? this.s.add(x) : this.s.delete(x); } }
export class E2 {
  kids: any[] = []; classList = new Cls(); style: any = { setProperty() {} }; dataset: any = {}; own = ''; value?: string; onclick?: () => void; parent?: E2; innerHTML = ''; clientWidth = 1000; scrollTop = 0; offsetWidth = 1;
  constructor(public tag: string) {}
  set className(c: string) { this.classList.s = new Set(c.split(' ').filter(Boolean)); } get className() { return [...this.classList.s].join(' '); }
  set textContent(t: string) { this.own = t; this.kids = []; } get textContent(): string { return this.own + this.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join(' | '); }
  append(...k: any[]) { this.kids.push(...k); } replaceChildren(...k: any[]) { this.own = ''; this.kids = k; }
  setAttribute() {} focus() {}
  all(): E2[] { return [this as E2, ...this.kids.flatMap((k) => (k instanceof E2 ? k.all() : []))]; }
  querySelector(q: string) { return this.all().slice(1).find((e) => (q[0] === '.' ? e.classList.contains(q.slice(1)) : e.tag === q)); }
}
export interface Peer { name: string; store: Map<string, string>; /** What stays on the device when a tab is closed. */ disk: Map<string, string>; plate: E2; toasts: string[]; side?: any; line?: any; frozen: boolean; map: any; scenes: string[]; throttle?: number; ran?: number }
export const net = { drop: (_from: Peer, _m: any): boolean => false, delay: (_from: Peer) => 40, dup: (_f: Peer, _m: any) => false, log: [] as { from: string; m: any }[], offline: new Set<string>(), rooms: new Map<string, { peer: Peer; hear: (m: any) => void; up: boolean }[]>() };
export function install() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'performance', 'Date'] });
  for (const k of ['setTimeout', 'setInterval'] as const) { const real = (globalThis as any)[k]; (globalThis as any)[k] = (f: any, ms: number) => { const p = als.getStore(); return real(() => { if (p?.frozen) return; if (p?.throttle && k === 'setInterval') { if (Date.now() - (p.ran ?? 0) < p.throttle) return; p.ran = Date.now(); } p ? als.run(p, f) : f(); }, ms); }; }
  const g = globalThis as any;
  const st = () => als.getStore()!.store;
  g.sessionStorage = { getItem: (k: string) => st().get(k) ?? null, setItem: (k: string, v: string) => { st().set(k, String(v)); }, removeItem: (k: string) => { st().delete(k); } };
  const disk = () => als.getStore()?.disk ?? new Map<string, string>();
  g.localStorage = { getItem: (k: string) => disk().get(k) ?? null, setItem: (k: string, v: string) => { disk().set(k, String(v)); }, removeItem: (k: string) => { disk().delete(k); } };
  g.window = { addEventListener() {}, removeEventListener() {} };
  g.document = { createElement: (t: string) => new E2(t), hidden: false, addEventListener() {} };
  g.matchMedia = () => ({ matches: false }); g.location = { origin: 'http://x', pathname: '/', hash: '' };
  g.Node = E2;
}
export async function connect(room: string, hear: (m: any) => void, changed: () => void) {
  const peer = als.getStore()!; await new Promise((r) => setTimeout(r, 150));
  const list = net.rooms.get(room) ?? net.rooms.set(room, []).get(room)!; const me = { peer, hear, up: false }; list.push(me);
  if (!net.offline.has(peer.name)) setTimeout(() => { me.up = true; changed(); }, 200);
  const line = { get up() { return me.up; }, set(up: boolean) { me.up = up; changed(); },
    send(m: any) { if (!me.up) return; net.log.push({ from: peer.name, m }); if (net.drop(peer, m)) return; const s = JSON.stringify(m); for (let i = 0; i < (net.dup(peer, m) ? 2 : 1); i++) for (const o of list) if (o !== me && o.up) setTimeout(() => { if (o.up && !o.peer.frozen) als.run(o.peer, () => o.hear(JSON.parse(s))); }, net.delay(peer)); },
    close() { setTimeout(() => { me.up = false; const i = list.indexOf(me); if (i >= 0) list.splice(i, 1); }, 400); } };
  peer.line = line; return line;
}
export const peer = (name: string): Peer => ({ name, store: new Map([['n', name]]), disk: new Map(), plate: new E2('aside'), toasts: [], frozen: false, scenes: [], map: { pins: [], marks: 0, selected: undefined, clearMarks() { this.marks = 0; }, setGame() {}, reset() {}, redraw() {} } });
export const host = (p: Peer): any => ({ plate: p.plate, map: p.map, region: 'World', toast: (t: string) => p.toasts.push(t), flash() {}, clearInput() {}, refresh() { }, scene: (k: string, m: boolean) => p.scenes.push(`${k}:${m}`) });
export const rings = new Map<Peer, any>();
export function game(name: string, rules: any, more: Partial<Arena> = {}): Arena {
  return { rules, options: () => [{ id: 'o', name: 'Open', text: '' }], optionName: (i) => i, invite: 'invite', brief: () => 'brief', recap: () => new E2('div') as any,
    play(ring) { const p = als.getStore()!; rings.set(p, ring); return { ask: 'x', draw() { const x = [new E2('h2'), ...ring.foot('Task.')] as any; x[0].textContent = `${name} ${ring.at} ${ring.shown ? 'SHOWN' : 'PLAY'}`; if (more.onMap) { p.plate.replaceChildren(...x); p.map.marks++; } else ring.table.open(x, [], false); }, enter: (t) => void ring.answer(t) }; }, ...more } as Arena;
}
export const text = (p: Peer) => p.plate.textContent;
export const click = (p: Peer, label: string) => { const b = p.plate.all().find((e) => e.tag === 'button' && e.textContent.includes(label)); if (!b) throw new Error(`no button "${label}" for ${p.name} in: ${text(p)}`); als.run(p, () => b.onclick!()); };
export const has = (p: Peer, label: string) => p.plate.all().some((e) => e.tag === 'button' && e.textContent.includes(label));
export const input = (p: Peer, i: number, v: string) => { p.plate.all().filter((e) => e.tag === 'input')[i].value = v; };
export const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
