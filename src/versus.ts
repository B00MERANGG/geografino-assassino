// The pages of a match with friends: the door, the room and the result. The rules are in duel.ts, the games in duels/.
import { colourOf, type Arena, type Ring, type Stage } from './arena';
import { desk, type Desk } from './desk';
import { el } from './dom';
import { MOST, Referee, VERSION, farther, heirs, here, madeOf, newCode, newer, offer, points, present, questionsOf, readCode, whole, type Match, type Message, type Who } from './duel';
import { ARENAS } from './duels';
import { GAMES, type GameId } from './menu';
import { connect, type Line } from './online';
import { button, plural, type Side, type SideHost } from './side';
import { alone as unshared, awake, invitation, keepRoom, roomOf, seat, sit } from './seats';
import { store } from './storage';
import './versus.css';

/** Kept until the room is left, so that reloading the page doesn't end the match. */
interface Kept { code: string; me: { id: string; name: string }; game: GameId; match?: Match; /** Your wrong answers to one question, and when it came up. */ tried?: { no: number; at: number; list: string[]; since: number } }
const KEY = 'geografino.duel';
const keep = (k?: Kept) => keepRoom(KEY, k);
export const kept = (): Kept | undefined => { const k = roomOf<Kept>(KEY); return k && k.game in ARENAS ? k : undefined; };

