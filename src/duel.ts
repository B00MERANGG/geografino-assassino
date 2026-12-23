// One against one: both see the same blended flag, and whoever names a part first gets the point.
// The one who opened the room is the referee; the rules live here, without page or network, so that they can be tested.
import { PARTS, blends, LEVELS, type Level, type Mash, type Part } from './blend';
import { TRIES } from './game';
import { seeded } from './random';

export type Who = 0 | 1;
export type Phase = 'lobby' | 'ready' | 'flag' | 'shown' | 'over';
export interface Player { id: string; name: string }
export interface Match {
  /** Goes up with every change, so that a late message can't turn the clock back. */
  n: number;
  /** Which game in this room, so that an answer to the last one doesn't count in the rematch. */
  no: number;
  level: Level; seed: string;
  /** What the referee's flags are made of; another version of the game may have others. */
  made: string;
  players: Player[];
  phase: Phase;
  at: number;
  /** For every flag so far: who got which part, and with which country. */
  won: Partial<Record<Part, { by: Who; id: string }>>[];
  /** Wrong guesses on this flag. */
  wrong: [number, number];
  /** Who wants to go on: past this flag, or to a rematch. */
  on: [boolean, boolean];
  /** Milliseconds left in this phase. */
  left: number;
  /** Somebody left in the middle. */
  gone?: Who;
}
export type Message =
  | { t: 'hello'; id: string; name: string }
  | { t: 'guess'; id: string; no: number; at: number; place: string; /** How long this flag had been on their screen. */ ms: number }
  | { t: 'on'; id: string; no: number; at: number; phase: Phase }
  | { t: 'ping'; id: string }
  | { t: 'bye'; id: string }
  | { t: 'full'; to: string }
  | { t: 'match'; match: Match };

export const READY = 3000, SHOWN = 6000;
/** So long an answer waits for a faster one that is still on its way. Without it the referee would win every close call. */
export const GRACE = 350;

