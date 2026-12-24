// The two big games with friends, both on the map: name them all, where every country is a point, and find them.
import './big.css';
import { colourOf, type Arena, type Ring } from '../arena';
import { el } from '../dom';
import type { Rules } from '../duel';
import { TRIES } from '../game';
import type { Hit } from '../map';
import { Matcher } from '../match';
import { normalize } from '../normalize';
import { shuffle } from '../random';
import { plural, readCountry, tap, type SideHost } from '../side';
import { CONTINENTS, byId, countries, type Country } from '../world';

const inRegion = (region: string) => countries.filter((c) => region === 'World' || c.continent === region);
const nameOf = (id: string) => byId.get(id)?.name ?? id;
const regionName = (id: string) => (id === 'World' ? 'The whole world' : id);
const options = ({ region }: Pick<SideHost, 'region'>) => [{ id: region, name: 'Open a room', text: regionName(region) }];

/** The task line and the button. A new button only when it says something else, or a click on it could fall between two. */
function footer(ring: Ring, task: string) {
  const box = el('div');
  let said = '';
  return { box, draw() {
    const nodes = ring.foot(task), now = nodes.map((n) => n.className + n.textContent).join('|');
    if (now !== said) box.replaceChildren(...nodes);
    said = now;
  } };
}
/** Only this region counts. Its view has to wait for the panel, which covers a part of the map. */
function aim({ host, option }: Ring) {
  const k = CONTINENTS.find((q) => q === option);
  host.refresh();
  if (k) host.map.flyToRegion(k); else host.map.reset();
}
const placeName = (hit: Hit) => hit.name.replace(/\bIs\.$/, 'Islands');

// ---- Name them all -------------------------------------------------------------------

export interface All { ids: string[] }

export const typeRules: Rules<All> = {
  deal: (option) => [{ ids: inRegion(option).map((c) => c.id) }],
  print: (q) => q.ids.join('-'),
  prizes: (q) => q.ids,
  time: () => 0,
  shown: 20000,
  tries: Infinity,
  judge: (q, id) => (q.ids.includes(id) ? id : undefined),
};

/**
 * What is typed, read as in the game alone: a name only waits for a longer one that is still open. A name that is gone
 * waits for any longer one ("Niger" on the way to "Nigeria"), and else is told at once, to go on with the next. The end of a longer spelling ("egypt" + "e") may stay in the
 * box, because it may as well be the start of the next country; `rest` drops it once that leads nowhere.
 */
export class Names extends Matcher {
  private last = '';
  constructor(private open: (id: string) => boolean) { super(countries); }
  took(text: string) { this.last = normalize(text); }
  override match(text: string) {
    const name = this.rest(text), m = super.match(name, this.open);
    return m.type === 'hit' && !this.open(m.id) ? super.match(name, () => true) : m;
  }
  override progress(): 'no' { return 'no'; }
  rest(text: string): string {
    const key = normalize(text);
    if (!this.last || super.match(key, this.open).type === 'hit') return text;
    // The longest end first, so that nothing of it is left.
    for (let n = key.length; n > 0; n--) if (super.progress(this.last + key.slice(0, n)) === 'full' && (n === key.length || super.progress(key.slice(n)) !== 'no')) return key.slice(n);
    return text;
  }
}

