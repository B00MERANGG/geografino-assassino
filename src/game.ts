import { byId, countries, type Continent, type Country } from './world';

export type Mode = 'type' | 'find';
export type Region = 'World' | Continent;
/** Minutes; 0 means no limit. */
export type Limit = 0 | 5 | 10 | 15 | 20;
export type Status = 'playing' | 'paused' | 'over';

export const TRIES = 3;

export interface Saved {
  mode: Mode; region: Region; limit: Limit; status: Status;
  found: string[]; elapsed: number; hinted: string[]; wrong: number;
  /** "Find it": countries still to ask, current one first, and those given away after three misses. */
  queue: string[]; failed: string[]; tries: number;
  /** Practice round: just these countries. */
  only?: string[];
}

function shuffled(ids: string[]) {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

/** Rules and score of one round. No DOM, no map. */
export class Game {
  readonly pool: Country[];
  readonly found: Set<string>;
  readonly failed: Set<string>;
  readonly hinted: Set<string>;
  status: Status;
  wrong: number;
  tries: number;
  private queue: string[];
  private banked: number;
  private since = 0;

  constructor(private s: Saved) {
    this.pool = countries.filter((c) => (s.region === 'World' || c.continent === s.region) && (!s.only || s.only.includes(c.id)));
    const known = (ids: string[]) => ids.filter((id) => byId.has(id));
    this.found = new Set(known(s.found));
    this.failed = new Set(known(s.failed));
    this.hinted = new Set(known(s.hinted));
    this.queue = known(s.queue);
    this.wrong = s.wrong;
    this.tries = s.tries;
    this.banked = s.elapsed;
    this.status = s.status === 'over' ? 'over' : 'paused';
  }

  static fresh(mode: Mode, region: Region, limit: Limit, only?: string[]): Game {
    const g = new Game({
      mode, region, limit, status: 'paused', found: [], failed: [], hinted: [], queue: [], elapsed: 0, wrong: 0, tries: 0, only,
    });
    if (mode === 'find') g.queue = shuffled(g.pool.map((c) => c.id));
    return g;
  }

  get mode() { return this.s.mode; }
  get region() { return this.s.region; }
  get limit() { return this.s.limit; }
  get total() { return this.pool.length; }

  get elapsed() { return this.banked + (this.status === 'playing' ? Date.now() - this.since : 0); }
  get remaining() { return this.limit ? Math.max(0, this.limit * 60000 - this.elapsed) : Infinity; }

  /** The country to click in "Find it". */
  get asked(): Country | undefined { return this.mode === 'find' ? byId.get(this.queue[0]) : undefined; }

  get practice() { return !!this.s.only; }
  has(c: Country) { return this.pool.includes(c); }
  open(id: string) { const c = byId.get(id); return !!c && this.has(c) && !this.found.has(id); }
  missed() { return this.pool.filter((c) => !this.found.has(c.id)); }
  get complete() { return this.found.size === this.total; }

  play() { if (this.status === 'paused') { this.since = Date.now(); this.status = 'playing'; } }
  pause() { if (this.status === 'playing') { this.banked = this.elapsed; this.status = 'paused'; } }
  end() {
    this.banked = this.limit ? Math.min(this.elapsed, this.limit * 60000) : this.elapsed;
    this.status = 'over';
  }

  add(id: string) {
    this.found.add(id);
    if (this.mode === 'find') this.next();
  }

  /** A wrong click. Returns true when that was the last try for the asked country. */
  miss(): boolean {
    this.wrong++;
    this.tries++;
    if (this.tries < TRIES) return false;
    this.failed.add(this.queue[0]);
    this.next();
    return true;
  }

  /** Ask this one again later. */
  skip() { this.tries = 0; this.queue.push(this.queue.shift()!); }
  get left() { return this.queue.length; }

  private next() { this.queue.shift(); this.tries = 0; }

  save(): Saved {
    return {
      ...this.s, status: this.status, elapsed: this.elapsed, wrong: this.wrong, tries: this.tries,
      found: [...this.found], failed: [...this.failed], hinted: [...this.hinted], queue: this.queue,
    };
  }
}

export function clock(ms: number, roundUp = false): string {
  const s = roundUp ? Math.ceil(ms / 1000) : Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
