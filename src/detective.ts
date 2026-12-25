// Clock detective: a city somewhere, right now. Its clock, its sun and its weather say where.
import { el } from './dom';
import { button, tap, type Side, type SideHost } from './side';
import { svg } from './shapes';
import { warm } from './sound';
import { finishRound } from './watch';
import { RAD, byId, dot, toVec, type LonLat } from './world';

export interface City { name: string; country: string; at: LonLat; zone: string }
const c = (name: string, country: string, lat: number, lon: number, zone: string): City => ({ name, country, at: [lon, lat], zone });
export const CITIES: City[] = [
  c('Reykjavík', 'ISL', 64.15, -21.94, 'Atlantic/Reykjavik'), c('Lisbon', 'PRT', 38.72, -9.14, 'Europe/Lisbon'), c('London', 'GBR', 51.51, -0.13, 'Europe/London'),
  c('Tromsø', 'NOR', 69.65, 18.96, 'Europe/Oslo'), c('Rome', 'ITA', 41.9, 12.5, 'Europe/Rome'), c('Berlin', 'DEU', 52.52, 13.41, 'Europe/Berlin'),
  c('Athens', 'GRC', 37.98, 23.73, 'Europe/Athens'), c('Helsinki', 'FIN', 60.17, 24.94, 'Europe/Helsinki'), c('Istanbul', 'TUR', 41.01, 28.98, 'Europe/Istanbul'),
  c('Moscow', 'RUS', 55.76, 37.62, 'Europe/Moscow'), c('Novosibirsk', 'RUS', 55.03, 82.92, 'Asia/Novosibirsk'), c('Yakutsk', 'RUS', 62.03, 129.73, 'Asia/Yakutsk'),
  c('Casablanca', 'MAR', 33.57, -7.59, 'Africa/Casablanca'), c('Cairo', 'EGY', 30.04, 31.24, 'Africa/Cairo'), c('Dakar', 'SEN', 14.72, -17.47, 'Africa/Dakar'),
  c('Lagos', 'NGA', 6.52, 3.38, 'Africa/Lagos'), c('Nairobi', 'KEN', -1.29, 36.82, 'Africa/Nairobi'), c('Addis Ababa', 'ETH', 9.03, 38.74, 'Africa/Addis_Ababa'),
  c('Cape Town', 'ZAF', -33.92, 18.42, 'Africa/Johannesburg'), c('Antananarivo', 'MDG', -18.88, 47.51, 'Indian/Antananarivo'), c('Kinshasa', 'COD', -4.44, 15.27, 'Africa/Kinshasa'),
  c('Dubai', 'ARE', 25.2, 55.27, 'Asia/Dubai'), c('Tehran', 'IRN', 35.69, 51.39, 'Asia/Tehran'), c('Karachi', 'PAK', 24.86, 67.01, 'Asia/Karachi'),
  c('Mumbai', 'IND', 19.08, 72.88, 'Asia/Kolkata'), c('Kathmandu', 'NPL', 27.72, 85.32, 'Asia/Kathmandu'), c('Tashkent', 'UZB', 41.3, 69.24, 'Asia/Tashkent'),
  c('Bangkok', 'THA', 13.76, 100.5, 'Asia/Bangkok'), c('Singapore', 'SGP', 1.35, 103.82, 'Asia/Singapore'), c('Jakarta', 'IDN', -6.21, 106.85, 'Asia/Jakarta'),
  c('Manila', 'PHL', 14.6, 120.98, 'Asia/Manila'), c('Beijing', 'CHN', 39.9, 116.41, 'Asia/Shanghai'), c('Kashgar', 'CHN', 39.47, 75.99, 'Asia/Shanghai'),
  c('Seoul', 'KOR', 37.57, 126.98, 'Asia/Seoul'), c('Tokyo', 'JPN', 35.68, 139.69, 'Asia/Tokyo'), c('Ulaanbaatar', 'MNG', 47.89, 106.91, 'Asia/Ulaanbaatar'),
  c('Perth', 'AUS', -31.95, 115.86, 'Australia/Perth'), c('Darwin', 'AUS', -12.46, 130.84, 'Australia/Darwin'), c('Sydney', 'AUS', -33.87, 151.21, 'Australia/Sydney'),
  c('Auckland', 'NZL', -36.85, 174.76, 'Pacific/Auckland'), c('Suva', 'FJI', -18.12, 178.45, 'Pacific/Fiji'), c('Honolulu', 'USA', 21.31, -157.86, 'Pacific/Honolulu'),
  c('Anchorage', 'USA', 61.22, -149.9, 'America/Anchorage'), c('Vancouver', 'CAN', 49.28, -123.12, 'America/Vancouver'), c('Los Angeles', 'USA', 34.05, -118.24, 'America/Los_Angeles'),
  c('Denver', 'USA', 39.74, -104.99, 'America/Denver'), c('Mexico City', 'MEX', 19.43, -99.13, 'America/Mexico_City'), c('New York', 'USA', 40.71, -74.01, 'America/New_York'),
  c('Havana', 'CUB', 23.11, -82.37, 'America/Havana'), c('St. John’s', 'CAN', 47.56, -52.71, 'America/St_Johns'), c('Bogotá', 'COL', 4.71, -74.07, 'America/Bogota'),
  c('Lima', 'PER', -12.05, -77.04, 'America/Lima'), c('La Paz', 'BOL', -16.49, -68.12, 'America/La_Paz'), c('Santiago', 'CHL', -33.45, -70.67, 'America/Santiago'),
  c('Buenos Aires', 'ARG', -34.6, -58.38, 'America/Argentina/Buenos_Aires'), c('Ushuaia', 'ARG', -54.8, -68.3, 'America/Argentina/Ushuaia'), c('Rio de Janeiro', 'BRA', -22.91, -43.17, 'America/Sao_Paulo'),
  c('Manaus', 'BRA', -3.12, -60.02, 'America/Manaus'),
];

