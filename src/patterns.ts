// What the flag blender is made of: the pattern, the colours and the emblem of every flag it knows.

// ---- Drawing, on a flag of 900 by 600 ----------------------------------------------

const rect = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const disc = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const shape = (points: string, fill: string) => `<polygon points="${points}" fill="${fill}"/>`;
const line = (d: string, width: number, stroke: string) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
const field = (fill: string) => rect(0, 0, 900, 600, fill);
/** Stripes with these shares of the height, or of the width. Each reaches a little under the next, so that no seam shows. */
const split = (size: number, shares: number[], one: (from: number, long: number, i: number) => string) => {
  const whole = shares.reduce((a, b) => a + b);
  let at = 0;
  return shares.map((s, i) => { const from = at; at += s * size / whole; return one(+from.toFixed(1), +(Math.min(size, at + 1) - from).toFixed(1), i); }).join('');
};
const rows = (shares: number[], ...fills: string[]) => split(600, shares, (y, h, i) => rect(0, y, 900, h, fills[i % fills.length]));
const cols = (shares: number[], ...fills: string[]) => split(900, shares, (x, w, i) => rect(x, 0, w, 600, fills[i % fills.length]));
const even = (n: number) => Array.from({ length: n }, () => 1);
/** A triangle on the pole. */
const wedge = (tip: number, fill: string) => shape(`0,0 ${tip},300 0,600`, fill);
const cross = (x: number, y: number, size: number, width: number, fill: string) => rect(x - size / 2, y - width / 2, size, width, fill) + rect(x - width / 2, y - size / 2, width, size, fill);
/** A cross that runs from edge to edge, its upright towards the pole. */
const nordic = (x: number, w: number, h: number, fill: string) => rect(0, 300 - h / 2, 900, h, fill) + rect(x - w / 2, 0, w, 600, fill);
const SALTIRE = 'M0 0 L900 600 M0 600 L900 0', UP = 'M-90 660 L990 -60';
const jack = (b: string, c: string) => line(SALTIRE, 125, b) + line(SALTIRE, 45, c) + cross(450, 300, 900, 200, b) + cross(450, 300, 900, 116, c);
const waves = (b: string, c: string) => [0, 1, 2, 3].map((i) => `<path d="M-75 ${355 + i * 66} q75 -52 150 0 ${'t150 0 '.repeat(6)}V600 H-75z" fill="${i % 2 ? c : b}"/>`).join('');
/** Teeth along a line. */
const teeth = (n: number, base: number, tip: number, fill: string) => shape(`0,0 ${base},0 ${Array.from({ length: n }, (_, i) => `${tip},${((i + 0.5) * 600 / n).toFixed(1)} ${base},${((i + 1) * 600 / n).toFixed(1)}`).join(' ')} 0,600`, fill);
const FORK = 'M0 0 L450 300 L0 600 M450 300 H900';

type Spot = [x: number, y: number, r: number, ...on: number[]];
export interface Pattern {
  /** Drawn after these: one of them is shown as the answer. */
  ids: string[];
  /** Patterns with the same name here look alike: whoever has one of them is right. */
  kin?: string;
  /** Right as well, but never shown first, because the drawing isn't quite theirs. */
  also?: string[];
  colours: number;
  /** Where the emblem goes: its middle, half its size, and the colours it lies on. Where a real flag has a star or a leaf, the emblem takes its place. */
  spot: Spot;
  /** The emblem lies on a disc, and these colours are around it. */
  round?: number[];
  /** Too plain, or too full, to be the small one of two patterns, or the big one. */
  notSmall?: true;
  notBig?: true;
  draw(...c: string[]): string;
}

const MID: Spot = [450, 300, 92, 1], PALE: Spot = [450, 300, 130, 1];
const three = (a: string, b: string, c: string) => rows([1, 1, 1], a, b, c), pales = (a: string, b: string, c: string) => cols([1, 1, 1], a, b, c);

