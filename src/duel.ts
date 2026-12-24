// One against one: both see the same question, and whoever is first, or closest, gets the point.
// The one who opened the room is the referee; the rules live here, without page or network, so that they can be tested.
// What a question is, and what a right answer, differs per game: see `Rules` and the files in duels/.
import { seeded, type Random } from './random';

export type Who = 0 | 1;
export type Phase = 'lobby' | 'ready' | 'play' | 'shown' | 'over';
export interface Player { id: string; name: string }

/** What a game has to say about its matches. No page and no network in here either. */
export interface Rules<Q = unknown> {
  /** The questions of one match. The same `random` must always give the same ones. */
  deal(option: string, random: Random): Q[];
  /** Tells one question from another, to notice two versions of the game that don't agree. */
  print(q: Q): string;
  /** What there is to win in a question: a point each. Usually just one thing. */
  prizes(q: Q): string[];
  /** Milliseconds for a question; 0 when there is no limit, and then the clock counts up. */
  time(q: Q, option: string): number;
  /** How long the answer stays on the page, unless both go on sooner. */
  shown?: number;
  /** So many wrong answers and you are out of this question. Infinity when they cost nothing. */
  tries: number;
  /** The prize that an answer is for, or undefined when it is wrong. */
  judge(q: Q, answer: string): string | undefined;
  /** Only for games in which the closest wins: both answer once, unseen by the other, and the smaller number gets the first prize. NaN for no answer at all. */
  measure?(q: Q, answer: string): number;
  /** Only with `measure`: what an answer is worth, when the match goes to the higher sum instead of the most questions. */
  worth?(q: Q, answer: string): number;
}

export interface Match {
  /** Goes up with every change, so that a late message can't turn the clock back. */
  n: number;
  /** Which match in this room, so that an answer to the last one doesn't count in the rematch. */
  no: number;
  game: string; option: string; seed: string;
  /** What the referee's questions are made of; another version of the game may have others. */
  made: string;
  players: Player[];
  phase: Phase;
  /** The question. */
  at: number;
  /** For every question so far: who got which prize, and with what answer. */
  won: Record<string, { by: Who; id: string }>[];
  /** For every question so far, in games where the closest wins: what both answered. */
  given: [string | null, string | null][];
  /** How many wrong answers to this question, and which: the same one, sent twice, counts once. */
  wrong: [number, number];
  missed: [string[], string[]];
  /** Who wants to go on: past this question, or to a rematch. */
  on: [boolean, boolean];
  /** Another game that somebody would like to play next. */
  next?: { game: string; option: string };
  /** Milliseconds left in this phase, or gone by when there is no limit. */
  left: number;
  /** Somebody left in the middle. */
  gone?: Who;
}
export type Message =
  | { t: 'hello'; id: string; name: string }
  | { t: 'guess'; id: string; no: number; at: number; answer: string; /** How long this question had been on their screen. */ ms: number }
  | { t: 'on'; id: string; no: number; at: number; phase: Phase; /** After a match: to which next one. */ next?: string }
  | { t: 'pick'; id: string; no: number; game: string; option: string }
  | { t: 'ping'; id: string }
  | { t: 'bye'; id: string }
  | { t: 'full'; to: string }
  | { t: 'match'; match: Match };

export const READY = 3000, SHOWN = 6000;
/** So long an answer waits for a faster one that is still on its way. Without it the referee would win every close call. */
export const GRACE = 350;

