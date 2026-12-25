// The expedition: seven questions, one long drive over a paper map that is only drawn where you have been.
import { answerList, dot, nameOf } from './answers';
import { copyButton } from './daily';
import { stamp } from './desk';
import { el } from './dom';
import { about, factOn, loadNotes } from './notes';
import { rarest, scraps } from './rare';
import { RANKS, STOPS, STOP_MS, FAR, FARTHEST, fill, forgive, isName, landNamed, rank, read, reward, tripPrompts, dailyPrompts, type Prompt, type Reply } from './questions';
import { streak, today } from './rounds';
import { svg } from './shapes';
import type { Side, SideHost } from './side';
import { PLACES, makeRoad } from './road';
import { play, soundSwitch } from './sound';
import { store } from './storage';
import { clock } from './game';
import { finishRound } from './watch';

let ready = '';
/** Today's questions have long lists of answers, which have to be fetched before the trip starts. */
/** Today's questions, or those of the trip that was already begun today. */
function promptsOf(day: string): Prompt[] {
  const trip = store.trip();
  return trip?.day === day ? tripPrompts(day, trip.asked) : dailyPrompts(day);
}
export const tripReady = () => ready === today();
export async function prepareTrip(): Promise<void> {
  const day = today();
  await fill(promptsOf(day));
  ready = day;
}

