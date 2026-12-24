// The pages of a match against a friend: the door, the room and the result. The rules are in duel.ts, the games in duels/.
import type { Arena, Ring, Stage } from './arena';
import { desk, type Desk } from './desk';
import { el } from './dom';
import { Referee, madeOf, newCode, offer, questionsOf, readCode, scoreOf, type Match, type Message, type Player, type Who } from './duel';
import { ARENAS } from './duels';
import { GAMES, type GameId } from './menu';
import { connect, type Line } from './online';
import { button, plural, type Side, type SideHost } from './side';
import { store } from './storage';

/** Kept until the room is left, so that reloading the page doesn't end the match. */
interface Kept { code: string; me: Player; game: GameId; /** Only the referee has it. */ match?: Match; /** Your wrong answers to one question, and when it came up. */ tried?: { no: number; at: number; list: string[]; since: number } }
const KEY = 'geografino.duel';
const keep = (k?: Kept) => { try { if (k) sessionStorage.setItem(KEY, JSON.stringify(k)); else sessionStorage.removeItem(KEY); } catch { /* blocked storage */ } };
export const kept = (): Kept | undefined => {
  try { const k = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Kept | null; return k && k.game in ARENAS ? k : undefined; } catch { return undefined; }
};

/** Who you were in the last room you joined: after closing the tab the link has to bring you back to your own seat. */
const SEAT = 'geografino.seat';
const seat = (code: string): string | undefined => { try { const s = JSON.parse(localStorage.getItem(SEAT) ?? 'null') as { code: string; id: string } | null; return s?.code === code ? s.id : undefined; } catch { return undefined; } };
const sit = (code: string, id: string) => { try { localStorage.setItem(SEAT, JSON.stringify({ code, id })); } catch { /* blocked storage */ } };

const BEAT = 3000, LOST = 10000, KNOCKS = 8000, AGAIN = 900;
const nameOfGame = (id: string) => GAMES.find((g) => g.id === id)?.name ?? id;

