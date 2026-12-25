// A match of two to ten people: all see the same question, and whoever is first, or closest, gets the point.
// One of them is the referee, and everybody has a copy of the score, so that another can go on when that one disappears.
// The rules live here, without page or network, so that they can be tested.
// What a question is, and what a right answer, differs per game: see `Rules` and the files in duels/.
import { seeded, type Random } from './random';

/** The place of a player in `Match.players`. */
export type Who = number;
export type Phase = 'lobby' | 'ready' | 'play' | 'shown' | 'over';
export interface Player {
  id: string; name: string;
  /** Nothing heard for a while; they may come back. */
  away?: boolean;
  /** Left the room. */
  gone?: boolean;
  /** Came after the match was over: plays along in the next one. */
  late?: boolean;
}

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
  /** How long the answer stays on the page, unless everybody goes on sooner. */
  shown?: number;
  /** So many wrong answers and you are out of this question. Infinity when they cost nothing. */
  tries: number;
  /** The prize that an answer is for, or undefined when it is wrong. */
  judge(q: Q, answer: string): string | undefined;
  /** Only for games in which the closest wins: everybody answers once, unseen by the others, and the smallest number gets the first prize. NaN for no answer at all. */
  measure?(q: Q, answer: string): number;
}

export interface Match {
  /** How a match is written down. Another version of the game may do it differently. */
  v: number;
  /** Goes up with every change, so that a late message can't turn the clock back. */
  n: number;
  /** Goes up when somebody else becomes the referee: the higher one counts. */
  term: number;
  /** The id of the referee. */
  host: string;
  /** Which match in this room, so that an answer to the last one doesn't count in the next. */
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
  /** For every question so far, in games where the closest wins: what everybody answered. */
  given: (string | null)[][];
  /** How long each of them took for that. */
  took: number[];
  /** How many wrong answers to this question, and which: the same one, sent twice, counts once. */
  wrong: number[];
  missed: string[][];
  /** Who wants to go on: past this question, or to another match. */
  on: boolean[];
  /** Another game that somebody would like to play next. */
  next?: { game: string; option: string; by: Who };
  /** Milliseconds left in this phase, or gone by when there is no limit. */
  left: number;
}
export type Message =
  | { t: 'hello'; id: string; name: string }
  | { t: 'guess'; id: string; no: number; at: number; answer: string; /** How long this question had been on their screen. */ ms: number }
  | { t: 'on'; id: string; no: number; at: number; phase: Phase; /** After a match: to which next one. */ next?: string }
  | { t: 'pick'; id: string; no: number; game: string; option: string }
  | { t: 'ping'; id: string; /** Whose score they go by. */ host: string }
  | { t: 'bye'; id: string }
  | { t: 'full'; to: string }
  | { t: 'match'; match: Match };

export const VERSION = 2, MOST = 10;
export const READY = 3000, SHOWN = 6000;
/** So long an answer waits for a faster one that is still on its way. Without it the referee would win every close call. */
export const GRACE = 350;
/** Silent for so long: they lost their connection or closed the page. Nobody waits for them any more. */
export const AWAY = 10000;