/** The score goes round this often, and everybody else says this often that they are there. */
const BEAT = 3000;
/** Nothing from the referee for so long: the next in line takes over, each a little later than the one before. */
const LOST = 9000, LINE = 2500;
const KNOCKS = 8000, AGAIN = 900;
const nth = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] ?? 'th'}`;
const rulesOf = (id: string) => ARENAS[id]?.rules;
const nameOfGame = (id: string) => GAMES.find((g) => g.id === id)?.name ?? id;

/** `invited`: the code of a friend's room, or nothing to choose what to do. */
export function versus(first: GameId, host: SideHost, invited?: string): Side {
  const { plate, map } = host;
  let game = first;
  let typed = invited ?? '';
  let line: Line | undefined, referee: Referee | undefined, match: Match | undefined, list: unknown[] = [];
  let me = { id: Math.random().toString(36).slice(2), name: store.name() }, code = '';
  /** By the clock on the wall, which goes on while a phone sleeps. */
  let left = 0, last = Date.now(), beat = 0, heard = 0, followed = 0, claimed = 0, knocking = 0, closed = false;
  /** By the clock on the wall, which goes on while the page reloads. */
  let shownAt = 0;
  /** Messages to the referee that may have got lost: sent again until the match shows them. */
  let outbox: Exclude<Message, { t: 'match' }>[] = [], posted = 0;
  let drawn = '', tried: string[] = [], pending = new Set<string>(), sent = false;
  let stage: Stage | undefined, book: Desk | undefined, calls = 0;
  const arena = (): Arena => ARENAS[game]!;
  const mine = (): Who => match?.players.findIndex((p) => p.id === me.id) ?? -1;
  const over = () => match?.phase === 'over';
  /** The others in this match, also those who left. */
  const rivals = () => match?.players.filter((p) => p.id !== me.id) ?? [];
  /** Whom you are up against. */
  const other = () => (rivals().length === 1 ? rivals()[0].name : 'anybody else');
  const nameOf = (who: Who) => (who === mine() ? 'You' : match?.players[who]?.name ?? 'Somebody');
  const boss = () => match?.players.find((p) => p.id === match!.host)?.name ?? 'your friend';
  /** "Bo", "Bo and Cy" or "3 people". */
  const all = (names: string[]) => (names.length > 2 ? `${names.length} people` : names.join(' and '));
  /** Nothing from the referee. */
  const quiet = () => !referee && !!heard && Date.now() - heard > LOST - 3000;
  /** Everybody else lost their connection. */
  const alone = () => !!match && match.phase !== 'lobby' && present(match).length < 2 && match.players.some((p) => p.away);
  const trouble = () => (line && !line.up ? 'No connection. This page keeps trying.' : quiet() ? `Waiting for ${boss()}…`
    : alone() ? `The connection to ${all(match!.players.filter((p) => p.away).map((p) => p.name))} is gone. They can still come back.` : '');
  const misses = () => Math.max(match?.wrong[mine()] ?? 0, tried.length);
  const can = () => match?.phase === 'play' && mine() >= 0 && misses() < arena().rules.tries && (left > 0 || !arena().rules.time(list[match.at], match.option)) && !match.on[mine()] && !match.given[match.at]?.[mine()] && !sent;
  const remember = () => { if (code) keep({ code, me, game, ...(match ? { match: referee?.match ?? { ...match, left }, tried: { no: match.no, at: match.at, list: tried, since: shownAt } } : {}) }); };

  /** The notebook, for the pages around the match and for the games that happen in it. */
  function table(): Desk {
    if (!book || !plate.querySelector('.desktop')) book = desk(plate);
    return book;
  }
  /** Whether the map is in view, or the notebook is. */
  function scene(onMap: boolean) {
    host.scene(game, onMap);
    if (!onMap) table();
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
    awake(false);
    endStage();
    keep();
    line?.close();
    line = undefined; referee = undefined; match = undefined; knocking = heard = followed = 0; outbox = []; drawn = '';
  }
  function door(problem = '') {
    if (problem) invited = undefined; // then show everything there is to do
    shut();
    code = '';
    invitation(invited && `#duel=${invited}`);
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
    table().open([el('p', { className: 'step', textContent: 'With friends' }), cover || el('div', { className: 'room words' }, invited ? invited : nameOfGame(game))], [
      el('h2', { textContent: invited ? 'You are invited' : nameOfGame(game) }),
      ...(problem ? [el('p', { className: 'problem', textContent: problem })] : []),
      // An invitation doesn't say which game it is for; the room does.
      el('p', { textContent: invited ? 'Your friends want to play with you. Write your name and join.' : `${a.invite} For 2 to ${MOST} people.` }),
      el('label', { className: 'who' }, el('span', { textContent: 'Your name' }), name),
      ...(invited ? [joining] : [el('h3', { textContent: 'Open a room' }), choices(game, (option) => { named(); void open(option); }), el('h3', { textContent: 'Or join your friends' }), joining])], true);
    host.refresh();
  }
  const choices = (id: string, choose: (option: string) => void) => el('div', { className: 'levels' }, ...ARENAS[id]!.options(host).map((o) => {
    const b = button('', () => choose(o.id), 'level');
    b.append(el('b', { textContent: o.name }), el('span', { textContent: o.text }));
    return b;
  }));
  async function dial(c: string) {
    awake(true);
    code = c;
    const call = ++calls;
    try {
      const l = await connect(c, (m) => { if (call === calls) hear(m as Message); }, () => { if (!closed && call === calls) { if (line?.up) greet(); drawn = ''; draw(); } });
      if (closed || call !== calls) return l.close(); // left in the meantime
      line = l;
      greet();
    } catch (e) { console.warn(e); if (call === calls && !closed) door('The connection did not work. Check your internet and try again.'); }
  }
  function greet() { if (referee) tell(); else line?.send({ t: 'hello', ...me } satisfies Message); }
  async function open(option: string, from?: Match) {
    referee = new Referee(rulesOf, me, from ?? { game, option });
    code = code || newCode();
    void unshared(me.id);
    sit(code, me.id);
    take(referee.match);
    if (!referee) return; // it could not be read any more
    await dial(code);
  }
  /** `own`: your seat, when this tab still knows it. */
  async function enter(c: string, own = seat(c) ?? me.id) {
    knocking = Date.now();
    typed = code = c;
    invitation();
    scene(false);
    knock('One moment.');
    host.refresh();
    const call = ++calls;
    me.id = await unshared(own) ? own : Math.random().toString(36).slice(2); // or another tab sits there
    void unshared(me.id);
    if (closed || call !== calls) return;
    sit(c, me.id);
    keep({ code: c, me, game, tried: kept()?.tried });
    await dial(c);
  }

  let knocked = '';
  function knock(text: string) {
    if (knocked === text && plate.querySelector('.knock')) return;
    knocked = text;
    table().open([el('p', { className: 'step', textContent: 'With friends' }), el('div', { className: 'room' }, code)], [el('h2', { textContent: 'Looking for the room' }), el('p', { className: 'knock', textContent: text }),
      button('Cancel', () => { invited = undefined; door(); }, 'plain')], false);
  }

  // ---- Messages ----------------------------------------------------------------------
  const tell = () => { if (referee) { line?.send({ t: 'match', match: referee.match } satisfies Message); beat = Date.now(); } };
  /** Whether the referee has dealt with a message. */
  function arrived(m: Message, now: Match): boolean {
    const us = now.players.findIndex((p) => p.id === me.id);
    if (us < 0) return true;
    if (m.t === 'guess') {
      if (m.no !== now.no || m.at !== now.at || now.phase !== 'play' || typeof now.given[now.at]?.[us] === 'string' || now.missed[us]?.includes(m.answer)) return true;
      const prize = arena().rules.judge(list[now.at], m.answer);
      return prize !== undefined && !!now.won[now.at]?.[prize];
    }
    if (m.t === 'on') return m.no !== now.no || m.at !== now.at || m.phase !== now.phase || now.on[us] || (m.next ?? '') !== offer(now) && now.phase === 'over';
    if (m.t === 'pick') return m.no !== now.no || now.phase !== 'over' || !!now.next;
    return true;
  }
  /** To the referee, who may be here. */
  function say(m: Message): boolean {
    if (!referee) {
      if (m.t !== 'match') outbox.push(m);
      if (!line?.up) host.toast('No connection just now. It is sent as soon as there is one.', 2600); else line.send(m);
      posted = Date.now();
      return true;
    }
    if (referee.hear(m).changed) { take(referee.match); tell(); }
    return true;
  }
  function hear(m: Message) {
    if (closed || !m || typeof m !== 'object' || (m.t === 'match' && !(m.match && Array.isArray(m.match.players) && Array.isArray(m.match.won) && Array.isArray(m.match.missed)))) return;
    step(); // a hidden tab has slow timers, but messages come through
    if ((m as { t: string }).t === 'party') { if (match || !knocking) return; const c = code; code = ''; keepRoom('geografino.party', { code: c, me }); return host.meet('soundings', c); } // the room of an expedition
    if (m.t === 'full') { if (m.to === me.id && !match) door(`This room is full: ${MOST} people is the most.`); return; }
    if (m.t === 'match') {
      const next = m.match;
      if (next.v !== VERSION) { if (!match || next.term === undefined) differ(); return; }
      if (!whole(next)) return;
      if (referee) return meet(next);
      if (!next.players.some((p) => p.id === me.id && !p.gone)) { if (match && next.term >= match.term && Date.now() - posted > AGAIN) { posted = Date.now(); greet(); } return; }
      if (match && !newer(next, match)) return;
      heard = Date.now();
      if (next.host !== me.id) return take(next);
      referee = new Referee(rulesOf, me, next); // it was handed over to us
      take(referee.match);
      return tell();
    }
    if (!referee) return;
    if (m.t === 'ping' && m.host === me.id) followed = Date.now();
    const { changed, full } = referee.hear(m);
    if (full) line?.send({ t: 'full', to: full } satisfies Message);
    if (changed) { take(referee.match); tell(); }
  }
  /** Two people keep the score: the one that others go by is right, or else the newest. */
  function meet(next: Match) {
    if (next.host === me.id) return;
    if (!newer(next, referee!.match)) return tell();
    // Once: with followers on both sides they would shout each other down for ever.
    if (Date.now() - claimed > 2 * LOST && ((Date.now() - followed < LOST && next.players.length > 2) || farther(referee!.match, next))) { claimed = Date.now(); referee!.match.term = next.term + 1; return tell(); }
    referee = undefined;
    match = undefined;
    heard = Date.now();
    if (next.players.some((p) => p.id === me.id)) take(next);
    greet();
  }
  /** Two versions of the game can't play each other. */
  function differ() { leave(); door('You have different versions of the game. Everybody reloads the page, then try again.'); }
  /** The newest state of the match. */
  function take(next: Match) {
    const old = match;
    let dealt = list;
    if (!(next.game in ARENAS)) return differ();
    if (next.seed && (!old || old.no !== next.no)) {
      const { rules } = ARENAS[next.game]!;
      try { dealt = questionsOf(rules, next); } catch (e) { console.warn(e); return differ(); }
      if (madeOf(rules, dealt) !== next.made) return differ();
    }
    if (next.seed && next.at >= dealt.length) return;
    const fresh = !old || old.no !== next.no || old.at !== next.at || (old.phase !== next.phase && next.phase === 'play');
    if (fresh) { endStage(); tried = []; pending.clear(); sent = false; host.clearInput(); }
    match = structuredClone(next);
    game = match.game as GameId;
    knocking = 0;
    left = match.left;
    list = dealt;
    outbox = outbox.filter((m) => !arrived(m, match!));
    if (match.phase === 'play' && fresh) shownAt = Date.now();
    if (!old) { // after a reload: what was tried before
      const t = kept()?.tried;
      if (t && t.no === match.no && t.at === match.at) { tried = [...t.list]; shownAt = t.since; }
      else if (match.phase === 'play') { // or closed the tab, or only comes now: the question has been there for a while
        const { rules } = arena(), time = rules.time(list[match.at], match.option);
        tried = [...match.missed[mine()] ?? []];
        shownAt = Date.now() - (time ? time - left : left);
      }
    }
    if ((match.phase === 'play' || match.phase === 'shown') && !stage) {
      scene(!!arena().onMap);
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
      if (what) theirs.push(`${nameOf(w.by)} got ${what}`);
    }
    if (good) host.flash(true);
    if (theirs.length) host.toast(theirs.join('. '), 2400);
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
      get players() { return match!.players.length; },
      name: nameOf,
      get won() { return match?.won[at] ?? {}; },
      get missed() { return live() && match!.phase !== 'play' ? match!.missed : []; },
      get given() { return match?.given[at] ?? []; },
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
            if (!quiet) { host.flash(false); host.toast(taken.by === mine() ? 'You already have that one' : `${nameOf(taken.by)} already has that one`); }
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
        const m = match!, us = mine(), shown = m.phase !== 'play', { rules } = arena(), out = misses() >= rules.tries, going = m.on[us], given = sent || typeof m.given[at]?.[us] === 'string';
        const tries = rules.tries === 1 ? ' One try.' : rules.tries < 10 ? ` ${plural(rules.tries - misses(), 'wrong guess', 'wrong guesses')} left.` : '';
        /** The others who are still busy with it. */
        const busy = m.players.filter((p, i) => i !== us && here(p) && !m.on[i] && (shown || (m.wrong[i] < rules.tries && typeof m.given[at]?.[i] !== 'string'))).map((p) => p.name);
        const quit = shown ? [] : m.players.filter((p, i) => i !== us && here(p) && m.on[i]).map((p) => p.name);
        const wait = busy.length ? `Waiting for ${all(busy)}.` : 'One moment.', go = busy.length ? ` ${all(busy)} can still go on.` : '';
        const text = shown ? (going ? wait : at + 1 < list.length ? 'The next one comes by itself.' : 'The result comes by itself.')
          : out ? `${rules.tries === 1 ? 'That was wrong.' : 'No guesses left.'}${go}` : given ? wait : going ? `You are done with this one.${go}` : `${quit.length ? `${all(quit)} gave up. ` : ''}${task}${tries}`;
        const bad = trouble(), table = standings();
        if (bad) return [...table, el('p', { className: 'problem', textContent: bad }), ...(alone() && referee ? [button('Stop and see the result', stop, 'plain')] : [])];
        return [el('p', { className: 'task', textContent: text }), ...(going || (!shown && (out || given)) ? [] : [shown ? button('I’m ready', on, 'plain') : surrender()]), ...table];
      },
    };
  }
  /** Everybody's points, for as long as there are more than two; the header has the score of two. */
  function standings(): HTMLElement[] {
    const m = match!, p = points(m);
    if (m.players.length < 3) return [];
    return [el('ul', { className: 'standings' }, ...m.players.map((q, i) => ({ q, i })).sort((a, b) => p[b.i] - p[a.i]).map(({ q, i }) => el('li', { className: [i === mine() ? 'us' : '', here(q) ? '' : 'away'].join(' ') }, square(i), el('span', { textContent: nameOf(i) }), el('b', { textContent: String(p[i]) }))))];
  }
  const square = (who: Who) => { const i = el('i'); i.style.background = colourOf(who); return i; };
  /** A match without a time limit may be an hour's work: one stray click must not end it. */
  let sure = 0;
  function surrender() {
    const long = !arena().rules.time(list[match!.at], match!.option), asked = Date.now() < sure;
    return button(long && asked ? 'Press again to give up' : list.length === 1 ? 'I give up' : 'I give up on this one', () => {
      const now = Date.now();
      if (!long || (now < sure && now > sure - 3500)) { sure = 0; return on(); }
      if (now < sure) return; // the second half of a double click
      sure = now + 4000;
      const redraw = () => { drawn = ''; draw(); };
      redraw();
      setTimeout(redraw, 4050);
    }, 'plain');
  }
  function on() { if (match) say({ t: 'on', id: me.id, no: match.no, at: match.at, phase: match.phase, next: offer(match) }); }
  /** Without the others there is nothing to wait for. */
  function stop() { if (referee) { referee.stop(); take(referee.match); tell(); } }
  function draw(turn = false) {
    if (closed || !match) return;
    const m = match, key = JSON.stringify([{ ...m, n: 0, left: 0 }, tried.length, sent, trouble()]);
    if (key === drawn && !turn) return host.refresh();
    drawn = key;
    if (over()) { endStage(); scene(false); result(turn); } else if (m.phase === 'lobby') { scene(false); room(turn); } else if (m.phase === 'ready') {
      scene(false);
      table().open([el('p', { className: 'step', textContent: `Room ${code}` }), el('div', { className: 'room' }, 'Ready?')],
        [el('h2', { textContent: rivals().length === 1 ? `You against ${other()}` : `${m.players.length} players` }), el('p', { textContent: `${nameOfGame(game)}, ${arena().optionName(m.option)}.` }), el('p', { textContent: arena().brief(list) })], turn);
    } else stage?.draw(turn);
    host.refresh();
  }
  function room(turn: boolean) {
    const m = match!, touch = matchMedia('(pointer: coarse)').matches, count = present(m).length, bad = trouble();
    const link = `${location.origin}${location.pathname}#duel=${code}`, share = button(touch ? 'Send the link' : 'Copy the link', async () => {
      try {
        if (navigator.share && touch) return await navigator.share({ text: `${nameOfGame(game)}, come and play:`, url: link });
        await navigator.clipboard.writeText(link);
        share.textContent = 'Link copied';
      } catch (e) { if ((e as Error).name !== 'AbortError') host.toast(`Tell your friends the code: ${code}`, 4000); }
    }, count < 2 ? 'solid' : 'plain');
    table().open([el('p', { className: 'step', textContent: `${nameOfGame(game)}, ${arena().optionName(m.option)}` }), el('div', { className: 'room' }, code), share], [
      el('h2', { textContent: count < 2 ? 'Waiting for your friends' : `${count} of ${MOST} are here` }),
      ...(bad ? [el('p', { className: 'problem', textContent: bad })] : []),
      el('ul', { className: 'company' }, ...m.players.map((p, i) => el('li', { className: p.away ? 'away' : '' }, square(i), el('b', { textContent: p.name }),
        el('small', { textContent: [p.id === me.id ? 'you' : '', p.id === m.host ? 'opened the room' : '', p.away ? 'lost connection' : ''].filter(Boolean).join(', ') })))),
      ...(!referee ? [el('p', { textContent: `${boss()} starts the match.` })]
        : count < 2 ? [el('p', { textContent: 'Send them the link, or tell them the four letters, and keep this page open.' })]
          : [button('Start', () => { if (referee!.start()) { take(referee!.match); tell(); } })]),
      button(referee && count < 2 ? 'Close the room' : 'Leave the room', quit, 'plain')], turn);
  }
  function quit() { leave(); invited = undefined; typed = ''; door(); }
  let choosing = '';
  function result(turn: boolean) {
    const m = match!, p = points(m), us = mine(), going = m.on[us], bad = trouble(), enough = present(m).length > 1;
    const order = m.players.map((q, i) => ({ q, i })).filter(({ q }) => !q.late).sort((a, b) => p[b.i] - p[a.i]), top = order.filter(({ i }) => p[i] === p[order[0].i]).map(({ i }) => i);
    const two = order.length === 2, played = order.some(({ i }) => i === us);
    const wish = m.next && !(m.next.game === m.game && m.next.option === m.option) ? `${nameOfGame(m.next.game)}, ${ARENAS[m.next.game]?.optionName(m.next.option) ?? ''}` : '';
    const pickNext = (id: string, option: string) => { choosing = ''; say({ t: 'pick', id: me.id, no: m.no, game: id, option }); };
    const redraw = () => { drawn = ''; draw(); };
    const others = el('div', { className: 'elsewhere' }, ...GAMES.filter((g) => g.id in ARENAS).map((g) => {
      const some = ARENAS[g.id]!.options(host);
      return button(g.name, () => { if (some.length === 1) pickNext(g.id, some[0].id); else { choosing = g.id; redraw(); } }, 'plain');
    }));
    const keen = m.players.filter((q, i) => i !== us && here(q) && m.on[i]).map((q) => q.name), wants = keen.length ? [el('p', { textContent: `${all(keen)} ${keen.length > 1 ? 'want' : 'wants'} to play ${wish || 'again'}.` })] : [];
    const next = !enough ? [] : referee ? [...wants, ...(wish ? [button('Play that', on), button('The same again', () => pickNext(m.game, m.option), 'plain')] : [button('Play again', on)])]
      : [...wants, ...(going ? [el('p', { textContent: `Waiting for ${boss()} to start.` })] : [button(wish ? 'Play that' : 'Play again', on)])];
    const more = !enough ? [] : choosing ? [el('h3', { textContent: nameOfGame(choosing) }), choices(choosing, (o) => pickNext(choosing, o)), button('Back', () => { choosing = ''; redraw(); }, 'plain')] : [el('h3', { textContent: 'Or play something else together' }), others];
    const left = m.players.filter((q) => q.gone).map((q) => q.name);
    const winner = !played ? `${all(top.map(nameOf))} won the match.` : !p[top[0]] ? 'Nobody scored this time.' : top.length > 1 ? (two ? 'A draw.' : `${top.includes(us) ? all(['You', ...top.filter((i) => i !== us).map(nameOf)]) : all(top.map(nameOf))} share first place.`) : top[0] === us ? 'You won the match.' : `${nameOf(top[0])} won the match.`;
    const place = (i: number) => 1 + order.filter((o) => p[o.i] > p[i]).length;
    table().open([
      el('p', { className: 'step', textContent: two && played ? `You against ${nameOf(order.find(({ i }) => i !== us)!.i)}` : `${nameOfGame(game)}, ${order.length} players` }),
      ...(two && played ? [el('div', { className: 'big' }, `${p[us]} : ${p[order.find(({ i }) => i !== us)!.i]}`), el('p', { textContent: winner })]
        : [el('h2', { textContent: winner.replace(/ the match\.$|\.$/, '') }), el('ol', { className: 'company ranks' }, ...order.map(({ q, i }) => el('li', { className: i === us ? 'us' : '' }, el('em', { textContent: String(place(i)) }), square(i), el('b', { textContent: nameOf(i) }), el('small', { textContent: `${plural(p[i], 'point')}${q.gone ? ', left' : ''}` }))))]),
      ...(!enough && left.length && !bad ? [el('p', { textContent: `${all(left)} left the room.` })] : []),
      ...(bad ? [el('p', { className: 'problem', textContent: bad })] : []),
      ...next, button('Leave the room', quit, 'plain'), ...more],
      list.slice(0, m.won.length).map((q, i) => arena().recap(q, { won: m.won[i] ?? {}, given: m.given[i] ?? [], us, players: m.players.length, host, name: (w) => (w === us ? 'you' : nameOf(w)) })), turn);
  }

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
      if (now - beat > 1000) { beat = now; line?.send({ t: 'hello', ...me } satisfies Message); }
      return;
    }
    if (!match) return;
    if (referee) {
      // Away for longer than anybody waits: somebody else has the score by now, and will say so.
      if (passed > LOST) { followed = 0; line?.send({ t: 'hello', ...me } satisfies Message); }
      if (referee.tick(passed)) { take(referee.match); tell(); } else left = referee.match.left;
      if (now - beat > BEAT) { remember(); tell(); }
      return;
    }
    const free = match.phase === 'play' && !arena().rules.time(list[match.at], match.option);
    left = free ? left + passed : Math.max(0, left - passed);
    if (outbox.length && line?.up && now - posted > AGAIN) { posted = now; for (const m of outbox) line.send(m); }
    if (now - beat > BEAT) { beat = now; remember(); line?.send({ t: 'ping', id: me.id, host: match.host } satisfies Message); }
    const place = heirs(match).findIndex((p) => p.id === me.id);
    if (passed > LOST) heard = now; // we were asleep, not they
    else if (heard && line?.up && place >= 0 && now - heard > LOST + place * LINE) succeed(); else if (trouble()) draw();
  }
  /** Nobody hears from the referee any more, so that is us now. */
  function succeed() {
    referee = new Referee(rulesOf, me, { ...match!, left });
    const waiting = outbox;
    outbox = [];
    for (const m of waiting) referee.hear(m);
    take(referee.match);
    tell();
  }
  const beatTimer = setInterval(step, 100);
  window.addEventListener('pagehide', remember);
  function leave() {
    if (!line || !match) return;
    if (!referee) return line.send({ t: 'bye', id: me.id } satisfies Message);
    if (referee.hand()) line.send({ t: 'match', match: referee.match } satisfies Message);
  }

  const before = kept();
  if (before && (!invited || invited === before.code)) {
    ({ code, me, game } = before);
    // Whoever was the referee goes on with it, unless somebody else took over; they will hear about that.
    if (before.match?.host === me.id && before.match.v === VERSION) void unshared(me.id).then((ok) => { if (!closed) void (ok ? open(before.match!.option, before.match) : enter(before.code, me.id)); }); else void enter(before.code, me.id);
  } else door();
  return {
    get kind() { return game; },
    get names() { return stage?.names; },
    view() {
      const m = match, us = mine(), going = m && m.phase !== 'lobby' && us >= 0, p = going ? points(m) : [], two = p.length === 2, playing = !!stage && can();
      const free = m?.phase === 'play' && !arena().rules.time(list[m.at], m.option);
      return {
        score: !going ? '' : two ? `${p[us]} : ${p[1 - us]}` : String(p[us]), of: !going ? '' : two ? `you : ${other()}` : `${p[us] === 1 ? 'point' : 'points'}${p.some((n) => n) ? `, ${nth(1 + p.filter((n) => n > p[us]).length)} of ${p.length}` : ''}`, over: false,
        clock: !going || over() ? undefined : left, up: free, noClock: !going || over(),
        calm: m?.phase !== 'play',
        // The box stays when there is nothing to answer, or a phone would put its keyboard away before every question.
        ask: playing ? stage!.ask : stage?.ask && !over() ? 'Wait for the next one' : undefined, auto: playing && !!stage!.auto,
      };
    },
    enter(text) { if (stage && can()) stage.enter?.(text); },
    click(hit, place) { stage?.click?.(hit, place); },
    tick() { stage?.tick?.(); },
    close() { closed = true; awake(false); invitation(); clearInterval(beatTimer); window.removeEventListener('pagehide', remember); endStage(); leave(); keep(); line?.close(); },
  };
}
