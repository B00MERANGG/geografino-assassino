// Ghost countries: places that are gone. Find where they were on today's map, then say when.
import { el } from './dom';
import { type Random } from './random';
import { button, plural, tap, type Side, type SideHost } from './side';
import { play } from './sound';
import { finishRound } from './watch';
import { byId } from './world';

export interface Ghost {
  name: string;
  /** First and last year; negative years are BC. */
  from: number; to: number;
  clue: string;
  /** Today's countries where most of it lay. They light up afterwards. */
  lands: string[];
  /** Also right: it held a part of these. */
  also: string[];
}
const g = (name: string, from: number, to: number, lands: string, also: string, clue: string): Ghost =>
  ({ name, from, to, clue, lands: lands.split(' '), also: also ? also.split(' ') : [] });

export const GHOSTS: Ghost[] = [
  g('Yugoslavia', 1918, 1992, 'SRB HRV SVN BIH MNE MKD UNK', '', 'Six republics, five nations, four languages, one Tito.'),
  g('Czechoslovakia', 1918, 1992, 'CZE SVK', 'UKR', 'It ended so politely that they called it the Velvet Divorce.'),
  g('Soviet Union', 1922, 1991, 'RUS UKR BLR KAZ UZB TKM KGZ TJK GEO ARM AZE EST LVA LTU MDA', '', 'Fifteen republics and eleven time zones.'),
  g('East Germany', 1949, 1990, 'DEU', '', 'It built a wall to keep its own people in.'),
  g('Kingdom of Prussia', 1701, 1918, 'DEU POL', 'RUS LTU DNK FRA BEL CZE CHE', 'Famous for spiked helmets and discipline.'),
  g('Austria-Hungary', 1867, 1918, 'AUT HUN CZE SVK SVN HRV BIH', 'ROU POL UKR ITA SRB MNE', 'One emperor, two parliaments, about a dozen languages.'),
  g('Ottoman Empire', 1299, 1922, 'TUR GRC BGR MKD ALB SRB BIH UNK SYR LBN IRQ PSE JOR EGY LBY TUN DZA', 'ROU MDA UKR HUN HRV MNE CYP SAU YEM KWT QAT GEO ARM AZE SDN ERI DJI SOM RUS SVK IRN ARE BHR', 'Its sultans ruled from Topkapı Palace.'),
  g('Byzantine Empire', 395, 1453, 'TUR GRC', 'BGR ITA MKD ALB SRB HRV CYP SYR LBN PSE JOR EGY LBY TUN DZA ESP UKR GEO ARM MLT BIH MNE UNK ROU MAR SVN RUS SMR VAT', 'It called itself Roman to the very end, and spoke Greek.'),
  g('Polish–Lithuanian Commonwealth', 1569, 1795, 'POL LTU BLR UKR LVA', 'EST RUS MDA SVK', 'Nobles elected the king, and its neighbours carved it up three times.'),
  g('Republic of Venice', 697, 1797, 'ITA', 'HRV SVN MNE ALB GRC CYP BIH TUR', 'A sea power built on wooden piles and ruled by doges.'),
  g('Papal States', 756, 1870, 'ITA VAT', 'FRA SMR', 'The pope was its king.'),
  g('Kingdom of the Two Sicilies', 1816, 1861, 'ITA', '', 'There is only one island of that name. The other half was Naples.'),
  g('Republic of Ragusa', 1358, 1808, 'HRV', 'BIH', 'A tiny city republic with giant walls. Today it is called Dubrovnik.'),
  g('Kalmar Union', 1397, 1523, 'DNK SWE NOR', 'FIN ISL DEU GBR', 'Three northern crowns on one head.'),
  g('Al-Andalus', 711, 1492, 'ESP PRT', 'FRA MAR AND', 'It left behind the Alhambra.'),
  g('Carthage', -814, -146, 'TUN', 'DZA LBY ESP ITA MLT MAR FRA PRT', 'Hannibal took its elephants over the Alps.'),
  g('Achaemenid Persian Empire', -550, -330, 'IRN IRQ TUR SYR', 'EGY LBN PSE JOR AFG PAK ARM AZE GEO TKM UZB TJK KGZ KAZ GRC BGR MKD CYP LBY KWT SAU ROU BHR OMN ARE QAT SDN RUS', 'Founded by Cyrus the Great, ended by Alexander the Great.'),
  g('Safavid Iran', 1501, 1736, 'IRN AZE', 'ARM GEO IRQ AFG TKM RUS TUR UZB PAK BHR KWT', 'Its shahs made Isfahan “half the world”.'),
  g('Mughal Empire', 1526, 1857, 'IND PAK BGD', 'AFG', 'One of its emperors built the Taj Mahal for his wife.'),
  g('Vijayanagara Empire', 1336, 1646, 'IND', '', 'Its capital is now the field of boulders and temples at Hampi.'),
  g('Kingdom of Sikkim', 1642, 1975, 'IND', 'CHN BTN NPL', 'A Himalayan kingdom that voted to join its big neighbour.'),
  g('Khmer Empire', 802, 1431, 'KHM THA LAO', 'VNM MMR MYS', 'It built Angkor Wat.'),
  g('Mongol Empire', 1206, 1368, 'MNG CHN KAZ UZB TKM KGZ IRN RUS', 'TJK AFG PAK IRQ AZE ARM GEO TUR UKR BLR MDA KOR PRK SYR BGR ROU POL HUN MMR KWT LTU', 'The largest land empire ever, begun on horseback.'),
  g('Manchukuo', 1932, 1945, 'CHN', '', 'A puppet state under the last emperor of China.'),
  g('Korean Empire', 1897, 1910, 'KOR PRK', '', 'It lasted thirteen years, with one country where there are now two.'),
  g('Ryukyu Kingdom', 1429, 1879, 'JPN', '', 'Islands that traded with everyone. The best known is Okinawa.'),
  g('Tannu Tuva', 1921, 1944, 'RUS', '', 'Hardly anyone recognised it, but collectors loved its odd-shaped stamps.'),
  g('South Vietnam', 1955, 1975, 'VNM', '', 'Its capital was Saigon.'),
  g('United Arab Republic', 1958, 1961, 'EGY SYR', 'PSE', 'Two countries that don’t touch became one, for three years.'),
  g('South Yemen', 1967, 1990, 'YEM', '', 'The only communist state in the Arab world, with Aden as its capital.'),
  g('Kingdom of Hejaz', 1916, 1925, 'SAU', 'JOR', 'It held Mecca and Medina, and Lawrence fought beside its army.'),
  g('Zanzibar Sultanate', 1856, 1964, 'TZA', 'KEN SOM', 'Rich on cloves, and loser of the shortest war in history: under an hour.'),
  g('Rhodesia', 1965, 1979, 'ZWE', '', 'Named after a diamond magnate. It declared its own independence and nobody accepted it.'),
  g('Biafra', 1967, 1970, 'NGA', '', 'It broke away with half of a yellow sun on its flag.'),
  g('Orange Free State', 1854, 1902, 'ZAF', '', 'A Boer republic named after a river, not a fruit.'),
  g('Zulu Kingdom', 1816, 1897, 'ZAF', 'SWZ LSO MOZ', 'King Shaka made it a power to fear.'),
  g('Kingdom of Kongo', 1390, 1914, 'AGO COD COG', 'GAB', 'Its king wrote letters to the king of Portugal.'),
  g('Kingdom of Dahomey', 1600, 1904, 'BEN', 'TGO NGA', 'Its army had a famous regiment of women.'),
  g('Mali Empire', 1235, 1670, 'MLI SEN GMB GIN', 'MRT GNB BFA CIV NER SLE GHA NGA', 'Its king Mansa Musa was so generous in Cairo that the price of gold fell.'),
  g('Ghana Empire', 300, 1200, 'MRT MLI', 'SEN GIN', 'Careful: it was nowhere near the country that took its name.'),
  g('Songhai Empire', 1464, 1591, 'MLI NER', 'NGA MRT BFA SEN GIN BEN GMB DZA GNB', 'It ruled Timbuktu until an army with guns crossed the Sahara.'),
  g('Sokoto Caliphate', 1804, 1903, 'NGA', 'NER CMR BFA BEN TCD CAF', 'Founded by a scholar, Usman dan Fodio.'),
  g('Kingdom of Kush', -1070, 350, 'SDN', 'EGY ERI ETH SSD', 'It has more pyramids than its northern neighbour, and once conquered it.'),
  g('Kingdom of Aksum', 100, 940, 'ETH ERI', 'YEM DJI SDN SAU SOM', 'It raised giant stone obelisks and became Christian early.'),
  g('Aztec Empire', 1428, 1521, 'MEX', 'GTM', 'Its capital stood on an island in a lake.'),
  g('Inca Empire', 1438, 1533, 'PER ECU BOL CHL', 'ARG COL', 'It had no wheels and no writing, but 30,000 km of roads.'),
  g('Gran Colombia', 1819, 1831, 'COL VEN ECU PAN', 'PER BRA GUY CRI NIC HND', 'Simón Bolívar’s big idea. It fell apart as he died.'),
  g('Federal Republic of Central America', 1823, 1841, 'GTM SLV HND NIC CRI', 'MEX BLZ', 'Five neighbours that tried being one country.'),
  g('Republic of Texas', 1836, 1846, 'USA', 'MEX', 'Remember the Alamo?'),
  g('Kingdom of Hawaii', 1795, 1893, 'USA', '', 'Its last queen, Liliʻuokalani, also wrote songs.'),
  g('Dominion of Newfoundland', 1907, 1949, 'CAN', '', 'An island that joined its neighbour after two referendums.'),
  g('West Indies Federation', 1958, 1962, 'JAM TTO BRB ATG DMA GRD KNA LCA VCT', '', 'Ten island colonies in one country, until the biggest walked out.'),
];