export interface Local { minutes: number; year: number; month: number; day: number; text: string; date: string }
/** What clocks and calendars in a time zone say. */
export function local(now: Date, zone?: string): Local {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).map((q) => [q.type, q.value]));
  return {
    minutes: Number(p.hour) * 60 + Number(p.minute), year: Number(p.year), month: Number(p.month), day: Number(p.day), text: `${p.hour}:${p.minute}`,
    date: new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long' }).format(now),
  };
}

/** Sunrise and sunset on a date (the usual sunrise equation, right to a minute or two), or whether the sun stays up or down. */
export function sun([lon, lat]: LonLat, year: number, month: number, day: number): { rise: Date; set: Date } | 'up' | 'down' {
  const sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD);
  const n = Date.UTC(year, month - 1, day) / 864e5 - 10957 + 0.0008; // days since noon on 1 January 2000
  const noon = n - lon / 360;
  const m = 357.5291 + 0.98560028 * noon;
  const l = m + 1.9148 * sin(m) + 0.02 * sin(2 * m) + 0.0003 * sin(3 * m) + 282.9372;
  const transit = noon + 0.0053 * sin(m) - 0.0069 * sin(2 * l);
  const tilt = Math.asin(sin(l) * sin(23.4397)) / RAD;
  const w = (sin(-0.833) - sin(lat) * sin(tilt)) / (cos(lat) * cos(tilt));
  if (w < -1) return 'up';
  if (w > 1) return 'down';
  const half = Math.acos(w) / RAD / 360;
  const date = (d: number) => new Date((d + 10957.5) * 864e5);
  return { rise: date(transit - half), set: date(transit + half) };
}

export const kmBetween = (a: LonLat, b: LonLat) => Math.acos(Math.max(-1, Math.min(1, dot(toVec(a), toVec(b))))) * 6371;
/** Full marks within 200 km, about half at 1,600 km. */
export const points = (km: number, helped: boolean) => Math.round(1000 * Math.exp(-Math.max(0, km - 200) / 2000) * (helped ? 0.7 : 1));

const SKY: [number, string][] = [[0, 'Clear sky'], [2, 'Some clouds'], [3, 'Overcast'], [48, 'Fog'], [57, 'Drizzle'], [67, 'Rain'], [77, 'Snow'], [82, 'Showers'], [86, 'Snow showers'], [99, 'Thunderstorm']];
export const sky = (code: number) => SKY.find(([most]) => code <= most)?.[1] ?? 'Hard to say';

