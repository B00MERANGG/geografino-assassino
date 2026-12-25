import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/libre-caslon-text/400-italic.css';
import '@fontsource/libre-caslon-text/700.css';
import './style.css';
import { Game, TRIES, clock, type Mode, type Region } from './game';
import { WorldMap, type Hit } from './map';
import { BLENDED, blendRecord } from './blend';
import { DAILY, copyButton, drawOf, newSeed, practiceOf } from './daily';
import { el } from './dom';
import { HAUNTED } from './ghosts';
import { Matcher } from './match';
import { STREAK, today, type RoundKind } from './rounds';
import { prepareTrip, tripReady } from './expedition';
import { FARTHEST, STOPS } from './questions';
import { SOLVED } from './detective';
import { Board, GAMES, type GameId } from './menu';
import { FLAG_SETS, flagged, isFlagSet, onMap, startSide, type FlagSet, type Side } from './side';
import { fillPassport } from './passport';
import { fillStats } from './stats';
import { hold, hush, play, soundSwitch } from './sound';
import { store, type Settings } from './storage';
import { themes } from './themes';
import { countVisit } from './visits';
import { canMeet } from './online';
import { canDuel } from './duels';
import { keptParty } from './convoy';
import { kept } from './versus';
import { Typer } from './typer';
import { verdict, watch } from './watch';
import { CONTINENTS, byId, countries, loadLevel, type Continent, type Country } from './world';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const app = $('app');
const input = $<HTMLInputElement>('answer');
const menu = $<HTMLDialogElement>('menu');
const confirmBox = $<HTMLDialogElement>('confirm');
const touchFirst = matchMedia('(pointer: coarse)');
const narrow = matchMedia('(max-width: 700px)');

/** `flagSet`: what the Flags game asks instead of a region. */
const settings: Settings & { flagSet?: FlagSet } = {
  mode: 'type', region: 'World', projection: 'globe', ...store.settings(),
};
if (!GAMES.some((g) => g.id === settings.mode)) settings.mode = 'type';
if (settings.projection !== 'flat') settings.projection = 'globe';
if (settings.theme !== 'light' && settings.theme !== 'dark') settings.theme = undefined;
if (settings.region !== 'World' && !CONTINENTS.includes(settings.region)) settings.region = 'World';
if (!isFlagSet(settings.flagSet)) settings.flagSet = undefined;
/** Where the questions of a game come from. Only Flags has more than the regions. */
const whereOf = (kind: Mode | RoundKind): Region | FlagSet => (kind === 'flags' && settings.flagSet) || settings.region;
const themeName = () => settings.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

const map = new WorldMap($<HTMLCanvasElement>('map'), themes[themeName()]);
const matcher = new Matcher(countries);
let game: Game | undefined;
/** One of the smaller games. The big round, if any, waits underneath. */
let side: Side | undefined;
/** The round of the day, when that is what is open. */
let daily: { kind: RoundKind; day: string; said?: string } | undefined;
const isBig = (m: Mode | RoundKind): m is Mode => m === 'type' || m === 'find';
const bigMode = (): Mode => (isBig(settings.mode) ? settings.mode : 'type');
/** Letters and capitals already revealed in this session, per country. */
const hints = new Map<string, Set<'letter' | 'capital'>>();

// ---- Small helpers -----------------------------------------------------------