export const typeDuel: Arena<All> = {
  rules: typeRules,
  onMap: true,
  options,
  optionName: regionName,
  invite: 'Everybody names countries on the same map. Whoever names one first gets it, and there is no time limit.',
  brief: ([q]) => `${q.ids.length} countries, a point each. Take your time: it ends when all are named, or when everybody gives up.`,
  play(ring) {
    const { host, q } = ring, { map } = host, { us } = ring, all = new Set(q.ids), pool = q.ids.map((id) => byId.get(id)!);
    /** Whose colour is on the map, so that only what changed is painted. */
    const painted = new Map<string, number>();
    const open = (id: string) => all.has(id) && !painted.has(id);
    const names = new Names(open);
    const count = (colour: string) => { const b = el('b'), name = el('span'), box = el('div', {}, b, name); box.style.setProperty('--c', colour); return { b, name, box }; };
    const [mine, theirs, rest] = [colourOf(us), 'transparent', 'transparent'].map(count);
    const title = el('h2', { textContent: 'Name them all' }), lands = el('p', { className: 'lands' }), lately = el('p', { className: 'lately' });
    const foot = footer(ring, 'Whoever names it first gets it.');
    host.plate.replaceChildren(el('p', { className: 'step', textContent: regionName(ring.option) }), title,
      el('div', { className: 'sides' }, mine.box, theirs.box, rest.box), lands, lately, foot.box);
    map.setGame((c) => all.has(c.id));
    let first = true, ended = false;
    return {
      ask: 'Name a country', auto: true, names,
      draw() {
        const won = Object.entries(ring.won), got = won.filter(([, w]) => w.by === us).length;
        for (const [id, { by }] of won) {
          const before = painted.get(id);
          if (before === by) continue;
          painted.set(id, by);
          map.paint(id, colourOf(by), { animate: !first });
          if (before === us) host.toast(`${ring.name(by)} was faster: ${nameOf(id)}`, 2400);
        }
        const left = pool.filter((c) => !ring.won[c.id]);
        mine.b.textContent = String(got); mine.name.textContent = 'You';
        theirs.b.textContent = String(won.length - got); theirs.box.style.setProperty('--c', ring.players === 2 ? colourOf(1 - us) : 'var(--soft)'); theirs.name.textContent = ring.players === 2 ? ring.other : 'all the others';
        rest.b.textContent = String(left.length); rest.name.textContent = ring.shown ? 'missed' : 'left';
        const some = CONTINENTS.map((k) => [k, left.filter((c) => c.continent === k).length] as const).filter(([, n]) => n);
        lands.textContent = ring.option === 'World' && some.length ? `${ring.shown ? 'Missed' : 'Left'}: ${some.map(([k, n]) => `${k} ${n}`).join(', ')}` : '';
        const last = won.filter(([, w]) => w.by !== us).slice(-3).reverse(), one = new Set(last.map(([, w]) => w.by)).size === 1;
        lately.textContent = ring.shown ? (left.length ? 'The missed ones are on the map.' : '') : !last.length ? '' : one ? `${ring.name(last[0][1].by)} named ${last.map(([id]) => nameOf(id)).join(', ')}` : `Just named: ${last.map(([id, w]) => `${nameOf(id)} (${ring.name(w.by)})`).join(', ')}`;
        foot.draw();
        if (ring.shown && !ended) {
          ended = true;
          title.textContent = left.length ? `${plural(left.length, 'country', 'countries')} left over` : 'Every country named!';
          for (const c of left) map.mark(c.id, 'missed');
        } else if (!first) return;
        first = false;
        aim(ring);
      },
      enter(typed) {
        const text = names.rest(typed);
        if (!text) return host.clearInput(); // Enter after the end of a longer spelling
        const c = readCountry(text, host);
        if (!c) return;
        const by = painted.get(c.id);
        if (!all.has(c.id) || by !== undefined) {
          host.clearInput();
          names.took(text);
          host.flash(false);
          return host.toast(!all.has(c.id) ? `${c.name} is not in this round` : by === us ? `You already have ${c.name}` : `${ring.name(by!)} already has ${c.name}`, 2200);
        }
        if (ring.answer(c.id, c.name, true) === 'no') return;
        host.clearInput();
        names.took(text);
        if (host.matcher.match(text, () => false).type === 'none') host.toast(`${c.name}, close enough`);
        // Yours at once, so that naming feels quick. In a close call the referee may still give it to somebody else.
        if (!ring.won[c.id]) { painted.set(c.id, us); map.paint(c.id, colourOf(us), { animate: true }); }
        map.showFound(c);
      },
      click(hit) {
        const c = hit?.country, w = c && ring.won[c.id];
        if (!c) return;
        if (w) host.toast(`${c.name}, named by ${w.by === us ? 'you' : ring.name(w.by)}`); else if (ring.shown && all.has(c.id)) host.toast(`${c.name}, missed by everybody`);
      },
    };
  },
  recap(q, { won, us, name, players }) {
    const of = (who: number) => Object.entries(won).filter(([, w]) => w.by === who).map(([id]) => id);
    const list = (title: string, ids: string[], colour: string) => {
      const box = el('details', { open: ids.length > 0 && ids.length <= 50 }, el('summary', {}, el('i'), `${title}: ${ids.length}`), el('p', { textContent: ids.map(nameOf).join(', ') || 'None' }));
      box.style.setProperty('--c', colour);
      return box;
    };
    return el('div', { className: 'named' }, el('h2', { textContent: `${Object.keys(won).length} of ${q.ids.length} named` }),
      ...[us, ...Array.from({ length: players }, (_, i) => i).filter((i) => i !== us)].map((who) => list(who === us ? 'You' : name(who), of(who), colourOf(who))), list('Missed by everybody', q.ids.filter((id) => !won[id]), 'transparent'));
  },
};