export const PATTERNS: Pattern[] = [
  // Two colours
  { ids: ['CHN', 'VNM', 'MAR', 'SOM', 'TUR', 'ALB', 'KGZ', 'CYP', 'FSM', 'SAU', 'UNK', 'HKG', 'MAC', 'IMN', 'TKL', 'MNP', 'VIR', 'BLM', 'CCK', 'CL-RN', 'FM-KSA', 'FM-PNI', 'FM-YAP', 'FR-20R', 'PG-NSB', 'KM-G', 'KM-M'], kin: 'plain', also: ['TUN', 'KAZ', 'KOR', 'AFG'], colours: 2, notSmall: true, spot: [450, 300, 215, 0], draw: (a) => field(a) },
  { ids: ['JPN'], kin: 'disc', also: ['KOR'], colours: 2, round: [0], spot: [450, 300, 122, 1], draw: (a, b) => field(a) + disc(450, 300, 180, b) },
  { ids: ['PLW'], kin: 'disc', colours: 2, round: [0], spot: [393, 300, 122, 1], draw: (a, b) => field(a) + disc(393, 300, 180, b) },
  { ids: ['BGD'], kin: 'disc', colours: 2, round: [0], spot: [405, 300, 135, 1], draw: (a, b) => field(a) + disc(405, 300, 200, b) },
  { ids: ['TUN'], kin: 'disc', colours: 2, round: [0], spot: [450, 300, 104, 1], draw: (a, b) => field(a) + disc(450, 300, 152, b) },
  { ids: ['SWE'], kin: 'nordic', colours: 2, spot: [645, 121, 98, 0], draw: (a, b) => field(a) + nordic(338, 113, 120, b) },
  { ids: ['DNK'], kin: 'nordic', colours: 2, spot: [645, 126, 104, 0], draw: (a, b) => field(a) + nordic(340, 97, 86, b) },
  { ids: ['FIN', 'GB-ZET'], kin: 'nordic', colours: 2, spot: [645, 112, 92, 0], draw: (a, b) => field(a) + nordic(325, 142, 148, b) },
  { ids: ['GB-BRR'], kin: 'nordic', colours: 2, spot: [610, 126, 104, 0], draw: (a, b) => field(a) + nordic(270, 74, 83, b) },
  { ids: ['CAN'], kin: 'pale', colours: 2, spot: [450, 300, 190, 0], draw: (a, b) => cols([1, 2, 1], b, a, b) },
  { ids: ['NFK'], kin: 'pale', colours: 2, spot: [450, 300, 160, 0], draw: (a, b) => cols([3, 4, 3], b, a, b) },
  { ids: ['PER', 'NGA', 'GTM', 'BRB', 'MNG', 'PT-30'], kin: 'pale', colours: 2, spot: [450, 300, 125, 1], draw: (a, b) => cols([1, 1, 1], a, b, a) },
  { ids: ['QAT'], kin: 'teeth', colours: 2, spot: [610, 300, 190, 0], draw: (a, b) => field(a) + teeth(9, 264, 336, b) },
  { ids: ['BHR'], kin: 'teeth', colours: 2, spot: [625, 300, 190, 0], draw: (a, b) => field(a) + teeth(5, 222, 360, b) },
  { ids: ['PF-AU'], kin: 'pale', colours: 2, spot: [450, 300, 185, 1], draw: (a, b) => cols([1, 3, 1], a, b, a) },
  { ids: ['PR-CUL'], colours: 2, spot: [450, 300, 180, 0], draw: (a, b) => cols([29, 26, 91, 25, 29], a, b) },
  { ids: ['PAK'], colours: 2, spot: [562, 300, 200, 0], draw: (a, b) => cols([1, 3], b, a) },
  { ids: ['TON'], kin: 'canton', colours: 2, spot: [188, 140, 110, 1], draw: (a, b) => field(a) + rect(0, 0, 375, 280, b) },
  { ids: ['WSM', 'TWN'], kin: 'canton', colours: 2, spot: [225, 150, 118, 1], draw: (a, b) => field(a) + rect(0, 0, 450, 300, b) },
  { ids: ['NRU'], kin: 'stripe', colours: 2, spot: [230, 455, 115, 0], draw: (a, b) => field(a) + rect(0, 275, 900, 50, b) },
  { ids: ['CUW'], kin: 'stripe', colours: 2, spot: [190, 180, 130, 0], draw: (a, b) => field(a) + rect(0, 375, 900, 75, b) },
  { ids: ['ABW'], kin: 'stripe', colours: 2, spot: [190, 185, 130, 0], draw: (a, b) => field(a) + rect(0, 400, 900, 33, b) + rect(0, 467, 900, 33, b) },
  { ids: ['MNE', 'GUM'], kin: 'border', colours: 2, spot: [450, 300, 185, 0], draw: (a, b) => field(b) + rect(32, 32, 836, 536, a) },
  { ids: ['MDV'], kin: 'border', also: ['GRD'], colours: 2, spot: [450, 300, 115, 0], draw: (a, b) => field(b) + rect(150, 150, 600, 300, a) },
  { ids: ['PNG', 'CXR', 'GUF', 'IT-82'], kin: 'falling', colours: 2, spot: [655, 175, 125, 1], draw: (a, b) => field(a) + shape('0,0 900,0 900,600', b) },
  { ids: ['BTN', 'ES-LZ'], colours: 2, spot: [235, 180, 125, 0], draw: (a, b) => field(a) + shape('0,600 900,0 900,600', b) },
  { ids: ['CHE'], colours: 2, spot: [135, 120, 92, 0], draw: (a, b) => field(a) + cross(450, 300, 400, 125, b) },
  { ids: ['GRC', 'URY'], colours: 2, spot: [167, 167, 128, 1], draw: (a, b) => rows(even(9), b, a) + rect(0, 0, 334, 334, b) },
  { ids: ['AUT', 'ARG', 'PF-GA', 'CL-JF', 'SLV', 'NIC', 'HND'], kin: 'bars', colours: 2, spot: MID, draw: (a, b) => rows([1, 1, 1], a, b, a) },
  { ids: ['ESP', 'LBN', 'KHM', 'PYF'], kin: 'bars', colours: 2, spot: [450, 300, 132, 1], draw: (a, b) => rows([1, 2, 1], a, b, a) },
  { ids: ['LVA'], kin: 'bars', colours: 2, spot: [160, 120, 96, 0], draw: (a, b) => rows([2, 1, 2], a, b, a) },
  { ids: ['MD-SN'], kin: 'bars', colours: 2, spot: [160, 114, 94, 0], draw: (a, b) => rows([3, 2, 3], a, b, a) },
  { ids: ['MRT'], kin: 'bars', colours: 2, spot: [450, 300, 150, 1], draw: (a, b) => rows([1, 3, 1], a, b, a) },
  { ids: ['POL', 'BFA', 'IDN', 'MCO', 'UKR', 'SGP', 'HTI', 'LIE', 'SMR', 'AGO', 'GB-WLS'], kin: 'halves', colours: 2, spot: [160, 150, 115, 0], draw: (a, b) => rows([1, 1], a, b) },
  { ids: ['GIB'], colours: 2, spot: [450, 200, 165, 0], draw: (a, b) => rows([2, 1], a, b) },
  { ids: ['DZA', 'MLT', 'VAT'], kin: 'sides', colours: 2, spot: [225, 300, 165, 0], draw: (a, b) => cols([1, 1], a, b) },
  { ids: ['PRT', 'PT-20'], kin: 'sides', colours: 2, spot: [630, 300, 185, 1], draw: (a, b) => cols([2, 3], a, b) },
  { ids: ['BIH'], colours: 2, spot: [545, 195, 112, 1], draw: (a, b) => field(a) + shape('238,0 689,0 689,600', b) },
  { ids: ['GB-AGY'], colours: 2, spot: [450, 440, 118, 0], draw: (a, b) => field(a) + shape('0,510 450,20 900,510 900,600 815,600 450,165 85,600 0,600', b) },
  { ids: ['GB-LDY'], colours: 2, spot: [585, 175, 140, 0], draw: (a, b) => field(a) + shape('0,0 265,0 265,350 565,350 565,600 0,600', b) },
  { ids: ['MKD'], colours: 2, spot: [450, 300, 112, 1], notSmall: true, draw: (a, b) => field(a) + ['0,0 135,0 450,300', '900,0 765,0 450,300', '0,600 135,600 450,300', '900,600 765,600 450,300', '390,0 510,0 450,300', '390,600 510,600 450,300', '0,240 0,360 450,300', '900,240 900,360 450,300'].map((q) => shape(q, b)).join('') + disc(450, 300, 178, a) + disc(450, 300, 152, b) },
  { ids: ['GRL'], colours: 2, spot: [735, 150, 115, 0], draw: (a, b) => rows([1, 1], a, b) + `<path d="M150 300 a200 200 0 0 1 400 0z" fill="${b}"/><path d="M150 300 a200 200 0 0 0 400 0z" fill="${a}"/>` },
  { ids: ['GB-SCT', 'JEY', 'ES-TF', 'CO-SAP'], colours: 2, spot: [450, 86, 74, 0], draw: (a, b) => field(a) + line(SALTIRE, 100, b) },
  { ids: ['GB-ENG', 'GB-CON'], kin: 'cross', colours: 2, spot: [195, 120, 98, 0], draw: (a, b) => field(a) + rect(0, 240, 900, 120, b) + rect(396, 0, 108, 600, b) },
  { ids: ['GEO'], kin: 'cross', colours: 2, spot: [195, 120, 98, 0], draw: (a, b) => field(a) + cross(450, 300, 900, 120, b) + [[707, 118], [193, 482], [707, 482]].map(([x, y]) => cross(x, y, 116, 34, b)).join('') },
  { ids: ['GG-SRK'], kin: 'cross', colours: 2, spot: [250, 180, 150, 1], draw: (a, b) => field(a) + rect(0, 240, 900, 120, b) + rect(396, 0, 108, 600, b) + rect(0, 0, 504, 360, b) },
  { ids: ['KAZ'], kin: 'trimming', colours: 2, spot: [520, 300, 200, 0], draw: (a, b) => field(a) + Array.from({ length: 6 }, (_, i) => shape(`28,${32 + i * 90} 56,${2 + i * 90 + 30} 84,${32 + i * 90} 56,${77 + i * 90}`, b) + rect(28, 84 + i * 90, 56, 13, b)).join('') + rect(28, 18, 6, 564, b) + rect(78, 18, 6, 564, b) },
  { ids: ['TKM'], kin: 'trimming', colours: 2, spot: [640, 300, 190, 0], draw: (a, b) => field(a) + rect(112, 0, 160, 600, b) + [60, 180, 300, 420, 540].map((y) => shape(`140,${y} 165,${y - 38} 219,${y - 38} 244,${y} 219,${y + 38} 165,${y + 38}`, a) + shape(`166,${y} 192,${y - 22} 218,${y} 192,${y + 22}`, b)).join('') },

  // Three colours
  { ids: ['AUS', 'NZL', 'FJI', 'TUV', 'AIA', 'BMU', 'CYM', 'COK', 'FLK', 'MSR', 'NIU', 'PCN', 'SGS', 'SHN', 'TCA', 'VGB', 'SH-AC', 'GB-BAT'], kin: 'jack', also: ['IOT'], colours: 3, spot: [675, 330, 170, 0], draw: (a, b, c) => field(a) + `<svg x="0" y="0" width="450" height="300" viewBox="0 0 900 600" preserveAspectRatio="none">${jack(b, c)}</svg>` },
  { ids: ['GBR'], colours: 3, round: [2, 0], notBig: true, spot: [450, 300, 104, 1], draw: (a, b, c) => field(a) + jack(b, c) + disc(450, 300, 150, b) },
  { ids: ['TLS'], kin: 'arrow', colours: 3, spot: [96, 300, 78, 2], draw: (a, b, c) => field(a) + wedge(450, b) + wedge(300, c) },
  { ids: ['ERI'], colours: 3, spot: [225, 300, 128, 2], draw: (a, b, c) => rows([1, 1], a, b) + wedge(900, c) },
  { ids: ['DOM'], colours: 3, spot: [186, 118, 98, 1], draw: (a, b, c) => field(a) + rect(0, 0, 373, 230, b) + rect(527, 370, 373, 230, b) + rect(527, 0, 373, 230, c) + rect(0, 370, 373, 230, c) },
  { ids: ['SLB'], colours: 3, spot: [165, 138, 112, 0], draw: (a, b, c) => shape('0,0 900,0 0,600', a) + shape('900,0 900,600 0,600', b) + line(UP, 62, c) },
  { ids: ['COD'], colours: 3, spot: [150, 125, 102, 0], draw: (a, b, c) => field(a) + shape('0,600 0,450 843,0 900,0 900,150 57,600', b) + shape('0,600 0,480 900,0 900,120', c) },
  { ids: ['MHL'], colours: 3, spot: [185, 180, 145, 0], draw: (a, b, c) => field(a) + shape('0,592 0,576 900,70 900,245', b) + shape('0,581 0,571 900,10 900,127', c) },
  { ids: ['PRK'], colours: 3, round: [2], spot: [300, 300, 95, 1], draw: (a, b, c) => rows([6, 1, 22, 1, 6], a, b, c, b, a) + disc(300, 300, 134, b) },
  { ids: ['CPV'], colours: 3, spot: [290, 150, 128, 0], draw: (a, b, c) => rows([6, 1, 1, 1, 3], a, b, c, b, a) },
  { ids: ['BWA'], colours: 3, spot: [160, 112, 94, 0], draw: (a, b, c) => rows([9, 1, 4, 1, 9], a, b, c, b, a) },
  { ids: ['RWA', 'COL', 'ECU', 'VE-O'], kin: 'top-heavy', colours: 3, spot: [735, 150, 125, 0], draw: (a, b, c) => rows([2, 1, 1], a, b, c) },
  { ids: ['MD-GA'], kin: 'top-heavy', colours: 3, spot: [160, 180, 125, 0], draw: (a, b, c) => rows([3, 1, 1], a, b, c) },
  { ids: ['RS-VO'], colours: 3, spot: [450, 300, 190, 1], draw: (a, b, c) => rows([1, 8, 1], a, b, c) },
  { ids: ['BQ-SA'], colours: 3, spot: [450, 300, 140, 2], draw: (a, b, c) => rows([1, 1], a, b) + shape('0,300 450,0 900,300 450,600', c) },
  { ids: ['BQ-SE'], colours: 3, spot: [215, 145, 100, 0], draw: (a, b, c) => field(b) + [[18, 18], [459, 18], [18, 309], [459, 309]].map(([x, y]) => rect(x, y, 423, 273, a)).join('') + shape('210,300 450,146 690,300 450,454', b) + shape('244,300 450,168 656,300 450,432', c) },
  { ids: ['GB-SKY'], colours: 3, spot: [700, 118, 100, 0], draw: (a, b, c) => field(a) + `<circle cx="323" cy="300" r="160" fill="none" stroke="${c}" stroke-width="66"/>` + nordic(323, 78, 82, b) },
  { ids: ['TGO'], colours: 3, spot: [167, 180, 135, 2], draw: (a, b, c) => rows(even(5), a, b) + rect(0, 0, 334, 360, c) },
  { ids: ['BLZ'], colours: 3, round: [0], spot: [450, 300, 140, 2], draw: (a, b, c) => rows([1, 8, 1], b, a, b) + disc(450, 300, 205, c) },
  { ids: ['NPL'], colours: 3, spot: [178, 455, 80, 2], draw: (a, b, c) => field(a) + shape('60,10 680,320 330,320 680,592 60,592', b) + shape('88,56 565,294 245,294 598,566 88,566', c) },
  { ids: ['KIR', 'GB-IOW'], also: ['IOT'], colours: 3, spot: [450, 165, 140, 0], draw: (a, b, c) => field(a) + waves(b, c) },
  { ids: ['GGY'], colours: 3, spot: [170, 110, 92, 0], draw: (a, b, c) => field(a) + cross(450, 300, 900, 140, b) + rect(225, 270, 450, 60, c) + rect(420, 90, 60, 420, c) },
  { ids: ['CZE', 'DJI', 'PHL', 'MTQ', 'SXM', 'PF-MA'], kin: 'wedge', colours: 3, spot: [140, 300, 100, 2], draw: (a, b, c) => rows([1, 1], b, a) + wedge(445, c) },
  { ids: ['BHS'], kin: 'wedge-on-bars', colours: 3, spot: [128, 300, 98, 2], draw: (a, b, c) => rows([1, 1, 1], a, b, a) + wedge(395, c) },
  { ids: ['STP'], kin: 'wedge-on-bars', colours: 3, spot: [560, 300, 110, 1], draw: (a, b, c) => rows([2, 3, 2], a, b, a) + wedge(228, c) },
  { ids: ['CUB', 'PRI'], colours: 3, spot: [148, 300, 104, 2], draw: (a, b, c) => rows(even(5), a, b) + wedge(450, c) },
  { ids: ['JAM'], colours: 3, spot: [118, 300, 90, 2], draw: (a, b, c) => field(a) + shape('0,0 450,300 0,600', c) + shape('900,0 450,300 900,600', c) + line(SALTIRE, 100, b) },
  { ids: ['LAO'], colours: 3, round: [0], spot: [450, 300, 88, 2], draw: (a, b, c) => rows([1, 2, 1], b, a, b) + disc(450, 300, 124, c) },
  { ids: ['USA'], kin: 'canton-on-stripes', colours: 3, spot: [180, 161, 136, 2], draw: (a, b, c) => rows(even(13), a, b) + rect(0, 0, 360, 323, c) },
  { ids: ['MYS'], kin: 'canton-on-stripes', colours: 3, spot: [225, 171, 145, 2], draw: (a, b, c) => rows(even(14), a, b) + rect(0, 0, 450, 343, c) },
  { ids: ['LBR'], kin: 'canton-on-stripes', colours: 3, spot: [112, 136, 92, 2], draw: (a, b, c) => rows(even(11), a, b) + rect(0, 0, 222, 273, c) },
  { ids: ['ES-IB'], kin: 'canton-on-stripes', colours: 3, spot: [225, 150, 128, 2], draw: (a, b, c) => rows(even(9), a, b) + rect(0, 0, 450, 300, c) },
  { ids: ['GE-AB', 'GE-AJ'], kin: 'canton-on-stripes', colours: 3, spot: [172, 128, 108, 2], draw: (a, b, c) => rows(even(7), a, b) + rect(0, 0, 344, 257, c) },
  { ids: ['ES-MA'], colours: 3, spot: [150, 300, 122, 2], draw: (a, b, c) => rows(even(9), a, b) + rect(0, 0, 300, 600, c) },
  { ids: ['GG-HRM'], colours: 3, spot: [198, 120, 100, 2], draw: (a, b, c) => field(a) + rect(0, 240, 900, 120, b) + rect(396, 0, 108, 600, b) + rect(0, 0, 396, 240, c) },
  { ids: ['NOR', 'ISL', 'FRO'], kin: 'nordic-in-two', colours: 3, spot: [650, 113, 95, 0], draw: (a, b, c) => field(a) + nordic(327, 158, 145, b) + nordic(327, 80, 73, c) },
  { ids: ['ALA', 'GB-ORK'], kin: 'nordic-in-two', colours: 3, spot: [670, 110, 92, 0], draw: (a, b, c) => field(a) + nordic(345, 158, 168, b) + nordic(345, 70, 75, c) },
  { ids: ['CHL'], colours: 3, spot: [150, 150, 118, 2], draw: (a, b, c) => rows([1, 1], b, a) + rect(0, 0, 300, 300, c) },
  { ids: ['THA', 'CRI'], kin: 'five-bars', colours: 3, spot: [450, 300, 92, 2], draw: (a, b, c) => rows([1, 1, 2, 1, 1], a, b, c, b, a) },
  { ids: ['SUR'], kin: 'five-bars', colours: 3, spot: [450, 300, 108, 2], draw: (a, b, c) => rows([2, 1, 4, 1, 2], a, b, c, b, a) },
  { ids: ['SWZ'], kin: 'five-bars', colours: 3, spot: [450, 300, 132, 2], draw: (a, b, c) => rows([3, 1, 8, 1, 3], a, b, c, b, a) },
  { ids: ['PAN'], colours: 3, spot: [225, 150, 118, 0], draw: (a, b, c) => field(a) + rect(450, 0, 450, 300, b) + rect(0, 300, 450, 300, c) },
  { ids: ['BRA'], colours: 3, spot: [450, 300, 118, 2], round: [1], draw: (a, b, c) => field(a) + shape('77,300 450,51 823,300 450,549', b) + disc(450, 300, 160, c) },
  { ids: ['BEN'], kin: 'post', colours: 3, spot: [180, 300, 142, 2], draw: (a, b, c) => rows([1, 1], a, b) + rect(0, 0, 360, 600, c) },
  { ids: ['MDG', 'GNB', 'US-TX'], kin: 'post', colours: 3, spot: [150, 300, 122, 2], draw: (a, b, c) => rows([1, 1], a, b) + rect(0, 0, 300, 600, c) },
  { ids: ['BLR'], colours: 3, spot: [510, 200, 160, 0], draw: (a, b, c) => rows([2, 1], a, b) + rect(0, 0, 100, 600, c) + Array.from({ length: 5 }, (_, i) => shape(`50,${8 + i * 120} 92,${60 + i * 120} 50,${112 + i * 120} 8,${60 + i * 120}`, a) + shape(`50,${34 + i * 120} 71,${60 + i * 120} 50,${86 + i * 120} 29,${60 + i * 120}`, c)).join('') },
  { ids: ['OMN'], colours: 3, kin: 'post-on-three', spot: [112, 120, 92, 1], draw: (a, b, c) => rows([1, 1, 1], a, b, c) + rect(0, 0, 225, 600, b) },
  { ids: ['PF-TU'], colours: 3, kin: 'post-on-three', spot: [127, 300, 104, 2], draw: (a, b, c) => rows([1, 1, 1], a, b, a) + rect(0, 0, 254, 600, c) },
  { ids: ['BDI'], colours: 3, round: [0, 2], spot: [450, 300, 108, 1], draw: (a, b, c) => field(a) + shape('0,0 450,300 0,600', c) + shape('900,0 450,300 900,600', c) + line(SALTIRE, 85, b) + disc(450, 300, 160, b) },
  { ids: ['GRD'], colours: 3, spot: [450, 300, 78, 0], draw: (a, b, c) => field(a) + rect(76, 84, 748, 432, c) + shape('76,84 824,84 76,516 824,516', b) + disc(450, 300, 108, a) },
  { ids: ['ASM'], colours: 3, spot: [715, 300, 125, 2], draw: (a, b, c) => field(a) + shape('0,300 900,0 900,600', b) + shape('97,300 900,33 900,567', c) },
  { ids: ['COG'], colours: 3, spot: [165, 140, 112, 0], draw: (a, b, c) => field(a) + shape('0,600 600,0 900,0 900,600', b) + shape('900,0 900,600 300,600', c) },
  { ids: ['TTO'], colours: 3, spot: [735, 145, 118, 0], draw: (a, b, c) => field(a) + shape('0,0 240,0 900,600 660,600', b) + shape('40,0 200,0 860,600 700,600', c) },
  { ids: ['BRN'], colours: 3, spot: [715, 128, 104, 0], draw: (a, b, c) => field(a) + shape('0,42 900,292 900,440 0,308', b) + shape('0,183 900,433 900,558 0,308', c) },
  { ids: ['BES'], colours: 3, spot: [248, 262, 110, 0], draw: (a, b, c) => field(a) + shape('0,0 375,0 0,250', b) + shape('900,0 900,600 0,600', c) },
  { ids: ['RUS', 'DEU', 'NLD', 'HUN', 'BGR', 'EST', 'LTU', 'ARM', 'AZE', 'BOL', 'GHA', 'ETH', 'GAB', 'SLE', 'MWI', 'IND', 'IRN', 'IRQ', 'SYR', 'EGY', 'YEM', 'MMR', 'HRV', 'SRB', 'SVK', 'SVN', 'PRY', 'VEN', 'LUX', 'NER', 'GE-SO', 'EC-W', 'IQ-KR', 'SO-SL', 'TZ-ZAN', 'BA-SRP', 'DE-HEL', 'MY-15', 'PH-14'], kin: 'three', also: ['NCL'], colours: 3, spot: MID, draw: three },
  { ids: ['LSO', 'TJK'], kin: 'three', colours: 3, spot: [450, 300, 110, 1], draw: (a, b, c) => rows([3, 4, 3], a, b, c) },
  { ids: ['UA-43'], kin: 'three', colours: 3, spot: [450, 300, 170, 1], draw: (a, b, c) => rows([1, 4, 1], a, b, c) },
  { ids: ['LBY'], kin: 'three', colours: 3, spot: [450, 300, 132, 1], draw: (a, b, c) => rows([1, 2, 1], a, b, c) },
  { ids: ['FRA', 'ITA', 'BEL', 'IRL', 'ROU', 'TCD', 'CIV', 'GIN', 'MLI', 'SEN', 'CMR', 'MDA', 'MEX', 'AND', 'ES-CN'], kin: 'three-sides', colours: 3, spot: PALE, draw: pales },
  { ids: ['VCT'], kin: 'three-sides', colours: 3, spot: [450, 300, 175, 1], draw: (a, b, c) => cols([1, 2, 1], a, b, c) },

  // Four and five
  { ids: ['LCA'], colours: 4, spot: [165, 150, 120, 0], draw: (a, b, c, d) => field(a) + shape('300,548 450,520 600,548 450,54', b) + shape('322,548 450,520 578,548 450,120', c) + shape('300,548 600,548 450,300', d) },
  { ids: ['ATG'], colours: 4, spot: [450, 122, 100, 1], draw: (a, b, c, d) => field(b) + rect(0, 235, 900, 130, c) + rect(0, 365, 900, 235, d) + shape('0,0 450,600 0,600', a) + shape('900,0 450,600 900,600', a) },
  { ids: ['KWT'], colours: 4, spot: MID.map((v, i) => i ? v : 560) as Spot, draw: (a, b, c, d) => three(a, b, c) + shape('0,0 225,200 225,400 0,600', d) },
  { ids: ['PSE', 'SDN', 'ESH'], kin: 'wedge-on-three', colours: 4, spot: [103, 300, 80, 3], draw: (a, b, c, d) => three(a, b, c) + wedge(302, d) },
  { ids: ['JOR'], kin: 'wedge-on-three', colours: 4, spot: [145, 300, 104, 3], draw: (a, b, c, d) => three(a, b, c) + wedge(450, d) },
  { ids: ['GNQ'], kin: 'wedge-on-three', colours: 4, spot: [520, 300, 92, 1], draw: (a, b, c, d) => three(a, b, c) + wedge(225, d) },
  { ids: ['SAPMI'], colours: 4, spot: [720, 300, 130, 3], draw: (a, b, c, d) => cols([32, 7, 7, 54], a, b, c, d) + line('M351 120 a180 180 0 0 0 0 360', 32, d) + line('M351 120 a180 180 0 0 1 0 360', 32, a) },
  { ids: ['MUS'], colours: 4, spot: [450, 300, 138, 1, 2], draw: (a, b, c, d) => rows(even(4), a, b, c, d) },
  { ids: ['GMB'], kin: 'edged', colours: 4, spot: [170, 100, 86, 0], draw: (a, b, c, d) => rows([6, 1, 4, 1, 6], a, b, c, b, d) },
  { ids: ['KEN'], kin: 'edged', colours: 4, spot: [450, 300, 84, 2], draw: (a, b, c, d) => rows([12, 2, 14, 2, 12], a, b, c, b, d) },
  { ids: ['UZB', 'UZ-QR'], kin: 'edged', colours: 4, spot: [170, 96, 82, 0], draw: (a, b, c, d) => rows([16, 1, 16, 1, 16], a, b, c, b, d) },
  { ids: ['ZMB'], colours: 4, spot: [735, 110, 100, 0], draw: (a, b, c, d) => field(a) + rect(580, 215, 107, 385, b) + rect(687, 215, 107, 385, c) + rect(793, 215, 107, 385, d) },
  { ids: ['UGA'], colours: 4, round: [2, 0], spot: [450, 300, 98, 3], draw: (a, b, c, d) => rows(even(6), a, b, c) + disc(450, 300, 134, d) },
  { ids: ['ETH'], kin: 'disc-on-three', also: ['NER'], colours: 4, round: [0, 1, 2], spot: [450, 300, 134, 3], draw: (a, b, c, d) => three(a, b, c) + disc(450, 300, 198, d) },
  { ids: ['NCL'], kin: 'disc-on-three', colours: 4, round: [0, 1, 2], spot: [300, 300, 134, 3], draw: (a, b, c, d) => three(a, b, c) + disc(300, 300, 196, d) },
  { ids: ['VUT'], kin: 'fork', colours: 4, spot: [112, 300, 86, 2], draw: (a, b, c, d) => rows([1, 1], a, b) + rect(0, 246, 900, 108, c) + wedge(524, c) + shape('0,43 449,300 0,557', d) + rect(0, 284, 900, 32, d) + shape('0,78 387,300 0,522', c) },
  { ids: ['LKA'], colours: 4, spot: [595, 300, 195, 3], draw: (a, b, c, d) => field(a) + rect(38, 50, 124, 500, b) + rect(162, 50, 123, 500, c) + rect(322, 50, 545, 500, d) },
  { ids: ['ARE'], kin: 'post-on-three', colours: 4, spot: [112, 300, 92, 3], draw: (a, b, c, d) => three(a, b, c) + rect(0, 0, 225, 600, d) },
  { ids: ['TZA', 'KNA', 'NAM'], colours: 4, spot: [165, 130, 108, 0], draw: (a, b, c, d) => shape('0,0 900,0 0,600', a) + shape('900,0 900,600 0,600', c) + line(UP, 237, b) + line(UP, 165, d) },
  { ids: ['ATF', 'WLF'], colours: 4, spot: [640, 360, 170, 0], draw: (a, b, c, d) => field(a) + rect(0, 0, 366, 246, c) + rect(0, 0, 120, 240, b) + rect(240, 0, 120, 240, d) },
  { ids: ['GUY'], kin: 'arrow', colours: 5, spot: [128, 300, 92, 4], draw: (a, b, c, d, e) => field(a) + wedge(900, b) + shape('0,26 821,300 0,574', c) + wedge(450, d) + shape('0,35 398,300 0,565', e) },
  { ids: ['SYC'], colours: 5, spot: [112, 118, 92, 0], draw: (a, b, c, d, e) => shape('0,600 0,0 300,0', a) + shape('0,600 299,0 600,0', b) + shape('0,600 599,0 900,0 900,200', c) + shape('0,600 900,199 900,400', d) + shape('0,600 900,399 900,600', e) },
  { ids: ['CAF'], colours: 5, spot: [700, 300, 122, 1, 2], draw: (a, b, c, d, e) => rows(even(4), a, b, c, d) + rect(375, 0, 150, 600, e) },
  { ids: ['COM'], colours: 5, spot: [145, 300, 104, 4], draw: (a, b, c, d, e) => rows(even(4), a, b, c, d) + wedge(450, e) },
  { ids: ['MOZ', 'SSD'], kin: 'wedge-on-edged', colours: 5, spot: [128, 300, 98, 4], draw: (a, b, c, d, e) => rows([10, 1, 10, 1, 10], a, b, c, b, d) + wedge(392, e) },
  { ids: ['ZWE'], colours: 5, spot: [100, 300, 78, 4], draw: (a, b, c, d, e) => rows(even(7), a, b, c, d, c, b, a) + shape('0,0 16,0 316,300 16,600 0,600', d) + wedge(300, e) },
  { ids: ['DMA'], colours: 5, round: [0], spot: [450, 300, 110, 4], draw: (a, b, c, d, e) => field(a) + rect(0, 225, 900, 50, b) + rect(0, 275, 900, 50, c) + rect(0, 325, 900, 50, d) + rect(394, 0, 38, 600, b) + rect(469, 0, 38, 600, d) + rect(431, 0, 38, 600, c) + disc(450, 300, 150, e) },
  { ids: ['ZAF'], kin: 'fork', colours: 5, spot: [98, 300, 82, 4], draw: (a, b, c, d, e) => rows([1, 1], a, b) + line(FORK, 200, c) + wedge(450, e) + line(FORK, 120, d) },
];

