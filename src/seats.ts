// What a player keeps of a room, for the matches of two and the expedition alike.
const SEAT = 'geografino.seat';
/** Who you were in the last room you joined: after closing the tab the link has to bring you back to your own seat. */
export const seat = (code: string): string | undefined => { try { const s = JSON.parse(localStorage.getItem(SEAT) ?? 'null') as { code: string; id: string } | null; return s?.code === code ? s.id : undefined; } catch { return undefined; } };
export const sit = (code: string, id: string) => { try { localStorage.setItem(SEAT, JSON.stringify({ code, id })); } catch { /* blocked storage */ } };

/** Kept until the room is left, so that reloading the page doesn't end anything. */
export type Room = 'geografino.duel' | 'geografino.party';
export const keepRoom = (room: Room, k?: object) => { try { if (k) sessionStorage.setItem(room, JSON.stringify(k)); else sessionStorage.removeItem(room); } catch { /* blocked storage */ } };
export const roomOf = <T>(room: Room): T | undefined => { try { return (JSON.parse(sessionStorage.getItem(room) ?? 'null') as T | null) ?? undefined; } catch { return undefined; } };