function closeButton(onclick: () => void) {
  const b = el('button', { className: 'close', onclick, title: 'Close', innerHTML: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' });
  b.setAttribute('aria-label', 'Close');
  return b;
}

let toastTimer: ReturnType<typeof setTimeout>;
/** `reload`: with a button for it. A part of the page that didn't arrive once, browsers don't fetch again. */
function toast(text: string, ms = 1800, reload = false) {
  if (!text) { clearTimeout(toastTimer); $('toast').classList.remove('on'); return; }
  // The menu lies over the whole page, messages included.
  const over = menu.open ? menu : app;
  if ($('toast').parentElement !== over) over.append($('toast'));
  $('toast').textContent = text;
  if (reload) $('toast').append(el('button', { type: 'button', textContent: 'Reload the page', onclick: () => location.reload() }));
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
}

/** `colour` inks the rule under the answer. */
function flash(cls: 'good' | 'bad', colour = '', mute = false) {
  if (!mute) play(cls);
  if (colour) input.style.setProperty('--flash', colour);
  input.classList.remove('good', 'bad');
  void input.offsetWidth; // restart the animation
  input.classList.add(cls);
}

/** Put the cursor back in the box, but never pop up a phone keyboard uninvited. */
function focusInput() {
  if (side) { if (!touchFirst.matches && !input.hidden) input.focus({ preventScroll: true }); return; }
  if (!touchFirst.matches && game?.mode === 'type' && game.status === 'playing') input.focus({ preventScroll: true });
}

function layout() {
  const vv = window.visualViewport;
  const height = Math.round(vv ? vv.height * vv.scale : window.innerHeight);
  app.style.setProperty('--vh', `${height}px`);
  window.scrollTo(0, 0);
  app.classList.toggle('cramped', narrow.matches && height < window.innerHeight * 0.75);
  const panel = !$('results').hidden;
  const beside = side && !app.classList.contains('page') ? $('plate') : undefined;
  const wide = !narrow.matches;
  map.resize(app.clientWidth, height, {
    top: $('bar').offsetHeight,
    bottom: $('progress').offsetHeight + (panel && !wide ? $('results').offsetHeight : 0) + (beside && !wide ? beside.offsetHeight : 0),
    left: wide ? beside?.offsetWidth ?? 0 : 0,
    right: panel && wide ? $('results').offsetWidth : 0,
  });
}

// ---- Typing --------------------------------------------------------------------

const typer = new Typer(matcher, {
  open: (id) => !!game?.open(id),
  accept(id, viaTypo) {
    if (viaTypo) toast(`${byId.get(id)!.name}, close enough`);
    flash('good', themes[themeName()].continents[byId.get(id)!.continent]);
    foundCountry(id);
  },
  repeat(id) {
    const c = byId.get(id)!;
    if (game && !game.has(c)) mistake(c.id);
    flash('bad');
    toast(game && !game.has(c) ? `${c.name} is not in this round` : `${c.name} is already found`);
  },
  reject(text) { mistake(text.trim().toLowerCase()); flash('bad'); input.select(); toast(`No match for “${text.trim()}”`); },
  setValue(text) { if (input.value !== text) input.value = text; },
});
/** Enter was pressed on something that is no country of this round. The same slip twice in a row counts once. */
let slip = '';
function mistake(what: string) {
  if (!game || what === slip) return;
  slip = what;
  game.mistake();
  save();
  refresh();
}
input.addEventListener('input', () => {
  if (side) sideInput(side); else if (game?.status === 'playing') typer.input(input.value);
});
let sideTimer: ReturnType<typeof setTimeout>;
/** The name that was just accepted, and what came after it: the rest of a longer spelling is hidden ("egypt" + "e"). */
let justTaken = { text: '', tail: '', until: 0, enter: 0 };
/** Letters that were hidden and given back, in case they were the rest of the last name after all. */
let spare = '';
function sideInput(s: Side) {
  clearTimeout(sideTimer);
  const names = s.names ?? matcher;
  if (justTaken.text) {
    const { text, tail, until } = justTaken, all = tail + input.value, now = performance.now();
    if (input.value && now < until && names.progress(text + all) !== 'no') { justTaken.tail = all; justTaken.until = now + 700; input.value = ''; return; }
    // It was a new word after all: give the hidden letters back.
    const full = names.progress(text + tail) === 'full';
    justTaken.text = '';
    if (tail && now < until + 1300 && names.progress(all) !== 'no') { input.value = all; spare = full ? tail : ''; }
  } else if (spare) {
    const rest = input.value.slice(spare.length);
    if (!input.value.startsWith(spare)) spare = '';
    else if (names.progress(input.value) === 'no') { spare = ''; if (names.progress(rest) !== 'no') input.value = rest; }
  }
  if (!s.view().auto) return;
  const text = input.value;
  const m = names.match(text, () => true);
  if (m.type !== 'hit') return;
  const take = () => {
    if (side !== s || menu.open || input.value !== text || !s.view().auto) return;
    spare = '';
    justTaken = { text, tail: '', until: performance.now() + 700, enter: performance.now() + 1200 };
    s.enter(text);
  };
  // "Niger" may still become "Nigeria".
  if (m.wait) sideTimer = setTimeout(take, 1100); else take();
}
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (e.repeat) return; if (side) sideEnter(side); else typer.enter(); }
});
function sideEnter(s: Side) {
  clearTimeout(sideTimer);
  // The name was taken as soon as it was complete; the Enter that people press after it must not skip the answer.
  if (!input.value && performance.now() < justTaken.enter) { justTaken.enter = 0; return; }
  s.enter(input.value);
}
// A button on the panel disappears once it is pressed. Give the keyboard back to the box.
$('plate').addEventListener('click', (e) => {
  if (side && (e.target as Element).closest('button') && (!document.activeElement || document.activeElement === document.body)) focusInput();
});
// Start typing anywhere.
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || menu.open || confirmBox.open || passport.open || stats.open) return;
  if (e.key === 'Escape') { closeCard(); return; }
  if (side && e.key.length === 1 && e.key !== ' ' && !input.hidden && document.activeElement !== input) { input.focus({ preventScroll: true }); return; }
  if (side) return;
  if (e.key.length === 1 && e.key !== ' ' && document.activeElement !== input && game?.mode === 'type' && game.status === 'playing') {
    input.focus({ preventScroll: true });
  }
});

// ---- Playing ---------------------------------------------------------------------

function foundCountry(id: string) {
  if (!game) return;
  const c = byId.get(id)!;
  slip = '';
  game.add(id);
  map.mark(id, 'found', true);
  if (map.selected === id) closeCard();
  if (game.mode === 'type') map.showFound(c); // in "Find them" you were just looking at it, and the next one is elsewhere
  save();
  refresh();
  if (game.complete || (game.mode === 'find' && !game.left)) finish();
}

map.onClick = (hit: Hit | undefined, touch, place) => {
  if (side) { side.click?.(hit, place); if (!touch) focusInput(); return; }
  if (!game || game.status === 'paused') return;
  const c = hit?.country && game.has(hit.country) ? hit.country : undefined;
  if (game.status === 'playing' && game.mode === 'find') return void answerClick(c, hit);
  if (!touch) focusInput();
  if (!hit) return closeCard();
  if (!c) {
    closeCard();
    toast(hit.country ? `${hit.name} is not in this round` : `${hit.name.replace(/\bIs\.$/, 'Islands')} is not in the quiz`);
    return;
  }
  openCard(c);
};

/** Wrong countries clicked for the one that is asked; each only costs one try. */
let missed = { of: '', ids: new Set<string>() };
function answerClick(c: Country | undefined, hit: Hit | undefined) {
  const asked = game!.asked;
  if (!c || !asked) { if (hit) toast(`${hit.name} is not in this quiz`); return; }
  if (c === asked) { play('good'); toast(`Yes, ${c.name}`, 1100); return foundCountry(c.id); }
  if (game!.found.has(c.id) || game!.failed.has(c.id)) return toast(`That's ${c.name}, already done`);
  if (missed.of !== asked.id) missed = { of: asked.id, ids: new Set() };
  if (missed.ids.has(c.id)) return toast(`That's ${c.name}, you tried it`);
  missed.ids.add(c.id);
  play('bad');
  map.mark(c.id, 'wrong');
  const here = game;
  setTimeout(() => {
    if (side || !game || game !== here || game.found.has(c.id) || game.failed.has(c.id) || game.status === 'over') return;
    map.mark(c.id, undefined);
  }, 900);
  if (game!.miss()) {
    toast(`That's ${c.name}. Here is ${asked.name}`, 2600);
    map.mark(asked.id, 'missed');
    map.turnIfHidden(asked);
    save();
    refresh();
    if (!game!.left) finish();
  } else {
    toast(`That's ${c.name}, try again`);
    save();
    refresh();
  }
}

