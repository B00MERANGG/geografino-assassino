// An expedition with up to ten people: they take turns on one question until somebody has nothing left to say, which costs a heart,
// until enough has been said about it, or until most of them voted to skip it, which cost nothing.
// One of them keeps the score for all, and everybody has a copy, so that another can go on when that one disappears.
// No page and no network in here, so that it can be tested.
import { tidy } from './duel';
import { asks, promptOf, type Ask } from './party';
import { reward, type Prompt } from './questions';
import { shuffle, type Random } from './random';

export const MOST = 10, HEARTS = { least: 1, most: 10, usual: 3 }, SECONDS = { least: 5, most: 60, step: 5, usual: 15 };
/** On top of the first turn of a question: there is something to read. */
export const READ = 4000;
/** How long it stays on the page how a question ended. */
export const SHOWN = 6000;
/** An answer from far away may still be on its way when the time is up. */
const LATE = 1000;
/** Silent for so long: they lost their connection or closed the page. */
export const AWAY = 20000;
/** Nobody waits a whole turn for somebody who isn't there. */
const AWAY_TURN = 3000;

export interface Seat {
  id: string; name: string; hearts: number;
  /** The bar for the next heart, in km, and how many bars were filled before. */
  fuel?: number; won?: number;
  /** 1 for the first one out. */
  out?: number;
  /** Nothing heard for a while; they may come back. */
  away?: boolean;
  /** Left the room. */
  gone?: boolean;
  /** Came in the middle: plays along next time. */
  watching?: boolean;
}
export interface Said { by: number; id: string; /** It filled the bar: one more heart. */ heart?: boolean }
/** One question: which, and what happened. `out`: who drove no farther. */
export interface Leg { q: number; said: Said[]; loser?: number; gaveUp?: boolean; out?: number[]; /** Who wants another question. */ votes?: number[]; skipped?: boolean }
export interface Party {
  /** Goes up with every change. */
  n: number;
  /** Goes up when somebody else takes over the score: the higher one counts. */
  term: number;
  host: string;
  /** Which game in this room. */
  no: number;
  hearts: number; seconds: number;
  /** What the questions are made of; another version of the game may have others. */
  made: string;
  seats: Seat[];
  phase: 'lobby' | 'play' | 'shown' | 'over';
  /** Who is to answer, and who began. */
  turn: number; first: number;
  left: number;
  legs: Leg[];
  /** The questions of this room so far, for whoever keeps the score next. */
  asked?: number[];
}
export type Note =
  | { t: 'hello'; id: string; name: string }
  | { t: 'ping'; id: string; /** Whose score they go by. */ host: string }
  | { t: 'say' | 'pass'; id: string; no: number; at: number; /** How many answers there were before this one. */ k: number; answer?: string }
  | { t: 'skip'; id: string; no: number; at: number; /** False: changed their mind. */ on: boolean }
  | { t: 'typing'; id: string; text: string }
  | { t: 'bye'; id: string }
  | { t: 'full'; to: string }
  | { t: 'party'; party: Party };

/** The rules are part of it: goes up when they change. */
const RULES = 3;
export const MADE = (() => { let h = RULES; for (const c of asks.map((q) => q.text).join()) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return h.toString(36); })();
export const legOf = (p: Party) => p.legs[p.legs.length - 1];
export const askOf = (l: Leg): Ask => asks[l.q];
export const alive = (s: Seat | undefined) => !!s && s.hearts > 0 && !s.gone && !s.watching;
export const living = (p: Party) => p.seats.filter(alive);
/** Whether `a` is the newer news of the two. */
export const newer = (a: Party, b: Party) => a.term !== b.term ? a.term > b.term : a.host !== b.host ? a.host > b.host : a.n >= b.n;
/** Every answer fills the bar of who gave it, the rarer the more: 100 to 1,000 km. A full bar is a heart more, also above what they began with.
 * Every next bar is longer, or a party of good players would never end. */