/** Sets of colours, and who wears them, each in their own shades. The third list is right as well, but never shown first. */
const SETS: [set: string, who: string, also?: string][] = [
  ['RW', 'JPN bc002d fff, CAN f00 fff, TUR e30a17 fff, CHE f00 fff, DNK c60c30 fff, POL dc143c fff, AUT ed2939 fff, PER d91023 fff, IDN ce1126 fff, SGP ed2939 fff, MCO ce1126 fff, BHR ce1126 fff, TUN e70013 fff, GEO e8112d fff, TON c10000 fff, MLT cf142b fff, GRL d00c33 fff, HKG de2910 fff, GB-ENG ce1124 fff, CY-N e30a17 fff, JEY df112d fff, GIB da000c fff, IMN cf142b fff, PYF ce1126 fff, CL-RN f00 fff', 'LBN'],
  ['MW', 'QAT 8d1b3d fff, LVA 9e3039 fff'],
  ['RY', 'CHN de2910 ffde00, VNM da251d ff0, ESP c60b1e ffc400, MKD d20000 ffe600, KGZ e8112d ffef00, MNE c40308 d3ae3b, ES-CT da121a fcdd09, IT-82 da272f f5ca00, GB-AGY e22739 fee111', 'ES-IB'],
  ['GW', 'NGA 008751 fff, PAK 01411c fff, SAU 006c35 fff, NFK 007934 fff, GB-BRR 006233 fff'],
  ['SW', 'ARG 74acdf fff, SOM 4189dd fff, FSM 75b2dd fff, GTM 4997d0 fff, HND 00bce4 fff, SMR 5eb6e4 fff, FM-KSA 4d87ca fff'],
  ['BW', 'GRC 0d5eaf fff, FIN 003580 fff, SLV 0f47af fff, NIC 0067c6 fff, GB-SCT 005eb8 fff, GB-ZET 0065bd fff, MNP 0071bc fff, FM-YAP 006aa9 fff, PT-20 1e3061 fff, GB-LDY 003bd1 fff, KM-G 00237e fff, PF-GA 233e8c fff, ES-TF 072357 fff', 'HND'],
  ['BY', 'UKR 005bbb ffd500, SWE 006aa7 fecc00, CUW 002b7f f9e814, TKL 00247d fed100, PT-30 003da5 ffd100', 'KAZ PLW NRU UNK'],
  ['SY', 'KAZ 00afca fec50c, PLW 4aadd6 ffde00, ABW 4189dd f9d616', 'UKR SWE'],
  ['RK', 'ALB e41e20 000', 'AGO'],
  ['GR', 'BGD 006a4e f42a41, MAR 006233 c1272d, MDV 007e3a d21034, PRT 060 f00, TKM 28ae66 ca3745, MD-SN 093 de0000'],
  ['RB', 'HTI d21034 00209f, LIE ce1126 002b7f, GUM c62139 00297b, ES-LZ da121a 0f47af'],
  ['KW', 'AFG 000 fff, GB-CON 000 fff, FR-20R 000 fff'],
  ['GY', 'CCK 008000 ffe000, GUF 078930 fcdd09, PR-CUL 068e1d ff3', 'MRT'],
  ['GYK', 'JAM 009b3a fed100 000'],
  ['RYK', 'DEU d00 ffce00 000, BEL ed2939 fae042 000, AGO ce1126 f9d616 000, PNG ce1126 fcd116 000, TLS dc241f ffc726 000', 'UGA'],
  ['GWO', 'IRL 009b48 fff ff7900, CIV 009e60 fff f77f00, IND 128807 fff f93, NER 0db02b fff e05206, CYP 435125 fff d47600'],
  ['SWK', 'BWA 75aadb fff 000, EST 4891d9 fff 000'],
  ['SYK', 'BHS 00abc9 fae042 000, BRB 00267f ffc726 000, GLP 002488 fcdd09 000', 'LCA'],
  ['RYW', 'GE-SO f00 ffde00 fff, GGY e8112d f9dd16 fff, GG-SRK d30214 fcd41c fff, PF-MA ee252b fece00 fff'],
  ['OYW', 'BTN ff4e12 ffd520 fff'],
  ['RYB', 'COL ce1126 fcd116 003893, ROU ce1126 fcd116 002b7f, TCD c60c30 fecb00 002664, MDA cc092f ffd200 0046ae, AND d0103a fedf00 0018a8, ECU ed1c24 fd0 034ea2, VEN cf142b fc0 00247d, MNG c4272f f9cf02 015197, ARM d90012 f2a800 0033a0, COD ce1021 f7d618 007fff, ALA d21034 ffce00 0053a5, GB-ORK d21034 fff200 0065bd', 'LIE'],
  ['GYR', 'CMR 007a5e fcd116 ce1126, SEN 00853f fdef42 e31b23, MLI 14b53a fcd116 ce1126, GIN 009460 fcd116 ce1126, BEN 008751 fcd116 e8112d, COG 009543 fbde4a dc241f, BFA 009e49 fcd116 ef2b2d, BOL 007934 f9e300 d52b1e, LTU 006a44 fdb913 c1272d, GRD 007a5e fcd116 ce1126, MRT 00a95c ffd700 d01c1f, GHA 006b3f fcd116 ce1126, GNB 009e49 fcd116 ce1126, TGO 006a4e ffce00 d21034', 'ETH GUF STP'],
  ['GWR', 'ITA 009246 fff ce2b37, MEX 006847 fff ce1126, HUN 436f4d fff cd2a3e, BGR 00966e fff d62612, IRN 239f40 fff da0000, BDI 1eb53a fff ce1126, MDG 007e3a fff fc3d32, OMN 008000 fff db161b, LBN 00a651 fff ed1c24, DZA 006233 fff d21034, TJK 060 fff c00, BLR 4aa657 fff c8313e, SUR 377e3f fff b40a2d, ES-PV 009b48 fff d52b1e, GE-AB 00993e fff c8312a, SO-SL 006d21 fff df0000, DE-HEL 078930 fff da121a, PH-14 096 fff f33, GB-WLS 00b140 fff c8102e', 'MDV'],
  ['RWK', 'EGY ce1126 fff 000, YEM ce1126 fff 000, TTO ce1126 fff 000, IRQ ce1126 fff 000'],
  ['RWB', 'FRA ce1126 fff 002654, NLD ae1c28 fff 21468b, RUS d52b1e fff 0039a6, USA b22234 fff 3c3b6e, GBR cf142b fff 00247d, THA ed1c24 fff 241d4f, CUB cf142b fff 002a8f, CZE d7141a fff 11457e, CHL d52b1e fff 0039a6, NOR ef2b2d fff 002868, ISL d72828 fff 003897, PAN d21034 fff 005293, PRY d52b1e fff 0038a8, SVK ee1c25 fff 0b4ea2, SVN ed1c24 fff 005da4, SRB c6363c fff 0c4076, HRV f00 fff 171796, LAO ce1126 fff 002868, KHM e00025 fff 032ea1, CRI ce1126 fff 002b7f, DOM ce1126 fff 002d62, LBR bf0a30 fff 002868, PRK ed1c27 fff 024fa2, WSM ce1126 fff 002b7f, TWN fe0000 fff 000095, AUS f00 fff 00008b, NZL cc142b fff 00247d, NPL dc143c fff 003893, BLZ ce1126 fff 003f87, CPV cf2027 fff 003893, LUX ed2939 fff 00a1de, FJI ce1126 fff 68bfe5, FRO ed2939 fff 0065bd, PRI ed0000 fff 0050f0, US-TX bf0a30 fff 002868, SXM dc171d fff 012a87, COK cf142b fff 00247d, AIA cf142b fff 00247d, CYM cf142b fff 00247d, FLK cf142b fff 00247d, MSR cf142b fff 00247d, PCN cf142b fff 00247d, SGS cf142b fff 00247d, SHN cf142b fff 00247d, TCA cf142b fff 00247d, VGB cf142b fff 00247d, BMU cf142b fff 00247d, ATF ed2939 fff 002395, WLF ed2939 fff 002395, ASM bd1021 fff 006, IOT ce1124 fff 002b7f, SH-AC cf142b fff 00247d, UA-43 da251d fff 006fb0, GB-BAT c8102e fff 012169, PF-AU e4002b fff 0032a0, PF-TU ee252a fff 233e8c, BA-SRP ed1c24 fff 3951a3, BQ-SE de1a21 fff 002b7f, GE-AJ f00 fff 2c5aa0, MD-GA ff001a fff 004080, MY-15 dc221f fff 003573, RS-VO e30016 fff 304392', 'KOR TUV'],
  ['BYW', 'BIH 002395 fecb00 fff, NRU 002b7f ffc61e fff, UNK 244aa5 d0a650 fff, URY 0038a8 fcd116 fff, BES 012a87 f9d90f fff, ES-CN 0768a9 fc0 fff, GB-SKY 62b5e5 ffc72c fff', 'ARG CUW TKL PT-20'],
  ['BWO', 'MHL 003893 fff dd7500'],
  ['BGW', 'SLE 0072c6 1eb53a fff, DJI 6ab2e7 12ad2b fff, EC-W 003893 008f4c fff, FM-PNI 0039ad 046e24 fff, CL-JF 0070c0 00b050 fff', 'LSO UZB'],
  ['BYG', 'RWA 00a1de fad201 20603d, GAB 3a75c4 fcd116 009e60, VCT 0072c6 fcd116 009e60, SLB 0051ba fcd116 215b33, BRA 002776 fedf00 009b3a, CXR 0021ad ffc639 1c8a42, VE-O 00247d fc0 008033'],
  ['RGK', 'MWI ce1126 339e35 000, LBY e70013 239e46 000, MTQ e2001a 009a49 000', 'KEN'],
  ['GYBW', 'BRA 009b3a fedf00 002776 fff, SLB 215b33 fcd116 0051ba fff, VE-O 008033 fc0 00247d fff', 'CXR'],
  ['RYBG', 'MUS ea2839 ffd500 1a206d 00a551, ERI ea0437 ffc726 4189dd 12ad2b, ETH da121a fcdd09 0f47af 078930, NCL ed4135 fae600 0035ad 009543, SAPMI dc241f ffce00 0035ad 007229, UZ-QR da251d f7bd29 008eb7 209c3a', 'SYC CAF COM NAM'],
  ['RGKW', 'ARE f00 00732f 000 fff, KEN b00 060 000 fff, KWT ce1126 007a3d 000 fff, JOR ce1126 007a3d 000 fff, PSE ce1126 007a3d 000 fff, SDN d21034 007229 000 fff, SYR ce1126 007a3d 000 fff, ESH c4111b 007a3d 000 fff', 'IRQ LBY'],
  ['GKS', 'TZ-ZAN 1eb53a 000 0093cd'],
  ['GYKS', 'TZA 1eb53a fcd116 000 00a3dd', 'TZ-ZAN'],
  ['GRKO', 'ZMB 198a00 de2010 000 ef7d00'],
  ['RBGW', 'GMB ce1126 0c1c8c 3a7728 fff, GNQ e32118 0073ce 3e9a00 fff, UZB ce1126 0099b5 1eb53a fff, AZE e00034 0098c3 00ae65 fff', 'DJI SSD'],
  ['RYBW', 'PHL ce1126 fcd116 0038a8 fff, MYS cc0001 fc0 010066 fff, KIR ce1126 fcd116 003f87 fff, TUV cf142b ffce00 5b97b1 fff, NIU cf142b fcd116 002868 fff, SPM ca0000 ffcf00 0092c8 fff, VIR be0a2f ffd600 00cede fff, BLM ce0f25 eace24 1353b4 fff, GG-HRM ce1124 ffc000 0000c0 fff, BQ-SA de1a21 fcd70f 002b7f fff', 'VEN CPV'],
  ['RYGO', 'LKA 8d2029 ffb700 005641 ff5b00'],
  ['RYKW', 'UGA d90000 fcdc04 000 fff, BRN cf1126 f7e017 000 fff', 'TLS PNG'],
  ['GYRK', 'VUT 009543 fdce12 d21034 000, STP 12ad2b ffce00 d21034 000, GHA 006b3f fcd116 ce1126 000, KN-NEV 090 fcd116 ce1126 000', 'GNB ZWE KNA GUY MOZ'],
  ['GYRW', 'MMR 34b233 fecb00 ea2839 fff, TGO 006a4e ffce00 d21034 fff, SUR 377e3f ecc81d b40a2d fff, IQ-KR 278e43 febd11 ed2024 fff'],
  ['BWGK', 'LSO 00209f fff 009543 000'],
  ['SYKW', 'LCA 6cf fcd116 000 fff', 'BRB'],
  ['RWBK', 'KOR c60c30 fff 003478 000'],
  ['RYBGW', 'CAF d21034 ffce00 003082 289728 fff, COM ce1126 ffc61e 3a75c4 3d8e33 fff, SYC d62828 fcd856 003f87 007a3d fff, NAM d21034 ffce00 003580 009543 fff', 'SSD ZAF'],
  ['GYRKW', 'GUY 009e49 fcd116 ce1126 000 fff, KNA 009e49 fcd116 ce1126 000 fff, ZWE 319208 ffd200 de2010 000 fff, MOZ 007168 fce100 d21034 000 fff, DMA 006b3f fcd116 d41c30 000 fff'],
  ['RYBKW', 'ATG ce1126 fcd116 0072c6 000 fff, SWZ b10c0c ffd900 3e5eb9 000 fff, SPM ca0000 ffcf00 0092c8 000 fff, BES dc171d f9d90f 012a87 000 fff'],
  ['RGBKW', 'SSD da121a 078930 0f47af 000 fff, ZAF de3831 007a4d 002395 000 fff, PG-NSB f00 009901 000080 000 fff'],
];
export interface Palette { set: string; leads: { id: string; colours: string[] }[]; also: string[] }
export const PALETTES: Palette[] = SETS.map(([set, who, also]) => ({
  set, also: also?.split(' ') ?? [],
  leads: who.split(', ').map((x) => { const [id, ...colours] = x.split(' '); return { id, colours: colours.map((c) => `#${c}`) }; }),
}));

