// The traveller's desk: a table seen from above with an open notebook. The quizzes happen on its two pages.
import { el } from './dom';

const LINE = 'fill="none" stroke="#24180f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
const FILL = 'stroke="#24180f" stroke-width="3" stroke-linejoin="round"';
/** What lies around the notebook. All drawn in the ink and flat colours of the expedition. */
const THINGS: Record<string, string> = {
  compass: `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="94" fill="#c89b4a" ${FILL}/><circle cx="100" cy="100" r="76" fill="#f7ecd2" ${FILL}/>
    <path d="${Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12, r = i % 6 ? 68 : 60; return `M${100 + 74 * Math.sin(a)} ${100 - 74 * Math.cos(a)}L${100 + r * Math.sin(a)} ${100 - r * Math.cos(a)}`; }).join('')}" ${LINE}/>
    <g class="needle"><path d="M100 40L112 100H88Z" fill="#b9493a" ${FILL}/><path d="M100 160L112 100H88Z" fill="#e8d6ae" ${FILL}/></g><circle cx="100" cy="100" r="7" fill="#24180f"/></svg>`,
  cup: `<svg viewBox="0 0 230 200"><path d="M168 74q50-6 50 27t-50 27" fill="none" stroke="#24180f" stroke-width="21"/><path d="M168 74q50-6 50 27t-50 27" fill="none" stroke="#2f6f73" stroke-width="15"/>
    <circle cx="98" cy="100" r="92" fill="#2f6f73" ${FILL}/><circle cx="98" cy="100" r="76" fill="#f7ecd2" ${FILL}/><circle cx="98" cy="100" r="67" fill="#6b3f24" ${FILL}/><path d="M58 78q18-26 48-24M52 98q0-6 2-10" fill="none" stroke="#a9774b" stroke-width="5" stroke-linecap="round"/></svg>`,
  glass: `<svg viewBox="0 0 200 330"><path d="M88 190h24v124q-12 14-24 0z" fill="#5b2b22" ${FILL}/><path d="M86 178h28v22H86z" fill="#c89b4a" ${FILL}/><circle cx="100" cy="96" r="88" fill="#c89b4a" ${FILL}/><circle cx="100" cy="96" r="72" fill="#d9e6de" fill-opacity=".72" ${FILL}/><path d="M56 82q8-34 42-40" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/></svg>`,
  pencil: `<svg viewBox="0 0 36 330"><path d="M5 60h26v222H5z" fill="#d8a531" ${FILL}/><path d="M14 62v218M22 62v218" stroke="#24180f" stroke-width="1.5"/><path d="M5 60L18 6l13 54q-6 8-13 0-7 8-13 0z" fill="#f0d9a8" ${FILL}/><path d="M13.500 24L18 6l4.500 18z" fill="#24180f"/><path d="M5 282h26v14H5z" fill="#b9b7ac" ${FILL}/><path d="M5 296h26v18q-13 14-26 0z" fill="#c9685a" ${FILL}/></svg>`,
  passport: `<svg viewBox="0 0 210 290"><rect x="4" y="4" width="202" height="282" rx="10" fill="#7d2e28" ${FILL}/><rect x="17" y="17" width="176" height="256" rx="4" fill="none" stroke="#d9b36a" stroke-width="2"/><g fill="none" stroke="#d9b36a" stroke-width="3.500"><circle cx="105" cy="142" r="52"/><ellipse cx="105" cy="142" rx="22" ry="52"/><path d="M53 142h104M61 114h88M61 170h88"/></g><path d="M58 56h94M74 228h62M84 242h42" stroke="#d9b36a" stroke-width="5" stroke-linecap="round"/></svg>`,
};

export interface Desk {
  /** Turn to a new spread. `turn` when it is another question, so that the paper moves. */
  open(left: Node[], right: Node[], turn: boolean): void;
}
/** `sheet` is one wide page instead of two; only the left one is used then. */
export function desk(plate: HTMLElement, sheet = false): Desk {
  const things = Object.entries(THINGS).map(([name, drawing]) => el('div', { className: `thing ${name}`, innerHTML: drawing }));
  const left = el('section', { className: 'leaf left' }), right = el('section', { className: 'leaf right' });
  const book = el('div', { className: sheet ? 'notebook sheet' : 'notebook' }, left, ...(sheet ? [] : [right]));
  const top = el('div', { className: 'desktop' }, ...things, book);
  things.forEach((t) => t.setAttribute('aria-hidden', 'true'));
  plate.replaceChildren(top);
  return {
    open(a, b, turn) {
      left.replaceChildren(...a);
      right.replaceChildren(...b);
      book.classList.remove('turn'); // the same page: only what is new on it moves
      if (!turn) return;
      plate.scrollTop = 0;
      void book.offsetWidth; // so that the movement starts again
      book.classList.add('turn');
    },
  };
}

/** A train ticket with the destination left open. */
export function ticket(from: string, to: string, no: string): HTMLElement {
  const row = (k: string, v: string, cls = '') => el('p', { className: cls }, el('small', { textContent: k }), el('b', { textContent: v }));
  return el('div', { className: 'ticket' }, el('div', { className: 'main' }, row('Country', from), row('To its capital', to || '. . . . . . .', to ? 'known' : '')),
    el('div', { className: 'stub' }, el('small', { textContent: 'One way' }), el('b', { textContent: no })));
}

/** The beam of an old scale; `tip` is the side that goes down. */
export const beam = (tip: 'left' | 'right' | '') => el('div', { className: `beam ${tip}`, ariaHidden: 'true', innerHTML: `<svg viewBox="0 0 600 150"><path d="M286 40h28v92h50v14H236v-14h50z" fill="#c89b4a" ${FILL}/>
  <g class="arm"><path d="M60 44Q300 14 540 44L540 54Q300 34 60 54Z" fill="#c89b4a" ${FILL}/><path d="M70 50L26 140M70 50L114 140M530 50L486 140M530 50L574 140" ${LINE}/><circle cx="70" cy="49" r="8" fill="#f7ecd2" ${FILL}/><circle cx="530" cy="49" r="8" fill="#f7ecd2" ${FILL}/></g>
  <circle cx="300" cy="34" r="15" fill="#b9493a" ${FILL}/></svg>` });

/** Something pinned to the page. */
export const pinned = (what: Node, className = '') => el('div', { className: `pinned ${className}` }, what, el('i'), el('i'));

/** A border stamp: `n` picks its shape and ink, so that they don't all look alike. */
export function stamp(n: number, name: string, line: string, good = true, top = good ? 'Seen' : 'Missed'): HTMLElement {
  const s = el('div', { className: `seal ${good ? `s${n % 4}` : 'missed'}` }, el('small', { textContent: top }), el('b', { textContent: name }), el('span', { textContent: line }));
  s.style.setProperty('--tilt', `${[-7, 5, -4, 8, -9, 3, 6][n % 7]}deg`);
  s.style.setProperty('--size', String(Math.min(1, 13 / Math.max(...name.split(' ').map((w) => w.length), name.length * 0.62))));
  return s;
}
