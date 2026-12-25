// What a player keeps of a room, for the matches of two and the expedition alike.
const SEAT = 'geografino.seat';
/** Who you were in the last room you joined: after closing the tab the link has to bring you back to your own seat. */
export const seat = (code: string): string | undefined => { try { const s = JSON.parse(localStorage.getItem(SEAT) ?? 'null') as { code: string; id: string } | null; return s?.code === code ? s.id : undefined; } catch { return undefined; } };
export const sit = (code: string, id: string) => { try { localStorage.setItem(SEAT, JSON.stringify({ code, id })); } catch { /* blocked storage */ } };

/** Kept until the room is left, so that reloading the page doesn't end anything. */
export type Room = 'geografino.duel' | 'geografino.party';
export const keepRoom = (room: Room, k?: object) => { try { if (k) sessionStorage.setItem(room, JSON.stringify(k)); else sessionStorage.removeItem(room); } catch { /* blocked storage */ } };
export const roomOf = <T>(room: Room): T | undefined => { try { return (JSON.parse(sessionStorage.getItem(room) ?? 'null') as T | null) ?? undefined; } catch { return undefined; } };

/** Two tabs of one browser know the same seat, and only one of them may sit on it. The browser gives it free when the tab is closed or reloaded. */
let held = '', free: (() => void) | undefined;
export const alone = (id: string): Promise<boolean> => new Promise((done) => {
  if (held === id || !navigator.locks) return done(true);
  navigator.locks.request(`geografino.${id}`, { ifAvailable: true }, (lock) => {
    done(!!lock);
    if (!lock) return;
    free?.();
    held = id;
    return new Promise<void>((r) => { free = r; });
  }).catch(() => done(true));
});

/** A phone that turns dark while its owner waits would lose the room. The browser takes the lock back whenever the page is hidden. */
let lamp: WakeLockSentinel | undefined, wanted = false, watching = false;
async function light() {
  if (!wanted || lamp || document.visibilityState !== 'visible') return;
  try {
    const l = lamp = await navigator.wakeLock.request('screen');
    l.addEventListener('release', () => { if (lamp === l) lamp = undefined; });
    if (!wanted) await l.release();
  } catch { /* not possible here, or the battery is low */ }
}
export function awake(on: boolean) {
  wanted = on;
  if (!on) return void lamp?.release().catch(() => {});
  if (!watching) { watching = true; document.addEventListener('visibilitychange', () => void light()); }
  void light();
}

/** An invitation stays in the address until it is taken up, so that reloading the page doesn't lose it. */
export const invitation = (hash = '') => { try { history.replaceState(history.state, '', location.pathname + location.search + hash); } catch { /* no address here */ } };