/** The next match that is on offer: another game, or '' for a rematch. */
export const offer = (m: Pick<Match, 'next'>) => (m.next ? `${m.next.game}|${m.next.option}` : '');
export const questionsOf = <Q>(rules: Rules<Q>, m: Pick<Match, 'option' | 'seed'>): Q[] => rules.deal(m.option, seeded(m.seed));
/** A short print of all questions together. */
export function madeOf<Q>(rules: Rules<Q>, list: Q[]): string {
  let h = 2166136261;
  for (const ch of list.map((q) => rules.print(q)).join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return `${list.length}-${(h >>> 0).toString(36)}`;
}
export const points = (m: Pick<Match, 'won'>): [number, number] => {
  const all = m.won.flatMap((w) => Object.values(w).map((x) => x.by));
  return [all.filter((by) => by === 0).length, all.filter((by) => by === 1).length];
};
/** How the match stands: the questions won, or the sum of what the answers were worth. The question being played is left out, or it would tell. */
export function scoreOf<Q>(rules: Rules<Q>, list: Q[], m: Pick<Match, 'won' | 'given' | 'phase' | 'at'>): [number, number] {
  if (!rules.worth) return points(m);
  const sum = (who: Who) => m.given.slice(0, m.phase === 'play' ? m.at : undefined).reduce((n, g, i) => n + (g[who] === null || !list[i] ? 0 : rules.worth!(list[i], g[who])), 0);
  return [sum(0), sum(1)];
}
/** Without vowels, so that no words come up, and without letters that look like others. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const newCode = (random = Math.random) => Array.from({ length: 4 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('');
export const readCode = (text: string) => { const c = text.toUpperCase().replace(/[^A-Z]/g, ''); return c.length === 4 && [...c].every((x) => LETTERS.includes(x)) ? c : undefined; };
const tidy = (name: unknown, other: string) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 14) || other;

type Book = (game: string) => Rules | undefined;

export class Referee {
  match: Match;
  private list: unknown[] = [];
  /** Answers that wait a moment for a faster one. */
  private claims = new Map<string, { by: Who; id: string; ms: number; wait: number }>();
  /** When the two answered, in games where the closest wins. */
  private took: [number, number] = [0, 0];
  /** The time is up, but an answer from the last moment may still be on its way. */
  private late = 0;
  /** `book` finds the rules of a game. */
  constructor(private book: Book, from: Match | { game: string; option: string; host: Player }, private newSeed = () => Math.random().toString(36).slice(2)) {
    if ('players' in from) { this.match = from; if (from.seed) this.list = questionsOf(this.rules, from); return; }
    this.match = { n: 0, no: 0, game: from.game, option: from.option, seed: '', made: '', players: [{ id: from.host.id, name: tidy(from.host.name, 'Player 1') }], phase: 'lobby', at: 0, won: [], given: [], wrong: [0, 0], missed: [[], []], on: [false, false], left: 0 };
  }
  private get rules() { return this.book(this.match.game)!; }
  private begin() {
    const m = this.match;
    if (m.next) { m.game = m.next.game; m.option = m.next.option; }
    m.seed = this.newSeed();
    this.list = questionsOf(this.rules, m);
    Object.assign(m, { no: m.no + 1, made: madeOf(this.rules, this.list), at: 0, won: [], given: [], next: undefined, gone: undefined });
    this.go('ready', READY);
  }
  private go(phase: Phase, left = 0) {
    const m = this.match;
    Object.assign(m, { phase, left, on: [false, false] });
    this.late = 0;
    if (phase === 'play') { m.wrong = [0, 0]; m.missed = [[], []]; m.won[m.at] = {}; m.given[m.at] = [null, null]; }
    this.claims.clear();
    m.n++;
  }
  private play() { this.go('play', this.rules.time(this.list[this.match.at], this.match.option)); }
  /** Nothing more to expect from this player for this question. */
  private done(who: Who) { const m = this.match; return m.wrong[who] >= this.rules.tries || m.on[who] || !!m.given[m.at]?.[who]; }

  /** The other one is gone without a word. */
  stop() {
    const m = this.match;
    if (m.phase === 'lobby' || m.gone !== undefined) return;
    if (m.phase !== 'over') { this.settleClaims(); this.go('over'); } else m.n++;
    m.gone = 1;
  }

  /** Returns whether anything changed, and whom to turn away. `silent`: nothing was heard from the second player for a while, so somebody else may have the seat. */
  hear(msg: Message, silent = false): { changed: boolean; full?: string } {
    const m = this.match, before = m.n;
    if (msg.t === 'hello') {
      const known = m.players.findIndex((p) => p.id === msg.id);
      if (known < 0 && m.players.length > 1 && !silent && m.gone !== 1) return { changed: false, full: msg.id };
      if (known < 0) { m.players[1] = { id: msg.id, name: tidy(msg.name, 'Player 2') }; this.begin(); }
      else { if (known === 1) m.gone = undefined; m.n++; } // back after a reload: tell them where we are
      return { changed: true };
    }
    if (!('id' in msg)) return { changed: false };
    const seat = m.players.findIndex((p) => p.id === msg.id);
    if (seat < 0) return { changed: false };
    const by = seat as Who;
    const other = (1 - by) as Who;
    if (msg.t === 'guess') this.guess(by, msg);
    if (msg.t === 'pick' && msg.no === m.no && m.phase === 'over' && m.gone === undefined && this.book(msg.game)) {
      m.next = { game: msg.game, option: msg.option };
      m.on = by ? [false, true] : [true, false]; // the other has to agree to this one
      m.n++;
    }
    if (msg.t === 'on' && msg.no === m.no && msg.at === m.at && msg.phase === m.phase && !m.on[by] && (m.phase !== 'over' || (msg.next ?? '') === offer(m))) {
      m.on[by] = true;
      m.n++;
      if (m.phase === 'play') { if (this.done(other) && !this.claims.size) this.show(); }
      else if (m.on[other]) { if (m.phase === 'shown') this.next(); else if (m.phase === 'over' && m.gone === undefined) this.begin(); }
    }
    if (msg.t === 'bye' && by === 1) this.stop();
    return { changed: m.n !== before };
  }
  private guess(by: Who, { no, at, answer, ms }: Extract<Message, { t: 'guess' }>) {
    const m = this.match, { rules } = this, q = this.list[at];
    if (m.phase !== 'play' || no !== m.no || at !== m.at || this.done(by) || typeof answer !== 'string' || answer.length > 2000 || typeof ms !== 'number') return;
    if (this.late && ms > rules.time(q, m.option)) return;
    if (rules.measure) {
      if (Number.isNaN(rules.measure(q, answer))) return;
      m.given[at][by] = answer;
      this.took[by] = ms;
      m.n++;
      if (this.done((1 - by) as Who)) this.show();
      return;
    }
    const prize = rules.judge(q, answer);
    if (prize === undefined) {
      if (m.missed[by].includes(answer)) return;
      m.missed[by].push(answer);
      m.wrong[by]++;
      m.n++;
      if (this.done(0) && this.done(1) && !this.claims.size) this.show();
      return;
    }
    if (m.won[at][prize]) return;
    const claim = this.claims.get(prize);
    if (!claim) this.claims.set(prize, { by, id: answer, ms, wait: GRACE });
    else if (ms < claim.ms) Object.assign(claim, { by, id: answer, ms });
  }
  private settleClaims() {
    const m = this.match;
    if (m.phase === 'play') for (const [prize, c] of this.claims) m.won[m.at][prize] = { by: c.by, id: c.id };
    this.claims.clear();
  }
  private show() {
    const m = this.match, { rules } = this, q = this.list[m.at];
    this.settleClaims();
    if (rules.measure) {
      const far = m.given[m.at].map((a) => (a === null ? Infinity : rules.measure!(q, a)));
      if (far.some((f) => f < Infinity)) {
        const by: Who = far[0] === far[1] ? (this.took[1] < this.took[0] ? 1 : 0) : far[1] < far[0] ? 1 : 0;
        m.won[m.at][rules.prizes(q)[0]] = { by, id: m.given[m.at][by]! };
      }
    }
    this.go('shown', rules.shown ?? SHOWN);
  }
  private next() {
    if (this.match.at + 1 >= this.list.length) return this.go('over');
    this.match.at++;
    this.play();
  }
  /** Time goes by. A long gap means the page was asleep, and nobody should lose a question to that. Up to four seconds is a hidden tab, whose clock ticks slowly. */
  tick(passed: number): boolean {
    const m = this.match, before = m.n, ms = passed > 4000 ? 1500 : passed;
    if (m.phase === 'lobby' || m.phase === 'over') return false;
    const free = m.phase === 'play' && !this.rules.time(this.list[m.at], m.option);
    m.left = free ? m.left + ms : Math.max(0, m.left - ms);
    if (m.phase === 'play') {
      for (const [prize, c] of this.claims) {
        if ((c.wait -= ms) > 0) continue;
        m.won[m.at][prize] = { by: c.by, id: c.id };
        this.claims.delete(prize);
        m.n++;
      }
      const out = this.done(0) && this.done(1) && !this.claims.size;
      if (!free && !m.left) this.late += ms;
      if (out || this.late > GRACE || this.rules.prizes(this.list[m.at]).every((p) => m.won[m.at][p])) this.show();
    } else if (!m.left) { if (m.phase === 'ready') this.play(); else this.next(); }
    return m.n !== before;
  }
}
