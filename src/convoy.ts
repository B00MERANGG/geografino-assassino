// The pages of an expedition with friends: the door, the room, the road with everybody's car on it, and the end.
// The rules are in crowd.ts. Everybody has a copy of the score, and one of them keeps it.
import { answerList, dot, nameOf } from './answers';
import './convoy.css';
import { HEARTS, Keeper, MADE, MOST, READ, SECONDS, alive, askOf, barOf, farther, heirs, legOf, living, newer, row, whole, type Leg, type Note, type Party, type Seat, limitOf, votesFor, voting, timeFor } from './crowd';
import { desk, type Desk } from './desk';
import { el } from './dom';
import { newCode, readCode } from './duel';
import { loadNotes } from './notes';
import { connect, type Line } from './online';
import { asks, prepareAsks, promptOf } from './party';
import { RANKS, forgive, isName, landNamed, rank, read, reward } from './questions';
import { scraps } from './rare';
import { makeRoad, smallCar } from './road';
import { alone, awake, invitation, keepRoom, roomOf, seat as seatIn, sit } from './seats';
import { svg } from './shapes';
import { button, plural, type Side, type SideHost } from './side';
import { play, soundSwitch } from './sound';
import { store } from './storage';

const KEY = 'geografino.party';
/** Kept until the room is left, so that reloading the page doesn't take anybody out of the game. */
interface Kept { code: string; me: { id: string; name: string }; party?: Party }
const keep = (k?: Kept) => keepRoom(KEY, k);
export const keptParty = (): Kept | undefined => { const k = roomOf<Kept>(KEY); return k?.code && k.me ? k : undefined; };

/** The score goes round this often, and everybody else says this often that they are there. */
const BEAT = 3000, PING = 6000;
/** Nothing from the one who keeps the score for so long: the next in line does it. */
const LOST = 9000, LINE = 2500;
const KNOCKS = 8000, AGAIN = 900, TYPING = 600;
/** So long before the end "Did you mean" counts as a yes. */
const LAST = 500;

const PAINT = ['#2f8f88', '#c9503c', '#e0a52e', '#5b6fb5', '#7fa04a', '#a45a92', '#e07b39', '#4a4a52', '#7ec0d8', '#f0e2bd'];
const HEART = 'M10 18C3 12.500 1 9.500 1 6.200 1 3.200 3.200 1.300 5.600 1.300 7.500 1.300 9 2.300 10 4 11 2.300 12.500 1.300 14.400 1.300 16.800 1.300 19 3.200 19 6.200 19 9.500 17 12.500 10 18Z';
/** Up to five are drawn, more are counted. */
function hearts(n: number, of: number): HTMLElement {
  const one = (full: boolean) => svg('svg', { viewBox: '0 0 20 19', class: full ? 'heart' : 'heart empty' }, svg('path', { d: HEART }));
  const all = el('span', { className: 'hearts' }, ...(of <= 5 ? Array.from({ length: of }, (_, i) => one(i < n)) : [one(n > 0), el('b', { textContent: String(n) })]));
  all.setAttribute('role', 'img');
  all.setAttribute('aria-label', plural(n, 'heart', 'hearts'));
  return all;
}
/** How full the bar for the next heart is. It grows from where it was; `heart`: it was filled up and begins again. */
function fuel(s: Seat, before: number | undefined, heart: boolean): HTMLElement {
  const is = (s.fuel ?? 0) / barOf(s), i = el('i', { className: heart ? 'again' : '' }), bar = el('span', { className: 'fuel' }, i);
  i.style.setProperty('--is', String(is));
  i.style.setProperty('--was', String(before ?? is));
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', `Next heart: ${Math.floor(is * 100)}%`);
  return bar;
}
const km = (n: number) => `${Math.round(n).toLocaleString('en')} km`;
const touch = () => matchMedia('(pointer: coarse)').matches;