function openCard(c: Country) {
  if (!game) return;
  const card = $('card');
  map.selected = c.id;
  map.redraw();
  card.replaceChildren(closeButton(closeCard));
  if (game.found.has(c.id) || game.status === 'over') {
    card.append(el('h2', { textContent: c.name }), el('p', { textContent: `Capital: ${c.capital}` }), el('p', { textContent: c.continent }));
  } else {
    const given = hints.get(c.id) ?? new Set();
    hints.set(c.id, given);
    card.append(el('h2', { textContent: 'Need a hint?' }));
    for (const [kind, label, value] of [['letter', 'First letter', c.name[0]], ['capital', 'Capital', c.capital]] as const) {
      const row = el('div', { className: 'hint' }, label);
      if (given.has(kind)) row.append(el('b', { textContent: value }));
      else row.append(el('button', {
        className: 'plain', textContent: 'Show',
        onclick() { given.add(kind); game!.hinted.add(c.id); save(); openCard(c); focusInput(); },
      }));
      card.append(row);
    }
  }
  card.hidden = false;
}

function closeCard() {
  $('card').hidden = true;
  map.selected = undefined;
  map.redraw();
}

/** The player pressed Pause; then the menu doesn't start the clock again. */
let byHand = false;
function setPaused(paused: boolean) {
  if (side || !game || game.status === 'over') return;
  byHand = paused;
  if (paused) game.pause(); else { store.play(game.mode); store.claim(); game.play(); }
  if (paused) { input.blur(); closeCard(); }
  save();
  refresh();
  if (!paused) focusInput();
}

function finish(gaveUp = false) {
  if (!game || game.status === 'over') return;
  game.end();
  typer.reset();
  input.blur();
  closeCard();
  if (confirmBox.open) confirmBox.close();
  const record = !game.practice && store.offerBest(game.mode, game.region, { found: game.found.size, total: game.total, ms: game.elapsed, wrong: game.wrong });
  if (!game.practice) store.write(`${game.mode}|${game.region}`, { value: game.found.size, ms: game.elapsed, wrong: game.wrong });
  if (!game.practice) store.keepRound(game.mode, { d: today(), v: game.found.size, of: game.total, ms: game.elapsed });
  save();
  for (const c of game.missed()) map.mark(c.id, 'missed');
  refresh();
  showResults(record && !gaveUp);
  if (game.region === 'World') map.reset(); else map.flyToRegion(game.region);
}

const mistakes = (n: number) => (n ? `${n} ${n === 1 ? 'mistake' : 'mistakes'}` : 'no mistakes');
function showResults(record = false) {
  if (!game) return;
  const box = $('results');
  const missed = game.missed();
  const head = el('header', {},
    closeButton(() => { box.hidden = true; layout(); }),
    el('h2', { textContent: missed.length ? (record ? 'New best score' : 'Your score') : game.wrong ? 'You got them all!' : 'A perfect round!' }),
    el('div', { className: 'big' }, String(game.found.size), el('small', { textContent: ` / ${game.total}` })),
    el('p', { textContent: [
      `Time ${clock(game.elapsed)}`,
      mistakes(game.wrong),
      game.hinted.size ? `hints on ${game.hinted.size}` : '',
    ].filter(Boolean).join(', ') }));
  const best = game.practice ? undefined : store.best(game.mode, game.region);
  if (best) head.append(el('p', { textContent: record ? (missed.length ? '' : 'Your new best.') : `Best: ${best.found} / ${best.total} in ${clock(best.ms)}${best.wrong === undefined ? '' : `, ${mistakes(best.wrong)}`}` }));
  const list = el('div', { className: 'list' });
  if (missed.length > 1 || (missed.length && game.practice)) {
    head.append(el('button', { className: 'solid', textContent: missed.length === 1 ? 'Practise it' : `Practise these ${missed.length}`, onclick: () => practise(missed) }));
  }
  if (missed.length) list.append(el('p', { textContent: `Missed ${missed.length}. Pick one to see it.` }));
  for (const k of CONTINENTS) {
    const some = missed.filter((c) => c.continent === k);
    if (!some.length) continue;
    const h = el('h3', { textContent: k });
    h.style.setProperty('--c', themes[themeName()].continents[k]);
    list.append(h, el('ul', {}, ...some.map((c) => el('li', {}, el('button', {
      onclick() { map.selected = c.id; map.flyToCountry(c); },
    }, el('span', { textContent: c.name }), el('i', { textContent: c.capital }))))));
  }
  box.replaceChildren(head, list);
  box.hidden = false;
  layout();
}

// ---- Bars and timer ----------------------------------------------------------------

const SHORT: Record<Continent, string> = {
  Africa: 'Africa', Europe: 'Europe', Asia: 'Asia', 'North America': 'N. Am.', 'South America': 'S. Am.', Oceania: 'Ocean.',
};

function buildProgress() {
  if (!game) return;
  const shown = CONTINENTS.filter((k) => game!.pool.some((c) => c.continent === k));
  $('progress').classList.toggle('single', shown.length === 1);
  $('progress').replaceChildren(...shown.map((k) => {
    const b = el('button', { title: `Go to ${k}`, onclick() { map.flyToRegion(k); focusInput(); } },
      el('span', { className: 'name' }, el('span', { className: 'long', textContent: k }), el('span', { className: 'short', textContent: SHORT[k] })),
      el('span', { className: 'count' }), el('span', { className: 'cells' }, el('i')));
    b.dataset.k = k;
    b.style.setProperty('--n', String(game!.pool.filter((c) => c.continent === k).length));
    return b;
  }));
}

