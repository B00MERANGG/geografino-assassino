import type { Mode, Region, Saved } from './game';
import type { Projection } from './map';
import type { RoundKind } from './rounds';

export interface Settings { mode: Mode | RoundKind; region: Region; projection: Projection; theme?: 'light' | 'dark' }
/** Today's expedition. */
export interface Trip { day: string; /** Its questions, word for word. */ asked?: string[]; results: { id?: string; km: number; /** Time it took to answer. */ ms?: number }[]; /** Time left for the open question, so that leaving doesn't win more. */ left?: number }
/** Today's round of one game, finished or not. `state` belongs to the game itself. */
export interface DailyRound { day: string; state: unknown; ms: number; over: boolean; /** The result in words. */ said?: string }
export interface Best { found: number; total: number; ms: number; /** Mistakes; unknown for scores from before these were counted. */ wrong?: number }
/** Everything that is remembered about one game in one region. */
export interface Log { rounds: number; ms: number; /** The latest round. */ day: string; last?: number; lastMs: number; lastWrong?: number; /** The best round that was timed. */ best?: number; bestMs?: number }
/** One finished round, for the stats. `v` is missing when it was given up, `of` is there when rounds differ in size, `p` marks practice. */
export interface Round { d: string; ms: number; v?: number; of?: number; p?: 1 }
/** So much practice is remembered for each game; rounds of the day are all kept. */
const PRACTICE = 300;
const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Is `b` a better score than `a`: more countries, then fewer mistakes, then less time. */
export const beats = (b: Best, a: Best) => b.found !== a.found ? b.found > a.found
  : b.wrong !== undefined && a.wrong !== undefined && b.wrong !== a.wrong ? b.wrong < a.wrong : b.ms < a.ms;

const PREFIX = 'world-countries.';
const WINDOW = Math.random().toString(36).slice(2);

function read<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch { return undefined; } // blocked storage or damaged data: carry on without it
}
function write(key: string, value: unknown) {
  try {
    if (value === undefined) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* storage full or blocked */ }
}

