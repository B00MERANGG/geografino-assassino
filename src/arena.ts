// What a game brings along to be played against a friend. versus.ts has the room, the score and the messages;
// a game only says how its questions look and what an answer is. One file per game in duels/.
import type { Desk } from './desk';
import type { Match, Rules, Who } from './duel';
import type { Matcher } from './match';
import type { Hit } from './map';
import type { SideHost } from './side';
import type { LonLat } from './world';

/** The colours of you and your friend, wherever something on the map or the page belongs to one of you. */
export const US = '#2f6f73', THEM = '#b9493a';

export interface Arena<Q = any> {
  rules: Rules<Q>;
  /** Played on the map, with the panel beside it. The others get the notebook, `ring.table`. */
  onMap?: boolean;
  /** Fills the page by itself, with a place of its own to type. */
  own?: boolean;
  /** What the score is counted in, when it isn't points. */
  unit?: string;
  /** Fetch what these questions need. Starts while the two get ready; the match is drawn again when it is there. */
  prepare?(list: Q[]): Promise<void>;
  /** The kinds of match somebody can open: a button each. `id` becomes `Match.option`. */
  options(host: Pick<SideHost, 'region'>): { id: string; name: string; text: string }[];
  /** The name of an option from another player's match. */
  optionName(id: string): string;
  /** How it is played, in one or two short sentences. */
  invite: string;
  /** What to expect, just before the first question. */
  brief(list: Q[]): string;
  /** A picture for the left page of the door. */
  cover?(host: SideHost): Node;
  /** After "Bo got ": what they won, such as "the pattern: Brazil". Nothing to stay quiet. */
  prize?(q: Q, prize: string, answer: string): string | undefined;
  /** A new question comes up. Called again after a reload, in the middle of one or while its answer is shown. */
  play(ring: Ring<Q>): Stage;
  /** One question on the page with the result. */
  recap(q: Q, result: { won: Match['won'][number]; given: Match['given'][number]; name(who: Who): string; us: Who; host: SideHost }): Node;
}

/** One question while it is played. */
export interface Stage {
  /** Something changed: a point, a wrong answer, or the answer may be shown (`ring.shown`). `turn` the first time, so that the paper moves. */
  draw(turn: boolean): void;
  /** What to type, while something can be typed. */
  ask?: string;
  /** Take a country as soon as its name is complete. */
  auto?: boolean;
  /** The names it knows, when these are more than the countries. */
  names?: Matcher;
  /** Enter was pressed, or `auto` took a name. Only called while `ring.can`. */
  enter?(text: string): void;
  /** A click on the map, also after the question is over. */
  click?(hit: Hit | undefined, place?: LonLat): void;
  /** Four times a second. */
  tick?(): void;
  /** The next question comes, or the room is left. The map is cleaned already after this. */
  close?(): void;
}

export interface Ring<Q = any> {
  readonly host: SideHost;
  /** The two pages of the notebook. Only for games that are not on the map; those fill `host.plate` themselves. */
  readonly table: Desk;
  readonly q: Q;
  readonly at: number; readonly count: number;
  readonly option: string;
  /** The answer may be seen now. */
  readonly shown: boolean;
  /** You can still answer. */
  readonly can: boolean;
  /** Your friend's name. */
  readonly other: string;
  readonly us: Who;
  /** How the match stands, by player. The question being played doesn't count yet in games that count more than points. */
  readonly score: [number, number];
  /** Who got what so far, by prize. */
  readonly won: Match['won'][number];
  /** What both answered, in games where the closest wins. Don't show your friend's before `shown`. */
  readonly given: Match['given'][number];
  /** Your wrong answers to this question, also after a reload. */
  readonly tried: readonly string[];
  /** Your friend's wrong answers, once the answer is shown. */
  readonly missed: readonly string[];
  /** Wrong answers you have left. */
  readonly left: number;
  /** Milliseconds left for this question, or gone by without a limit. */
  readonly clock: number;
  /**
   * Give an answer. A wrong one is told with a toast ("Not Chad") and a sound, unless `quiet`; a right one flashes once the referee has given the point.
   * 'again' for one you tried before, 'taken' when somebody has that prize already.
   */
  answer(answer: string, name?: string, quiet?: boolean): 'right' | 'wrong' | 'again' | 'taken' | 'sent' | 'no';
  /** Go on without an answer, or past the shown one. */
  on(): void;
  /** The line that says how things stand, and the button to give up or go on. Put it under the question. `task` is said while you can answer. */
  foot(task: string): HTMLElement[];
}