function refresh() {
  if (side) return refreshSide(side);
  input.placeholder = 'Name a country';
  input.setAttribute('aria-label', input.placeholder);
  $('timer').hidden = false;
  $('verdict').hidden = true;
  $('slips').hidden = !game?.wrong;
  $('slips').textContent = mistakes(game?.wrong ?? 0);
  $('showResults').hidden = false;
  if (!game) return;
  const { status, mode } = game;
  $('scoreNow').textContent = String(game.found.size);
  $('scoreTotal').textContent = `of ${game.total}`;
  input.hidden = mode !== 'type' || status === 'over';
  input.disabled = status !== 'playing';
  $('prompt').hidden = mode !== 'find' || status === 'over';
  $('after').hidden = status !== 'over';
  $('asked').textContent = status === 'playing' ? (game.asked?.name ?? '') : '…';
  $('tries').textContent = '●'.repeat(game.tries) + '○'.repeat(TRIES - game.tries);
  $<HTMLButtonElement>('skip').disabled = status !== 'playing';
  $('skip').hidden = game.left < 2;
  $('pause').hidden = $('giveUp').hidden = status === 'over';
  $('paused').hidden = status !== 'paused' || menu.open;
  $('pausedTime').textContent = clock(game.elapsed);
  for (const b of $('progress').querySelectorAll<HTMLElement>('button')) {
    const k = b.dataset.k as Continent;
    const all = game.pool.filter((c) => c.continent === k);
    const got = all.filter((c) => game!.found.has(c.id)).length;
    b.style.setProperty('--c', themes[themeName()].continents[k]);
    b.querySelector('.count')!.textContent = `${got} of ${all.length}`;
    b.classList.toggle('full', got === all.length);
    b.querySelector<HTMLElement>('.cells i')!.style.width = `${(100 * got) / all.length}%`;
  }
  showTime();
}

function refreshSide(s: Side) {
  const v = s.view();
  $('scoreNow').textContent = v.score;
  $('scoreTotal').textContent = v.of;
  input.hidden = v.ask === undefined;
  input.disabled = false;
  // The key in question is called Go on a phone.
  if (v.ask) { const ask = touchFirst.matches ? v.ask.replace('Enter', 'Go') : v.ask; input.placeholder = ask; input.setAttribute('aria-label', ask); }
  app.classList.toggle('idle', v.ask === undefined && !v.over);
  $('prompt').hidden = $('pause').hidden = $('paused').hidden = $('showResults').hidden = true;
  $('after').hidden = !v.over;
  $('giveUp').hidden = !v.canGiveUp;
  $('slips').hidden = true;
  $('timer').hidden = s.kind === 'explore' || s.kind === 'soundings' || (s.kind === 'blend' && !v.score) || !!v.noClock;
  $('verdict').hidden = !v.over;
  $('verdict').textContent = v.said ?? verdict;
  $('again').textContent = daily ? 'Practice' : 'New game';
  keepDaily();
  showTime();
  layout();
}

function showTime() {
  if (side) {
    const { clock: left, up = false, calm = false } = side.view();
    $('timer').textContent = left !== undefined ? clock(left, !up) : clock(watch.ms());
    $('timer').classList.toggle('low', !up && !calm && left !== undefined && left <= 5000);
    return;
  }
  if (!game) return;
  $('timer').textContent = clock(game.elapsed);
  $('timer').classList.remove('low');
}

/** Rounds that never started are not worth coming back to. */
function save() { if (game && game.elapsed > 0) store.saveGame(game.save()); }

/** Leaving a round of the day, even by closing the page, is no way to get a second try. */
function keepDaily() {
  if (side && daily) store.saveDaily(daily.kind, { day: daily.day, state: side.state?.(), ms: watch.ms(), over: side.view().over, said: daily.said });
}

let ticks = 0, ticked = Date.now();
/** Hidden pages tick once a minute at worst. A longer gap means that the computer or the phone was asleep. */
const ASLEEP = 90000;
setInterval(() => {
  const gap = Date.now() - ticked;
  ticked += gap;
  if (gap > ASLEEP) { watch.skip(gap); side?.slept?.(gap); game?.sleep(gap); }
  // A match goes on without you.
  if (side) { showTime(); if (!menu.open || facing) side.tick?.(); if (++ticks % 4 === 0) keepDaily(); return; }
  if (game?.status !== 'playing') return;
  showTime();
  if (++ticks % 20 === 0) save();
}, 250);
window.addEventListener('pagehide', () => { save(); side?.wrap?.(); keepDaily(); remember(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); remember(); } });
// Enter held down is one Enter, or it would run through the pages behind the first one.
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.repeat) e.preventDefault(); }, true);

store.onTaken(() => {
  if (game?.status !== 'playing') return;
  game.pause();
  byHand = true;
  refresh();
  toast('Paused, because you are playing in another window', 5000);
});

// ---- Starting ------------------------------------------------------------------------

function load(g: Game) {
  game = g;
  slip = '';
  byHand = false;
  typer.reset();
  hints.clear();
  closeCard();
  $('results').hidden = true;
  map.clearMarks();
  map.setGame((c) => g.has(c));
  for (const id of g.found) map.mark(id, 'found');
  for (const id of g.failed) map.mark(id, 'missed');
  if (g.status === 'over') for (const c of g.missed()) map.mark(c.id, 'missed');
  buildProgress();
  refresh();
  layout();
}

/** Some games draw country shapes, which take a moment to arrive on a slow connection. */
let shapesReady = false;
/** The map didn't arrive: the next game that needs it asks for it again. */
let lost = false;
/** The game that opens as soon as it can. `asked`: in the menu, so closing the menu calls it off. */
let waiting: { kind: GameId; asked: boolean; /** For its questions, not for the map. */ trip?: boolean; open(): void } | undefined;
const needsShapes = (kind: GameId) => onMap(kind) || kind === 'route' || kind === 'outline';

