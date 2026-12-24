// All the answers to a question of the expedition, to read after it is over.
import { el } from './dom';
import { normalize } from './normalize';
import { about } from './notes';
import { RANKS, forgive, rank, read, reward, type Prompt } from './questions';

export const nameOf = (p: Prompt, id: string) => p.answers.find((a) => a.id === id)?.name ?? id;
/** A square in the colour of the rank. */
export const dot = (km: number) => { const i = el('i'); i.style.background = rank(km).colour; return i; };

/** Every answer, the rarest colour first and by name within a colour, with a box to look one up. */
export function answerList(p: Prompt, id?: string) {
  const groups = RANKS.map((r) => ({ r, all: p.answers.filter((a) => rank(reward(p, a.id)) === r).sort((a, b) => a.name.localeCompare(b.name, 'en')) })).filter((g) => g.all.length);
  const rows = new Map<string, HTMLElement>();
  const parts = groups.map(({ r, all }) => {
    const head = el('h3', {}, dot(r.from), r.name);
    return { head, all, list: el('ul', { className: 'others' }, ...all.map((a) => {
      const li = el('li', { className: a.id === id ? 'mine' : '' }, el('span', {}, a.name, el('small', { textContent: about(p, a) })), el('em', { textContent: String(reward(p, a.id)) }));
      rows.set(a.id, li);
      return li;
    })) };
  });
  const note = el('p', { className: 'found' });
  note.setAttribute('role', 'status');
  const look = el('input', { type: 'search', className: 'look', placeholder: 'Would yours have counted?', autocomplete: 'off', spellcheck: false, dir: 'auto' });
  look.setAttribute('aria-label', 'Search the answers');
  look.setAttribute('autocorrect', 'off');
  look.oninput = () => {
    const text = look.value.trim(), part = normalize(text);
    // Another name for it, or a small slip, finds it too.
    const meant = text ? read(p.answers, text) ?? forgive(p.answers, text) : undefined;
    let n = 0;
    for (const { head, all, list } of parts) {
      let here = 0;
      for (const a of all) {
        const on = !part || a.id === meant?.id || normalize(a.name).includes(part);
        rows.get(a.id)!.hidden = !on;
        if (on) here++;
      }
      head.hidden = list.hidden = !here;
      n += here;
    }
    note.textContent = n ? '' : `No, “${text}” isn’t an answer to this one.`;
  };
  return [look, note, ...parts.flatMap((x) => [x.head, x.list])];
}