/** The weather right now, from Open-Meteo. Only the places of the cities are sent. */
export async function weather(cities: City[]): Promise<string[]> {
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${cities.map((q) => q.at[1])}&longitude=${cities.map((q) => q.at[0])}&current=temperature_2m,weather_code,wind_speed_10m`,
    { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`Weather failed to load (${res.status})`);
  type Report = { current: { temperature_2m: number; weather_code: number; wind_speed_10m: number } };
  const got = await res.json() as Report | Report[]; // for a single city there is no list around it
  return [got].flat().map(({ current: q }) => `${sky(q.weather_code)}, ${String(Math.round(q.temperature_2m)).replace('-', '−')} °C${q.wind_speed_10m >= 30 ? ', windy' : ''}`);
}

const CASES = 5, MOST = 1000;
/** Every pin exactly on the city. */
export const SOLVED = CASES * MOST;
/** The day as a strip from midnight to midnight, light while the sun is up. */
function strip(light: [number, number][], now: number) {
  const box = svg('svg', { viewBox: '0 0 288 34', class: 'day', 'aria-hidden': 'true' }, svg('rect', { width: 288, height: 24, class: 'night' }));
  for (const [a, b] of light) box.append(svg('rect', { x: a / 5, width: (b - a) / 5, height: 24, class: 'light' }));
  for (let h = 6; h < 24; h += 6) {
    const t = svg('text', { x: h * 12, y: 33 });
    t.textContent = String(h);
    box.append(svg('path', { d: `M${h * 12} 20v4`, class: 'hour' }), t);
  }
  box.append(svg('path', { d: `M${now / 5} 0v24`, class: 'now' }));
  return box;
}

/** What can be known about a city from afar: the time, the date, the sun, the weather and, for who asked, the languages. */
export function clues(q: City, report: string, speak = false): Element[] {
  const now = new Date(), there = local(now, q.zone);
  const s = sun(q.at, there.year, there.month, there.day);
  const facts = el('dl');
  const add = (k: string, v: string) => facts.append(el('dt', { textContent: k }), el('dd', { textContent: v }));
  let light: [number, number][] = s === 'up' ? [[0, 1440]] : [];
  if (typeof s === 'string') add('Sun', s === 'up' ? 'Doesn’t set today' : 'Doesn’t rise today');
  else {
    const rise = local(s.rise, q.zone), set = local(s.set, q.zone), long = Math.round((s.set.getTime() - s.rise.getTime()) / 6e4);
    light = rise.minutes < set.minutes ? [[rise.minutes, set.minutes]] : [[0, set.minutes], [rise.minutes, 1440]];
    add('Sunrise', rise.text);
    add('Sunset', set.text);
    add('Daylight', `${Math.floor(long / 60)} h ${long % 60} min`);
  }
  add('Weather', report);
  if (speak) add('They speak', byId.get(q.country)!.languages.join(', '));
  add('Your clock', local(now).text);
  return [el('div', { className: 'clock', textContent: there.text }), el('p', { className: 'date', textContent: there.date }), strip(light, there.minutes), facts];
}
export const credit = () => el('p', { className: 'credit', innerHTML: 'Weather: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>' });

export function detective(host: SideHost): Side {
  const { map, plate } = host;
  const list = host.draw.deal(CITIES, CASES);
  const saved = host.saved as { results: { km: number; got: number }[]; guesses: LonLat[]; helped: boolean; stage: string; guess?: LonLat } | undefined;
  const results: { km: number; got: number }[] = saved?.results ?? [];
  let reports: string[] | undefined, silent = false, closed = false;
  let at = 0, helped = false, total = 0, minute = '';
  let guess: LonLat | undefined, since = 0;
  const guesses: LonLat[] = saved?.guesses ?? [];
  let stage: 'look' | 'told' | 'over' = 'look';

  weather(list).then((r) => { reports = r; }, () => { silent = true; }).finally(() => { if (!closed && stage !== 'over') draw(); });

  function draw() {
    const q = list[at], r = results[at];
    minute = local(new Date(), q.zone).text;
    plate.replaceChildren(
      el('p', { className: 'step', textContent: `Case ${at + 1} of ${list.length}` }),
      el('h2', { textContent: stage === 'told' ? `${q.name}, ${byId.get(q.country)!.name}` : 'Where is this, right now?' }),
      ...(stage === 'told' ? [
        el('p', { className: 'task', textContent: `${Math.round(r.km).toLocaleString('en')} km off: ${r.got.toLocaleString('en')} / ${MOST.toLocaleString('en')} points.` }),
        button(at + 1 < list.length ? 'Next case' : 'See the result', next),
      ] : guess ? [button('This is the place', settle)] : [el('p', { className: 'task', textContent: `Read the clues, then ${tap().toLowerCase()} the map. Up to 1,000 points: the closer, the more.` })]),
      ...clues(q, reports?.[at] ?? (silent ? 'No report today' : 'Calling…'), helped),
      ...(stage === 'look' && !helped ? [button('Ask what they speak (costs 30%)', () => { helped = true; draw(); }, 'plain')] : []),
      credit());
    host.refresh();
  }
  function settle() {
    if (stage !== 'look' || !guess) return;
    const q = list[at], km = kmBetween(guess, q.at), got = points(km, helped);
    results.push({ km, got });
    total += got;
    stage = 'told';
    since = performance.now();
    guesses.push(guess);
    warm(km);
    map.pins = [{ at: guess, colour: '#b9493a' }, { at: q.at, colour: '#ffd166', name: q.name }];
    draw();
    map.flyToPlace(q.at);
  }
  function next() {
    if (stage !== 'told' || performance.now() - since < 450) return; // the second half of a double click
    map.pins = [];
    map.reset();
    guess = undefined; helped = false;
    if (++at < list.length) { stage = 'look'; return draw(); }
    stage = 'over';
    const best = finishRound('clock', total)!;
    map.pins = [...guesses.map((g) => ({ at: g, colour: '#b9493a' })), ...list.map((q) => ({ at: q.at, colour: '#ffd166', name: q.name }))];
    plate.replaceChildren(
      el('div', { className: 'big' }, total.toLocaleString('en'), el('small', { textContent: ` / ${SOLVED.toLocaleString('en')}` })),
      el('p', { textContent: `Points. Your best: ${best.toLocaleString('en')} / ${SOLVED.toLocaleString('en')}` }),
      el('ul', { className: 'guesses' }, ...list.map((q, i) => el('li', {}, el('span', { textContent: q.name }), el('em', { textContent: `${Math.round(results[i].km).toLocaleString('en')} km off` })))),
      ...host.ending(results.map((r) => (r.got >= 800 ? '🟩' : r.got >= 500 ? '🟨' : r.got >= 200 ? '🟧' : '🟥')).join(''), `${total.toLocaleString('en')} / ${SOLVED.toLocaleString('en')} points`));
    host.refresh();
  }
  map.pins = [];
  map.reset();
  for (const r of results) total += r.got;
  if (results.length) { at = results.length - 1; stage = 'told'; since = -1000; next(); }
  if (saved?.stage === 'look') {
    helped = saved.helped;
    if (saved.guess) { guess = saved.guess; map.pins = [{ at: guess, colour: '#b9493a' }]; map.redraw(); }
  }
  if (stage === 'look') draw();
  return {
    kind: 'clock',
    view: () => ({ score: total.toLocaleString('en'), of: `of ${SOLVED.toLocaleString('en')} points`, over: stage === 'over' }),
    enter() {},
    click(_, place) {
      if (stage !== 'look' || !place) return;
      const first = !guess;
      guess = place;
      map.pins = [{ at: place, colour: '#b9493a' }];
      if (first) draw();
    },
    tick() { if (stage !== 'over' && local(new Date(), list[at].zone).text !== minute) draw(); },
    wrap() { if (stage === 'told' && at + 1 >= list.length) { since = -1000; next(); } },
    close() { closed = true; map.pins = []; },
    state: () => ({ results, guesses, helped, stage, guess }),
  };
}