/** The round of practice that is open: enough to have it back after a reload. */
interface Practice { seed: string; region: Region | FlagSet; state?: unknown; ms: number; over: boolean }
let practising: Practice | undefined;
/** Playing with friends, or about to. */
let facing = false;

/** The day on which the open game began: at midnight it stays yesterday's. */
let openedOn = today();

function openSide(kind: GameId, ofTheDay = false, friend?: string, back?: Practice) {
  waiting = undefined;
  openedOn = today();
  // A room can turn to any game, so it needs the map as well.
  if (!shapesReady && (needsShapes(kind) || (friend !== undefined && kind !== 'soundings'))) {
    waiting = { kind, asked: menu.open, open: () => openSide(kind, ofTheDay, friend, back) };
    if (lost) void loadMap();
    if (menu.open) { board.record(kind, 'Loading…'); $('best').textContent = 'Loading…'; } else toast('Loading the map…', 60000);
    return;
  }
  if (kind === 'soundings' && friend === undefined && !tripReady()) {
    const mine = waiting = { kind, asked: menu.open, trip: true, open: () => openSide(kind) };
    if (menu.open) board.record(kind, 'Loading…');
    void prepareTrip().then(() => {
      if (waiting !== mine) return;
      openSide(kind);
      refreshMenu();
      menu.close();
    }, () => {
      if (waiting !== mine) return;
      waiting = undefined;
      app.classList.remove('opening');
      refreshMenu();
      toast('The questions could not be loaded. Check your connection.', 60000, true);
    });
    return;
  }
  side?.wrap?.();
  keepDaily();
  practising = !ofTheDay && friend === undefined && kind !== 'soundings' ? back ?? { seed: newSeed(), region: whereOf(kind), ms: 0, over: false } : undefined;
  facing = friend !== undefined;
  app.classList.remove('opening');
  side?.close();
  if (game?.status === 'playing') { game.pause(); save(); }
  typer.reset();
  closeCard();
  $('results').hidden = true;
  $('plate').hidden = false;
  store.play(kind);
  app.classList.add('side');
  scene(kind, friend === undefined && onMap(kind), friend === undefined && kind === 'soundings');
  const day = today(), saved: { state?: unknown; ms: number; over: boolean; said?: string } | undefined = ofTheDay ? store.daily(kind, day) : back?.state ? back : undefined;
  daily = ofTheDay && !isBig(kind) ? { kind, day, said: saved?.said } : undefined;
  const where = ofTheDay ? 'World' : practising?.region ?? whereOf(kind);
  const host = {
    map, matcher, plate: $('plate'), region: CONTINENTS.find((k) => k === where) ?? 'World' as const, set: isFlagSet(where) ? where : undefined, draw: daily ? drawOf(daily.kind, day) : practiceOf(practising?.seed ?? newSeed()), saved: saved?.state, ending, toast, refresh, colour: (c: Pick<Country, 'continent'>) => themes[themeName()].continents[c.continent],
    flash: (good: boolean, colour?: string, mute?: boolean) => flash(good ? 'good' : 'bad', colour, mute),
    clearInput() { input.value = ''; },
    menu: () => openMenu(),
    friend, versus: () => openSide(kind, false, ''), meet: (kind: GameId, code: string) => openSide(kind, false, code), scene,
    passport: () => showPassport(),
    stats: () => showStats(kind),
  };
  side = undefined;
  input.value = '';
  // A game draws itself while it starts, before there is anything to refresh.
  let ready = false;
  watch.start(saved?.ms, saved?.over);
  watch.ofTheDay(daily?.day);
  const quiet = { ...host, refresh() { if (ready) refresh(); } };
  let s: Side;
  try { s = startSide(kind, quiet); } catch (e) {
    if (!saved) throw e;
    // What was kept of this round is damaged, or from an older version of the game: begin it again.
    console.warn(e);
    if (daily) daily.said = undefined;
    watch.start();
    s = startSide(kind, { ...quiet, saved: undefined, draw: daily ? drawOf(daily.kind, day) : practiceOf(practising?.seed ?? newSeed()) });
  }
  ready = true;
  side = s;
  remember();
  refresh();
  focusInput();
}

/** Which game is on, and whether the map or a page is in view. */
function scene(kind: GameId, mapped: boolean, own = false) {
  const changed = app.classList.contains('page') === mapped;
  app.classList.toggle('page', !mapped);
  app.classList.toggle('trekking', own);
  $('plate').dataset.kind = app.dataset.kind = kind;
  if (changed && side) layout();
}

/** The end of a round of the day. */
function ending(squares: string, said: string): HTMLElement[] {
  if (!daily) return [];
  daily.said = said;
  const name = GAMES.find((g) => g.id === daily!.kind)!.name;
  const text = [`Geografino Assassino, ${name}, ${daily.day}`, `${said}, ${clock(watch.ms())}`, squares].filter(Boolean).join('\n');
  return [el('div', { className: 'ending' }, ...(squares ? [el('p', { className: 'squares', textContent: squares })] : []),
    el('p', { textContent: daily.day === today() ? 'That was today’s round. A new one tomorrow.' : 'That was the round of the day before. Today’s is ready.' }), copyButton(text, 'solid'), el('button', { type: 'button', className: 'plain', textContent: 'My stats', onclick: () => showStats(daily?.kind) }))];
}

