// Flag blender against a friend: three points in every flag, for its pattern, its colours and its emblem.
import type { Arena } from '../arena';
import { LABEL, LEVELS, PARTS, blends, mix, nameOf, sewn, type Level, type Mash, type Part } from '../blend';
import { el } from '../dom';
import type { Rules } from '../duel';
import { TRIES } from '../game';
import { allFlags, flagUrl, plural, readCountry, readFlag } from '../side';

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
  invite: 'You both see the same flag. The first to name a part gets the point.',
  brief: (list) => `${list.length} flags, three points in each. ${TRIES} wrong guesses and you are out of that flag.`,
  cover: () => sewn(mix(blends()[0])),
  prize: (_, p, id) => `the ${p}: ${nameOf(id)}`,
  play(ring) {
    const { host, q } = ring, picture = sewn(mix(q)), hard = ring.option === 'hard';
    function part(p: Part): HTMLElement {
      const w = ring.won[p], title = el('i', { textContent: LABEL[p] });
      if (!w && !ring.shown) return el('li', { className: 'open' }, title, el('b'), el('span', { textContent: '?' }));
      const id = w?.id ?? q[p][0];
      return el('li', { className: w ? '' : 'wrong' }, title, el('img', { src: flagUrl({ id }), alt: '' }), el('span', { textContent: nameOf(id) }),
        el('small', { className: w?.by === ring.us ? 'us' : '', textContent: !w ? 'Nobody' : w.by === ring.us ? 'You' : ring.other }));
    }
    return {
      ask: hard ? 'Name a country or territory' : 'Name a country, quickly', auto: true, names: hard ? allFlags : undefined,
      draw(turn) {
        const got = PARTS.filter((p) => ring.won[p]?.by === ring.us).length;
        ring.table.open([el('p', { className: 'step', textContent: `Flag ${ring.at + 1} of ${ring.count}` }), picture], [
          el('h2', { textContent: ring.shown ? (got ? `${plural(got, 'point')} for you` : 'Nothing for you this time') : 'Which three flags are in it?' }),
          el('ul', { className: 'parts' }, ...PARTS.map(part)),
          ...ring.foot(`Name a part before ${ring.other} does.`)], turn);
      },
      enter(text) {
        const c = hard ? readFlag(text, host) : readCountry(text, host);
        if (!c) return;
        host.clearInput();
        ring.answer(c.id, c.name);
      },
    };
  },
  recap: (q, { won, us, name }) => el('div', { className: 'recipe' }, mix(q), el('span', {}, ...PARTS.map((p) => {
    const w = won[p];
    return el('em', { className: w ? '' : 'wrong', textContent: `${LABEL[p]}: ${nameOf(w?.id ?? q[p][0])}, ${!w ? 'nobody' : w.by === us ? 'you' : name(w.by)}` });
  }))),
};