/** The emblems, cut out of the flags by scripts/emblems.mjs. `as`: whose emblem it can be shown as, when several flags have the very same. `also`: right as well. */
export interface Emblem { id: string; as?: string[]; also?: string[] }
const CROSS = ['AUS', 'NZL', 'WSM', 'PNG', 'CXR', 'CCK'], MOON = ['TUR', 'TUN', 'DZA', 'PAK', 'AZE', 'LBY', 'CY-N', 'ESH'];
export const EMBLEMS: Emblem[] = [
  ...['ALB', 'LBN', 'CYP', 'KAZ', 'KGZ', 'IND', 'UGA', 'PNG', 'MNG', 'BRB', 'LKA', 'BTN', 'EGY', 'KHM', 'CAN', 'MDA', 'MNE', 'OMN', 'PHL', 'HRV', 'SVK', 'LIE', 'KIR', 'TJK', 'VUT',
    'BRN', 'UNK', 'ATG', 'CHN', 'SGP', 'CPV', 'VEN', 'RWA', 'NPL', 'ETH', 'MKD', 'KOR', 'GEO', 'SWZ', 'DMA', 'ZMB', 'AGO', 'MOZ', 'LSO', 'FSM', 'TUV', 'KNA', 'BDI', 'USA', 'JOR', 'MAR',
    'NRU', 'MHL', 'MWI', 'MRT', 'MDV', 'MYS', 'UZB', 'TKM', 'LCA', 'VCT', 'BIH', 'BLR', 'GRD', 'ERI', 'BRA', 'ZWE', 'KEN', 'AND', 'BLZ', 'BOL', 'ECU', 'ESP', 'FJI', 'GNQ', 'GTM',
    'HTI', 'MEX', 'PER', 'PRT', 'PRY', 'SMR', 'SRB', 'SVN',
    'HKG', 'MAC', 'NCL', 'PYF', 'TKL', 'CXR', 'NFK', 'ASM', 'MNP', 'GIB', 'VIR', 'ATF', 'COK', 'ABW', 'CUW', 'BES', 'NIU', 'GRL', 'WLF', 'CCK', 'AIA', 'GLP', 'BMU', 'CYM', 'FLK',
    'GUM', 'IOT', 'JEY', 'MSR', 'PCN', 'SGS', 'SHN', 'SPM', 'SXM', 'TCA', 'VGB', 'BLM', 'GE-AB', 'GG-SRK', 'KN-NEV', 'PT-20', 'GB-AGY', 'GB-BAT', 'GB-IOW', 'PF-AU',
    'CL-RN', 'ES-IB', 'FM-KSA', 'FM-PNI', 'FM-YAP', 'IQ-KR', 'PG-NSB', 'SH-AC', 'VE-O'].map((id) => ({ id })),
  { id: 'VNM', as: ['VNM', 'SOM', 'CUB', 'CHL', 'GHA', 'CMR', 'SEN', 'BFA', 'SUR', 'LBR', 'TGO', 'GNB', 'PAN', 'PRI', 'GUF', 'US-TX', 'SO-SL'], also: ['COD', 'CAF', 'MMR', 'DJI', 'TLS', 'SSD'] },
  { id: 'JPN', as: ['JPN', 'BGD', 'PLW'], also: ['LAO', 'NER'] },
  { id: 'COM', as: ['COM', 'KM-G', 'KM-M'] }, { id: 'IMN', also: ['IT-82'] }, { id: 'IT-82', also: ['IMN'] },
  { id: 'SLB', also: ['HND'] }, { id: 'HND', also: ['SLB'] }, { id: 'STP' }, { id: 'PRK', also: ['GRD'] },
  { id: 'NIC', also: ['SLV'] }, { id: 'SLV', also: ['NIC'] }, { id: 'ARG', also: ['URY'] }, { id: 'URY', also: ['ARG'] }, { id: 'NAM', also: ['TWN'] },
  { id: 'AUS', also: CROSS }, { id: 'NZL', also: [...CROSS, 'TKL'] }, { id: 'WSM', also: CROSS },
  { id: 'TUR', also: MOON }, { id: 'AZE', also: MOON }, { id: 'PAK', also: MOON },
];
export const LEAF = 'm 500.0,46.9 -34.1,63.6 c -3.9,6.9 -10.8,6.3 -17.7,2.4 l -24.7,-12.8 18.4,97.7 c 3.9,17.9 -8.5,17.9 -14.7,10.1 l -43.1,-48.3 -7.0,24.5 c -0.8,3.2 -4.4,6.6 -9.7,5.8 l -54.5,-11.5 14.3,52.0 c 3.1,11.6 5.5,16.4 -3.1,19.4 l -19.4,9.1 93.8,76.2 c 3.7,2.9 5.6,8.1 4.3,12.8 l -8.2,26.9 c 32.3,-3.7 61.2,-9.3 93.6,-12.8 2.9,-0.3 7.6,4.4 7.6,7.7 l -4.3,98.7 15.7,0 -2.5,-98.5 c -0.0,-3.3 4.3,-8.2 7.2,-7.9 32.3,3.5 61.3,9.1 93.6,12.8 l -8.2,-26.9 c -1.3,-4.7 0.6,-9.9 4.3,-12.8 l 93.8,-76.2 -19.4,-9.1 c -8.5,-3.1 -6.2,-7.8 -3.1,-19.4 l 14.3,-52.0 -54.5,11.5 c -5.3,0.8 -8.9,-2.6 -9.7,-5.8 l -7.0,-24.5 -43.1,48.3 c -6.1,7.7 -18.5,7.7 -14.7,-10.1 l 18.4,-97.7 -24.7,12.8 c -6.9,3.9 -13.9,4.5 -17.7,-2.4';