export const year = (y: number) => (y < 0 ? `${-y} BC` : y < 1000 ? `AD ${y}` : String(y));
export const span = (q: Ghost) => `${year(q.from)} to ${year(q.to)}`;
/** One year from its life and three from before or after, in order. */
export function years(ghost: Ghost, random: Random = Math.random): { options: number[]; right: number } {
  const age = ghost.to - ghost.from;
  const right = Math.round(ghost.from + age * (0.25 + random() * 0.5));
  const options = [right];
  const step = Math.max(10, Math.min(120, age * 0.2));
  // Never so late that it is obviously wrong.
  const last = 2015;
  for (let i = 0; options.length < 4; i++) {
    const gap = step * (1 + random() * (3 + i / 20));
    const y = Math.round(random() < 0.5 ? ghost.from - gap : ghost.to + gap);
    if (y && y <= last && options.every((o) => Math.abs(o - y) >= 8)) options.push(y);
  }
  return { options: options.sort((a, b) => a - b), right };
}

const ROUNDS = 8, TAPS = 2;
export const HAUNTED = ROUNDS * 2;
/** The colour of the lands it had, and of a country that it never held. */
export const MIST = '#8fd3e6', WRONG = '#b9493a';

export function ghosts(host: SideHost): Side {
  const { map, plate } = host;
  const list = host.draw.deal(GHOSTS, ROUNDS), dates = list.map((q) => years(q, host.draw.random));
  const saved = host.saved as { marks: { place: boolean; time: boolean }[]; stage: 'where' | 'when' | 'told' | 'over'; place: boolean; missed: string[]; taps: number } | undefined;
  const marks: { place: boolean; time: boolean }[] = saved?.marks ?? [];
  let at = 0, taps = 0, total = 0;
  let stage: 'where' | 'when' | 'told' | 'over' = 'where';
  let place = false, chosen: number | undefined;
  let since = 0;
  let missed: string[] = [];
  let quiz = dates[0];

  function start() {
    stage = 'where'; missed = []; taps = 0; place = false; chosen = undefined;
    quiz = dates[at];
    map.clearMarks();
    map.selected = undefined;
    map.reset();
    draw();
  }
  function draw() {
    const q = list[at];
    const names = (ids: string[]) => ids.map((id) => byId.get(id)!.name).join(', ');
    plate.replaceChildren(
      el('p', { className: 'step', textContent: `Ghost ${at + 1} of ${list.length}` }),
      el('h2', { textContent: q.name }),
      el('p', { textContent: q.clue }),
      ...(stage === 'where' ? [
        el('p', { className: 'task', textContent: `${tap()} a country where it used to be: one point. Then name the time: one more. ${plural(TAPS - taps, 'try', 'tries')} left.` }),
        button('Show me', () => found(false), 'plain'),
      ] : [
        el('p', { className: 'task', textContent: `${place ? 'Right.' : 'It was here.'} Today: ${names(q.lands)}.` }),
        ...(q.also.length ? [el('p', { className: 'task', textContent: `It also held parts of ${names(q.also)}.` })] : []),
        el('p', { className: 'task', textContent: stage === 'when' ? 'In which of these years did it exist?' : `It lasted from ${span(q)}.` }),
        el('div', { className: 'years' }, ...quiz.options.map((y) => {
          const b = button(year(y), () => when(y), '');
          b.disabled = stage !== 'when';
          b.classList.toggle('yes', stage === 'told' && y === quiz.right);
          b.classList.toggle('no', stage === 'told' && y === chosen && y !== quiz.right);
          return b;
        })),
        ...(stage === 'told' ? [button(at + 1 < list.length ? 'Next ghost' : 'See the result', next)] : []),
      ]));
    host.refresh();
  }
  function found(good: boolean) {
    if (stage !== 'where') return;
    place = good;
    if (good) total++;
    stage = 'when';
    since = performance.now();
    for (const id of missed) map.mark(id, undefined);
    const lands = list[at].lands.map((id) => byId.get(id)!);
    for (const c of lands) map.paint(c.id, MIST, { animate: true });
    draw(); // first, so that the camera knows how much of the map the panel covers
    map.flyToAll(lands);
  }
  function when(y: number) {
    if (stage !== 'when' || performance.now() - since < 450) return; // the second half of a double click
    chosen = y;
    const good = y === quiz.right;
    if (good) total++;
    host.flash(good, MIST);
    marks.push({ place, time: good });
    stage = 'told';
    draw();
  }
  function next() {
    if (stage !== 'told') return;
    if (++at < list.length) return start();
    stage = 'over';
    map.clearMarks();
    map.reset();
    const best = finishRound('ghosts', total);
    plate.replaceChildren(
      el('div', { className: 'big' }, String(total), el('small', { textContent: ` / ${HAUNTED}` })),
      el('p', { textContent: `Your best: ${best} / ${HAUNTED}. One point for the place, one for the time.` }),
      el('ul', { className: 'guesses' }, ...list.map((q, i) => el('li', { className: marks[i].place || marks[i].time ? '' : 'wrong' },
        el('span', { textContent: q.name }), el('em', { textContent: marks[i].place && marks[i].time ? span(q) : marks[i].place ? 'place only' : marks[i].time ? 'time only' : 'missed' })))),
      ...host.ending(marks.map((m) => (m.place && m.time ? '🟩' : m.place || m.time ? '🟨' : '🟥')).join(''), `${total} / ${HAUNTED}`));
    host.refresh();
  }
  for (const m of marks) total += Number(m.place) + Number(m.time);
  if (saved?.stage === 'told' || saved?.stage === 'over') { at = marks.length - 1; stage = 'told'; next(); } else {
    at = marks.length;
    start();
    if (saved?.stage === 'when') found(saved.place);
    else if (saved?.taps) { ({ taps, missed } = saved); for (const id of missed) map.paint(id, WRONG); draw(); }
  }
  return {
    kind: 'ghosts',
    view: () => ({ score: String(total), of: `of ${HAUNTED}`, over: stage === 'over' }),
    enter() {},
    click(hit) {
      if (stage !== 'where' || !hit) return;
      if (!hit.country) return host.toast(hit.name); // no country, so no guess
      const q = list[at], { id, name } = hit.country;
      if (q.lands.includes(id) || q.also.includes(id)) { play('good'); return found(true); }
      if (missed.includes(id)) return host.toast(`You tried ${name}`);
      missed.push(id);
      play('bad');
      host.toast(`Not in ${name}`);
      map.paint(id, WRONG, { animate: true });
      if (++taps >= TAPS) found(false); else draw();
    },
    wrap() { if (stage === 'told' && at + 1 >= list.length) next(); },
    close() {},
    state: () => ({ marks, stage, place, missed, taps }),
  };
}