/** `invited`: the code of a friend's room, or '' to choose what to do. */
export function convoy(host: SideHost, invited?: string): Side {
  const { plate } = host;
  let typed = invited ?? '', code = '';
  let me = { id: Math.random().toString(36).slice(2), name: store.name() };
  let line: Line | undefined, keeper: Keeper | undefined, party: Party | undefined;
  let calls = 0, closed = false, knocking = 0, ready = false;
  /** By the clock on the wall, which goes on while a phone sleeps. */
  let last = Date.now(), beat = 0, heard = 0, followed = 0, claimed = 0, posted = 0;
  let left = 0, drawn = '';
  /** An answer that the keeper has not seen yet: sent again until the score shows it. */
  let outbox: Extract<Note, { t: 'say' | 'pass' }> | undefined;
  /** Our vote, until whoever keeps the score has it. */
  let ballot: Extract<Note, { t: 'skip' }> | undefined;
  let typing = '', typedAt = 0, told = '';
  let book: Desk | undefined, board: Board | undefined;

  const mine = () => party?.seats.findIndex((s) => s.id === me.id) ?? -1;
  const my = () => party?.seats[mine()];
  const at = () => party!.legs.length - 1;
  const myTurn = () => !!party && party.phase === 'play' && party.turn === mine() && alive(my()) && !outbox;
  const boss = () => party?.seats.find((s) => s.id === party!.host)?.name ?? 'your friend';
  const remember = () => { if (code) keep({ code, me, ...(party ? { party: { ...keeper?.party ?? party, left } } : {}) }); };

  void loadNotes().catch(() => {}); // without them the lists only say less
  async function fetchLists() {
    for (let wait = 1000; !closed; wait = Math.min(8000, wait * 2)) {
      try { await prepareAsks([...asks]); ready = true; drawn = ''; draw(); return; } catch (e) { console.warn(e); await new Promise((r) => setTimeout(r, wait)); }
    }
  }

  function table(): Desk {
    if (!book || !plate.querySelector('.desktop')) { book = desk(plate); board = undefined; }
    return book;
  }

  // ---- The door ----------------------------------------------------------------------
  function shut() {
    calls++;
    awake(false);
    board?.close();
    keep();
    line?.close();
    line = keeper = party = outbox = ballot = board = undefined;
    knocking = heard = followed = 0;
    drawn = typing = '';
  }
  function door(problem = '') {
    if (problem) invited = undefined; // then show everything there is to do
    shut();
    code = '';
    invitation(invited ? `#party=${invited}` : '');
    host.scene('soundings', false);
    const name = el('input', { type: 'text', value: me.name, placeholder: 'Write your name', maxLength: 14, autocomplete: 'off', spellcheck: false });
    const room = el('input', { type: 'text', value: typed, placeholder: 'ABCD', maxLength: 8, autocomplete: 'off', spellcheck: false, className: 'code' });
    const named = () => { me.name = name.value.trim(); if (me.name) store.saveName(me.name); };
    const join = () => {
      const c = readCode(room.value);
      if (!c) { room.focus(); return host.toast('A room code has four letters', 2600); }
      named();
      void enter(c);
    };
    for (const i of [name, room]) i.onkeydown = (e) => { if (e.key === 'Enter' && (i === room || invited)) join(); };
    const joining = el('div', { className: 'join' }, el('label', {}, el('span', { textContent: 'Room code' }), room), button('Join', join, invited ? 'solid' : 'plain'));
    table().open([el('p', { className: 'step', textContent: 'With friends' }), el('div', { className: 'room words' }, invited || 'The expedition')], [
      el('h2', { textContent: invited ? 'You are invited' : 'The expedition' }),
      ...(problem ? [el('p', { className: 'problem', textContent: problem })] : []),
      el('p', { textContent: invited ? 'Your friends are going on an expedition. Write your name and come along.' : `For 2 to ${MOST} people. You take turns answering the same question, and the last one with a heart left wins.` }),
      el('label', { className: 'who' }, el('span', { textContent: 'Your name' }), name),
      ...(invited ? [joining] : [button('Open a room', () => { named(); void open(); }), el('h3', { textContent: 'Or join your friends' }), joining])], true);
    host.refresh();
  }
  async function dial(c: string) {
    awake(true);
    code = c;
    const call = ++calls;
    try {
      const l = await connect(c, (m) => { if (call === calls) hear(m as Note); }, () => { if (!closed && call === calls) { if (line?.up) greet(); drawn = ''; draw(); } });
      if (closed || call !== calls) return l.close(); // left in the meantime
      line = l;
      greet();
    } catch (e) { console.warn(e); if (call === calls && !closed) door('The connection did not work. Check your internet and try again.'); }
  }
  function greet() { if (keeper) tell(); else line?.send({ t: 'hello', ...me } satisfies Note); }
  async function open(from?: Party) {
    code = code || newCode();
    keeper = new Keeper(me, from);
    void alone(me.id);
    sit(code, me.id);
    take(keeper.party);
    await dial(code);
  }
  /** `own`: your seat, when this tab still knows it. */
  async function enter(c: string, own = seatIn(c) ?? me.id) {
    knocking = Date.now();
    typed = code = c;
    invitation();
    host.scene('soundings', false);
    knock('One moment.');
    host.refresh();
    const call = ++calls;
    me.id = await alone(own) ? own : Math.random().toString(36).slice(2); // or another tab sits there
    void alone(me.id);
    if (closed || call !== calls) return;
    sit(c, me.id);
    remember();
    await dial(c);
  }
  let knocked = '';
  function knock(text: string) {
    if (knocked === text && plate.querySelector('.knock')) return;
    knocked = text;
    table().open([el('p', { className: 'step', textContent: 'With friends' }), el('div', { className: 'room' }, code)], [el('h2', { textContent: 'Looking for the room' }), el('p', { className: 'knock', textContent: text }),
      button('Cancel', () => { invited = undefined; door(); }, 'plain')], false);
  }
  function leave() {
    if (!line || !party) return;
    if (!keeper) return line.send({ t: 'bye', id: me.id } satisfies Note);
    if (keeper.hand()) line.send({ t: 'party', party: keeper.party } satisfies Note);
  }
  function out() { leave(); invited = undefined; typed = ''; door(); }

  // ---- Messages ----------------------------------------------------------------------
  const tell = () => { if (keeper) { line?.send({ t: 'party', party: keeper.party } satisfies Note); beat = Date.now(); } };
  /** Something the keeper has to hear, who may be here. */
  function post(m: Extract<Note, { t: 'say' | 'pass' }>) {
    if (keeper) { if (keeper.hear(m).changed) { take(keeper.party); tell(); } return; }
    outbox = m;
    posted = Date.now();
    line?.send(m);
    drawn = '';
    draw();
  }
  function vote(on: boolean) {
    const m = { t: 'skip' as const, id: me.id, no: party!.no, at: at(), on };
    if (keeper) { if (keeper.hear(m).changed) { take(keeper.party); tell(); } return; }
    ballot = m;
    posted = Date.now();
    line?.send(m);
    draw();
  }
  function hear(m: Note) {
    if (closed || !m || typeof m !== 'object') return;
    step(); // a hidden tab has slow timers, but messages come through
    if (closed) return;
    // Somebody typed our code at the door of another game, or we typed theirs.
    if ((m as { t: string }).t === 'match') { if (!party && knocking) { const c = code; code = ''; keepRoom('geografino.duel', { code: c, me, game: 'blend' }); host.meet('blend', c); } return; }
    if (m.t === 'full') { if (m.to === me.id && !party) door(`This room is full: ${MOST} people is the most.`); return; }
    if (m.t === 'typing') { const s = party?.seats[party.turn]; if (s && s.id === m.id && s.id !== me.id) { typing = String(m.text).slice(0, 40); board?.typing(typing); } return; }
    if (m.t === 'party') {
      const p = m.party;
      if (!p) return;
      if (p.made === MADE && !whole(p)) return;
      if (keeper) return meet(p);
      if (!p.seats.some((s) => s.id === me.id && !s.gone)) { if (party && p.term >= party.term && Date.now() - posted > AGAIN) { posted = Date.now(); greet(); } return; }
      if (party && !newer(p, party)) return;
      if (p.made !== MADE) { leave(); return door('You have different versions of the game. Everybody reloads the page, then try again.'); }
      heard = Date.now();
      if (p.host === me.id) { // it was handed over to us
        keeper = new Keeper(me, p);
        take(keeper.party);
        return tell();
      }
      return take(p);
    }
    if (!keeper) return;
    if (m.t === 'ping' && m.host === me.id) followed = Date.now();
    const { changed, full } = keeper.hear(m);
    if (full) line?.send({ t: 'full', to: full } satisfies Note);
    if (changed) { take(keeper.party); tell(); }
  }
  /** Two people keep the score: the one that others go by is right, or else the newest. */
  function meet(p: Party) {
    if (p.host === me.id) return;
    if (!newer(p, keeper!.party)) return tell();
    // Once: with followers on both sides they would shout each other down for ever.
    if (Date.now() - claimed > 2 * LOST && ((Date.now() - followed < LOST && p.seats.length > 2) || farther(keeper!.party, p))) { claimed = Date.now(); keeper!.party.term = p.term + 1; return tell(); }
    if (p.made !== MADE) return;
    keeper = undefined;
    heard = Date.now();
    party = undefined;
    take(p);
    line?.send({ t: 'hello', ...me } satisfies Note);
  }

  /** The newest state of the party. */
  function take(next: Party) {
    const old = party;
    party = structuredClone(next);
    knocking = 0;
    left = party.left;
    const turned = !old || old.no !== party.no || old.legs.length !== party.legs.length || old.turn !== party.turn || old.phase !== party.phase || legOf(old)?.said.length !== legOf(party)?.said.length;
    if (outbox && (outbox.no !== party.no || party.phase !== 'play' || outbox.at !== at() || outbox.k !== legOf(party).said.length)) outbox = undefined;
    if (ballot && (ballot.no !== party.no || ballot.at !== at() || party.phase !== 'play' || !!legOf(party).votes?.includes(mine()) === ballot.on)) ballot = undefined;
    if (turned) typing = '';
    remember();
    draw(!old || old.phase !== party.phase || old.no !== party.no);
  }

  // ---- What is on the page -----------------------------------------------------------
  function draw(turn = false) {
    if (closed || !party) return;
    const p = party, key = JSON.stringify([{ ...p, n: 0, left: 0 }, !!outbox, ballot?.on, line?.up, ready, quiet()]);
    if (key === drawn && !turn) return host.refresh();
    drawn = key;
    if (p.phase === 'play' || p.phase === 'shown') {
      if (!board || !plate.contains(board.root)) { host.scene('soundings', false, true); board = build(); book = undefined; }
      board.draw();
    } else {
      board?.close();
      board = undefined;
      host.scene('soundings', false);
      if (p.phase === 'lobby') lobby(turn); else result(turn);
    }
    host.refresh();
  }
  /** Nothing from the one who keeps the score. */
  const quiet = () => !keeper && !!heard && Date.now() - heard > LOST - 3000;
  const trouble = () => (line && !line.up ? 'No connection. This page keeps trying.' : quiet() ? `Waiting for ${boss()}…` : '');

  const place = (s: Seat, i: number, more = '') => el('li', { className: s.away ? 'away' : '' }, smallCar(PAINT[i % PAINT.length]), el('b', { textContent: s.name }),
    el('small', { textContent: [s.id === me.id ? 'you' : '', s.id === party!.host ? 'opened the room' : '', s.away ? 'lost connection' : '', more].filter(Boolean).join(', ') }));

  function lobby(turn: boolean) {
    const p = party!, link = `${location.origin}${location.pathname}#party=${code}`, here = p.seats.filter((s) => !s.away).length;
    const share = button(touch() ? 'Send the link' : 'Copy the link', async () => {
      try {
        if (navigator.share && touch()) return await navigator.share({ text: 'Come along on an expedition:', url: link });
        await navigator.clipboard.writeText(link);
        share.textContent = 'Link copied';
      } catch (e) { if ((e as Error).name !== 'AbortError') host.toast(`Tell your friends the code: ${code}`, 4000); }
    }, here < 2 ? 'solid' : 'plain');
    const change = (h: number, s: number) => { keeper!.set(h, s); take(keeper!.party); tell(); };
    const dial = (label: string, value: string, less: (() => void) | undefined, more: (() => void) | undefined) => {
      const tap = (sign: string, what: string, go: (() => void) | undefined) => { const b = button(sign, () => { go?.(); plate.querySelector<HTMLButtonElement>(`[aria-label="${what}"]`)?.focus(); }, 'less'); b.setAttribute('aria-label', what); b.disabled = !go; return b; };
      return el('div', { className: 'dial-row' }, el('span', { textContent: label }), ...(keeper ? [tap('−', `${label}: less`, less)] : []), el('b', { textContent: value }), ...(keeper ? [tap('+', `${label}: more`, more)] : []));
    };
    const bad = trouble();
    table().open([el('p', { className: 'step', textContent: 'Room code' }), el('div', { className: 'room' }, code), share], [
      el('h2', { textContent: here < 2 ? 'Waiting for your friends' : `${here} of ${MOST} are here` }),
      ...(bad ? [el('p', { className: 'problem', textContent: bad })] : []),
      el('ul', { className: 'crew' }, ...p.seats.map((s, i) => place(s, i))),
      el('div', { className: 'dials' },
        dial('Hearts', String(p.hearts), p.hearts > HEARTS.least ? () => change(p.hearts - 1, p.seconds) : undefined, p.hearts < HEARTS.most ? () => change(p.hearts + 1, p.seconds) : undefined),
        dial('Time to answer', `${p.seconds} s`, p.seconds > SECONDS.least ? () => change(p.hearts, p.seconds - SECONDS.step) : undefined, p.seconds < SECONDS.most ? () => change(p.hearts, p.seconds + SECONDS.step) : undefined)),
      el('p', { className: 'small', textContent: 'Take turns on one question, and never repeat an answer. Out of time costs a heart. Every answer fills your bar, a rare one much faster, and a full bar is an extra heart. Nobody likes a question? Vote to skip it.' }),
      ...(!keeper ? [el('p', { textContent: `${boss()} starts the expedition.` })] : here < 2 ? [] : !ready ? [el('p', { textContent: 'One moment, the questions are on their way.' })] : [button('Start', () => { keeper!.start(); take(keeper!.party); tell(); })]),
      button(keeper && here < 2 ? 'Close the room' : 'Leave the room', out, 'plain')], turn);
  }

  /** How far everybody got with their answers, and their rarest one. */
  function tally(p: Party) {
    const sum = p.seats.map(() => ({ km: 0, said: 0, best: 0, name: '' }));
    for (const l of p.legs) {
      const list = promptOf(askOf(l));
      for (const s of l.said) {
        const n = list ? reward(list, s.id) : 0, t = sum[s.by];
        t.km += n;
        t.said++;
        if (n > t.best) { t.best = n; t.name = list ? nameOf(list, s.id) : ''; }
      }
    }
    return sum;
  }
  function result(turn: boolean) {
    const p = party!, sum = tally(p), order = p.seats.map((s, i) => ({ s, i })).filter(({ s }) => !s.watching).sort((a, b) => (b.s.out ?? 99) - (a.s.out ?? 99)), first = order[0];
    const won = first?.s.id === me.id, bad = trouble();
    const recap = (l: Leg, no: number) => {
      const list = promptOf(askOf(l)), all = el('details', { name: 'asks' }, el('summary', { textContent: `All ${list?.answers.length ?? ''} answers` }));
      // Some lists are long, so they are only made when asked for.
      all.addEventListener('toggle', () => { if (all.open && list && all.childElementCount === 1) all.append(...answerList(list)); });
      const end = l.loser === undefined ? (l.skipped ? 'Skipped by vote.' : '') : `${p.seats[l.loser].name} ${l.gaveUp ? 'gave up' : 'ran out of time'}${l.out?.includes(l.loser) ? ' and was out' : ''}.`;
      return el('div', { className: 'recipe trip-stop' }, el('div', {}, `${no + 1}. ${askOf(l).text}`,
        ...l.said.map((s) => el('em', {}, dot(list ? reward(list, s.id) : 0), `${p.seats[s.by].name}: ${list ? nameOf(list, s.id) : s.id}${s.heart ? ', won a heart' : ''}`)), ...(end ? [el('em', { textContent: end })] : []), all));
    };
    table().open([
      el('p', { className: 'step', textContent: `The last car on the road after ${plural(p.legs.length, 'question', 'questions')}` }),
      el('div', { className: 'winner' }, smallCar(PAINT[(first?.i ?? 0) % PAINT.length]), el('b', { textContent: won ? 'You won' : `${first?.s.name ?? 'Nobody'} won` })),
      ...(bad ? [el('p', { className: 'problem', textContent: bad })] : []),
      keeper ? button('Play again', () => { keeper!.again(); take(keeper!.party); tell(); }) : el('p', { textContent: `${boss()} can start another one.` }),
      button('Leave the room', out, 'plain'),
      el('ol', { className: 'crew ranks' }, ...order.map(({ s, i }) => el('li', { className: s.id === me.id ? 'us' : '' }, smallCar(PAINT[i % PAINT.length]), el('b', { textContent: s.name }),
        el('small', { textContent: `${plural(sum[i].said, 'answer', 'answers')}, ${km(sum[i].km)}${sum[i].name ? `, rarest: ${sum[i].name}` : ''}` }))))], p.legs.map(recap), turn);
    if (turn && won) play(5);
  }

  // ---- The road ----------------------------------------------------------------------
  interface Board { root: HTMLElement; draw(): void; clock(): void; typing(text: string): void; close(): void }
  function build(): Board {
    const p0 = party!;
    const { world, me: eye, cars, camp, clear } = makeRoad(() => {}, p0.seats.map((s, i) => ({ name: s.name, colour: PAINT[i % PAINT.length] })));
    const many = p0.seats.length, count = el('b'), of = el('span'), card = el('section', { className: 'question' }), seats = el('ul', { className: 'seats' }), task = el('p', { className: 'task' });
    task.setAttribute('aria-live', 'polite');
    seats.dataset.many = many > 5 ? 'yes' : '';
    const box = el('input', { type: 'text', maxLength: 80, autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', dir: 'auto' });
    box.setAttribute('aria-label', 'Your answer');
    box.setAttribute('autocorrect', 'off');
    box.setAttribute('autocapitalize', 'off');
    const run = svg('circle', { cx: 32, cy: 32, r: 27, pathLength: 100, class: 'run' }), seconds = el('b');
    const face = el('div', { className: 'dial' }, svg('svg', { viewBox: '0 0 64 64' }, svg('circle', { cx: 32, cy: 32, r: 27 }), run), seconds);
    face.setAttribute('role', 'timer');
    const note = el('p', { className: 'say' });
    note.setAttribute('role', 'status');
    const form = el('form', { className: 'reply', onsubmit(e: Event) { e.preventDefault(); submit(); } }, note, face, box, el('button', { type: 'submit', textContent: 'Go' }));
    const root = el('div', { className: 'trek crowd' }, world,
      el('header', {}, el('div', { className: 'gone' }, count, of), el('div', { className: 'side-buttons' }, soundSwitch(el('button', { type: 'button', className: 'menu' })), el('button', { type: 'button', className: 'menu', textContent: 'Menu', onclick: () => host.menu() }))), card, form);
    plate.replaceChildren(root);
    plate.scrollTop = 0;

    /** A misspelled answer waits here until the player says yes. */
    let offer: { text: string; id: string } | undefined;
    /** What was on the page before: which game, question, turn, and how many answers. */
    let was = '', said = -1, leg = -1, state = '', ticked = 0;
    const list = () => promptOf(askOf(legOf(party!)));
    box.oninput = () => {
      if (offer) offer = undefined;
      note.textContent = '';
      sendTyping();
    };
    function sendTyping() {
      if (!myTurn() || box.value === told || Date.now() - typedAt < TYPING) return;
      typedAt = Date.now();
      told = box.value;
      line?.send({ t: 'typing', id: me.id, text: told.slice(0, 40) } satisfies Note);
    }
    function wrong(text: string) {
      play('bad');
      note.textContent = text;
      form.classList.remove('shake');
      void form.offsetWidth; // restart the animation
      form.classList.add('shake');
      box.select();
    }
    function give(id: string) {
      const before = legOf(party!).said.find((s) => s.id === id);
      offer = undefined;
      if (before) return wrong(`${before.by === mine() ? 'You' : party!.seats[before.by].name} already said ${nameOf(list()!, id)}`);
      note.textContent = box.value = '';
      post({ t: 'say', id: me.id, no: party!.no, at: at(), k: legOf(party!).said.length, answer: id });
    }
    function submit() {
      const text = box.value.trim();
      if (!text) return;
      if (!myTurn()) { if (party!.phase === 'play' && alive(my()) && !outbox) note.textContent = 'Not yet. It stays here until it is your turn'; return; }
      const p = list();
      if (!p) { note.textContent = 'One moment, the answers are still on their way'; return; }
      const hit = read(p.answers, text);
      if (hit) return give(hit.id);
      if (offer?.text === text) return give(offer.id);
      const near = forgive(p.answers, text);
      if (near) {
        offer = { text, id: near.id };
        note.replaceChildren(el('button', { type: 'button', className: 'offer', textContent: `Did you mean ${near.name}?`, onclick: () => { if (offer && myTurn()) give(offer.id); } }), el('span', { textContent: `${touch() ? 'Go' : 'Enter'} for yes, or keep typing` }));
        box.focus({ preventScroll: true });
        return;
      }
      const known = host.matcher.match(text, () => false).type === 'hit' || isName(text);
      const land = landNamed(text);
      wrong(land ? `${land.name} doesn’t fit. ${land.what}` : known ? `“${text}” doesn’t fit. Try another` : `“${text}” isn’t on the list. Check the spelling or try another`);
    }

    function clock() {
      const p = party!, first = p.phase === 'play' && !legOf(p).said.length, all = p.phase === 'shown' ? 6000 : timeFor(p) * 1000 + (first ? READ : 0), ms = Math.max(0, left);
      run.style.strokeDashoffset = String(100 - (100 * Math.min(ms, all)) / all);
      const s = Math.ceil(ms / 1000);
      seconds.textContent = String(s);
      face.classList.toggle('low', p.phase === 'play' && ms <= 5000);
      if (myTurn()) {
        if (s <= 5 && s > 0 && s !== ticked) { ticked = s; play('tick'); }
        if (ms <= LAST && !outbox) {
          // The bell counts as Enter.
          const id = offer?.id ?? read(list()?.answers ?? [], box.value)?.id;
          if (id && !legOf(p).said.some((x) => x.id === id)) give(id);
        }
        sendTyping();
      }
    }
    /** Who is at it, and what they are typing. */
    function whose(text: string) {
      const p = party!, s = p.seats[p.turn];
      const trouble_ = trouble();
      if (trouble_) return task.replaceChildren(el('b', { className: 'problem', textContent: trouble_ }));
      if (p.phase !== 'play') return task.replaceChildren();
      if (s.id === me.id) return task.replaceChildren(el('b', { textContent: 'Your turn' }), outbox ? ' ' : '. Say one that nobody said yet.');
      task.replaceChildren(el('b', { textContent: s.name }), s.away ? ' lost the connection' : text ? ' is typing ' : ' is thinking', ...(text ? [el('q', { textContent: text })] : []));
    }
    const votes = (l: Leg) => (l.votes ?? []).filter((i) => voting(party!.seats[i])).length;
    /** Skipping costs nobody anything, but it takes more than one. */
    function skipper(l: Leg) {
      const mine_ = ballot ? ballot.on : !!l.votes?.includes(mine()), n = votes(l), need = votesFor(party!);
      const b = button(mine_ ? 'You voted to skip' : 'Vote to skip', () => { vote(!mine_); if (!touch()) box.focus({ preventScroll: true }); }, 'plain');
      b.setAttribute('aria-pressed', String(mine_));
      if (mine_) b.title = 'Press again to change your mind';
      return el('span', { className: 'skip' }, b, el('small', { textContent: n ? `${n} of ${need} votes` : `${need} votes needed` }));
    }
    const bars = new Map<string, number>();
    function draw() {
      const p = party!, l = legOf(p), prompt = list(), us = mine(), shown = p.phase === 'shown', on = living(p).length;
      const now = `${p.no}.${p.legs.length}.${p.turn}.${l.said.length}.${p.phase}`, turned = now !== was, fresh = `${p.no}.${p.legs.length}` !== was.split('.').slice(0, 2).join('.');
      const last = l.said[l.said.length - 1];
      root.dataset.stage = shown ? 'told' : 'ask';
      count.textContent = String(on);
      of.textContent = on === 1 ? 'car left' : 'cars left';
      seats.replaceChildren(...p.seats.map((s, i) => ({ s, i })).filter(({ s }) => !s.watching).map(({ s, i }) => {
        const li = el('li', { className: [i === us ? 'us' : '', !alive(s) ? 'out' : '', s.away ? 'away' : '', p.phase === 'play' && p.turn === i ? 'now' : '', shown && l.loser === i ? 'hit' : ''].join(' ') },
          smallCar(PAINT[i % PAINT.length]), el('span', { className: 'name', textContent: i === us ? 'You' : s.name }), alive(s) ? hearts(s.hearts, Math.max(s.hearts, p.hearts)) : el('small', { textContent: s.gone ? 'left' : 'out' }), ...(alive(s) ? [fuel(s, turned ? bars.get(s.id) : undefined, turned && !fresh && last?.by === i && !!last.heart)] : []));
        bars.set(s.id, (s.fuel ?? 0) / barOf(s));
        if (p.phase === 'play' && p.turn === i) li.setAttribute('aria-current', 'true');
        return li;
      }));
      const chips = el('ul', { className: 'said' }, ...l.said.map((s, k) => el('li', { className: k === l.said.length - 1 && turned && !fresh ? 'new' : '' }, dot(prompt ? reward(prompt, s.id) : 0), prompt ? nameOf(prompt, s.id) : s.id, ...(s.heart ? [hearts(1, 1)] : []))).reverse());
      const step_ = el('p', { className: 'step', textContent: shown ? askOf(l).text : `Question ${p.legs.length}` }, ...(!shown && prompt ? [el('span', { textContent: `${l.said.length} of ${limitOf(prompt, on)} answers` })] : []));
      if (shown) {
        const who = l.loser === undefined ? undefined : p.seats[l.loser], you = l.loser === us, open = (prompt?.answers ?? []).filter((a) => !l.said.some((s) => s.id === a.id));
        const lost = who && !alive(who), over = on < 2;
        const some = [...open.slice(0, 3), ...(open.length > 5 ? [open[open.length - 1]] : [])];
        card.replaceChildren(seats, step_, el('h2', { textContent: !who ? (l.skipped ? 'Skipped by vote' : on > 1 && open.length ? `That’s ${plural(l.said.length, 'answer', 'answers')}. On to the next question` : open.length ? `${living(p)[0]?.id === me.id ? 'You are' : `${living(p)[0]?.name ?? 'Nobody'} is`} the last one here` : 'That was all of them. Nobody loses a heart') : `${you ? 'You' : who.name} ${l.gaveUp ? 'gave up' : 'ran out of time'}` }),
          ...(!who && on > 1 && open.length ? [el('p', { className: 'cost', textContent: 'Nobody loses a heart.' })] : []),
          ...(who ? [el('p', { className: 'cost', textContent: lost ? `${you ? 'You are' : `${who.name} is`} out.${over ? '' : ` ${plural(on, 'car', 'cars')} left.`}` : `${you ? 'You have' : `${who.name} has`} ${plural(who.hearts, 'heart', 'hearts')} left.` })] : []),
          ...(some.length ? [el('p', { className: 'missed', textContent: 'Nobody said ' }, ...some.flatMap((a, i) => [i ? ', ' : '', dot(reward(prompt!, a.id)), a.name]), '.')] : []), task);
      } else {
        card.replaceChildren(seats, step_, el('h2', { textContent: askOf(l).text }), task, ...(l.said.length ? [chips] : []),
          ...(alive(my()) ? [el('div', { className: 'ways-out' }, ...(myTurn() ? [button('I give up on this one', () => { box.value = note.textContent = ''; offer = undefined; post({ t: 'pass', id: me.id, no: p.no, at: at(), k: l.said.length }); }, 'plain')] : []), skipper(l))] : votes(l) ? [el('p', { className: 'ways-out', textContent: `${votes(l)} of ${votesFor(p)} votes to skip this question` })] : []));
      }
      whose(typing);
      const playing = alive(my());
      box.disabled = !playing;
      box.placeholder = !playing ? (my()?.watching ? 'You play along next time' : 'You are out. Watch the others') : myTurn() ? 'Type one answer' : 'Get one ready';
      form.classList.toggle('mine', myTurn());
      // The cars
      const r = row(p), jump = state !== String(p.no);
      if (jump) { clear(); state = String(p.no); }
      p.seats.forEach((s, i) => {
        const car = cars[i], to = r.at[i];
        if (!car) return;
        car.g.style.display = to === undefined ? 'none' : '';
        car.g.classList.toggle('broken', !alive(s));
        car.g.classList.toggle('now', p.phase === 'play' && p.turn === i);
        if (to === undefined) return;
        if (jump) car.place(to); else if (to > car.km + 1) { car.ahead(); car.to(to); }
      });
      if (jump) eye.place(r.front); else if (r.front > eye.km + 1) eye.to(r.front);
      // What just happened
      if (turned) {
        const s = l.said[l.said.length - 1], news = !fresh && leg === p.legs.length && l.said.length > said && said >= 0;
        if (news && s && prompt) {
          const n = reward(prompt, s.id), level = Math.min(5, RANKS.length - 1 - RANKS.indexOf(rank(n)));
          camp(r.front, prompt, s.id, true);
          if (s.by === us) { play(s.heart ? 5 : level); scraps(root, card.querySelector('.said i') ?? card, rank(n).colour, [0, 0, 8, 18, 36, 64][level]); } else play(1);
        }
        if (shown && was && l.loser !== undefined) play('late');
        if (myTurn()) { ticked = 0; if (was) play('turn'); if (!touch()) box.focus({ preventScroll: true }); note.textContent = ''; told = ''; }
        else if (shown || !playing) { offer = undefined; note.textContent = box.value = ''; }
        if (news && s?.heart && s.by === us) note.textContent = 'Your bar was full: one more heart';
        if (fresh) card.scrollTop = 0;
      }
      was = now;
      said = l.said.length;
      leg = p.legs.length;
      clock();
    }
    return { root, draw, clock, typing: whose, close() { eye.stop(); for (const c of cars) c.stop(); } };
  }

  // ---- Time --------------------------------------------------------------------------
  let stepping = false;
  function step() {
    if (stepping || closed) return;
    stepping = true;
    try { onStep(); } finally { stepping = false; }
  }
  function onStep() {
    const now = Date.now(), passed = Math.max(0, now - last);
    last = now;
    if (knocking) {
      if (now - knocking > KNOCKS) knock(line?.up ? 'Nobody there yet. Your friend has to have the page open. Check the letters too. This page keeps trying.' : 'No connection. This page keeps trying.');
      if (now - beat > 1000) { beat = now; greet(); }
      return;
    }
    if (!party) return;
    if (keeper) {
      // Away for longer than anybody waits: somebody else has the score by now, and will say so.
      if (passed > LOST) { followed = 0; line?.send({ t: 'hello', ...me } satisfies Note); }
      if (keeper.tick(passed)) { take(keeper.party); tell(); } else left = keeper.party.left;
      if (now - beat > BEAT) tell();
    } else {
      left = Math.max(0, left - passed);
      if ((outbox || ballot) && line?.up && now - posted > AGAIN) { posted = now; for (const m of [outbox, ballot]) if (m) line.send(m); }
      if (now - beat > PING) { beat = now; line?.send({ t: 'ping', id: me.id, host: party.host } satisfies Note); }
      const place = heirs(party).findIndex((s) => s.id === me.id);
      if (passed > LOST) heard = now; // we were asleep, not they
      else if (heard && line?.up && place >= 0 && now - heard > LOST + place * LINE) {
        const waiting = [outbox, ballot];
        keeper = new Keeper(me, { ...party, left });
        outbox = ballot = undefined;
        for (const m of waiting) if (m) keeper.hear(m);
        take(keeper.party);
        tell();
      } else if (quiet() !== drawn.endsWith('true]')) draw();
    }
    board?.clock();
  }
  const timer = setInterval(step, 100);
  window.addEventListener('pagehide', remember);

  void fetchLists();
  const before = keptParty();
  if (before && (!invited || invited === before.code)) {
    ({ code, me } = before);
    // Whoever kept the score goes on with it, unless somebody else took over; they will hear about that.
    if (before.party?.host === me.id && before.party.made === MADE) void alone(me.id).then((ok) => { if (!closed) void (ok ? open(before.party) : enter(before.code, me.id)); }); else void enter(before.code, me.id);
  } else door();
  return {
    kind: 'soundings',
    view: () => ({ score: '', of: '', over: false, clock: undefined, noClock: true }),
    enter() {},
    close() { closed = true; awake(false); invitation(); clearInterval(timer); window.removeEventListener('pagehide', remember); board?.close(); leave(); keep(); line?.close(); },
  };
}