/** The next match that is on offer: another game, or '' for the same one again. */
export const offer = (m: Pick<Match, 'next'>) => (m.next ? `${m.next.game}|${m.next.option}` : '');
export const questionsOf = <Q>(rules: Rules<Q>, m: Pick<Match, 'option' | 'seed'>): Q[] => rules.deal(m.option, seeded(m.seed));
/** A short print of all questions together. */
export function madeOf<Q>(rules: Rules<Q>, list: Q[]): string {
  let h = 2166136261;
  for (const ch of list.map((q) => rules.print(q)).join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return `v${VERSION}-${list.length}-${(h >>> 0).toString(36)}`;
}
export const points = (m: Pick<Match, 'won' | 'players'>): number[] => {
  const sum = m.players.map(() => 0);
  for (const w of m.won) for (const { by } of Object.values(w)) sum[by]++;
  return sum;
};
export const here = (p: Player | undefined) => !!p && !p.gone && !p.away;
export const present = (m: Match) => m.players.filter(here);
/** The first in line to go on with the score when the referee is gone. */
export const heirs = (m: Match) => m.players.filter((p) => p.id !== m.host && here(p));
/** Whether `a` is the newer news of the two. */
export const newer = (a: Match, b: Match) => (a.term !== b.term ? a.term > b.term : a.host !== b.host ? a.host > b.host : a.n >= b.n);
/** Whether all of it is there: what comes over the line may be damaged, or sent by somebody who wants to spoil the game. */
export const whole = (m: Match) => !!m && [m.n, m.term, m.no, m.at, m.left].every((n) => Number.isFinite(n)) && m.term < 1e6 && ['lobby', 'ready', 'play', 'shown', 'over'].includes(m.phase)
  && [m.players, m.won, m.given, m.took, m.wrong, m.missed, m.on].every(Array.isArray) && m.players.every((p) => typeof p?.id === 'string' && typeof p.name === 'string') && m.players.some((p) => p.id === m.host)
  && m.won.every((w) => !!w && Object.values(w).every((x) => !!m.players[x?.by] && typeof x.id === 'string')) && m.given.every(Array.isArray) && m.missed.every(Array.isArray)
  && (m.phase === 'lobby' || m.phase === 'ready' || (!!m.won[m.at] && !!m.given[m.at]));
/** Whether `a` got farther than `b`: of two people who kept the score, one may have done so for nobody. */
export const farther = (a: Match, b: Match) => {
  const how = (m: Match) => [m.no, m.at, m.won.reduce((n, w) => n + Object.keys(w).length, 0)], x = how(a), y = how(b), i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};
/** Without vowels, so that no words come up, and without letters that look like others. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const newCode = (random = Math.random) => Array.from({ length: 4 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('');
export const readCode = (text: string) => { const c = text.toUpperCase().replace(/[^A-Z]/g, ''); return c.length === 4 && [...c].every((x) => LETTERS.includes(x)) ? c : undefined; };
/** Whole characters, and none that can't be seen or that turn the writing around. */
export const tidy = (name: unknown) => (typeof name === 'string' ? [...name.slice(0, 200).replace(/\s+/g, ' ').replace(/(?!\u200d)[\p{C}]/gu, '').trim()].slice(0, 14).join('').trim() : '');

type Book = (game: string) => Rules | undefined;

export class Referee {
  match: Match;
  private list: unknown[] = [];
  /** Answers that wait a moment for a faster one. */
  private claims = new Map<string, { by: Who; id: string; ms: number; wait: number }>();
  /** How long nothing was heard from the others. */
  private silent = new Map<string, number>();
  /** The time is up, but an answer from the last moment may still be on its way. */
  private late = 0;
  /** `book` finds the rules of a game. `from`: a new room, or a match that somebody else kept, or that was kept over a reload. */
  constructor(private book: Book, private me: { id: string; name: string }, from: Match | { game: string; option: string }, private newSeed = () => Math.random().toString(36).slice(2)) {
    if ('players' in from) {
      this.match = structuredClone(from);
      const m = this.match, before = m.host;
      if (before !== me.id) { m.host = me.id; m.term++; this.silent.set(before, AWAY); }
      if (m.seed) this.list = questionsOf(this.rules, m);
      this.sit(me.id, me.name);
      m.n++;
      return;
    }
    this.match = { v: VERSION, n: 0, term: 1, host: me.id, no: 0, game: from.game, option: from.option, seed: '', made: '', players: [], phase: 'lobby', at: 0, won: [], given: [], took: [], wrong: [], missed: [], on: [], left: 0 };
    this.sit(me.id, me.name);
  }
  private get rules() { return this.book(this.match.game)!; }
  get canStart() { const m = this.match; return (m.phase === 'lobby' || m.phase === 'over') && present(m).length > 1; }
  /** The first match of a room, or the next one. */
  start(): boolean {
    if (!this.canStart) return false;
    const m = this.match;
    if (m.next) { m.game = m.next.game; m.option = m.next.option; }
    m.players = present(m).map(({ id, name }) => ({ id, name })); // who comes back later sits down again
    m.seed = this.newSeed();
    this.list = questionsOf(this.rules, m);
    Object.assign(m, { no: m.no + 1, made: madeOf(this.rules, this.list), at: 0, won: [], given: [], next: undefined });
    this.go('ready', READY);
    return true;
  }
  private go(phase: Phase, left = 0) {
    const m = this.match, each = <T>(make: () => T) => m.players.map(make);
    Object.assign(m, { phase, left, on: each(() => false) });
    this.late = 0;
    if (phase === 'play') { m.wrong = each(() => 0); m.missed = each(() => []); m.took = each(() => 0); m.won[m.at] = {}; m.given[m.at] = each(() => null); }
    this.claims.clear();
    m.n++;
  }
  private play() { this.go('play', this.rules.time(this.list[this.match.at], this.match.option)); }
  /** Nothing more to expect from this player for this question. */
  private done(who: Who) { const m = this.match; return !here(m.players[who]) || m.wrong[who] >= this.rules.tries || m.on[who] || typeof m.given[m.at]?.[who] === 'string'; }
  private get allDone() { return this.match.players.every((_, i) => this.done(i)) && !this.claims.size; }
  /** Everybody who is here wants to go on. */
  private get allOn() { const m = this.match; return m.players.every((p, i) => m.on[i] || !here(p)); }

  /** Nobody waits any longer for those who lost their connection. */
  stop() {
    const m = this.match;
    for (const p of m.players) if (p.away) { p.gone = true; delete p.away; }
    if (m.phase !== 'lobby' && m.phase !== 'over') { this.settleClaims(); this.go('over'); } else m.n++;
  }
  /** The referee leaves: somebody else gets the score. False when nobody is left. */
  hand(): boolean {
    const m = this.match;
    this.settleClaims();
    this.leave(m.players.findIndex((p) => p.id === this.me.id));
    const next = heirs(m)[0];
    if (!next) return false;
    m.host = next.id;
    m.term++;
    m.n++;
    return true;
  }

  private sit(id: string, name: string) {
    const m = this.match, old = m.players.find((p) => p.id === id);
    let called = tidy(name) || old?.name || `Player ${m.players.length + 1}`;
    const taken = (n: string) => m.players.some((p) => p.id !== id && !p.gone && p.name.toLowerCase() === n.toLowerCase());
    if (taken(called)) { let i = 2; while (taken(`${called.slice(0, 11)} ${i}`)) i++; called = `${called.slice(0, 11)} ${i}`; }
    if (old) { old.name = called; delete old.away; delete old.gone; return; }
    m.players.push({ id, name: called, ...(m.phase === 'over' ? { late: true } : {}) });
    m.on.push(false);
    m.wrong.push(0);
    m.missed.push([]);
    m.took.push(0);
    for (const g of m.given) g.push(null);
  }
  private leave(i: number) {
    const m = this.match, p = m.players[i];
    if (!p) return;
    if (m.phase === 'lobby') { m.players.splice(i, 1); m.on.splice(i, 1); return; }
    p.gone = true;
    delete p.away;
    if (m.next?.by === i) m.next = undefined;
    // Those who only lost their connection may still come back.
    if (m.phase !== 'over' && m.players.filter((q) => !q.gone).length < 2) { this.settleClaims(); this.go('over'); }
  }

  /** What to do with a message. `full`: tell this one that there is no room left. */
  hear(msg: Message): { changed: boolean; full?: string } {
    const m = this.match, before = m.n;
    if (!('id' in msg) || typeof msg.id !== 'string' || !msg.id || msg.id.length > 40) return { changed: false };
    if (msg.t === 'hello') {
      this.silent.set(msg.id, 0);
      if (!m.players.some((p) => p.id === msg.id)) {
        if (m.players.length >= 5 * MOST) return { changed: false, full: msg.id }; // somebody comes and goes for fun
        if (m.players.filter((p) => !p.gone).length >= MOST) {
          const away = m.players.findIndex((p) => p.away); // a seat that nobody uses
          if (away < 0) return { changed: false, full: msg.id };
          this.leave(away);
        }
      }
      this.sit(msg.id, msg.name);
      m.n++; // back after a reload: tell them where we are
      return { changed: true };
    }
    const by = m.players.findIndex((p) => p.id === msg.id), seat = m.players[by];
    if (!seat || seat.gone) return { changed: false };
    this.silent.set(msg.id, 0);
    if (seat.away) { delete seat.away; m.n++; }
    if (msg.t === 'guess') this.guess(by, msg);
    if (msg.t === 'pick' && msg.no === m.no && m.phase === 'over' && this.knows(msg)) {
      m.next = { game: msg.game, option: msg.option, by };
      m.on = m.players.map((_, i) => i === by); // the others have to agree to this one
      m.n++;
      if (msg.id === m.host) this.start();
    } else if (msg.t === 'on' && msg.no === m.no && msg.at === m.at && msg.phase === m.phase && !m.on[by] && (m.phase !== 'over' || (msg.next ?? '') === offer(m))) {
      m.on[by] = true;
      m.n++;
      if (m.phase === 'play') { if (this.allDone) this.show(); }
      else if (m.phase === 'shown') { if (this.allOn) this.next(); }
      // The referee starts the next match, or it starts when everybody wants it.
      else if (m.phase === 'over' && (msg.id === m.host || this.allOn)) this.start();
    }
    if (msg.t === 'bye') { this.leave(by); if (m.phase === 'play' && this.allDone) this.show(); m.n++; }
    return { changed: m.n !== before };
  }
  /** Whether there is such a game and such a kind of it. */
  private knows({ game, option }: { game: string; option: string }) { try { return typeof option === 'string' && questionsOf(this.book(game)!, { option, seed: 'x' }).length > 0; } catch { return false; } }
  private guess(by: Who, { no, at, answer, ms }: Extract<Message, { t: 'guess' }>) {
    const m = this.match, { rules } = this, q = this.list[at];
    if (m.phase !== 'play' || no !== m.no || at !== m.at || this.done(by) || typeof answer !== 'string' || answer.length > 2000 || typeof ms !== 'number') return;
    if (this.late && ms > rules.time(q, m.option)) return;
    if (rules.measure) {
      if (Number.isNaN(rules.measure(q, answer))) return;
      m.given[at][by] = answer;
      m.took[by] = ms;
      m.n++;
      if (this.allDone) this.show();
      return;
    }
    const prize = rules.judge(q, answer);
    if (prize === undefined) {
      if (m.missed[by].includes(answer) || m.missed[by].length >= 300 || answer.length > 100) return;
      m.missed[by].push(answer);
      m.wrong[by]++;
      m.n++;
      if (this.allDone) this.show();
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
      let best: { by: Who; far: number } | undefined;
      m.given[m.at].forEach((a, by) => {
        const far = a === null ? Infinity : rules.measure!(q, a);
        if (far < (best?.far ?? Infinity) || (best && far === best.far && m.took[by] < m.took[best.by])) best = { by, far };
      });
      if (best) m.won[m.at][rules.prizes(q)[0]] = { by: best.by, id: m.given[m.at][best.by]! };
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
    for (const p of m.players) {
      if (p.id === this.me.id || p.gone) continue;
      const quiet = (this.silent.get(p.id) ?? 0) + ms;
      this.silent.set(p.id, quiet);
      if (!p.away && quiet >= AWAY) { p.away = true; m.n++; }
    }
    if (m.phase === 'lobby' || m.phase === 'over') return m.n !== before;
    const free = m.phase === 'play' && !this.rules.time(this.list[m.at], m.option);
    m.left = free ? m.left + ms : Math.max(0, m.left - ms);
    if (m.phase === 'play') {
      for (const [prize, c] of this.claims) {
        if ((c.wait -= ms) > 0) continue;
        m.won[m.at][prize] = { by: c.by, id: c.id };
        this.claims.delete(prize);
        m.n++;
      }
      if (!free && !m.left) this.late += ms;
      if (this.allDone || this.late > GRACE || this.rules.prizes(this.list[m.at]).every((p) => m.won[m.at][p])) this.show();
    } else if (!m.left) { if (m.phase === 'ready') this.play(); else this.next(); }
    return m.n !== before;
  }
}
