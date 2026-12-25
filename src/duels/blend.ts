// Flag blender with friends: three points in every flag, for its pattern, its colours and its emblem.
import type { Arena } from '../arena';
import { LEVELS, PARTS, blends, labelOf, mix, nameOf, sewn, type Level, type Mash, type Part } from '../blend';
import { el } from '../dom';
import type { Rules } from '../duel';
import { TRIES } from '../game';
import { allFlags, flagUrl, plural, readFlag } from '../side';

export const rules: Rules<Mash> = {
  deal: (option, random) => blends(option as Level, random),
  print: (q) => PARTS.map((p) => q[p][0]).join('-'),
  prizes: () => [...PARTS],
  time: (_, option) => LEVELS[option as Level].ms,
  tries: TRIES,
  judge: (q, id) => PARTS.find((p) => q[p].includes(id)),
};

export const blendDuel: Arena<Mash> = {
  rules,
  options: () => (Object.keys(LEVELS) as Level[]).map((id) => ({ id, name: LEVELS[id].name, text: LEVELS[id].text })),
  optionName: (id) => LEVELS[id as Level]?.name ?? id,
  invite: 'Everybody sees the same flag. The first to name a part gets the point.',
  brief: (list) => `${list.length} flags, three points in each. ${TRIES} wrong guesses and you are out of that flag.`,
  cover: () => sewn(mix(blends()[0])),
  prize: (q, p, id) => `the ${labelOf(q, p as Part).toLowerCase()}: ${nameOf(id)}`,
  play(ring) {
    const { host, q } = ring, picture = sewn(mix(q));
    function part(p: Part): HTMLElement {
      const w = ring.won[p], title = el('i', { textContent: labelOf(q, p) });
      if (!w && !ring.shown) return el('li', { className: 'open' }, title, el('b'), el('span', { textContent: '?' }));
      const id = w?.id ?? q[p][0];
      return el('li', { className: w ? '' : 'wrong' }, title, el('img', { src: flagUrl({ id }), alt: '' }), el('span', { textContent: nameOf(id) }),
        el('small', { className: w?.by === ring.us ? 'us' : '', textContent: w ? ring.name(w.by) : 'Nobody' }));
    }
    return {
      ask: 'Name a country or territory', auto: true, names: allFlags,
      draw(turn) {
        const got = PARTS.filter((p) => ring.won[p]?.by === ring.us).length;
        ring.table.open([el('p', { className: 'step', textContent: `Flag ${ring.at + 1} of ${ring.count}` }), picture], [
          el('h2', { textContent: ring.shown ? (got ? `${plural(got, 'point')} for you` : 'Nothing for you this time') : 'Which three flags are in it?' }),
          el('ul', { className: 'parts' }, ...PARTS.map(part)),
          ...ring.foot(`Name a part before ${ring.other} does.`)], turn);
      },
      enter(text) {
        const c = readFlag(text, host);
        if (!c) return;
        host.clearInput();
        ring.answer(c.id, c.name);
      },
    };
  },
  recap: (q, { won, name }) => el('div', { className: 'recipe' }, mix(q), el('span', {}, ...PARTS.map((p) => {
    const w = won[p];
    return el('em', { className: w ? '' : 'wrong', textContent: `${labelOf(q, p)}: ${nameOf(w?.id ?? q[p][0])}, ${w ? name(w.by) : 'nobody'}` });
  }))),
};
