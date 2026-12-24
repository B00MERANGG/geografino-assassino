// The expedition against a friend: seven mixed questions, both answer unseen, and the rarer answer drives farther.
// It fills the page itself, as the daily trip does: one road, two cars.
import { type Arena, type Ring, type Stage } from '../arena';
import { answerList, dot, nameOf } from '../answers';
import { el } from '../dom';
import type { Rules, Who } from '../duel';
import { about, factOn, loadNotes } from '../notes';
import { dealAsks, prepareAsks, promptOf, type Ask } from '../party';
import { FAR, RANKS, STOPS, STOP_MS, forgive, isName, rank, read, reward } from '../questions';
import { scraps } from '../rare';
import { makeRoad } from '../road';
import { svg } from '../shapes';
import type { SideHost } from '../side';
import { play, soundSwitch } from '../sound';
import './trek.css';

/** So long before the end "Did you mean" counts as a yes, so that it still reaches the referee in time. */
const LAST = 700;
/** 0 for something that is no answer, or while the list is still on its way. */
const worth = (q: Ask, answer: string) => { const p = promptOf(q); return p ? reward(p, answer) : 0; };

export const rules: Rules<Ask> = {
  deal: (_, random) => dealAsks(random),
  print: (q) => q.text,
  prizes: () => ['farther'],
  time: () => STOP_MS,
  shown: 9000,
  tries: Infinity, // one that isn't on the list can be tried again while there is time
  judge: () => undefined,
  measure: (q, answer) => -worth(q, answer) || NaN,
  worth,
};

const km = (n: number) => `${Math.round(n).toLocaleString('en')} km`;

interface Board { root: HTMLElement; begin(ring: Ring<Ask>): Stage }
/** Stays on the page from question to question, so that the cars drive on and a phone keeps its keyboard. */
let board: Board | undefined;