/** `invited`: the code of a friend's room, or nothing to choose what to do. */
export function versus(first: GameId, host: SideHost, invited?: string): Side {
  const { plate, map } = host;
  let game = first;
  let typed = invited ?? '';
  let line: Line | undefined, referee: Referee | undefined, match: Match | undefined, list: unknown[] = [];
  let me: Player = { id: Math.random().toString(36).slice(2), name: store.name() }, code = '';
  let left = 0, last = performance.now(), beat = 0, heard = 0, knocking = 0, closed = false, lost = false, hostGone = false;
  /** By the clock on the wall, which goes on while the page reloads. */
  let shownAt = 0;
  /** Messages to the referee that may have got lost: sent again until the match shows them. */
  let outbox: Exclude<Message, { t: 'match' }>[] = [], posted = 0;
  let drawn = '', tried: string[] = [], pending = new Set<string>(), sent = false;
  let stage: Stage | undefined, book: Desk | undefined, calls = 0;
  const arena = (): Arena => ARENAS[game]!;
  const score = (): [number, number] => (match ? scoreOf(arena().rules, list, match) : [0, 0]);
  const mine = (): Who => (referee ? 0 : 1);
  const other = () => match?.players[1 - mine()]?.name ?? 'Your friend';
  const over = () => match?.phase === 'over' || hostGone;
  const misses = () => Math.max(match?.wrong[mine()] ?? 0, tried.length);
  const can = () => match?.phase === 'play' && !hostGone && misses() < arena().rules.tries && (left > 0 || !arena().rules.time(list[match.at], match.option)) && !match.on[mine()] && !match.given[match.at]?.[mine()] && !sent;
  const remember = () => { if (code) keep({ code, me, game, ...(referee && match ? { match: referee.match } : {}), ...(match ? { tried: { no: match.no, at: match.at, list: tried, since: shownAt } } : {}) }); };

  /** The notebook, for the pages around the match and for the games that happen in it. */
  function table(): Desk {
    if (!book || !plate.querySelector('.desktop')) book = desk(plate);
    return book;
  }
  /** Whether the map is in view, or the notebook is. */
  function scene(onMap: boolean, own = false) {
    host.scene(game, onMap, own);
    if (!onMap && !own) table();
  }
  function endStage() {
    if (!stage) return;
    const s = stage;
    stage = undefined;
    if (arena().onMap) { map.clearMarks(); map.pins = []; map.selected = undefined; }
    s.close?.();
  }

  // ---- The door ----------------------------------------------------------------------
  function shut() {
    calls++;
    endStage();
    keep();
    line?.close();
    line = undefined; referee = undefined; match = undefined; knocking = 0; outbox = []; drawn = ''; lost = hostGone = false; heard = 0;
  }
  function door(problem = '') {
    if (problem) invited = undefined; // then show everything there is to do
    shut();
    code = '';
    scene(false);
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
    const a = arena(), cover = !invited && a.cover?.(host);
    table().open([el('p', { className: 'step', textContent: 'Against a friend' }), cover || el('div', { className: 'room words' }, invited ? invited : nameOfGame(game))], [
      el('h2', { textContent: invited ? 'You are invited' : nameOfGame(game) }),
      ...(problem ? [el('p', { className: 'problem', textContent: problem })] : []),
      // An invitation doesn't say which game it is for; the room does.
      el('p', { textContent: invited ? 'A friend wants to play against you. Write your name and join.' : a.invite }),
      el('label', { className: 'who' }, el('span', { textContent: 'Your name' }), name),
      ...(invited ? [joining] : [el('h3', { textContent: 'Open a room' }), choices(game, (option) => { named(); void open(option); }), el('h3', { textContent: 'Or join your friend' }), joining])], true);
    host.refresh();
  }
  const choices = (id: string, choose: (option: string) => void) => el('div', { className: 'levels' }, ...ARENAS[id]!.options(host).map((o) => {
    const b = button('', () => choose(o.id), 'level');
    b.append(el('b', { textContent: o.name }), el('span', { textContent: o.text }));
    return b;
  }));
  async function dial(c: string) {
    code = c;
    const call = ++calls;
    try {
      const l = await connect(c, (m) => { if (call === calls) hear(m as Message); }, () => { if (!closed && !lost && call === calls) draw(); });
      if (closed || call !== calls) return l.close(); // left in the meantime
      line = l;
    } catch (e) { console.warn(e); if (call === calls && !closed) door('The connection did not work. Check your internet and try again.'); }
  }
  async function open(option: string, from?: Match) {
    referee = new Referee((id) => ARENAS[id]?.rules, from ?? { game, option, host: me });
    code = code || newCode();
    if (from) heard = performance.now(); // they were here a moment ago
    take(referee.match);
    if (!referee) return; // it could not be read any more
    await dial(code);
  }
  async function enter(c: string) {
    knocking = performance.now();
    typed = c;
    code = c;
    me.id = seat(c) ?? me.id;
    sit(c, me.id);
    keep({ code: c, me, game, tried: kept()?.tried });
    scene(false);
    knock('One moment.');
    host.refresh();
    await dial(c);
    line?.send({ t: 'hello', ...me } satisfies Message);
  }

  let knocked = '';
  function knock(text: string) {
    if (knocked === text && plate.querySelector('.knock')) return;
    knocked = text;
    table().open([el('p', { className: 'step', textContent: 'Against a friend' }), el('div', { className: 'room' }, code)], [el('h2', { textContent: 'Looking for the room' }), el('p', { className: 'knock', textContent: text }),
      button('Cancel', () => { invited = undefined; door(); }, 'plain')], false);
  }

  // ---- Messages ----------------------------------------------------------------------
  const tell = () => { if (referee) { line?.send({ t: 'match', match: referee.match } satisfies Message); beat = performance.now(); } };
  /** To the referee, who may be here. */
  /** Whether the referee has dealt with a message. */
  function arrived(m: Message, now: Match): boolean {
    if (m.t === 'guess') {
      if (m.no !== now.no || m.at !== now.at || now.phase !== 'play' || now.given[now.at]?.[1] || now.missed[1].includes(m.answer)) return true;
      const prize = arena().rules.judge(list[now.at], m.answer);
      return prize !== undefined && !!now.won[now.at]?.[prize];
    }
    if (m.t === 'on') return m.no !== now.no || m.at !== now.at || m.phase !== now.phase || now.on[1] || (m.next ?? '') !== offer(now) && now.phase === 'over';
    if (m.t === 'pick') return m.no !== now.no || now.phase !== 'over' || now.gone !== undefined || !!now.next;
    return true;
  }
  function say(m: Message): boolean {
    if (!referee) {
      if (m.t !== 'match') outbox.push(m);
      if (!line?.up) host.toast('No connection just now. It is sent as soon as there is one.', 2600); else line.send(m);
      posted = performance.now();
      return true;
    }
    if (referee.hear(m).changed) { take(referee.match); tell(); }
    return true;
  }
  function hear(m: Message) {
    if (closed || !m || typeof m !== 'object' || (m.t === 'match' && !(m.match && Array.isArray(m.match.players) && Array.isArray(m.match.won) && Array.isArray(m.match.missed)))) return;
    step(); // a hidden tab has slow timers, but messages come through
    if (m.t === 'full') { if (m.to === me.id) door('This room already has two players.'); return; }
    // Only what comes from the other player shows that they are still there.
    if (m.t === 'match' ? !referee : match?.players.some((p) => p.id === m.id && p.id !== me.id)) {
      heard = performance.now();
      if (lost) { lost = false; drawn = ''; draw(); }
    }
    if (referee) {
      const { changed, full } = referee.hear(m, lost);
      if (full) line?.send({ t: 'full', to: full } satisfies Message);
      if (changed) { heard = performance.now(); lost = false; take(referee.match); tell(); }
      return;
    }
    if (m.t === 'bye' && match && m.id === match.players[0].id) { hostGone = true; drawn = ''; return draw(true); }
    if (m.t !== 'match' || !m.match.players.some((p) => p.id === me.id) || (match && m.match.n < match.n)) return;
    hostGone = false;
    take(m.match);
  }
  /** The newest state of the match. */
  function take(next: Match) {
    const old = match;
    /** Two versions of the game can't play each other. */
    const differ = () => { leave(); door('You two have different versions of the game. Both reload the page, then try again.'); };
    let dealt = list;
    if (!(next.game in ARENAS)) return differ();
    if (next.seed && (!old || old.no !== next.no)) {
      const { rules } = ARENAS[next.game]!;
      try { dealt = questionsOf(rules, next); } catch (e) { console.warn(e); return differ(); }
      if (madeOf(rules, dealt) !== next.made) return differ();
    }
    const fresh = !old || old.no !== next.no || old.at !== next.at || (old.phase !== next.phase && next.phase === 'play');
    if (fresh) { endStage(); tried = []; pending.clear(); sent = false; host.clearInput(); }
    match = structuredClone(next);
    game = match.game as GameId;
    knocking = 0;
    left = match.left;
    if (dealt !== list) {
      list = dealt;
      void arena().prepare?.(list).then(() => { if (!closed && list === dealt && match) { drawn = ''; draw(); } });
    }
    outbox = outbox.filter((m) => !arrived(m, match!));
    if (match.phase === 'play' && fresh) shownAt = Date.now();
    if (!old) { // after a reload: what was tried before
      const t = kept()?.tried;
      if (t && t.no === match.no && t.at === match.at) { tried = [...t.list]; shownAt = t.since; }
    }
    if ((match.phase === 'play' || match.phase === 'shown') && !stage) {
      scene(!!arena().onMap, arena().own);
      if (arena().onMap) { map.clearMarks(); map.pins = []; map.selected = undefined; map.setGame(() => true); map.reset(); }
      const s = arena().play(ring());
      if (closed) return;
      stage = s;
    }
    remember();
    if (!fresh && old) news(old, match);
    draw(fresh || (old!.phase !== match.phase && match.phase === 'over'));
  }
  /** What just happened to the prizes. */
  function news(old: Match, now: Match) {
    if (old.at !== now.at || old.no !== now.no) return;
    const before = old.won[now.at] ?? {}, a = arena();
    let good = false;
    const theirs: string[] = [];
    for (const [prize, w] of Object.entries(now.won[now.at] ?? {})) {
      if (before[prize]) continue;
      if (w.by === mine()) { good = true; continue; }
      const what = a.prize?.(list[now.at], prize, w.id);
      if (what) theirs.push(what);
    }
    if (good && !a.own) host.flash(true);
    if (theirs.length) host.toast(`${other()} got ${theirs.join(' and ')}`, 2400);
  }

  // ---- The match ---------------------------------------------------------------------
  function ring(): Ring {
    const no = match!.no, at = match!.at, q = list[at];
    const live = () => match?.no === no && match.at === at;
    return {
      host, q, at,
      get table() { return table(); },
      get count() { return list.length; },
      get option() { return match!.option; },
      get shown() { return !live() || match!.phase !== 'play'; },
      get can() { return live() && can(); },
      get other() { return other(); },
      get us() { return mine(); },
      get score() { return score(); },
      get won() { return match?.won[at] ?? {}; },
      get missed() { return live() && match!.phase !== 'play' ? match!.missed[1 - mine()] : []; },
      get given() { return match?.given[at] ?? [null, null]; },
      get tried() { return tried; },
      get left() { return Math.max(0, arena().rules.tries - misses()); },
      get clock() { return left; },
      answer(answer, name = answer, quiet = false) {
        if (!live() || !can()) return 'no';
        const { rules } = arena(), guess: Message = { t: 'guess', id: me.id, no, at, answer, ms: Date.now() - shownAt };
        if (rules.measure) {
          if (!say(guess)) return 'no';
          sent = true;
          draw();
          return 'sent';
        }
        const prize = rules.judge(q, answer);
        if (prize !== undefined) {
          const taken = match!.won[at]?.[prize];
          if (taken) {
            if (!quiet) { host.flash(false); host.toast(taken.by === mine() ? 'You already have that one' : `${other()} already has that one`); }
            return 'taken';
          }
          if (pending.has(prize)) return 'again'; // on its way to the referee
          if (!say(guess)) return 'no';
          pending.add(prize);
          return 'right';
        }
        if (tried.includes(answer)) { if (!quiet) { host.flash(false); host.toast(`You tried ${name}`); } return 'again'; }
        if (!say(guess)) return 'no';
        if (!live()) return 'wrong'; // that was the end of the question
        tried.push(answer);
        remember();
        if (!quiet) { host.flash(false); host.toast(`Not ${name}`); }
        draw();
        return 'wrong';
      },
      on,
      foot(task) {
        const m = match!, shown = m.phase !== 'play', { rules } = arena(), out = misses() >= rules.tries, going = m.on[mine()], given = sent || !!m.given[at]?.[mine()];
        const tries = rules.tries === 1 ? ' One try.' : rules.tries < 10 ? ` ${plural(rules.tries - misses(), 'wrong guess', 'wrong guesses')} left.` : '';
        const text = lost ? `The connection to ${other()} is gone. They can still come back.`
          : shown ? (going ? `Waiting for ${other()}.` : at + 1 < list.length ? 'The next one comes by itself.' : 'The result comes by itself.')
            : out ? `${rules.tries === 1 ? 'That was wrong.' : 'No guesses left.'} ${other()} can still go on.` : given ? `Waiting for ${other()}.` : going ? `You are done with this one. ${other()} can still go on.` : `${m.on[1 - mine()] ? `${other()} gave up. ` : ''}${task}${tries}`;
        if (lost) return [el('p', { className: 'problem', textContent: text }), button('Stop and see the result', stop, 'plain')];
        return [el('p', { className: 'task', textContent: text }), ...(going || (!shown && (out || given)) ? [] : [shown ? button('I’m ready', on, 'plain') : surrender()])];
      },
    };
  }
  /** A match without a time limit may be an hour's work: one stray click must not end it. */
  let sure = 0;
  function surrender() {
    const long = !arena().rules.time(list[match!.at], match!.option), asked = performance.now() < sure;
    return button(long && asked ? 'Press again to give up' : list.length === 1 ? 'I give up' : 'I give up on this one', () => {
      const now = performance.now();
      if (!long || (now < sure && now > sure - 3500)) { sure = 0; return on(); }
      if (now < sure) return; // the second half of a double click
      sure = now + 4000;
      const redraw = () => { drawn = ''; draw(); };
      redraw();
      setTimeout(redraw, 4050);
    }, 'plain');
  }
  function on() { if (match) say({ t: 'on', id: me.id, no: match.no, at: match.at, phase: match.phase, next: offer(match) }); }
  /** Without the other one there is nothing to wait for. */
  function stop() {
    if (referee) { referee.stop(); take(referee.match); tell(); } else { hostGone = true; drawn = ''; draw(true); }
  }
  function draw(turn = false) {
    if (closed || !match) return;
    const m = match, key = JSON.stringify([{ ...m, n: 0, left: 0 }, hostGone, lost, tried.length, sent, line?.up]);
    if (key === drawn && !turn) return host.refresh();
    drawn = key;
    if (over()) { endStage(); scene(false); result(turn); } else if (m.phase === 'lobby') { scene(false); room(); } else if (m.phase === 'ready') {
      scene(false);
      table().open([el('p', { className: 'step', textContent: `Room ${code}` }), el('div', { className: 'room' }, 'Ready?')],
        [el('h2', { textContent: `You against ${other()}` }), el('p', { textContent: `${nameOfGame(game)}, ${arena().optionName(m.option)}.` }), el('p', { textContent: arena().brief(list) })], turn);
    } else stage?.draw(turn);
    host.refresh();
  }
  function room() {
    const link = `${location.origin}${location.pathname}#duel=${code}`, share = button('Send the link', async () => {
      try {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ text: `${nameOfGame(game)}, you against me:`, url: link });
        await navigator.clipboard.writeText(link);
        share.textContent = 'Link copied';
      } catch (e) { if ((e as Error).name !== 'AbortError') host.toast(`Tell your friend the code: ${code}`, 4000); }
    });
    if (!matchMedia('(pointer: coarse)').matches) share.textContent = 'Copy the link';
    table().open([el('p', { className: 'step', textContent: `${nameOfGame(game)}, ${arena().optionName(match!.option)}` }), el('div', { className: 'room' }, code)], [
      el('h2', { textContent: 'Waiting for your friend' }),
      el('p', { textContent: 'Send them the link, or tell them the four letters. The match starts as soon as they join, so keep this page open.' }),
      ...(line && !line.up ? [el('p', { className: 'problem', textContent: 'Connecting…' })] : []),
      share, button('Close the room', () => { invited = undefined; typed = ''; door(); }, 'plain')], true);
  }
  let choosing = '';
  function result(turn: boolean) {
    const m = match!, p = score(), [us, them] = [p[mine()], p[1 - mine()]], gone = hostGone || m.gone !== undefined, going = m.on[mine()], theirs = m.on[1 - mine()];
    const wish = m.next && !(m.next.game === m.game && m.next.option === m.option) ? `${nameOfGame(m.next.game)}, ${ARENAS[m.next.game]?.optionName(m.next.option) ?? ''}` : '';
    const pickNext = (id: string, option: string) => { choosing = ''; say({ t: 'pick', id: me.id, no: m.no, game: id, option }); };
    const redraw = () => { drawn = ''; draw(); };
    const others = el('div', { className: 'elsewhere' }, ...GAMES.filter((g) => g.id in ARENAS).map((g) => {
      const some = ARENAS[g.id]!.options(host);
      return button(g.name, () => { if (some.length === 1) pickNext(g.id, some[0].id); else { choosing = g.id; redraw(); } }, 'plain');
    }));
    const next = gone ? [] : going ? [el('p', { textContent: `Waiting for ${other()} to want ${wish || 'a rematch'} too.` })]
      : [...(theirs ? [el('p', { textContent: `${other()} wants ${wish ? `to play ${wish}` : 'a rematch'}.` })] : []), button(theirs && wish ? 'Play that' : 'Rematch', on)];
    const more = gone ? [] : choosing ? [el('h3', { textContent: nameOfGame(choosing) }), choices(choosing, (o) => pickNext(choosing, o)), button('Back', () => { choosing = ''; redraw(); }, 'plain')] : [el('h3', { textContent: 'Or play something else together' }), others];
    table().open([
      el('p', { className: 'step', textContent: `You against ${other()}` }), el('div', { className: arena().unit ? 'big far' : 'big' }, `${us.toLocaleString('en')} : ${them.toLocaleString('en')}`, ...(arena().unit ? [el('small', { textContent: ` ${arena().unit}` })] : [])),
      el('p', { textContent: gone ? `${hostGone || m.gone === undefined ? other() : m.players[m.gone].name} left the room.` : lost ? `The connection to ${other()} is gone. They can still come back.` : us > them ? 'You won the match.' : us < them ? `${other()} won the match.` : 'A draw.' }),
      ...next, button('Leave the room', () => { leave(); invited = undefined; typed = ''; door(); }, 'plain'), ...more],
      list.slice(0, m.won.length).map((q, i) => arena().recap(q, { won: m.won[i] ?? {}, given: m.given[i] ?? [null, null], us: mine(), host, name: (w) => m.players[w]?.name ?? 'Your friend' })), turn);
  }

  let stepping = false;
  function step() {
    if (stepping || closed) return;
    stepping = true;
    try { onStep(); } finally { stepping = false; }
  }
  function onStep() {
    const now = performance.now(), passed = now - last;
    last = now;
    if (knocking) {
      if (now - knocking > KNOCKS) knock(line?.up ? 'Nobody there yet. Your friend has to have the page open. Check the letters too. This page keeps trying.' : 'No connection. This page keeps trying.');
      if (now - beat > 1000) { beat = now; line?.send({ t: 'hello', ...me } satisfies Message); }
      return;
    }
    if (!match) return;
    const free = match.phase === 'play' && !arena().rules.time(list[match.at], match.option);
    if (referee) { if (referee.tick(passed)) { take(referee.match); tell(); } else left = referee.match.left; } else left = free ? left + passed : Math.max(0, left - passed);
    if (!match) return;
    if (outbox.length && line?.up && now - posted > AGAIN) { posted = now; for (const m of outbox) line.send(m); }
    if (now - beat > BEAT) { beat = now; remember(); if (referee) tell(); else line?.send({ t: 'ping', id: me.id } satisfies Message); }
    const alone = match.phase === 'lobby' || hostGone || match.gone !== undefined;
    if (!alone && !lost && heard && now - heard > LOST) { lost = true; draw(); }
  }
  const beatTimer = setInterval(step, 100);
  window.addEventListener('pagehide', remember);
  function leave() { if (line && match) line.send({ t: 'bye', id: me.id } satisfies Message); }

  const before = kept();
  if (before && (!invited || invited === before.code)) {
    ({ code, me, game } = before);
    if (before.match) void open(before.match.option, before.match); else void enter(before.code);
  } else door();
  return {
    get kind() { return game; },
    get names() { return stage?.names; },
    view() {
      const m = match, going = m && m.phase !== 'lobby', p = going ? score() : [0, 0], playing = !!stage && can();
      const free = m?.phase === 'play' && !arena().rules.time(list[m.at], m.option);
      return {
        score: going ? `${p[mine()].toLocaleString('en')} : ${p[1 - mine()].toLocaleString('en')}` : '', of: going ? `you : ${other()}` : '', over: false,
        clock: !going || over() ? undefined : left, up: free, noClock: !going || over(),
        calm: m?.phase !== 'play',
        // The box stays when there is nothing to answer, or a phone would put its keyboard away before every question.
        ask: playing ? stage!.ask : stage?.ask && !over() ? 'Wait for the next one' : undefined, auto: playing && !!stage!.auto,
      };
    },
    enter(text) { if (stage && can()) stage.enter?.(text); },
    click(hit, place) { stage?.click?.(hit, place); },
    tick() { stage?.tick?.(); },
    close() { closed = true; clearInterval(beatTimer); window.removeEventListener('pagehide', remember); endStage(); leave(); keep(); line?.close(); },
  };
}
