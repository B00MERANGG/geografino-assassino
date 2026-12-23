// The pages of a flag blender match: the door, the room and the game. The rules are in duel.ts.
import { LABEL, LEVELS, PARTS, blends, mix, nameOf, sewn, type Level, type Mash, type Part } from './blend';
import { desk } from './desk';
import { el } from './dom';
import { Referee, flagsOf, madeOf, newCode, points, readCode, type Match, type Message, type Player, type Who } from './duel';
import { TRIES } from './game';
import { connect, type Line } from './online';
import { allFlags, button, flagUrl, plural, readCountry, readFlag, type Side, type SideHost } from './side';
import { store } from './storage';

/** Kept until the room is left, so that reloading the page doesn't end the match. */
interface Kept { code: string; me: Player; /** Only the referee has it. */ match?: Match }
const KEY = 'geografino.duel';
const keep = (k?: Kept) => { try { if (k) sessionStorage.setItem(KEY, JSON.stringify(k)); else sessionStorage.removeItem(KEY); } catch { /* blocked storage */ } };
export const kept = (): Kept | undefined => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') ?? undefined; } catch { return undefined; } };

const BEAT = 3000, LOST = 10000, KNOCKS = 8000;

/** `invited`: the code of a friend's room, or nothing to choose what to do. */
export function versus(host: SideHost, invited?: string): Side {
  const table = desk(host.plate);
  let typed = invited ?? '';
  let line: Line | undefined, referee: Referee | undefined, match: Match | undefined, flags: Mash[] = [];
  let me: Player = { id: Math.random().toString(36).slice(2), name: store.name() }, code = '';
  let left = 0, last = performance.now(), beat = 0, heard = 0, knocking = 0, closed = false, lost = false, hostGone = false;
  let shownAt = 0, drawn = '', picture: HTMLElement | undefined, tried: string[] = [];
  const mine = (): Who => (referee ? 0 : 1);
  const other = () => match?.players[1 - mine()]?.name ?? 'Your friend';
  const over = () => match?.phase === 'over' || hostGone;
  const misses = () => Math.max(match?.wrong[mine()] ?? 0, tried.length);

  // ---- The door ----------------------------------------------------------------------
  function door(problem = '') {
    if (problem) invited = undefined; // then show everything there is to do
    keep();
    line?.close();
    line = undefined; referee = undefined; match = undefined; knocking = 0; drawn = '';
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
    const opening = el('div', { className: 'levels' }, ...(Object.keys(LEVELS) as Level[]).map((l) => {
      const b = button('', () => { named(); void open(l); }, 'level');
      b.append(el('b', { textContent: LEVELS[l].name }), el('span', { textContent: LEVELS[l].text }));
      return b;
    }));
    table.open([el('p', { className: 'step', textContent: 'Against a friend' }), sewn(mix(blends()[0]))], [
      el('h2', { textContent: invited ? 'You are invited' : 'Who is faster?' }),
      ...(problem ? [el('p', { className: 'problem', textContent: problem })] : []),
      el('p', { textContent: 'You both see the same flag. The first to name a part gets the point.' }),
      el('label', { className: 'who' }, el('span', { textContent: 'Your name' }), name),
      ...(invited ? [joining] : [el('h3', { textContent: 'Open a room' }), opening, el('h3', { textContent: 'Or join your friend' }), joining])], true);
    host.refresh();
  }
  async function dial(c: string) {
    code = c;
    try {
      const l = await connect(c, (m) => hear(m as Message), () => { if (!closed && !lost) draw(); });
      if (closed) return l.close();
      line = l;
    } catch (e) { console.warn(e); door('The connection did not work. Check your internet and try again.'); }
  }
  async function open(level: Level, from?: Match) {
    referee = new Referee(from ?? { level, host: me });
    code = code || newCode();
    take(referee.match);
    await dial(code);
  }
  async function enter(c: string) {
    knocking = performance.now();
    typed = c;
    keep({ code: c, me });
    table.open([el('p', { className: 'step', textContent: 'Against a friend' }), el('div', { className: 'room' }, c)], [el('h2', { textContent: 'Looking for the room' }), el('p', { textContent: 'One moment.' })], true);
    host.refresh();
    await dial(c);
    line?.send({ t: 'hello', ...me } satisfies Message);
  }

  // ---- Messages ----------------------------------------------------------------------
  const tell = () => { if (referee) { line?.send({ t: 'match', match: referee.match } satisfies Message); beat = performance.now(); } };
  /** To the referee, who may be here. */
  function say(m: Message) {
    if (!referee) { if (line && !line.up) host.toast('No connection just now'); return line?.send(m); }
    if (referee.hear(m).changed) { take(referee.match); tell(); }
  }
  function hear(m: Message) {
    if (closed) return;
    heard = performance.now();
    if (lost) { lost = false; drawn = ''; draw(); }
    if (referee) {
      const { changed, full } = referee.hear(m);
      if (full) line?.send({ t: 'full', to: full } satisfies Message);
      if (changed) { take(referee.match); tell(); }
      return;
    }
    if (m.t === 'full' && m.to === me.id) return door('This room already has two players.');
    if (m.t === 'bye' && m.id === match?.players[0].id) { hostGone = true; drawn = ''; return draw(); }
    if (m.t !== 'match' || !m.match.players.some((p) => p.id === me.id) || (match && m.match.n < match.n)) return;
    take(m.match);
  }
  /** The newest state of the match. */
  function take(next: Match) {
    const old = match;
    match = structuredClone(next);
    knocking = 0;
    left = match.left;
    if (referee) keep({ code, me, match });
    if (match.seed && (!old || old.no !== match.no)) {
      flags = flagsOf(match);
      if (madeOf(flags) !== match.made) return door('You two have different versions of the game. Both reload the page, then try again.');
    }
    const fresh = !old || old.no !== match.no || old.at !== match.at || (old.phase !== match.phase && match.phase === 'flag');
    if (fresh) { tried = []; host.clearInput(); if (match.phase === 'flag') { shownAt = performance.now(); picture = sewn(mix(flags[match.at])); } }
    if (!fresh || !old) news(old, match);
    draw(!old || fresh || old.phase !== match.phase && match.phase === 'over');
  }
  /** What the friend just did. */
  function news(old: Match | undefined, now: Match) {
    if (!old || old.at !== now.at) return;
    for (const p of PARTS) {
      const w = now.won[now.at]?.[p];
      if (!w || old.won[now.at]?.[p]) continue;
      if (w.by === mine()) host.flash(true); else host.toast(`${other()} got the ${p}: ${nameOf(w.id)}`, 2400);
    }
  }

  // ---- The match ---------------------------------------------------------------------
  function part(p: Part): HTMLElement {
    const settled = match!.phase === 'shown' || match!.phase === 'over', w = match!.won[match!.at]?.[p], title = el('i', { textContent: LABEL[p] });
    if (!w && !settled) return el('li', { className: 'open' }, title, el('b'), el('span', { textContent: '?' }));
    const id = w?.id ?? flags[match!.at][p][0];
    return el('li', { className: w ? '' : 'wrong' }, title, el('img', { src: flagUrl({ id }), alt: '' }), el('span', { textContent: nameOf(id) }),
      el('small', { className: w?.by === mine() ? 'us' : '', textContent: !w ? 'Nobody' : w.by === mine() ? 'You' : other() }));
  }
  function draw(turn = false) {
    if (closed || !match) return;
    const m = match, key = JSON.stringify([{ ...m, n: 0, left: 0 }, hostGone, lost, tried.length, line?.up]);
    if (key === drawn) return host.refresh();
    drawn = key;
    if (m.phase === 'lobby') room();
    else if (over()) result(turn);
    else if (m.phase === 'ready') table.open([el('p', { className: 'step', textContent: `Room ${code}` }), el('div', { className: 'room' }, 'Ready?')],
      [el('h2', { textContent: `You against ${other()}` }), el('p', { textContent: `${flags.length} flags, three points in each. ${TRIES} wrong guesses and you are out of that flag.` })], turn);
    else play(turn);
    host.refresh();
  }
  function room() {
    const link = `${location.origin}${location.pathname}#duel=${code}`, share = button('Send the link', async () => {
      try {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ text: 'Flag blender, you against me:', url: link });
        await navigator.clipboard.writeText(link);
        share.textContent = 'Link copied';
      } catch (e) { if ((e as Error).name !== 'AbortError') host.toast(`Tell your friend the code: ${code}`, 4000); }
    });
    if (!matchMedia('(pointer: coarse)').matches) share.textContent = 'Copy the link';
    table.open([el('p', { className: 'step', textContent: `Your room, ${LEVELS[match!.level].name.toLowerCase()}` }), el('div', { className: 'room' }, code)], [
      el('h2', { textContent: 'Waiting for your friend' }),
      el('p', { textContent: 'Send them the link, or tell them the four letters. The match starts as soon as they join, so keep this page open.' }),
      share, button('Close the room', () => { invited = undefined; code = typed = ''; door(); }, 'plain')], true);
  }
  function play(turn: boolean) {
    const m = match!, shown = m.phase === 'shown', out = misses() >= TRIES, on = m.on[mine()];
    const got = PARTS.filter((p) => m.won[m.at]?.[p]?.by === mine()).length;
    const say_ = shown ? (m.at + 1 < flags.length ? 'The next flag comes by itself.' : 'The result comes by itself.')
      : out ? `Three wrong guesses. ${other()} can still go on.` : on ? `Waiting for ${other()} to give up too.` : `Name a part before ${other()} does. ${plural(TRIES - misses(), 'wrong guess', 'wrong guesses')} left.`;
    table.open([el('p', { className: 'step', textContent: `Flag ${m.at + 1} of ${flags.length}` }), picture!], [
      el('h2', { textContent: shown ? (got ? `${plural(got, 'point')} for you` : 'Nothing for you this time') : 'Which three flags are in it?' }),
      el('ul', { className: 'parts' }, ...PARTS.map(part)),
      el('p', { className: lost ? 'problem' : '', textContent: lost ? `The connection to ${other()} is gone. Waiting for them to come back.` : say_ }),
      ...(on || (out && !shown) ? [] : [button(shown ? 'I’m ready' : 'I give up on this one', go, 'plain')])], turn);
  }
  const go = () => { if (match) say({ t: 'on', id: me.id, no: match.no, at: match.at, phase: match.phase }); };
  function result(turn: boolean) {
    const m = match!, p = points(m), [us, them] = [p[mine()], p[1 - mine()]], gone = hostGone || m.gone !== undefined, on = m.on[mine()], theirs = m.on[1 - mine()];
    const played = m.won.length;
    table.open([
      el('p', { className: 'step', textContent: `You against ${other()}` }), el('div', { className: 'big' }, `${us} : ${them}`),
      el('p', { textContent: gone ? `${other()} left the room.` : us > them ? 'You won the match.' : us < them ? `${other()} won the match.` : 'A draw.' }),
      ...(gone ? [] : on ? [el('p', { textContent: `Waiting for ${other()} to want a rematch too.` })] : [...(theirs ? [el('p', { textContent: `${other()} wants a rematch.` })] : []), button('Rematch', go)]),
      button('Leave the room', () => { leave(); invited = undefined; code = typed = ''; hostGone = false; door(); }, 'plain')],
      flags.slice(0, played).map((f, i) => el('div', { className: 'recipe' }, mix(f), el('span', {}, ...PARTS.map((x) => {
        const w = m.won[i]?.[x];
        return el('em', { className: w ? '' : 'wrong', textContent: `${LABEL[x]}: ${nameOf(w?.id ?? f[x][0])}, ${!w ? 'nobody' : w.by === mine() ? 'you' : other()}` });
      })))), turn);
  }

  const beatTimer = setInterval(() => {
    const now = performance.now(), passed = now - last;
    last = now;
    if (knocking) {
      if (now - knocking > KNOCKS) { const c = code; return door(`Nobody is in room ${c}. Check the letters, and ask your friend to keep the page open.`); }
      if (now - beat > 1000) { beat = now; line?.send({ t: 'hello', ...me } satisfies Message); }
      return;
    }
    if (!match) return;
    if (referee) { if (referee.tick(passed)) { take(referee.match); tell(); } else left = referee.match.left; } else left = Math.max(0, left - passed);
    if (now - beat > BEAT) { beat = now; if (referee) tell(); else line?.send({ t: 'ping', id: me.id } satisfies Message); }
    if (match.phase !== 'lobby' && !over() && !lost && heard && now - heard > LOST) { lost = true; draw(); }
  }, 100);
  function leave() { if (line && match) line.send({ t: 'bye', id: me.id } satisfies Message); }

  const before = kept();
  if (!invited && before) {
    ({ code, me } = before);
    if (before.match) void open(before.match.level, before.match); else void enter(before.code);
  } else door();
  return {
    kind: 'blend',
    get names() { return match?.level === 'hard' ? allFlags : undefined; },
    view() {
      const m = match, going = m && m.phase !== 'lobby', p = going ? points(m) : [0, 0], can = m?.phase === 'flag' && misses() < TRIES && !m.on[mine()] && !hostGone;
      return {
        score: going ? `${p[mine()]} : ${p[1 - mine()]}` : '', of: going ? `you : ${other()}` : '', over: !!going && over(), said: '',
        clock: going && !over() ? left : undefined, ask: can ? (m.level === 'hard' ? 'Name a country or territory' : 'Name a country, quickly') : undefined, auto: can,
      };
    },
    enter(text) {
      if (match?.phase !== 'flag' || misses() >= TRIES || match.on[mine()]) return;
      const c = match.level === 'hard' ? readFlag(text, host) : readCountry(text, host);
      if (!c) return;
      host.clearInput();
      const p = PARTS.find((x) => flags[match!.at][x].includes(c.id));
      const taken = p && match.won[match.at]?.[p];
      if (taken) { host.flash(false); return host.toast(taken.by === mine() ? `You already have the ${p}` : `${other()} already has the ${p}`); }
      if (!p) {
        host.flash(false);
        if (tried.includes(c.id)) return host.toast(`You tried ${c.name}`);
        tried.push(c.id);
        host.toast(`Not ${c.name}`);
      }
      say({ t: 'guess', id: me.id, no: match.no, at: match.at, place: c.id, ms: performance.now() - shownAt });
      draw();
    },
    close() { closed = true; clearInterval(beatTimer); leave(); keep(); line?.close(); },
  };
}
