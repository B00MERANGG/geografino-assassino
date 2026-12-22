import { Matcher } from './match';
import { normalize } from './normalize';

export const WAIT_MS = 900;
/** How long after a letter we still treat the next ones as the tail of the accepted word. */
export const SWALLOW_MS = 700;

export interface TyperHost {
  /** Can this country still be found in this game? */
  open(id: string): boolean;
  accept(id: string, viaTypo: boolean): void;
  /** A correct name that doesn't count: already found, or outside the chosen region. */
  repeat(id: string): void;
  reject(text: string): void;
  setValue(text: string): void;
}

/** Turns what happens in the text box into answers. Knows nothing about the DOM. */
export class Typer {
  private value = '';
  private waitTimer?: ReturnType<typeof setTimeout>;
  /** `done` is how much of `text` completed the accepted name ("e" for egypt+e). */
  private tail?: { base: string; text: string; done: number; timer: ReturnType<typeof setTimeout> };
  /** Letters at the start of the box that may belong to the previous answer. */
  private spare = '';

  constructor(private matcher: Matcher, private host: TyperHost) {}

  reset() {
    clearTimeout(this.waitTimer);
    if (this.tail) clearTimeout(this.tail.timer);
    this.tail = undefined;
    this.spare = '';
    this.set('');
  }

  input(value: string) {
    clearTimeout(this.waitTimer);
    this.value = value;
    if (this.tail && this.swallow(value)) return;
    this.evaluate();
  }

  enter() {
    clearTimeout(this.waitTimer);
    if (this.tail) {
      this.value = this.tail.text.slice(this.tail.done) + this.value;
      this.endTail();
    }
    const text = this.value;
    if (!normalize(text)) return this.set('');
    const m = this.matcher.match(text, this.host.open);
    const id = m.type === 'hit' ? m.id : this.matcher.fuzzy(text);
    if (!id) return this.host.reject(text);
    this.finish(id, m.type !== 'hit');
  }

  private evaluate() {
    // "egypte" + "tunisie" looks like "et..." (Ethiopia) at first; drop the e once that leads nowhere.
    if (this.spare) {
      const rest = this.value.slice(this.spare.length);
      if (!this.value.startsWith(this.spare)) this.spare = '';
      else if (this.matcher.progress(this.value) === 'no') {
        this.spare = '';
        if (this.matcher.progress(rest) !== 'no') this.set(rest);
      }
    }
    const m = this.matcher.match(this.value, this.host.open);
    if (m.type === 'none') return;
    if (this.host.open(m.id) && !m.wait) return this.finish(m.id, false);
    this.waitTimer = setTimeout(() => this.finish(m.id, false), WAIT_MS);
  }

  private finish(id: string, viaTypo: boolean) {
    const base = normalize(this.value);
    this.spare = '';
    this.set('');
    if (!this.host.open(id)) return this.host.repeat(id);
    if (!viaTypo) this.startTail(base, '', 0);
    this.host.accept(id, viaTypo);
  }

  private startTail(base: string, text: string, done: number) {
    if (this.tail) clearTimeout(this.tail.timer);
    this.tail = { base, text, done, timer: setTimeout(() => this.expireTail(), SWALLOW_MS) };
  }

  private endTail() {
    if (this.tail) clearTimeout(this.tail.timer);
    this.tail = undefined;
  }

  /** Letters typed right after an answer: hide them while they continue the accepted name. */
  private swallow(value: string): boolean {
    const { base, text, done } = this.tail!;
    const all = text + value;
    const progress = this.matcher.progress(base + normalize(all));
    if (progress !== 'no') {
      this.startTail(base, all, progress === 'full' ? all.length : done);
      this.set('');
      return true;
    }
    // It was a new word after all: give the hidden letters back.
    this.endTail();
    if (this.matcher.progress(all) !== 'no') {
      if (text) this.set(all);
      this.spare = all.slice(0, done);
    } else this.set(all.slice(done));
    return false;
  }

  private expireTail() {
    const { base, text } = this.tail!;
    this.tail = undefined;
    if (!text || this.matcher.progress(base + normalize(text)) === 'full') return;
    // Stopped halfway ("niger" + "i"): more likely the start of a new word.
    this.set(text + this.value);
    this.evaluate();
  }

  private set(text: string) {
    this.value = text;
    this.host.setValue(text);
  }
}