function build(host: SideHost, friend: string): Board {
  const count = el('b'), sign = el('div', { className: 'ahead', ariaHidden: 'true' });
  const { world, me, them, camp, gap } = makeRoad(() => {
    count.textContent = `${Math.round(me.km).toLocaleString('en')} : ${Math.round(them.km).toLocaleString('en')}`;
    const far = gap(), edge = (root?.clientWidth ?? 0) / 2 + 40;
    sign.hidden = Math.abs(far) < edge;
    sign.classList.toggle('behind', far < 0);
    sign.textContent = `${friend}, ${km(Math.abs(them.km - me.km))} ${far < 0 ? 'behind' : 'ahead'}`;
  }, friend);
  const pips = el('ol', { className: 'pips' }), card = el('section', { className: 'question' });
  card.setAttribute('aria-live', 'polite');
  const box = el('input', { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', dir: 'auto' });
  box.setAttribute('aria-label', 'Your answer');
  box.setAttribute('autocorrect', 'off');
  box.setAttribute('autocapitalize', 'off');
  const run = svg('circle', { cx: 32, cy: 32, r: 27, pathLength: 100, class: 'run' }), seconds = el('b');
  const dial = el('div', { className: 'dial' }, svg('svg', { viewBox: '0 0 64 64' }, svg('circle', { cx: 32, cy: 32, r: 27 }), run), seconds);
  dial.setAttribute('role', 'timer');
  const say = el('p', { className: 'say' });
  say.setAttribute('role', 'status');
  const form = el('form', { className: 'reply', onsubmit(e: Event) { e.preventDefault(); submit(); } }, say, dial, box, el('button', { type: 'submit', textContent: 'Go' }));
  const root: HTMLElement | undefined = el('div', { className: 'trek two' }, world, sign,
    el('header', {}, el('div', { className: 'gone' }, count, el('span', { textContent: `km, you : ${friend}` })), pips,
      el('div', { className: 'side-buttons' }, soundSwitch(el('button', { type: 'button', className: 'menu' })), el('button', { type: 'button', className: 'menu', textContent: 'Menu', onclick: () => host.menu() }))), card, form);
  host.plate.replaceChildren(root);
  host.plate.scrollTop = 0;

  let ring: Ring<Ask>;
  /** A misspelled answer waits here until the player says yes. */
  let offer: { text: string; id: string } | undefined;
  box.oninput = () => { if (offer) { offer = undefined; say.textContent = ''; } };
  const touch = () => matchMedia('(pointer: coarse)').matches;

  function wrong(text: string) {
    play('bad');
    say.textContent = text;
    form.classList.remove('shake');
    void form.offsetWidth; // restart the animation
    form.classList.add('shake');
    box.select();
  }
  function give(id: string) {
    offer = undefined;
    say.textContent = box.value = '';
    ring.answer(id);
  }
  function submit() {
    if (ring.shown) return ring.on();
    const text = box.value.trim();
    if (!ring.can || !text) return;
    const p = promptOf(ring.q);
    if (!p) { say.textContent = 'One moment, the answers are still on their way'; return; }
    const hit = read(p.answers, text);
    if (hit) return give(hit.id);
    if (offer?.text === text) return give(offer.id);
    const near = forgive(p.answers, text);
    if (near) {
      offer = { text, id: near.id };
      say.replaceChildren(el('button', { type: 'button', className: 'offer', textContent: `Did you mean ${near.name}?`, onclick: () => { if (offer && ring.can) give(offer.id); } }), el('span', { textContent: `${touch() ? 'Go' : 'Enter'} for yes, or keep typing` }));
      box.focus({ preventScroll: true });
      return;
    }
    const known = host.matcher.match(text, () => false).type === 'hit' || isName(text);
    wrong(known ? `“${text}” doesn’t fit. Try another` : `“${text}” isn’t on the list. Check the spelling or try another`);
  }

  return {
    root,
    begin(next) {
      ring = next;
      const { q, us } = ring, other = (1 - us) as Who;
      let told = false, before = ring.clock;
      offer = undefined;
      say.textContent = box.value = '';
      const step = `Question ${ring.at + 1} of ${ring.count}`;
      pips.replaceChildren(...Array.from({ length: ring.count }, (_, i) => el('li', { className: i < ring.at ? 'done' : i === ring.at ? 'now' : '' })));
      const clock = () => {
        const ms = ring.clock, all = ring.shown ? rules.shown! : STOP_MS; // the time to answer, then the time to read
        run.style.strokeDashoffset = String(100 - (100 * Math.min(ms, all)) / all);
        seconds.textContent = String(Math.ceil(ms / 1000));
        dial.classList.toggle('low', !ring.shown && ms <= 6000);
      };
      function tell() {
        const p = promptOf(q), { given, score } = ring;
        const got = (who: Who) => (given[who] === null ? 0 : worth(q, given[who]));
        const mine = got(us), theirs = got(other);
        const row = (who: Who, name: string) => {
          const a = given[who] === null ? undefined : p?.answers.find((x) => x.id === given[who]), n = got(who);
          return el('li', { className: who === us ? 'us' : '' }, dot(n), el('span', {}, el('small', { textContent: name }), el('b', { textContent: a?.name ?? 'No answer' }), ...(a && p && about(p, a) ? [el('small', { textContent: about(p, a) })] : [])),
            el('em', {}, `+${km(n)}`, el('small', { textContent: a ? rank(n).name : '' })));
        };
        const own = p?.answers.find((a) => a.id === given[us]), fact = own && factOn(p!, own);
        root!.dataset.stage = 'told';
        box.placeholder = touch() ? 'Go for the next one' : 'Enter for the next one';
        card.replaceChildren(el('p', { className: 'step', textContent: q.text }),
          el('h2', { textContent: !mine && !theirs ? 'Nobody got anywhere' : mine === theirs ? 'You both got just as far' : mine > theirs ? 'You got farther' : `${ring.other} got farther` }),
          el('ul', { className: 'log' }, row(us, 'You'), row(other, ring.other)),
          ...(fact ? [el('p', { className: 'trivia', textContent: fact })] : []), ...ring.foot(''));
        if (told || !p) return;
        told = true;
        const level = Math.min(5, RANKS.length - 1 - RANKS.indexOf(rank(mine)));
        play(!mine ? 'late' : mine === FAR ? 6 : level);
        if (mine) scraps(root!, card.querySelector('.us i')!, rank(mine).colour, mine === FAR ? 90 : [0, 0, 8, 18, 36, 64][level]);
        me.to(score[us], () => { if (own) camp(score[us], p, own.id, true); });
        them.to(score[other]);
      }
      function draw(turn: boolean) {
        if (turn && !ring.shown) { me.place(ring.score[us]); them.place(ring.score[other]); }
        clock();
        if (ring.shown) return tell();
        root!.dataset.stage = 'ask';
        const p = promptOf(q), mine = ring.given[us];
        box.placeholder = ring.can ? 'Type one answer' : 'Wait for the next one';
        card.replaceChildren(el('p', { className: 'step', textContent: step }), el('h2', { textContent: q.text }),
          ...(mine !== null && p ? [el('p', { className: 'about', textContent: `You said ${nameOf(p, mine)}.` })] : []),
          ...ring.foot('The rarer your answer, the farther you get.'));
        if (turn && !touch()) box.focus({ preventScroll: true });
      }
      return {
        draw,
        tick() {
          const slow = before - ring.clock; // a page in the background ticks slowly
          before = ring.clock;
          clock();
          if (offer && ring.can && ring.clock <= Math.max(LAST, 2 * slow)) give(offer.id);
        },
        close() { offer = undefined; },
      };
    },
  };
}

export const trekDuel: Arena<Ask> = {
  rules,
  own: true,
  unit: 'km',
  options: () => [{ id: 'mix', name: 'Open a room', text: `${STOPS} mixed questions` }],
  optionName: () => `${STOPS} mixed questions`,
  invite: 'You both get the same question. The rarer your answer, the farther your car gets. These are never the questions of the daily trip.',
  brief: (list) => `${list.length} questions about anything on the map, 25 seconds each. The rarer your answer, the farther you drive. The car that gets farthest wins.`,
  async prepare(list) {
    void loadNotes().catch(() => {}); // without them the game only says less
    for (let wait = 1000; ; wait = Math.min(8000, wait * 2)) {
      try { return await prepareAsks(list); } catch (e) { console.warn(e); await new Promise((r) => setTimeout(r, wait)); }
    }
  },
  play(ring) {
    if (!board || !ring.host.plate.contains(board.root)) board = build(ring.host, ring.other);
    return board.begin(ring);
  },
  recap(q, { given, us, name }) {
    const p = promptOf(q), them = (1 - us) as Who;
    const line = (who: Who, label: string) => {
      const n = given[who] === null ? 0 : worth(q, given[who]);
      return el('em', {}, dot(n), `${label}: ${given[who] === null || !p ? 'no answer' : `${nameOf(p, given[who])}, ${km(n)}`}`);
    };
    const all = el('details', { name: 'asks' }, el('summary', { textContent: `All ${p?.answers.length ?? ''} answers` }));
    // Some lists are long, so they are only made when asked for.
    all.addEventListener('toggle', () => { if (all.open && p && all.childElementCount === 1) all.append(...answerList(p, given[us] ?? undefined)); });
    return el('div', { className: 'recipe trip-stop' }, el('div', {}, q.text, line(us, 'You'), line(them, name(them)), all));
  },
};