export const barOf = (s: Seat) => 4000 + 2000 * (s.won ?? 0);
/** After so many answers comes the next question, and nobody loses a heart. The fewer answers people know, the sooner. */
export const limitOf = (list: Prompt, players: number) => Math.min(list.answers.length, Math.max(players, Math.min(10, Math.round(0.75 * list.answers.length)), Math.min(30, Math.round(0.6 * (list.byHand || list.answers.length)))));
/** So many votes skip a question: more than half of those who still play and are here. */
export const votesFor = (p: Party) => Math.floor(p.seats.filter(voting).length / 2) + 1;
export const voting = (s: Seat | undefined) => alive(s) && !s!.away;
/** The time for an answer, in seconds. From the eleventh question on there is a little less each time, or good players would never finish. */
export const timeFor = (p: Party) => Math.max(Math.min(p.seconds, 4), Math.round(p.seconds * 0.92 ** Math.max(0, p.legs.length - 10)));
/** So many answers a question needs for so many people. */
export const enough = (players: number) => Math.max(12, players * 2);
/** Whether all of it is there: what comes over the line may be damaged, or sent by somebody who wants to spoil the game. */
export const whole = (p: Party) => !!p && [p.n, p.term, p.no, p.left, p.hearts, p.seconds, p.first].every((n) => Number.isFinite(n)) && p.term < 1e6 && ['lobby', 'play', 'shown', 'over'].includes(p.phase)
  && Array.isArray(p.seats) && p.seats.every((s) => typeof s?.id === 'string' && typeof s.name === 'string' && Number.isFinite(s.hearts)) && p.seats.some((s) => s.id === p.host)
  && Array.isArray(p.legs) && p.legs.every((l) => !!asks[l?.q] && Array.isArray(l.said) && l.said.every((s) => !!p.seats[s?.by] && typeof s.id === 'string') && (l.loser === undefined || !!p.seats[l.loser]))
  && (p.phase === 'lobby' || (p.legs.length > 0 && !!p.seats[p.turn]));
/** Whether `a` got farther than `b`: of two people who kept the score, one may have done so for nobody. */
export const farther = (a: Party, b: Party) => {
  const how = (p: Party) => [p.no, p.legs.length, p.legs.reduce((n, l) => n + l.said.length, 0)], x = how(a), y = how(b), i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};
/** The first in line to go on with the score when the one who has it is gone. */
export const heirs = (p: Party) => p.seats.filter((s) => s.id !== p.host && !s.gone && !s.away);

const between = (n: number, { least, most }: { least: number; most: number }) => Math.min(most, Math.max(least, Math.round(n) || least));

export class Keeper {
  party: Party;
  private silent = new Map<string, number>();
  private deck: number[] = [];

  /** `from`: go on with a game that somebody else kept, or that was kept over a reload. */
  constructor(private me: { id: string; name: string }, from?: Party, private random: Random = Math.random, private book: (q: Ask) => Prompt | undefined = promptOf) {
    if (from) {
      this.party = structuredClone(from);
      const before = this.party.host;
      if (before !== me.id) {
        this.party.host = me.id;
        this.party.term++;
        this.silent.set(before, AWAY);
      }
      this.party.n++;
    } else this.party = { n: 1, term: 1, host: me.id, no: 0, hearts: HEARTS.usual, seconds: SECONDS.usual, made: MADE, seats: [], phase: 'lobby', turn: 0, first: 0, left: 0, legs: [] };
    this.sit(me.id, me.name);
  }

  /** What to do with a message. `full`: tell this one that there is no room left. */
  hear(m: Note): { changed: boolean; full?: string } {
    const no = { changed: false }, yes = () => { this.party.n++; return { changed: true }; };
    if (m.t === 'party' || m.t === 'full' || m.t === 'typing') return no;
    if (typeof m.id !== 'string' || !m.id || m.id.length > 40) return no;
    const p = this.party, i = p.seats.findIndex((s) => s.id === m.id), seat = p.seats[i];
    if (m.id !== this.me.id) this.silent.set(m.id, 0);
    if (m.t === 'hello') {
      if (!seat && (p.seats.filter((s) => !s.gone).length >= MOST || p.seats.length >= 5 * MOST)) return { changed: false, full: m.id };
      this.sit(m.id, m.name);
      return yes();
    }
    if (!seat || seat.gone) return no;
    if (m.t === 'ping') { if (!seat.away) return no; seat.away = undefined; return yes(); }
    if (m.t === 'bye') { this.leave(i); return yes(); }
    const leg = legOf(p);
    if (m.t === 'skip') {
      const voted = !!leg?.votes?.includes(i);
      if (p.phase !== 'play' || m.no !== p.no || m.at !== p.legs.length - 1 || !alive(seat) || voted === !!m.on) return no;
      leg.votes = m.on ? [...leg.votes ?? [], i] : leg.votes!.filter((x) => x !== i);
      this.poll();
      return yes();
    }
    if (p.phase !== 'play' || m.no !== p.no || m.at !== p.legs.length - 1 || i !== p.turn || m.k !== leg.said.length) return no;
    if (m.t === 'pass') { this.lose(i, true); return yes(); }
    const list = this.book(askOf(leg));
    if (!list?.answers.some((a) => a.id === m.answer) || leg.said.some((s) => s.id === m.answer)) return no;
    const said: Said = { by: i, id: m.answer! };
    const fuel = (seat.fuel ?? 0) + reward(list, said.id), bar = barOf(seat);
    seat.fuel = fuel;
    if (fuel >= bar) { seat.fuel = fuel - bar; seat.won = (seat.won ?? 0) + 1; seat.hearts++; said.heart = true; }
    leg.said.push(said);
    if (leg.said.length >= limitOf(list, living(p).length)) this.show(); else this.pass();
    return yes();
  }

