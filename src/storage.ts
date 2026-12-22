import type { Limit, Mode, Region, Saved } from './game';
import type { Projection } from './map';
import type { RoundKind } from './rounds';

export interface Settings { mode: Mode | RoundKind; region: Region; limit: Limit; projection: Projection; theme?: 'light' | 'dark' }
/** Today's expedition. */
export interface Trip { day: string; results: { id?: string; km: number }[]; /** Time left for the open question, so that leaving doesn't win more. */ left?: number }
export interface Best { found: number; total: number; ms: number }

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
  settings: (): Partial<Settings> => read<Settings>('settings') ?? {},
  saveSettings: (s: Settings) => write('settings', s),
  game: () => read<Saved>('game'),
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
  trip: () => read<Trip>('trip'),
  saveTrip: (t: Trip) => write('trip', t),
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
  play(id: string) { const all = read<string[]>('played') ?? []; if (!all.includes(id)) write('played', [...all, id]); },
  best: (mode: Mode, region: Region, limit: Limit) => read<Record<string, Best>>('best')?.[`${mode}|${region}|${limit}`],
  /** Keep the score if it beats the old one: more countries, or as many in less time. */
  offerBest(mode: Mode, region: Region, limit: Limit, b: Best): boolean {
    const old = this.best(mode, region, limit);
    if (!b.found || (old && (old.found > b.found || (old.found === b.found && old.ms <= b.ms)))) return false;
    write('best', { ...read<Record<string, Best>>('best'), [`${mode}|${region}|${limit}`]: b });
    return true;
  },
};
