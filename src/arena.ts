// What a game brings along to be played with friends. versus.ts has the room, the score and the messages;
// a game only says how its questions look and what an answer is. One file per game in duels/.
import type { Desk } from './desk';
import type { Match, Rules, Who } from './duel';
import type { Matcher } from './match';
import type { Hit } from './map';
import type { SideHost } from './side';
import type { LonLat } from './world';

/** The colours of the players, wherever something on the map or the page belongs to one of them. Light enough for dark names on top. */
export const COLOURS = ['#5a9e9b', '#d9745f', '#e6b83f', '#7f9bd8', '#93b559', '#bb8ac6', '#ef9a4d', '#a8a198', '#f0a3b8', '#8ccbe0'];
export const colourOf = (who: Who) => COLOURS[who % COLOURS.length];

export interface Arena<Q = any> {
  rules: Rules<Q>;
  /** Played on the map, with the panel beside it. The others get the notebook, `ring.table`. */
  onMap?: boolean;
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
  recap(q: Q, result: { won: Match['won'][number]; given: Match['given'][number]; /** 'you' for yourself. */ name(who: Who): string; us: Who; players: number; host: SideHost }): Node;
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
  /** Whom you are up against: your friend's name, or "anybody else" when there are more. */
  readonly other: string;
  readonly us: Who;
  /** How many there are, you included. */
  readonly players: number;
  /** "You", or somebody's name. */
  name(who: Who): string;
  /** Who got what so far, by prize. */
  readonly won: Match['won'][number];
  /** What everybody answered, in games where the closest wins. Don't show the others' before `shown`. */
  readonly given: Match['given'][number];
  /** Your wrong answers to this question, also after a reload. */
  readonly tried: readonly string[];
  /** Everybody's wrong answers, once the answer is shown. */
  readonly missed: readonly (readonly string[])[];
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