  /** Time goes by. True when something changed. */
  tick(ms: number): boolean {
    // After a long sleep nobody should be punished for all of it at once. Up to eight seconds is a hidden tab, which only wakes up for a message.
    if (ms > 8000) ms = 1500;
    const p = this.party;
    let changed = false;
    for (const s of p.seats) {
      if (s.id === this.me.id || s.gone) continue;
      const quiet = (this.silent.get(s.id) ?? 0) + ms;
      this.silent.set(s.id, quiet);
      if (!s.away && quiet >= AWAY) { s.away = true; changed = true; this.poll(); }
    }
    if (p.phase === 'play' && this.book(askOf(legOf(p)))) {
      const seat = p.seats[p.turn];
      p.left -= ms;
      if (seat.away && p.left > AWAY_TURN) { p.left = AWAY_TURN; changed = true; }
      if (p.left <= (seat.id === this.me.id || seat.away ? 0 : -LATE)) { this.lose(p.turn); changed = true; }
    } else if (p.phase === 'shown') {
      p.left -= ms;
      if (p.left <= 0 && (living(p).length < 2 || asks.some((q) => this.book(q)))) { if (living(p).length > 1) this.ask(); else this.end(); changed = true; }
    }
    if (changed) p.n++;
    return changed;
  }

  set(hearts: number, seconds: number) {
    const p = this.party;
    if (p.phase !== 'lobby') return;
    p.hearts = between(hearts, HEARTS);
    p.seconds = between(Math.round(seconds / SECONDS.step) * SECONDS.step, SECONDS);
    p.n++;
  }
  get canStart() { return this.party.phase === 'lobby' && this.party.seats.filter((s) => !s.away && !s.gone).length > 1; }
  start() {
    const p = this.party;
    if (!this.canStart) return;
    p.seats = p.seats.filter((s) => !s.away && !s.gone).map(({ id, name }) => ({ id, name, hearts: p.hearts }));
    p.no++;
    p.legs = [];
    p.turn = p.first = Math.floor(this.random() * p.seats.length);
    this.ask(true);
    p.n++;
  }
  /** Back to the room, to play again. */
  again() {
    const p = this.party;
    if (p.phase !== 'over') return;
    p.phase = 'lobby';
    p.legs = [];
    p.seats = p.seats.filter((s) => !s.gone && !s.away).map(({ id, name }) => ({ id, name, hearts: 0 })); // who comes back later sits down again
    p.n++;
  }
  /** The one who keeps the score leaves: somebody else gets it. False when nobody is left. */
  hand(): boolean {
    this.leave(this.party.seats.findIndex((s) => s.id === this.me.id));
    const next = heirs(this.party)[0];
    if (!next) return false;
    this.party.host = next.id;
    this.party.term++;
    this.party.n++;
    return true;
  }