export const flagsOf = (m: Pick<Match, 'level' | 'seed'>): Mash[] => blends(m.level, seeded(m.seed));
export const madeOf = (flags: Mash[]) => flags.map((f) => PARTS.map((p) => f[p][0]).join('-')).join();
export const points = (m: Match): [number, number] => {
  const all = m.won.flatMap((w) => PARTS.map((p) => w[p]?.by));
  return [all.filter((by) => by === 0).length, all.filter((by) => by === 1).length];
};
/** Without vowels, so that no words come up, and without letters that look like others. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const newCode = (random = Math.random) => Array.from({ length: 4 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('');
export const readCode = (text: string) => { const c = text.toUpperCase().replace(/[^A-Z]/g, ''); return c.length === 4 && [...c].every((x) => LETTERS.includes(x)) ? c : undefined; };
const tidy = (name: unknown, other: string) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 14) || other;

export class Referee {
  match: Match;
  private flags: Mash[] = [];
  /** Answers that wait a moment for a faster one. */
  private claims: Partial<Record<Part, { by: Who; id: string; ms: number; wait: number }>> = {};
  constructor(from: Match | { level: Level; host: Player }, private newSeed = () => Math.random().toString(36).slice(2)) {
    if ('players' in from) { this.match = from; this.flags = flagsOf(from); return; }
    this.match = { n: 0, no: 0, level: from.level, seed: '', made: '', players: [{ id: from.host.id, name: tidy(from.host.name, 'Player 1') }], phase: 'lobby', at: 0, won: [], wrong: [0, 0], on: [false, false], left: 0 };
  }
  private begin() {
    const m = this.match;
    m.seed = this.newSeed();
    this.flags = flagsOf(m);
    Object.assign(m, { no: m.no + 1, made: madeOf(this.flags), at: 0, won: [], gone: undefined });
    this.go('ready', READY);
  }
  private go(phase: Phase, left = 0) {
    Object.assign(this.match, { phase, left, on: [false, false] });
    if (phase === 'flag') { this.match.wrong = [0, 0]; this.match.won[this.match.at] = {}; }
    this.claims = {};
    this.match.n++;
  }
  /** Returns whether anything changed, and whom to turn away. */
  hear(msg: Message): { changed: boolean; full?: string } {
    const m = this.match, before = m.n;
    if (msg.t === 'hello') {
      const known = m.players.findIndex((p) => p.id === msg.id);
      if (known < 0 && m.players.length > 1) return { changed: false, full: msg.id };
      if (known < 0) { m.players.push({ id: msg.id, name: tidy(msg.name, 'Player 2') }); this.begin(); }
      else m.n++; // back after a reload: tell them where we are
      return { changed: true };
    }
    if (!('id' in msg)) return { changed: false };
    const by = m.players.findIndex((p) => p.id === msg.id) as Who | -1;
    if (by < 0) return { changed: false };
    if (msg.t === 'guess') this.guess(by as Who, msg);
    if (msg.t === 'on' && msg.no === m.no && msg.at === m.at && msg.phase === m.phase && !m.on[by as Who]) {
      m.on[by as Who] = true;
      m.n++;
      const other = (1 - by) as Who;
      if (m.phase === 'flag') { if (m.on[other] || m.wrong[other] >= TRIES) this.show(); }
      else if (m.on[other]) { if (m.phase === 'shown') this.next(); else if (m.phase === 'over' && m.gone === undefined) this.begin(); }
    }
    if (msg.t === 'bye' && by === 1) {
      if (m.phase === 'over') { m.gone = 1; m.n++; }
      else { this.settleClaims(); m.gone = 1; this.go('over'); }
    }
    return { changed: m.n !== before };
  }
  private guess(by: Who, { no, at, place, ms }: Extract<Message, { t: 'guess' }>) {
    const m = this.match;
    if (m.phase !== 'flag' || no !== m.no || at !== m.at || m.wrong[by] >= TRIES || m.on[by]) return;
    const part = PARTS.find((p) => this.flags[at][p].includes(place));
    if (!part) {
      m.wrong[by]++;
      m.n++;
      const other = (1 - by) as Who;
      if (m.wrong[by] >= TRIES && (m.wrong[other] >= TRIES || m.on[other]) && !Object.keys(this.claims).length) this.show();
      return;
    }
    if (m.won[at][part]) return;
    const claim = this.claims[part];
    if (!claim) this.claims[part] = { by, id: place, ms, wait: GRACE };
    else if (ms < claim.ms) Object.assign(claim, { by, id: place, ms });
  }
  private settleClaims() {
    const m = this.match;
    for (const p of PARTS) { const c = this.claims[p]; if (c && m.phase === 'flag') m.won[m.at][p] = { by: c.by, id: c.id }; }
    this.claims = {};
  }
  private show() { this.settleClaims(); this.go('shown', SHOWN); }
  private next() {
    if (this.match.at + 1 >= this.flags.length) return this.go('over');
    this.match.at++;
    this.go('flag', LEVELS[this.match.level].ms);
  }
  /** Time goes by. A long gap means the page was asleep, and nobody should lose a flag to that. */
  tick(passed: number): boolean {
    const m = this.match, before = m.n, ms = Math.min(1500, passed);
    if (m.phase === 'lobby' || m.phase === 'over') return false;
    m.left = Math.max(0, m.left - ms);
    if (m.phase === 'flag') {
      for (const p of PARTS) {
        const c = this.claims[p];
        if (!c || (c.wait -= ms) > 0) continue;
        m.won[m.at][p] = { by: c.by, id: c.id };
        delete this.claims[p];
        m.n++;
      }
      const out = ([0, 1] as const).every((i) => m.wrong[i] >= TRIES || m.on[i]) && !Object.keys(this.claims).length;
      if (PARTS.every((p) => m.won[m.at][p]) || out || !m.left) this.show();
    } else if (!m.left) { if (m.phase === 'ready') this.go('flag', LEVELS[m.level].ms); else this.next(); }
    return m.n !== before;
  }
}