/** So that reloading the page comes back to the same game. */
interface Open { /** The front page, with this game at the front. */ menu?: GameId; kind?: GameId; daily?: boolean; /** The day it was. */ day?: string; /** At the door of a room. */ friend?: boolean; practice?: Practice }
function remember() {
  const open: Open = {
    menu: menu.open ? inFront : undefined, kind: side?.kind ?? (underway() ? game!.mode : undefined), daily: !!daily, day: daily?.day ?? openedOn, friend: side && facing,
    practice: side && practising ? { ...practising, state: side.state?.(), ms: watch.ms(), over: side.view().over } : undefined,
  };
  try { sessionStorage.setItem('geografino.open', JSON.stringify(open)); } catch { /* blocked storage */ }
}
function remembered(): Open {
  try {
    const open = JSON.parse(sessionStorage.getItem('geografino.open') ?? '{}') as Open, known = (id?: GameId) => GAMES.some((g) => g.id === id);
    return { ...open, menu: known(open.menu) ? open.menu : undefined, kind: known(open.kind) ? open.kind : undefined };
  } catch { return {}; }
}

function closeSide() {
  hush();
  side?.wrap?.();
  keepDaily();
  side?.close();
  side = daily = practising = undefined;
  input.value = '';
  $('plate').hidden = true;
  $('plate').replaceChildren();
  app.classList.remove('side', 'page', 'trekking', 'idle');
  if (game) load(game);
}

/** A round of just these countries. */
function practise(some: Country[]) {
  const g = Game.fresh(game?.mode ?? 'type', 'World', some.map((c) => c.id));
  load(g);
  store.play(g.mode);
  store.claim();
  g.play();
  save();
  refresh();
  const one = some.every((c) => c.continent === some[0].continent);
  if (one) map.flyToRegion(some[0].continent); else map.reset();
  focusInput();
}

const regionSize = (r: string) => (isFlagSet(r) ? FLAG_SETS[r].length : countries.filter((c) => r === 'World' || c.continent === r).length);

for (const [value, label] of [['World', 'The whole world'], ...CONTINENTS.map((k) => [k, k]), ...Object.keys(FLAG_SETS).map((k) => [k, k])] as [Region | FlagSet, string][]) {
    const radio = el('input', { type: 'radio', name: 'region', value });
    radio.addEventListener('change', () => { settings.flagSet = isFlagSet(value) ? value : undefined; settings.region = isFlagSet(value) ? 'World' : value; store.saveSettings(settings); refreshMenu(); });
    const item = el('label', {}, radio, el('span', { textContent: label }));
    item.append(el('em', { textContent: String(regionSize(value)) }));
    if (isFlagSet(value)) item.style.gridColumn = '1 / -1'; else if (value !== 'World') item.style.setProperty('--c', themes.light.continents[value]);
    $('regionChoice').append(item);
}

const withFriends = (id: GameId) => canMeet && (id === 'soundings' || canDuel(id));
const needsSetup = (id: GameId) => isBig(id) || id === 'capitals' || id === 'flags' || id === 'outline';
const board = new Board($('board'), themes[themeName()], (id) => {
  settings.mode = id;
  store.saveSettings(settings);
  if (!needsSetup(id) && !DAILY.has(id) && !withFriends(id)) return startChosen();
  refreshMenu();
  $('setup').hidden = false;
  $(DAILY.has(id) ? 'today' : 'start').focus({ preventScroll: true });
});
/** The game at the front of the front page. */
let inFront: GameId = settings.mode;
board.onShow = (id) => { inFront = id; };
board.onDay = () => { refreshMenu(); if (menu.open) toast('Midnight: a new day of games'); };
/** The player no longer wants the game that is still loading. */
function callOff() { if (waiting?.asked) { waiting = undefined; refreshMenu(); } }
const closeSetup = () => { if ($('setup').hidden) return false; $('setup').hidden = true; callOff(); board.focus(); return true; };
$('closeSetup').onclick = closeSetup;

/** What the menu and the setup panel say about your best result. */
function bestText(id: GameId): string {
  if (isBig(id)) {
    const best = store.best(id, settings.region);
    return best ? `Best: ${best.found} / ${best.total} in ${clock(best.ms)}${best.wrong === undefined ? '' : `, ${mistakes(best.wrong)}`}` : '';
  }
  if (id === 'blend') {
    const [normal, hard] = [store.record(blendRecord('normal')), store.record(blendRecord('hard'))];
    const said = [normal === undefined ? '' : `${normal} / ${BLENDED} on normal`, hard === undefined ? '' : `${hard} / ${BLENDED} on hard`].filter(Boolean).join(', ');
    return said && `Best: ${said}`;
  }
  const record = store.record(needsSetup(id) ? `${id}|${whereOf(id)}` : id);
  const unit: Partial<Record<GameId, string>> = { soundings: ` / ${FARTHEST.toLocaleString('en')} km`, heat: record === 1 ? ' guess' : ' guesses, 1 is the best possible', size: ` / ${STREAK} in a row`, clock: ` / ${SOLVED.toLocaleString('en')} points`, ghosts: ` / ${HAUNTED}`, capitals: ' / 10', flags: ' / 10', outline: ' / 10' };
  if (id === 'route' && record !== undefined) return record ? `Best: ${record} more than the shortest way` : 'Best: the shortest way';
  return record === undefined ? '' : `Best: ${(id === 'size' ? Math.min(STREAK, record) : record).toLocaleString('en')}${unit[id] ?? ''}`;
}