  private sit(id: string, name: string) {
    const p = this.party, seat = p.seats.find((s) => s.id === id);
    let called = tidy(name) || seat?.name || 'Player';
    const taken = (n: string) => p.seats.some((s) => s.id !== id && !s.gone && s.name.toLowerCase() === n.toLowerCase());
    if (taken(called)) { let i = 2; while (taken(`${called.slice(0, 11)} ${i}`)) i++; called = `${called.slice(0, 11)} ${i}`; }
    if (seat) { seat.name = called; seat.away = seat.gone = undefined; return; }
    p.seats.push({ id, name: called, hearts: 0, ...(p.phase === 'lobby' ? {} : { watching: true }) });
  }
  private leave(i: number) {
    const p = this.party, seat = p.seats[i], played = alive(seat);
    if (!seat) return;
    seat.gone = true;
    if (p.phase === 'lobby') { p.seats.splice(i, 1); return; }
    if (!played || p.phase === 'over') return;
    this.drop(i);
    if (living(p).length < 2) { if (p.phase === 'play') this.show(); return; }
    if (p.phase === 'play' && p.turn === i) this.pass();
    this.poll();
  }
  /** Whether enough of them want another question. */
  private poll() {
    const p = this.party, leg = legOf(p);
    if (p.phase !== 'play' || (leg.votes ?? []).filter((i) => voting(p.seats[i])).length < votesFor(p)) return;
    leg.skipped = true;
    this.show();
  }
  /** Somebody drives no farther. */
  private drop(i: number) {
    const p = this.party;
    p.seats[i].hearts = 0;
    p.seats[i].out = Math.max(0, ...p.seats.map((s) => s.out ?? 0)) + 1;
    (legOf(p).out ??= []).push(i);
  }
  private lose(i: number, gaveUp = false) {
    const leg = legOf(this.party);
    leg.loser = i;
    if (gaveUp) leg.gaveUp = true;
    if (--this.party.seats[i].hearts <= 0) this.drop(i);
    this.show();
  }
  private show() { this.party.phase = 'shown'; this.party.left = SHOWN; }
  private end() { this.party.phase = 'over'; this.party.left = 0; }
  private next(from: number) {
    const { seats } = this.party;
    for (let k = 1; k <= seats.length; k++) { const i = (from + k) % seats.length; if (alive(seats[i])) return i; }
    return from;
  }
  /** The next one, on the same question. */
  private pass() { const p = this.party; p.turn = this.next(p.turn); p.left = timeFor(p) * 1000; }
  /** The next question. */
  private ask(begin = false) {
    const p = this.party;
    const skipped = legOf(p)?.skipped && alive(p.seats[p.turn]); // then it's still the turn of the same one
    p.legs.push({ q: this.deal(), said: [] });
    if (!begin && !skipped) p.turn = this.next(p.turn);
    p.phase = 'play';
    p.left = timeFor(p) * 1000 + READ;
  }
  /** Something else than the last few times, and big enough for everybody. */
  private deal(): number {
    const p = this.party, need = enough(living(p).length), used = new Set([...p.asked ?? [], ...p.legs.map((l) => l.q)]), last = p.legs.slice(-6).map(askOf);
    const big = (i: number) => { const list = this.book(asks[i]); return !!list && list.answers.length >= need; };
    const other = (i: number) => !last.some((a, k) => a.from.kind === asks[i].from.kind || (k >= last.length - 2 && a.group === asks[i].group) || (asks[i].place && a.place === asks[i].place));
    // What was asked goes out of the pile, so that the next game in this room has other questions.
    if (!this.deck.some((i) => big(i) && !used.has(i))) {
      this.deck = shuffle(asks.map((_, i) => i), this.random);
      if (!this.deck.some((i) => big(i) && !used.has(i))) { p.asked = []; used.clear(); for (const l of p.legs) used.add(l.q); } // they have all been
    }
    const fresh = this.deck.filter((i) => !used.has(i));
    const q = fresh.find((i) => big(i) && other(i)) ?? fresh.find(big) ?? this.deck.find((i) => big(i) && i !== legOf(p)?.q) ?? this.deck[0];
    this.deck = this.deck.filter((i) => i !== q);
    (p.asked ??= []).push(q);
    return q;
  }
}

/** From the back to the front of the row, in km on the map. */
export const GAP = 183;
/** Where every car is. With each answer its driver passes all the others; who is out stays where they were. */
export function row(p: Party): { at: (number | undefined)[]; front: number } {
  let on = p.seats.map((_, k) => (p.first + k) % p.seats.length).filter((i) => !p.seats[i].watching), front = 0;
  const at: (number | undefined)[] = p.seats.map(() => undefined);
  on.forEach((i, k) => { at[i] = -(on.length - 1 - k) * GAP; });
  for (const l of p.legs) {
    const list = promptOf(askOf(l));
    for (const s of l.said) {
      front += GAP + (list ? reward(list, s.id) / 10 : 0);
      at[s.by] = front;
    }
    if (l.out) on = on.filter((i) => !l.out!.includes(i));
  }
  return { at, front };
}
