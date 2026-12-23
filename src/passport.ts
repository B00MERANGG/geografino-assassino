// The player's passport: who they are, how far they have come, and a visa for every game.
import { BLENDED, blendRecord } from './blend';
import { el } from './dom';
import { clock, type Region } from './game';
import { HAUNTED } from './ghosts';
import { GAMES, type GameId } from './menu';
import { today } from './rounds';
import { store, type Log } from './storage';
import { CONTINENTS, countries } from './world';

const REGIONS: Region[] = ['World', ...CONTINENTS];
const many = (n: number, one: string) => `${n.toLocaleString('en')} ${one}${n === 1 ? '' : 's'}`;
/** Hours and minutes for long times, a clock for short ones. */
export const long = (ms: number) => (ms < 3600000 ? clock(ms) : `${Math.floor(ms / 3600000)} h ${Math.floor(ms / 60000) % 60} min`);

export interface Visa { best?: string; time?: string; perfect: boolean; last?: Log; rounds: number }
/** The scores of one game, over all its regions or levels. The whole world counts before a part of it. */
export function visa(id: GameId): Visa {
  const logs = store.logs();
  const mine = Object.entries(logs).filter(([k]) => k === id || k.startsWith(`${id}|`) || k.startsWith(`${id}-`) || (id === 'soundings' && k === 'practice')).map(([, l]) => l);
  const last = mine.reduce<Log | undefined>((a, l) => (!a || l.day >= a.day ? l : a), undefined);
  const out: Visa = { perfect: false, last, rounds: mine.reduce((n, l) => n + l.rounds, 0) };
  const inside = (r: Region) => (r === 'World' ? '' : `, ${r}`);
  if (id === 'type' || id === 'find') {
    const r = REGIONS.find((q) => store.best(id, q)), b = r && store.best(id, r);
    if (!b) return out;
    const wrong = b.wrong === undefined ? '' : b.wrong ? `, ${many(b.wrong, 'mistake')}` : ', no mistakes';
    return { ...out, best: `${b.found} of ${b.total}${inside(r)}${wrong}`, time: clock(b.ms), perfect: b.found === b.total && b.wrong === 0 };
  }
  const keys = id === 'blend' ? [blendRecord('hard'), blendRecord('normal')] : [id, ...REGIONS.map((r) => `${id}|${r}`)];
  const key = keys.find((k) => store.record(k) !== undefined);
  if (!key) return out;
  const n = store.record(key)!, l = logs[key], time = l?.best === n && l.bestMs ? clock(l.bestMs) : undefined;
  const region = inside((key.split('|')[1] ?? 'World') as Region);
  switch (id) {
    case 'soundings': return { ...out, best: `${n.toLocaleString('en')} km`, time };
    case 'heat': return { ...out, best: n === 1 ? '1 guess' : `${n} guesses`, time, perfect: n === 1 };
    case 'route': return { ...out, best: n ? `${n} more than needed` : 'The shortest way', time, perfect: !n };
    case 'size': return { ...out, best: `${n} in a row`, time };
    case 'clock': return { ...out, best: many(n, 'point'), time };
    case 'ghosts': return { ...out, best: `${n} of ${HAUNTED}`, time, perfect: n === HAUNTED };
    case 'blend': return { ...out, best: `${n} of ${BLENDED}, ${key === blendRecord('hard') ? 'hard' : 'normal'}`, time, perfect: n === BLENDED };
    default: return { ...out, best: `${n} of 10${region}`, time, perfect: n === 10 };
  }
}

/** Days in a row up to today; yesterday still counts while today isn't over. */
export function streak(days: string[], day = today()): number {
  const before = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const all = new Set(days);
  let d = all.has(day) ? day : before(day), n = 0;
  while (all.has(d)) { n++; d = before(d); }
  return n;
}

const written = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const plain = (s: string) => s.normalize('NFD').replace(/[^a-z0-9 ]/gi, '').trim().toUpperCase().replace(/ +/g, '<');

/** Fill the passport. `go` opens a game in the menu. */
export function fillPassport(box: HTMLDialogElement, go: (id: GameId) => void) {
  const played = store.played(), days = store.days(), logs = Object.values(store.logs()), day = today(), trip = store.trip();
  const done = GAMES.filter((g) => played.has(g.id)).length;
  const named = store.best('type', 'World')?.found ?? 0;
  const run = streak(days);
  const now = trip?.day !== day ? 'Not travelled yet' : `${trip.results.reduce((n, r) => n + r.km, 0).toLocaleString('en')} km${trip.results.length < 7 ? ', on the way' : ''}`;

  const strip = el('p', { className: 'strip' });
  strip.setAttribute('aria-hidden', 'true');
  const print = () => {
    const pad = (s: string) => s.slice(0, 30).padEnd(30, '<');
    strip.replaceChildren(pad(`P<GEO${plain(store.name()) || 'TRAVELLER'}`), el('br'), pad(`${String(done).padStart(2, '0')}<GAMES<${String(named).padStart(3, '0')}<COUNTRIES<`));
  };
  const name = el('input', { type: 'text', value: store.name(), placeholder: 'Write your name', maxLength: 24, autocomplete: 'off', spellcheck: false });
  name.setAttribute('aria-label', 'Your name');
  name.oninput = () => { store.saveName(name.value.trim()); print(); };
  name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
  print();

  const facts = el('dl');
  for (const [k, v] of [
    ['Today’s expedition', now],
    ['Games played', `${done} of ${GAMES.length}`],
    ['Countries named', `${named} of ${countries.length} (${Math.floor((100 * named) / countries.length)}%)`],
    ['Rounds finished', logs.reduce((n, l) => n + l.rounds, 0).toLocaleString('en')],
    ['Time on the road', long(logs.reduce((n, l) => n + l.ms, 0))],
    ['Days in a row', String(run)],
    ['Issued', written(days[0] ?? day)],
  ]) facts.append(el('dt', { textContent: k }), el('dd', { textContent: v }));

  const close = el('button', { type: 'button', className: 'close', title: 'Close', innerHTML: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', onclick: () => box.close() });
  close.setAttribute('aria-label', 'Close the passport');
  const visas = GAMES.map((g, i) => {
    const v = visa(g.id), been = played.has(g.id);
    const last = v.last && v.last.last !== undefined ? `Last time ${clock(v.last.lastMs)}` : '';
    const b = el('button', { type: 'button', className: `visa v${i % 3}${been ? '' : ' blank'}${v.perfect ? ' perfect' : ''}`, onclick: () => { box.close(); go(g.id); } },
      el('b', { textContent: g.name }),
      el('span', { textContent: !been ? 'Not visited yet' : g.id === 'explore' ? 'Just looking around' : v.best ?? 'No score yet' }),
      ...(been && (v.time || last) ? [el('small', { textContent: [v.time ? `Best in ${v.time}` : '', last].filter(Boolean).join('. ') })] : []),
      ...(v.perfect ? [el('em', { textContent: 'Perfect' })] : []));
    return b;
  });
  box.replaceChildren(el('div', { className: 'papers' },
    el('section', { className: 'holder' }, el('h2', { textContent: 'Passport' }), el('label', {}, el('span', { textContent: 'Name' }), name), facts, strip),
    el('section', { className: 'visas' }, el('h3', { textContent: 'Visas' }), ...visas)), close);
}