function refreshMenu() {
  const { mode } = settings;
  const chosen = GAMES.find((g) => g.id === mode)!;
  $('chosenName').textContent = chosen.name;
  $('chosenText').textContent = chosen.text;
  $('best').textContent = bestText(mode);
  const now = DAILY.has(mode) ? store.daily(mode, today()) : undefined;
  $('daily').hidden = !DAILY.has(mode);
  $('friend').hidden = !withFriends(mode);
  $('regionChoice').hidden = !needsSetup(mode);
  $('today').textContent = now?.over ? 'See today’s result' : now ? 'Go on with today’s round' : 'Today’s round';
  $('todayText').textContent = now?.over ? `Done: ${now.said}. A new one tomorrow.` : 'The same for everyone today, so you can compare with friends. You get one try.';
  const trip = store.trip();
  $('start').textContent = DAILY.has(mode) ? 'Practice' : mode !== 'soundings' ? 'Start' : trip?.day === today() && trip.results.length >= STOPS ? 'See today’s trip' : 'Today’s trip';
  $('start').className = DAILY.has(mode) ? 'text' : 'solid';
  // The Flags game has more to it than countries.
  for (const radio of document.querySelectorAll<HTMLInputElement>('#regionChoice input')) {
    const set = isFlagSet(radio.value), n = mode === 'flags' && !set ? flagged(radio.value as Region).flat().length : regionSize(radio.value);
    radio.checked = radio.value === whereOf(mode);
    radio.parentElement!.hidden = set && mode !== 'flags';
    radio.parentElement!.querySelector('em')!.textContent = String(n);
  }
  const played = store.played();
  board.setPlayed(played);
  const rounds = GAMES.filter((g) => DAILY.has(g.id) || g.id === 'soundings').map((g) => g.id);
  board.setLeft(rounds.filter((id) => (id === 'soundings' ? !(trip?.day === today() && trip.results.length >= STOPS) : !store.daily(id, today())?.over)), rounds.length);
  for (const g of GAMES) board.record(g.id, [store.daily(g.id, today())?.over ? `Today: ${store.daily(g.id, today())!.said}` : '', bestText(g.id) || (played.has(g.id) ? '' : 'Not played yet')].filter(Boolean).join('. '));
  const running = underway() && isBig(mode);
  $('resumeSaved').hidden = !running;
  $('cancelMenu').hidden = !underway() && !side;
  $('warning').hidden = !running || !game!.found.size;
  $('warning').textContent = running ? `Starting a new game drops the saved one (${game!.found.size} of ${game!.total}).` : '';
}

const underway = () => !!game && game.status !== 'over' && game.elapsed > 0;

/** A new visit starts at the menu, on today's trip, while that is still to be made. A refresh doesn't count as a visit. */
const visit = newVisit();
let greet = visit && !(store.trip()?.day === today() && store.trip()!.results.length >= STOPS);
function newVisit() {
  try {
    if (sessionStorage.getItem('here')) return false;
    sessionStorage.setItem('here', '1');
    return true;
  } catch { return false; }
}
function openMenu(front?: GameId) {
  hold(true);
  // A game that was still loading after a refresh would open over the menu.
  if (waiting && !waiting.asked) { waiting = undefined; app.classList.remove('opening'); toast('', 0); }
  if (!side && game && game.status === 'playing') { game.pause(); save(); }
  side?.wrap?.();
  keepDaily();
  side?.pause?.(true);
  watch.hold(true);
  $('setup').hidden = true;
  refreshMenu();
  menu.showModal();
  board.run(true, front ?? (greet ? 'soundings' : settings.mode), !!front);
  greet = false;
  board.focus();
  layout();
  refresh();
}
// Closing the menu, also with Escape, goes back to the game that was running.
menu.addEventListener('close', () => {
  hold(false);
  board.run(false);
  app.append($('toast'));
  callOff();
  layout();
  refresh();
  if (side) { watch.hold(false); side.pause?.(false); focusInput(); return; }
  if (underway()) { if (game!.status === 'paused' && !byHand) setPaused(false); }
  // There is nothing behind the menu yet. Some browsers let Escape through all the same.
  else if (!waiting && game?.status === 'paused') openMenu();
});
menu.addEventListener('cancel', (e) => { if (closeSetup() || (!side && (!game || (game.status !== 'over' && !underway())))) e.preventDefault(); });

function startChosen(ofTheDay = false) {
  if (!isBig(settings.mode)) {
    openSide(settings.mode, ofTheDay);
    if (!waiting) menu.close();
    return;
  }
  if (side) closeSide();
  waiting = undefined;
  app.classList.remove('opening');
  const g = Game.fresh(settings.mode, settings.region);
  load(g);
  store.play(g.mode);
  store.claim();
  g.play();
  menu.close();
  layout();
  save();
  refresh();
  if (g.region === 'World') map.reset(); else map.flyToRegion(g.region);
  if (g.mode === 'type') input.focus({ preventScroll: true });
}
$('start').onclick = () => startChosen();
$('today').onclick = () => startChosen(true);
$('friend').onclick = () => { store.saveSettings(settings); openSide(settings.mode, false, ''); refreshMenu(); if (!waiting) menu.close(); };
$('cancelMenu').onclick = () => menu.close();
$('resumeSaved').onclick = () => { if (side) closeSide(); byHand = false; menu.close(); };
$('menuButton').onclick = () => openMenu();
const passport = $<HTMLDialogElement>('passport');
function showPassport() {
  fillPassport(passport, (id) => { if (!menu.open) openMenu(); board.aim(id); board.focus(); });
  passport.showModal();
  passport.focus(); // not the name: that would open the keyboard of a phone
}
$('openPassport').onclick = showPassport;
const stats = $<HTMLDialogElement>('stats');
function showStats(id: GameId = settings.mode) {
  fillStats(stats, id === 'explore' ? 'soundings' : id, (g) => { if (!menu.open) openMenu(); board.aim(g); board.focus(); });
  stats.showModal();
  stats.focus();
}
$('openStats').onclick = () => showStats();
stats.addEventListener('click', (e) => { if (e.target === stats) stats.close(); });
passport.addEventListener('click', (e) => { if (e.target === passport) passport.close(); }); // beside the pages
$('again').onclick = () => { if (side && !isBig(side.kind)) openSide(side.kind); else openMenu(); };
$('showResults').onclick = () => showResults();
$('pause').onclick = () => setPaused(game?.status === 'playing');
$('resume').onclick = () => setPaused(false);
$('skip').onclick = () => { game?.skip(); save(); refresh(); };
let heldUp = false;
$('giveUp').onclick = () => {
  if (side) {
    if (!side.giveUp) return;
    $('confirmText').textContent = 'You will see the answer, and the round is over.';
    watch.hold(true);
    confirmBox.showModal();
    $('keepPlaying').focus();
    return;
  }
  if (!game) return;
  $('confirmText').textContent = `You have ${game.found.size} of ${game.total}. The ones you missed will be shown on the map.`;
  heldUp = game.status === 'playing';
  if (heldUp) game.pause();
  confirmBox.showModal();
  $('keepPlaying').focus();
};
$('keepPlaying').onclick = () => confirmBox.close();
// Also after Escape. The clock stood still while the question was open.
confirmBox.addEventListener('close', () => { if (side) watch.hold(false); if (heldUp && game?.status === 'paused') game.play(); heldUp = false; refresh(); focusInput(); });
$('confirmGiveUp').onclick = () => { if (side) side.giveUp?.(); else finish(true); confirmBox.close(); };