export const store = {
  /** False when the browser blocks storage, or has no room left. */
  keeps(): boolean { try { localStorage.setItem(`${PREFIX}try`, '1'); localStorage.removeItem(`${PREFIX}try`); return true; } catch { return false; } },
  settings: (): Partial<Settings> => read<Settings>('settings') ?? {},
  saveSettings: (s: Settings) => write('settings', s),
  /** This browser is the maker's own, so its visits don't count. */
  skipsVisits: () => read<boolean>('skip-visits') === true,
  skipVisits: (skip: boolean) => write('skip-visits', skip || undefined),
  game: () => { const g = read<Saved>('game'); return Array.isArray(g?.found) ? g : undefined; },
  /** Only the window that played last may save the round; otherwise two open windows overwrite each other. */
  saveGame: (g: Saved) => { if (read<string>('owner') === WINDOW) write('game', g); },
  claim: () => { if (read<string>('owner') !== WINDOW) write('owner', WINDOW); },
  /** Calls back when another window starts playing. */
  onTaken(taken: () => void) {
    window.addEventListener('storage', (e) => {
      if (e.key === `${PREFIX}owner` && e.newValue && e.newValue !== JSON.stringify(WINDOW)) taken();
    });
  },
  quiet: () => read<boolean>('quiet') ?? false,
  saveQuiet: (q: boolean) => write('quiet', q),
  trip: () => { const t = read<Trip>('trip'); return Array.isArray(t?.results) ? t : undefined; },
  /** Never over a later day, or over a trip that went further: another window may be ahead of this one. Unless that day is still to come: then the clock was wrong. */
  saveTrip(t: Trip) {
    const old = this.trip();
    if (!old || (old.day === t.day ? old.results.length <= t.results.length : old.day < t.day || old.day > dayOf())) write('trip', t);
  },
  record: (key: string): number | undefined => read<Record<string, number>>('records')?.[key],
  /** Keep the better of the old record and `value`, and return it. */
  bump(key: string, value: number, lower = false): number {
    const old = this.record(key);
    const best = old === undefined ? value : lower ? Math.min(old, value) : Math.max(old, value);
    if (best !== old) write('records', { ...read<Record<string, number>>('records'), [key]: best });
    return best;
  },
  /** Every game that was ever started. Records from before this was kept count too. */
  played: (): Set<string> => new Set([
    ...read<string[]>('played') ?? [], ...(read('trip') ? ['soundings'] : []),
    ...[...Object.keys(read<object>('records') ?? {}), ...Object.keys(read<object>('best') ?? {})].map((k) => (k === 'practice' ? 'soundings' : k.split(/[|-]/)[0])),
  ]),
  play(id: string) {
    const all = read<string[]>('played') ?? [], days = this.days(), day = dayOf();
    if (!all.includes(id)) write('played', [...all, id]);
    if (!days.includes(day)) write('days', [...days, day]);
  },
  daily(kind: string, day: string): DailyRound | undefined { const r = read<Record<string, DailyRound>>('daily')?.[kind]; return r?.day === day ? r : undefined; },
  /** Never over a later day, or over the finished round: another window may be ahead of this one. */
  saveDaily(kind: string, r: DailyRound) {
    const all = read<Record<string, DailyRound>>('daily'), old = all?.[kind];
    if (!old || (old.day === r.day ? r.over || !old.over : old.day < r.day || old.day > dayOf())) write('daily', { ...all, [kind]: r });
  },
  /** The days on which something was played, oldest first. */
  days: (): string[] => read<string[]>('days') ?? [],
  name: () => read<string>('name') ?? '',
  saveName: (n: string) => write('name', n || undefined),
  log: (key: string): Log | undefined => read<Record<string, Log>>('log')?.[key],
  logs: (): Record<string, Log> => read<Record<string, Log>>('log') ?? {},
  rounds: (kind: string): Round[] => read<Record<string, Round[]>>('rounds')?.[kind] ?? [],
  /** Keep a finished round. There is only one round of the day a day; rounds of the two big games, which have `of`, all count. */
  keepRound(kind: string, r: Round) {
    let all = [...this.rounds(kind).filter((x) => r.p || r.of !== undefined || x.p || x.d !== r.d), r];
    const extra = all.filter((x) => x.p).length - PRACTICE;
    if (extra > 0) { let n = 0; all = all.filter((x) => !x.p || ++n > extra); }
    write('rounds', { ...read<Record<string, Round[]>>('rounds'), [kind]: all });
  },
  /** Rounds of the day from before they were counted, as far as they are still known. */
  keepOldRounds(stops: number) {
    if (read('rounds')) return;
    const t = this.trip();
    if (t && t.results.length >= stops) this.keepRound('soundings', { d: t.day, v: t.results.reduce((n, r) => n + r.km, 0), ms: t.results.reduce((n, r) => n + (r.ms ?? 0), 0) });
    for (const [kind, r] of Object.entries(read<Record<string, DailyRound>>('daily') ?? {})) {
      const v = r.over && /^([\d,]+) (?:\/|guess)/.exec(r.said ?? '')?.[1];
      if (v) this.keepRound(kind, { d: r.day, v: Number(v.replaceAll(',', '')), ms: r.ms });
    }
  },
  write(key: string, r: { value?: number; ms: number; lower?: boolean; wrong?: number }) {
    const old = this.log(key), log: Log = { ...old, rounds: (old?.rounds ?? 0) + 1, ms: (old?.ms ?? 0) + r.ms, day: dayOf(), last: r.value, lastMs: r.ms, lastWrong: r.wrong };
    if (r.value !== undefined) {
      const by = old?.best === undefined ? 1 : (r.value - old.best) * (r.lower ? -1 : 1);
      if (by > 0 || (!by && r.ms < old!.bestMs!)) { log.best = r.value; log.bestMs = r.ms; }
    }
    write('log', { ...this.logs(), [key]: log });
  },
  /** Rounds used to have a time limit, with a best score for each; the best of these still counts. */
  best: (mode: Mode, region: Region): Best | undefined => Object.entries(read<Record<string, Best>>('best') ?? {})
    .filter(([k]) => k.startsWith(`${mode}|${region}|`)).map(([, b]) => b).reduce<Best | undefined>((a, b) => (a && !beats(b, a) ? a : b), undefined),
  /** Keep the score if it beats the old one. */
  offerBest(mode: Mode, region: Region, b: Best): boolean {
    const old = this.best(mode, region);
    if (!b.found || (old && !beats(b, old))) return false;
    write('best', { ...read<Record<string, Best>>('best'), [`${mode}|${region}|0`]: b });
    return true;
  },
};