export function expedition(host: SideHost): Side {
  const { plate } = host;
  const day = today();
  const saved = store.trip();
  const mine = saved?.day === day ? saved : undefined;
  const list = promptsOf(day), asked = list.map((p) => p.text);
  const results: { id?: string; km: number; ms?: number }[] = mine?.results ?? [];
  let carried = mine?.left;
  let answered = false;
  let left = STOP_MS, since = 0; // since = 0: the clock is stopped
  const remaining = () => Math.max(0, left - (since ? performance.now() - since : 0));
  const over = () => results.length >= STOPS && !answered;
  const total = () => results.reduce((n, r) => n + r.km, 0);
  const far = (n: number) => `${Math.round(n).toLocaleString('en')} km`;
  const keepClock = () => { if (!answered && !over()) store.saveTrip({ day, asked, results, left: remaining() }); };

  const { world, me, camp } = makeRoad((km) => { gone.textContent = far(km); });

  // ---- Everything in front of it ----
  const gone = el('b'), pips = el('ol', { className: 'pips' });
  const menu = el('button', { type: 'button', className: 'menu', textContent: 'Menu', onclick: () => host.menu() });
  const card = el('section', { className: 'question' });
  card.setAttribute('aria-live', 'polite');
  /** A misspelled answer waits here until the player says yes. */
  let offer: { text: string; id: string } | undefined;
  const box = el('input', { type: 'text', maxLength: 80, placeholder: 'Type one answer', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', dir: 'auto' });
  box.setAttribute('aria-label', 'Your answer');
  box.setAttribute('autocorrect', 'off');
  box.setAttribute('autocapitalize', 'off');
  box.oninput = () => { if (offer) { offer = undefined; say.textContent = ''; } };
  const ring = svg('circle', { cx: 32, cy: 32, r: 27, pathLength: 100, class: 'run' });
  const seconds = el('b');
  const dial = el('div', { className: 'dial' }, svg('svg', { viewBox: '0 0 64 64' }, svg('circle', { cx: 32, cy: 32, r: 27 }), ring), seconds);
  dial.setAttribute('role', 'timer');
  const say = el('p', { className: 'say' });
  say.setAttribute('role', 'status');
  const form = el('form', { className: 'reply', onsubmit(e: Event) { e.preventDefault(); submit(); } }, say, dial, box, el('button', { type: 'submit', textContent: 'Go' }));
  const root = el('div', { className: 'trek' }, world, el('header', {}, el('div', { className: 'gone' }, gone, el('span', { textContent: 'from home' })), pips, el('div', { className: 'side-buttons' }, soundSwitch(el('button', { type: 'button', className: 'menu' })), menu)), card, form);
  plate.replaceChildren(root);
  plate.scrollTop = 0;

  let show: (() => void) | undefined; // takes the big moment off the screen

  // ---- Play ----
  /** The keyboard of a phone was open for the last answer, so it opens again for the next one. */
  let typing = false;
  const focus = () => { if (!matchMedia('(pointer: coarse)').matches) (answered || over() ? card.querySelector<HTMLElement>('.go') : box)?.focus({ preventScroll: true }); };
  function drawPips() {
    pips.replaceChildren(...Array.from({ length: STOPS }, (_, i) => {
      const r = results[i], li = el('li', { title: r ? `${rank(r.km).name}, ${far(r.km)}` : `Question ${i + 1}` });
      if (r) li.style.background = rank(r.km).colour;
      li.classList.toggle('now', !answered && i === results.length);
      return li;
    }));
  }
  function showClock() {
    const ms = remaining();
    ring.style.strokeDashoffset = String(100 - (100 * ms) / STOP_MS);
    seconds.textContent = String(Math.ceil(ms / 1000));
    dial.classList.toggle('low', ms <= 6000);
  }
  function ask() {
    answered = false;
    if (over()) return finish();
    left = carried ?? STOP_MS;
    carried = undefined;
    since = performance.now();
    box.value = say.textContent = '';
    root.dataset.stage = 'ask';
    card.replaceChildren(el('p', { className: 'step', textContent: `Today’s trip, question ${results.length + 1} of ${STOPS}` }),
      el('h2', { textContent: list[results.length].text }), el('p', { textContent: 'The rarer your answer, the farther you get.' }));
    drawPips();
    showClock();
    host.refresh();
    focus();
    if (typing) box.focus({ preventScroll: true });
  }
  function wrong(text: string) {
    play('bad');
    say.textContent = text;
    form.classList.remove('shake');
    void form.offsetWidth; // restart the animation
    form.classList.add('shake');
    box.select();
  }
  function didYouMean(text: string, a: Reply) {
    offer = { text, id: a.id };
    const yes = el('button', { type: 'button', className: 'offer', textContent: `Did you mean ${a.name}?`, onclick: () => { if (offer && !answered && !over()) settle(offer.id); } });
    say.replaceChildren(yes, el('span', { textContent: `${matchMedia('(pointer: coarse)').matches ? 'Go' : 'Enter'} for yes, or keep typing` }));
    box.focus({ preventScroll: true });
  }
  /** Nothing counts until Enter or the button. Anything that isn't accepted can be tried again while there is time. */
  function submit() {
    if (answered || over()) return;
    const text = box.value.trim();
    if (!text) return;
    const { answers } = list[results.length], hit = read(answers, text);
    if (hit) return settle(hit.id);
    if (offer?.text === text) return settle(offer.id);
    const near = forgive(answers, text);
    if (near) return didYouMean(text, near);
    const m = host.matcher.match(text, () => false);
    const known = m.type === 'hit' || isName(text);
    const land = landNamed(text);
    wrong(land ? `${land.name} doesn’t fit. ${land.what}` : known ? `“${text}” doesn’t fit. Try another` : `“${text}” isn’t on the list. Check the spelling or try another`);
  }
  function settle(id?: string) {
    const p = list[results.length];
    left = remaining();
    since = 0;
    offer = undefined;
    const got = id ? reward(p, id) : 0;
    results.push({ id, km: got, ms: STOP_MS - left });
    store.saveTrip({ day, asked, results });
    answered = true;
    typing = document.activeElement === box;
    box.blur();
    root.dataset.stage = 'told';
    const r = rank(got), best = p.answers[p.answers.length - 1];
    const label = el('strong', { className: 'stamp', textContent: r.name });
    label.style.setProperty('--c', r.colour);
    const mine = p.answers.find((a) => a.id === id), fact = mine && factOn(p, mine);
    card.replaceChildren(el('p', { className: 'step', textContent: p.text }),
      el('div', { className: 'verdict' }, el('h2', { textContent: id ? nameOf(p, id) : 'Out of time' }), label, el('b', { className: 'plus' }, id ? `+${far(got)}` : '0 km', el('small', { textContent: ` / ${far(FAR)}` }))),
      ...(mine && about(p, mine) ? [el('p', { className: 'about', textContent: about(p, mine) })] : []),
      ...(fact ? [el('p', { className: 'trivia', textContent: fact })] : []),
      ...(id === best.id ? [el('p', { textContent: 'Nobody gets farther than that.' })] : []),
      el('div', { className: 'row' }, el('button', { type: 'button', className: 'go', textContent: results.length < STOPS ? 'Next question' : 'See your trip', onclick: ask })));
    drawPips();
    host.refresh();
    const at = total();
    go = () => { me.to(at, () => { if (id) camp(at, p, id, true); }); focus(); };
    if (id && id === best.id) {
      play(6);
      show = rarest(root, nameOf(p, id), `+${far(got)}`, () => { show = undefined; scraps(root, label, r.colour, 90); go(); });
      return;
    }
    const level = RANKS.length - 1 - RANKS.indexOf(r);
    play(id ? Math.min(5, level) : 'late');
    if (id) scraps(root, label, r.colour, [0, 0, 8, 18, 36, 64][Math.min(5, level)]);
    go();
  }
  /** The menu ends the show of the rarest answer, and the car drives on. */
  let go = () => {};
  const cut = () => { if (!show) return; show(); show = undefined; go(); };
  /** One question of the finished trip. All its answers unfold below it; until the trip is over they stay secret. */
  function stopOf(p: Prompt, r: { id?: string; km: number }) {
    const box = el('details', { name: 'stops' }, el('summary', {}, dot(r.km),
      el('span', {}, el('b', { textContent: r.id ? nameOf(p, r.id) : 'No answer' }), el('small', { textContent: p.text }), el('small', { className: 'more', textContent: `All ${p.answers.length} answers` })),
      el('em', {}, far(r.km), el('small', { textContent: rank(r.km).name }))));
    // Some lists are hundreds of lines long, so they are only made when asked for.
    box.addEventListener('toggle', () => { if (box.open && box.childElementCount === 1) box.append(...answerList(p, r.id)); });
    return box;
  }
  function finish() {
    since = 0;
    const sum = total(), took = results.reduce((n, r) => n + (r.ms ?? 0), 0);
    const best = finishRound('soundings', sum, { ms: took, day })!;
    const passed = PLACES.filter(([km]) => km <= sum).pop();
    root.dataset.stage = 'done';
    drawPips();
    const top = results.reduce((a, r, i) => (r.id && r.km > (results[a].id ? results[a].km : -1) ? i : a), 0);
    const facts = el('dl', { className: 'facts' });
    for (const [k, v] of [
      ['Rarest answer', results[top].id ? `${nameOf(list[top], results[top].id!)}, ${far(results[top].km)}` : 'None this time'],
      ['Answered', `${results.filter((r) => r.id).length} of ${STOPS}`],
      ...(took ? [['Your time', clock(took)]] : []),
      ['Your record', `${far(best)} / ${far(FARTHEST)}`],
      ['Days in a row', String(streak(store.days()))],
    ]) facts.append(el('dt', { textContent: k }), el('dd', { textContent: v }));
    const seal = stamp(Number(day.slice(-2)), passed ? passed[1] : 'The driveway', new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), true, 'Got as far as');
    const text = `Geografino Assassino, ${day}\n${results.map((r) => rank(r.km).square).join('')} ${far(sum)} / ${far(FARTHEST)}`;
    card.replaceChildren(el('p', { className: 'step', textContent: day === today() ? 'That’s today’s trip. A new one tomorrow.' : 'That was the trip of the day before. Today’s is ready.' }),
      el('div', { className: 'arrival' }, el('h2', { className: 'sum' }, far(sum), el('small', { textContent: ` / ${far(FARTHEST)}` })), seal),
      facts,
      el('div', { className: 'row' }, el('button', { type: 'button', className: 'go', textContent: 'My passport', onclick: () => host.passport() }), el('button', { type: 'button', className: 'text', textContent: 'My stats', onclick: () => host.stats() }), copyButton(text)),
      el('ol', { className: 'log' }, ...results.map((r, i) =>
        el('li', {}, stopOf(list[i], r)))));
    host.refresh();
    focus();
  }

  void loadNotes().catch(() => {}); // without them the game only says less
  me.place(total());
  results.reduce((km, r, i) => { if (r.id) camp(km + r.km, list[i], r.id, false); return km + r.km; }, 0);
  ask();
  return {
    kind: 'soundings',
    view: () => ({ score: '', of: '', over: false }),
    enter() {},
    tick() {
      if (!since) return;
      showClock();
      if (remaining()) keepClock(); else settle(offer?.id ?? read(list[results.length].answers, box.value)?.id); // the bell counts as Enter, and as a yes to "Did you mean"
    },
    pause(on) {
      if (on) cut();
      if (!over() && !answered) {
        if (on) { left = remaining(); since = 0; } else if (!since) since = performance.now();
      }
      if (!on && !show) focus();
    },
    wrap() { if (answered && results.length >= STOPS) { cut(); ask(); } },
    slept(ms) { if (since) since += ms; },
    close() { show?.(); keepClock(); since = 0; me.stop(); },
  };
}