$('zoomIn').onclick = () => { map.zoomBy(1.8); focusInput(); };
$('zoomOut').onclick = () => { map.zoomBy(1 / 1.8); focusInput(); };
$('reset').onclick = () => { map.reset(); focusInput(); };
function showProjection() {
  const globe = settings.projection === 'globe';
  app.classList.toggle('globe', globe);
  $('projection').title = globe ? 'Show flat map' : 'Show globe';
  $('projection').setAttribute('aria-label', $('projection').title);
  map.setMode(settings.projection);
}
$('projection').onclick = () => {
  settings.projection = settings.projection === 'flat' ? 'globe' : 'flat';
  store.saveSettings(settings);
  showProjection();
  focusInput();
};
const paintBoard = () => board.build(map, themes[themeName()]);
function applyTheme() {
  document.documentElement.dataset.theme = themeName();
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', themes[themeName()].space);
  map.setPalette(themes[themeName()]);
  if (map.polysOf('FRA').length) paintBoard();
  refresh();
}
soundSwitch($('sound') as HTMLButtonElement);
$('theme').onclick = () => {
  settings.theme = themeName() === 'dark' ? 'light' : 'dark';
  store.saveSettings(settings);
  applyTheme();
  if (!$('results').hidden) showResults();
  focusInput();
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

applyTheme();
store.keepOldRounds(STOPS);
const saved = store.game();
function lastGame(): Game | undefined {
  try { return saved && new Game(saved); } catch (e) { console.warn(e); return undefined; } // damaged, so begin again
}
load(lastGame() ?? Game.fresh(bigMode(), settings.region));
showProjection();
layout();
map.reset();
const reopen = remembered();
const invited = () => /^#(duel|party)=(\w{4})$/i.exec(location.hash);
/** Somebody opened a friend's link. */
function acceptInvite(): boolean {
  const [, what, letters] = invited() ?? [], code = letters?.toUpperCase(), party = what?.toLowerCase() === 'party';
  if (!code || !canMeet) return false;
  history.replaceState(history.state, '', location.pathname + location.search);
  if (side && facing && (party ? keptParty() : kept())?.code === code) { menu.close(); return true; } // already in that room
  menu.close();
  openSide(party ? 'soundings' : kept()?.game ?? 'blend', false, code);
  if (waiting) app.classList.add('opening');
  return true;
}
window.addEventListener('hashchange', acceptInvite);
if (acceptInvite()) { /* straight to the room */ } else if (visit) openMenu();
else if (keptParty() && canMeet) openSide('soundings', false, keptParty()!.code);
else if (kept()) {
  openSide(kept()!.game, false, kept()!.code);
  if (waiting) app.classList.add('opening');
} else if (reopen.menu) openMenu(reopen.menu);
else if (reopen.kind && (reopen.daily || (reopen.kind === 'soundings' && !reopen.friend)) && reopen.day !== today()) openMenu(reopen.kind); // a new day: its round begins when the player says so
else if (reopen.kind && (!isBig(reopen.kind) || reopen.friend)) {
  openSide(reopen.kind, !!reopen.daily, reopen.friend ? '' : undefined, reopen.practice);
  if (waiting) app.classList.add('opening');
} else if (!saved || (game!.status !== 'over' && !game!.found.size && reopen.kind !== game!.mode)) openMenu();
else if (game!.status === 'over') showResults();

// Tapping a button of a game takes the cursor out of the answer, and with it the keyboard of a phone.
$('plate').addEventListener('mousedown', (e) => {
  if (touchFirst.matches && document.activeElement instanceof HTMLInputElement && (e.target as Element).closest('button')) e.preventDefault();
});
window.addEventListener('resize', layout);
window.visualViewport?.addEventListener('resize', layout);
new ResizeObserver(layout).observe($('bar'));

async function loadMap() {
  lost = false;
  try {
    // The coarse map first, so something shows quickly; then the detail.
    for (const n of [0, 3, 1, 2] as const) {
      const level = await loadLevel(n);
      map.setLevel(n, level);
      if (n !== 2) board.setLevel(n, level); // the menu never zooms in that far
      if (n === 3) paintBoard();
    }
    shapesReady = true;
    void prepareTrip().catch(() => {}); // so that the trip starts at once
    if (waiting && !waiting.trip) { toast('', 0); waiting.open(); refreshMenu(); menu.close(); }
  } catch (e) {
    console.error(e);
    waiting = undefined;
    app.classList.remove('opening');
    refreshMenu();
    lost = true;
    toast('The map could not be loaded. Check your connection.', 60000, true);
  }
}
void loadMap();

countVisit();
if (!store.keeps()) toast('This browser keeps nothing: your scores are gone when you close the page', 8000);

if (import.meta.env.DEV) {
  const { makeBench } = await import('./bench');
  Object.assign(window, { map, board, getGame: () => game, bench: makeBench(map) });
}