// ---- Find them -------------------------------------------------------------------------

export interface Sought { id: string }
const SOUGHT = 10, WRONG_MS = 900;

export const findRules: Rules<Sought> = {
  deal: (option, random) => shuffle(inRegion(option), random).slice(0, SOUGHT).map(({ id }) => ({ id })),
  print: (q) => q.id,
  prizes: (q) => [q.id],
  time: () => 20000,
  shown: 3500,
  tries: TRIES,
  judge: (q, id) => (id === q.id ? id : undefined),
};

export const findDuel: Arena<Sought> = {
  rules: findRules,
  onMap: true,
  options,
  optionName: regionName,
  invite: 'Everybody looks for the same country on the map. The first to find it gets the point.',
  brief: (list) => `${list.length} countries, 20 seconds each. ${TRIES} wrong ones and you are out of that round.`,
  play(ring) {
    const { host, q } = ring, { map } = host, country = byId.get(q.id)!, all = new Set(inRegion(ring.option).map((c) => c.id));
    const said = el('p', { className: 'got' }), foot = footer(ring, `${tap()} it before ${ring.other} does.`);
    host.plate.replaceChildren(el('p', { className: 'step', textContent: `Country ${ring.at + 1} of ${ring.count}` }),
      el('h2', { className: 'sought' }, el('i', { textContent: 'Where is' }), ` ${country.name}`), said, foot.box);
    map.setGame((c) => all.has(c.id));
    let first = true, ended = false, found = false;
    function wrong(c: Country) {
      const how = ring.answer(c.id, c.name, true);
      if (how === 'again') return host.toast(`That’s ${c.name}, you tried it`);
      if (how !== 'wrong') return;
      host.flash(false);
      host.toast(`That’s ${c.name}`);
      if (ring.shown) return;
      map.mark(c.id, 'wrong');
      setTimeout(() => { if (!ended) map.mark(c.id, undefined); }, WRONG_MS);
    }
    return {
      draw() {
        foot.draw();
        if (ring.shown && !ended) {
          ended = true;
          for (const id of ring.tried) map.mark(id, undefined);
          const by = ring.won[q.id]?.by, colour = colourOf(by ?? 0);
          said.textContent = by === undefined ? 'Nobody found it. Here it is.' : by === ring.us ? 'You found it first.' : `${ring.name(by)} found it first.`;
          said.style.setProperty('--c', by === undefined ? 'transparent' : colour);
          if (by === undefined) map.mark(q.id, 'missed'); else map.paint(q.id, colour, { animate: true });
          map.selected = q.id;
          if (first) host.refresh();
          map.turnIfHidden(country);
        } else if (first) aim(ring);
        first = false;
      },
      click(hit) {
        if (!hit) return;
        const c = hit.country;
        if (ring.shown) { if (c) host.toast(c.name); return; }
        if (!ring.can || found) return;
        if (!c) return host.toast(`${placeName(hit)} is not in the quiz`);
        if (!all.has(c.id)) return host.toast(`${c.name} is not in this round`);
        if (c !== country) return wrong(c);
        if (ring.answer(c.id, c.name, true) !== 'right') return;
        found = true; // on its way to the referee; another click in the meantime is no mistake
        map.selected = c.id;
        map.redraw();
      },
      close() { ended = true; },
    };
  },
  recap(q, { won, name }) {
    const by = won[q.id]?.by, row = el('div', { className: 'where' }, el('i'), el('b', { textContent: nameOf(q.id) }),
      el('span', { textContent: by === undefined ? 'nobody' : name(by) }));
    row.style.setProperty('--c', by === undefined ? 'transparent' : colourOf(by));
    return row;
  },
};
