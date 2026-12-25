// Flag blender: made-up flags, each with the pattern of one country, the colours of another and the emblem of a third.
import { TRIES } from './game';
import { el } from './dom';
import { seeded, shuffle, type Random } from './random';
import { DOUBLE, allFlags, button, flagUrl, placeById, plural, readCountry, readFlag, type Side, type SideHost } from './side';
import { store } from './storage';
import { finishRound, watch } from './watch';
import { newSeed } from './daily';
import { desk } from './desk';
import { canMeet } from './online';
import { byId } from './world';

export type Level = 'normal' | 'hard';
export const LEVELS: Record<Level, { name: string; text: string; ms: number; plan: number[] }> = {
  normal: { name: 'Normal', text: 'Countries only. 60 seconds a flag.', ms: 60000, plan: [2, 2, 3, 2, 3, 3, 4, 4] },
  hard: { name: 'Hard', text: 'Rarer flags, with territories and islands. 45 seconds a flag.', ms: 45000, plan: [2, 3, 2, 3, 3, 2, 3, 4] },
};

// ---- Drawing, on a flag of 900 by 600 ----------------------------------------------

const rect = (x: number, y: number, w: number, h: number, fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const disc = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const shape = (points: string, fill: string) => `<polygon points="${points}" fill="${fill}"/>`;
const line = (d: string, width: number, stroke: string) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
const field = (fill: string) => rect(0, 0, 900, 600, fill);
/** Horizontal stripes of equal height. */
const bands = (...fills: string[]) => fills.map((f, i) => rect(0, i * 600 / fills.length, 900, 600 / fills.length + (i + 1 < fills.length ? 1 : 0), f)).join('');
const cross = (x: number, y: number, size: number, width: number, fill: string) => rect(x - size / 2, y - width / 2, size, width, fill) + rect(x - width / 2, y - size / 2, width, size, fill);
const LEAF = 'm 500.0,46.9 -34.1,63.6 c -3.9,6.9 -10.8,6.3 -17.7,2.4 l -24.7,-12.8 18.4,97.7 c 3.9,17.9 -8.5,17.9 -14.7,10.1 l -43.1,-48.3 -7.0,24.5 c -0.8,3.2 -4.4,6.6 -9.7,5.8 l -54.5,-11.5 14.3,52.0 c 3.1,11.6 5.5,16.4 -3.1,19.4 l -19.4,9.1 93.8,76.2 c 3.7,2.9 5.6,8.1 4.3,12.8 l -8.2,26.9 c 32.3,-3.7 61.2,-9.3 93.6,-12.8 2.9,-0.3 7.6,4.4 7.6,7.7 l -4.3,98.7 15.7,0 -2.5,-98.5 c -0.0,-3.3 4.3,-8.2 7.2,-7.9 32.3,3.5 61.3,9.1 93.6,12.8 l -8.2,-26.9 c -1.3,-4.7 0.6,-9.9 4.3,-12.8 l 93.8,-76.2 -19.4,-9.1 c -8.5,-3.1 -6.2,-7.8 -3.1,-19.4 l 14.3,-52.0 -54.5,11.5 c -5.3,0.8 -8.9,-2.6 -9.7,-5.8 l -7.0,-24.5 -43.1,48.3 c -6.1,7.7 -18.5,7.7 -14.7,-10.1 l 18.4,-97.7 -24.7,12.8 c -6.9,3.9 -13.9,4.5 -17.7,-2.4';
/** A cross that runs from edge to edge, its upright towards the pole. */
const nordic = (width: number, fill: string) => rect(0, 300 - width / 2, 900, width, fill) + rect(325 - width / 2, 0, width, 600, fill);

interface Pattern {
  id: string;
  /** Others with the same pattern, which count too. */
  also?: string[];
  hard?: true;
  colours: number;
  /** Where the emblem goes: its middle, half its size, and the colours it lies on. */
  spot: [x: number, y: number, r: number, ...on: number[]];
  draw(...c: string[]): string;
}
/** Where a real flag has a star or a leaf, the emblem takes its place. */
export const PATTERNS: Pattern[] = [
  { id: 'JPN', also: ['BGD', 'PLW'], colours: 2, spot: [450, 300, 135, 1], draw: (a, b) => field(a) + disc(450, 300, 200, b) },
  { id: 'SWE', also: ['DNK', 'FIN', 'GB-ZET'], colours: 2, spot: [645, 121, 100, 0], draw: (a, b) => field(a) + nordic(118, b) },
  { id: 'CAN', also: ['NFK'], colours: 2, spot: [450, 300, 190, 0], draw: (a, b) => field(b) + rect(225, 0, 450, 600, a) },
  { id: 'QAT', also: ['BHR'], colours: 2, spot: [625, 300, 190, 0], draw: (a, b) => field(a) + shape(`0,0 260,0 ${Array.from({ length: 9 }, (_, i) => `360,${((i + 0.5) * 600 / 9).toFixed(1)} 260,${((i + 1) * 600 / 9).toFixed(1)}`).join(' ')} 0,600`, b) },
  { id: 'PAK', colours: 2, spot: [562, 300, 200, 0], draw: (a, b) => field(a) + rect(0, 0, 225, 600, b) },
  { id: 'TON', also: ['WSM', 'TWN'], hard: true, colours: 2, spot: [190, 140, 110, 1], draw: (a, b) => field(a) + rect(0, 0, 380, 280, b) },
  { id: 'NRU', hard: true, colours: 2, spot: [230, 455, 115, 0], draw: (a, b) => field(a) + rect(0, 275, 900, 50, b) },
  { id: 'MNE', also: ['GUM', 'MDV'], hard: true, colours: 2, spot: [450, 300, 185, 0], draw: (a, b) => field(b) + rect(45, 45, 810, 510, a) },
  { id: 'PNG', also: ['CXR'], hard: true, colours: 2, spot: [655, 175, 125, 1], draw: (a, b) => field(a) + shape('0,0 900,0 900,600', b) },
  { id: 'BTN', hard: true, colours: 2, spot: [235, 180, 125, 0], draw: (a, b) => field(a) + shape('0,600 900,0 900,600', b) },
  { id: 'CHE', colours: 2, spot: [150, 128, 98, 0], draw: (a, b) => field(a) + cross(450, 300, 400, 125, b) },
  { id: 'GRC', also: ['URY'], colours: 2, spot: [167, 167, 128, 1], draw: (a, b) => bands(b, a, b, a, b, a, b, a, b) + rect(0, 0, 334, 334, b) },
  { id: 'AUT', also: ['ARG', 'SLV', 'NIC', 'HND', 'LVA', 'LBN', 'ESP', 'KHM', 'PYF'], colours: 2, spot: [450, 300, 92, 1], draw: (a, b) => bands(a, b, a) },
  { id: 'PER', also: ['NGA', 'GTM', 'BRB', 'MNG', 'CAN', 'NFK'], colours: 2, spot: [450, 300, 125, 1], draw: (a, b) => field(a) + rect(300, 0, 300, 600, b) },
  { id: 'POL', also: ['BFA', 'IDN', 'MCO', 'UKR', 'SGP', 'HTI', 'LIE', 'SMR', 'AGO'], colours: 2, spot: [160, 150, 115, 0], draw: (a, b) => bands(a, b) },
  { id: 'DZA', also: ['MLT', 'VAT', 'PRT'], colours: 2, spot: [225, 300, 165, 0], draw: (a, b) => field(a) + rect(450, 0, 450, 600, b) },
  { id: 'BIH', colours: 2, spot: [670, 185, 112, 1], draw: (a, b) => field(a) + shape('250,0 850,0 850,600', b) },
  { id: 'MKD', colours: 2, spot: [450, 300, 112, 1], draw: (a, b) => field(a) + ['0,0 135,0 450,300', '900,0 765,0 450,300', '0,600 135,600 450,300', '900,600 765,600 450,300', '390,0 510,0 450,300', '390,600 510,600 450,300', '0,240 0,360 450,300', '900,240 900,360 450,300'].map((q) => shape(q, b)).join('') + disc(450, 300, 178, a) + disc(450, 300, 152, b) },
  { id: 'GIB', hard: true, colours: 2, spot: [450, 200, 165, 0], draw: (a, b) => field(a) + rect(0, 400, 900, 200, b) },
  { id: 'CUW', hard: true, colours: 2, spot: [190, 180, 130, 0], draw: (a, b) => field(a) + rect(0, 375, 900, 75, b) },
  { id: 'GRL', hard: true, colours: 2, spot: [735, 150, 115, 0], draw: (a, b) => bands(a, b) + '<path d="M150 300 a200 200 0 0 1 400 0z" fill="' + b + '"/><path d="M150 300 a200 200 0 0 0 400 0z" fill="' + a + '"/>' },
  { id: 'GB-SCT', also: ['JEY'], hard: true, colours: 2, spot: [450, 86, 74, 0], draw: (a, b) => field(a) + line('M0 0 L900 600 M0 600 L900 0', 105, b) },
  { id: 'GB-ENG', hard: true, colours: 2, spot: [195, 120, 98, 0], draw: (a, b) => field(a) + cross(450, 300, 900, 120, b) },

  { id: 'AUS', also: ['NZL', 'FJI', 'TUV', 'AIA', 'BMU', 'CYM', 'COK', 'FLK', 'IOT', 'MSR', 'NIU', 'PCN', 'SGS', 'SHN', 'TCA', 'VGB'], colours: 3, spot: [675, 300, 170, 0], draw: (a, b, c) => field(a)
    + `<svg x="0" y="0" width="450" height="300" viewBox="0 0 900 600" preserveAspectRatio="none">${line('M0 0 L900 600 M0 600 L900 0', 125, b)}${line('M0 0 L900 600 M0 600 L900 0', 45, c)}${cross(450, 300, 900, 200, b)}${cross(450, 300, 900, 116, c)}</svg>` },
  { id: 'GUY', also: ['TLS'], colours: 3, spot: [140, 300, 94, 2], draw: (a, b, c) => field(a) + shape('0,0 900,300 0,600', b) + shape('0,0 440,300 0,600', c) },
  { id: 'ERI', colours: 3, spot: [225, 300, 128, 2], draw: (a, b, c) => bands(a, b) + shape('0,0 900,300 0,600', c) },
  { id: 'DOM', colours: 3, spot: [195, 122, 105, 1], draw: (a, b, c) => field(a) + rect(0, 0, 390, 244, b) + rect(510, 356, 390, 244, b) + rect(510, 0, 390, 244, c) + rect(0, 356, 390, 244, c) },
  { id: 'SLB', colours: 3, spot: [165, 138, 112, 0], draw: (a, b, c) => shape('0,0 900,0 0,600', a) + shape('900,0 900,600 0,600', b) + line('M-90 660 L990 -60', 62, c) },
  { id: 'COD', colours: 3, spot: [150, 125, 102, 0], draw: (a, b, c) => field(a) + line('M-90 660 L990 -60', 235, b) + line('M-90 660 L990 -60', 160, c) },
  { id: 'MHL', colours: 3, spot: [200, 165, 135, 0], draw: (a, b, c) => field(a) + shape('0,600 900,20 900,130', b) + shape('0,600 900,130 900,250', c) },
  { id: 'LCA', colours: 3, spot: [150, 130, 105, 0], draw: (a, b, c) => field(a) + shape('450,60 655,540 245,540', b) + shape('450,300 655,540 245,540', c) },
  { id: 'ATG', colours: 3, spot: [450, 140, 112, 1], draw: (a, b, c) => field(a) + shape('0,0 900,0 450,600', b) + shape('225,300 675,300 450,600', c) },
  { id: 'PRK', colours: 3, spot: [320, 300, 95, 1], draw: (a, b, c) => field(a) + rect(0, 98, 900, 404, b) + rect(0, 117, 900, 366, c) + disc(320, 300, 134, b) },
  { id: 'CPV', colours: 3, spot: [290, 165, 135, 0], draw: (a, b, c) => field(a) + rect(0, 335, 900, 150, b) + rect(0, 385, 900, 50, c) },
  { id: 'RWA', also: ['COL', 'ECU'], colours: 3, spot: [735, 150, 125, 0], draw: (a, b, c) => bands(a, a, b, c) },
  { id: 'TGO', colours: 3, spot: [180, 180, 140, 2], draw: (a, b, c) => bands(a, b, a, b, a) + rect(0, 0, 360, 360, c) },
  { id: 'BLZ', colours: 3, spot: [450, 300, 140, 2], draw: (a, b, c) => field(a) + rect(0, 0, 900, 62, b) + rect(0, 538, 900, 62, b) + disc(450, 300, 205, c) },
  { id: 'NPL', colours: 3, spot: [178, 455, 80, 2], draw: (a, b, c) => field(a) + shape('60,10 680,320 330,320 680,592 60,592', b) + shape('88,56 565,294 245,294 598,566 88,566', c) },
  { id: 'KIR', colours: 3, spot: [450, 165, 140, 0], draw: (a, b, c) => field(a) + [0, 1, 2, 3].map((i) => `<path d="M-75 ${355 + i * 66} q75 -52 150 0 ${'t150 0 '.repeat(6)}V600 H-75z" fill="${i % 2 ? c : b}"/>`).join('') },
  { id: 'GGY', hard: true, colours: 3, spot: [170, 110, 92, 0], draw: (a, b, c) => field(a) + cross(450, 300, 900, 160, b) + rect(130, 268, 640, 64, c) + rect(418, 60, 64, 480, c) },

  { id: 'CZE', also: ['MTQ', 'DJI', 'PHL', 'SXM'], colours: 3, spot: [148, 300, 98, 2], draw: (a, b, c) => bands(b, a) + shape('0,0 450,300 0,600', c) },
  { id: 'BHS', colours: 3, spot: [155, 300, 102, 2], draw: (a, b, c) => bands(a, b, a) + shape('0,0 480,300 0,600', c) },
  { id: 'CUB', also: ['PRI'], colours: 3, spot: [162, 300, 106, 2], draw: (a, b, c) => bands(a, b, a, b, a) + shape('0,0 500,300 0,600', c) },
  { id: 'JAM', colours: 3, spot: [118, 300, 92, 2], draw: (a, b, c) => field(a) + shape('0,0 450,300 0,600', c) + shape('900,0 450,300 900,600', c) + line('M0 0 L900 600 M0 600 L900 0', 100, b) },
  { id: 'LAO', colours: 3, spot: [450, 300, 100, 2], draw: (a, b, c) => bands(b, a, a, b) + disc(450, 300, 142, c) },
  { id: 'USA', also: ['MYS', 'LBR'], colours: 3, spot: [200, 161, 138, 2], draw: (a, b, c) => bands(a, b, a, b, a, b, a, b, a, b, a, b, a) + rect(0, 0, 400, 323, c) },
  { id: 'NOR', also: ['ISL', 'FRO', 'ALA', 'GB-ORK'], colours: 3, spot: [650, 113, 95, 0], draw: (a, b, c) => field(a) + nordic(150, b) + nordic(75, c) },
  { id: 'CHL', also: ['US-TX'], colours: 3, spot: [150, 150, 118, 2], draw: (a, b, c) => bands(b, a) + rect(0, 0, 300, 300, c) },
  { id: 'THA', also: ['CRI', 'SUR'], colours: 3, spot: [450, 300, 92, 2], draw: (a, b, c) => bands(a, b, c, c, b, a) },
  { id: 'PAN', colours: 3, spot: [225, 150, 118, 0], draw: (a, b, c) => field(a) + rect(450, 0, 450, 300, b) + rect(0, 300, 450, 300, c) },
  { id: 'BRA', colours: 3, spot: [450, 300, 118, 2], draw: (a, b, c) => field(a) + shape('75,300 450,52 825,300 450,548', b) + disc(450, 300, 158, c) },
  { id: 'BEN', also: ['MDG', 'GNB'], hard: true, colours: 3, spot: [170, 300, 135, 2], draw: (a, b, c) => bands(a, b) + rect(0, 0, 340, 600, c) },
  { id: 'BDI', hard: true, colours: 3, spot: [450, 300, 108, 1], draw: (a, b, c) => field(a) + shape('0,0 450,300 0,600', c) + shape('900,0 450,300 900,600', c) + line('M0 0 L900 600 M0 600 L900 0', 85, b) + disc(450, 300, 160, b) },
  { id: 'ASM', hard: true, colours: 3, spot: [700, 300, 125, 2], draw: (a, b, c) => field(a) + shape('0,300 900,0 900,600', b) + shape('97,300 900,33 900,567', c) },
  { id: 'COG', hard: true, colours: 3, spot: [185, 145, 118, 0], draw: (a, b, c) => shape('0,0 900,0 0,600', a) + shape('900,0 900,600 0,600', c) + shape('0,600 0,420 630,0 900,0 900,180 270,600', b) },
  { id: 'TTO', hard: true, colours: 3, spot: [725, 145, 118, 0], draw: (a, b, c) => field(a) + line('M75 -60 L825 660', 230, b) + line('M75 -60 L825 660', 160, c) },

  { id: 'KWT', colours: 4, spot: [560, 300, 92, 1], draw: (a, b, c, d) => bands(a, b, c) + shape('0,0 225,200 225,400 0,600', d) },
  { id: 'PSE', also: ['JOR', 'SDN', 'ESH', 'GNQ'], colours: 4, spot: [110, 300, 82, 3], draw: (a, b, c, d) => bands(a, b, c) + shape('0,0 330,300 0,600', d) },
  { id: 'MUS', colours: 4, spot: [450, 300, 138, 1, 2], draw: (a, b, c, d) => bands(a, b, c, d) },
  { id: 'GMB', also: ['KEN'], colours: 4, spot: [450, 300, 82, 2], draw: (a, b, c, d) => bands(a, c, d) + rect(0, 184, 900, 24, b) + rect(0, 392, 900, 24, b) },
  { id: 'ZMB', colours: 4, spot: [735, 105, 98, 0], draw: (a, b, c, d) => field(a) + rect(588, 218, 98, 382, b) + rect(686, 218, 98, 382, c) + rect(784, 218, 98, 382, d) },
  { id: 'UGA', colours: 4, spot: [450, 300, 98, 3], draw: (a, b, c, d) => bands(a, b, c, a, b, c) + disc(450, 300, 134, d) },
  { id: 'ZAF', also: ['VUT'], colours: 4, spot: [700, 98, 86, 0], draw: (a, b, c, d) => bands(a, b) + shape('0,0 390,300 0,600', c) + line('M-60 -30 L375 300 L900 300 M-60 630 L375 300', 205, c) + line('M-60 -30 L375 300 L900 300 M-60 630 L375 300', 122, d) },
  { id: 'SYC', colours: 4, spot: [125, 128, 100, 0], draw: (a, b, c, d) => field(a) + shape('0,600 420,0 900,0', b) + shape('0,600 900,0 900,300', c) + shape('0,600 900,300 900,600', d) },
  { id: 'LKA', colours: 4, spot: [600, 300, 195, 3], draw: (a, b, c, d) => field(a) + rect(38, 38, 125, 524, b) + rect(163, 38, 125, 524, c) + rect(326, 38, 536, 524, d) },
  { id: 'DMA', colours: 4, spot: [450, 300, 120, 1], draw: (a, b, c, d) => field(a) + rect(0, 240, 900, 40, b) + rect(0, 280, 900, 40, c) + rect(0, 320, 900, 40, d) + rect(390, 0, 40, 600, b) + rect(430, 0, 40, 600, c) + rect(470, 0, 40, 600, d) + disc(450, 300, 165, b) },
  { id: 'ARE', also: ['OMN'], colours: 4, spot: [122, 300, 100, 3], draw: (a, b, c, d) => bands(a, b, c) + rect(0, 0, 245, 600, d) },
  { id: 'TZA', also: ['NAM', 'KNA'], hard: true, colours: 4, spot: [170, 135, 112, 0], draw: (a, b, c, d) => shape('0,0 900,0 0,600', a) + shape('900,0 900,600 0,600', c) + line('M-90 660 L990 -60', 235, b) + line('M-90 660 L990 -60', 165, d) },
];

interface Palette { ids: string[]; hard?: true; colours: string[] }
/** Colours, the most striking first, and everyone who wears those: any of them counts. The first is the one they were taken from. */
export const PALETTES: Palette[] = [
  { ids: ['UKR', 'SWE', 'KAZ', 'PLW'], colours: ['#0057b7', '#ffd500'] },
  { ids: ['QAT', 'LVA'], colours: ['#8a1538', '#fff'] },
  { ids: ['ALB'], colours: ['#e41e20', '#000'] },
  { ids: ['CHN', 'VNM', 'ESP', 'MKD', 'KGZ', 'MNE', 'ES-CT'], colours: ['#de2910', '#ffde00'] },
  { ids: ['NGA', 'PAK', 'SAU', 'NFK'], colours: ['#008751', '#fff'] },
  { ids: ['ARG', 'SOM', 'FSM', 'GTM', 'HND'], colours: ['#74acdf', '#fff'] },
  { ids: ['GRC', 'FIN', 'SLV', 'NIC', 'HND', 'GB-SCT', 'GB-ZET'], colours: ['#0d5eaf', '#fff'] },
  { ids: ['JPN', 'CAN', 'TUR', 'CHE', 'DNK', 'POL', 'AUT', 'PER', 'IDN', 'SGP', 'MCO', 'BHR', 'TUN', 'GEO', 'TON', 'GRL', 'HKG', 'GB-ENG', 'CY-N'], colours: ['#d80f22', '#fff'] },
  { ids: ['BGD', 'MAR'], colours: ['#006a4e', '#f42a41'] },

  { ids: ['GB-CON'], hard: true, colours: ['#000', '#fff'] },
  { ids: ['CCK'], hard: true, colours: ['#1c7a35', '#ffd100'] },

  { ids: ['MTQ', 'MWI'], hard: true, colours: ['#e2001a', '#009a49', '#000'] },
  { ids: ['JAM'], colours: ['#009b3a', '#fed100', '#000'] },
  { ids: ['DEU', 'BEL', 'AGO'], colours: ['#dd0000', '#ffce00', '#000'] },
  { ids: ['IRL', 'CIV', 'NER', 'IND'], colours: ['#169b62', '#fff', '#ff883e'] },
  { ids: ['BWA', 'EST'], colours: ['#6da9d2', '#fff', '#000'] },
  { ids: ['BHS', 'BRB', 'LCA'], colours: ['#00abc9', '#fae042', '#000'] },
  { ids: ['BTN'], colours: ['#ff5b00', '#fff', '#ffcc33'] },
  { ids: ['COL', 'ROU', 'ECU', 'VEN', 'TCD', 'MDA', 'AND', 'MNG', 'COD', 'LIE', 'ALA', 'GB-ORK'], colours: ['#ce1126', '#fcd116', '#003893'] },
  { ids: ['CMR', 'SEN', 'MLI', 'GIN', 'BEN', 'COG', 'BFA', 'BOL', 'LTU', 'GRD', 'MRT', 'MMR', 'ETH', 'GHA', 'GUF', 'GNB', 'STP', 'TGO'], colours: ['#009639', '#ffde00', '#d21034'] },
  { ids: ['ITA', 'MEX', 'HUN', 'BGR', 'IRN', 'BDI', 'MDG', 'OMN', 'LBN', 'DZA', 'MDV', 'TJK', 'BLR', 'SUR', 'ES-PV'], colours: ['#009246', '#fff', '#ce2b37'] },
  { ids: ['EGY', 'YEM', 'TTO'], colours: ['#ce1126', '#fff', '#000'] },
  { ids: ['FRA', 'NLD', 'RUS', 'USA', 'GBR', 'THA', 'CUB', 'CZE', 'CHL', 'NOR', 'ISL', 'LUX', 'PAN', 'PRY', 'SVK', 'SVN', 'SRB', 'HRV', 'LAO', 'KHM', 'CRI', 'DOM', 'HTI', 'LBR', 'PRK', 'KOR', 'WSM', 'TWN', 'AUS', 'NZL', 'NPL', 'BLZ', 'FRO', 'PRI', 'US-TX', 'SXM', 'COK'], colours: ['#c8102e', '#fff', '#012169'] },
  { ids: ['BIH', 'NRU', 'UNK', 'URY', 'ARG', 'CUW'], colours: ['#0b3d9c', '#ffd100', '#fff'] },
  { ids: ['MHL'], colours: ['#003893', '#dd7500', '#fff'] },
  { ids: ['SLE', 'DJI', 'UZB', 'LSO'], colours: ['#1eb53a', '#fff', '#0072c6'] },
  { ids: ['RWA', 'GAB', 'VCT'], colours: ['#00a1de', '#fad201', '#20603d'] },

  { ids: ['BRA', 'SLB'], colours: ['#009c3b', '#ffdf00', '#002776', '#fff'] },
  { ids: ['MUS', 'ERI', 'ETH'], colours: ['#ea2839', '#ffd500', '#1a206d', '#00a551'] },
  { ids: ['ARE', 'KEN', 'KWT', 'JOR', 'PSE', 'SDN', 'IRQ', 'LBY', 'SYR', 'AFG', 'ESH'], colours: ['#009639', '#fff', '#ce1126', '#000'] },
  { ids: ['TZA'], colours: ['#1eb53a', '#fcd116', '#00a3dd', '#000'] },
  { ids: ['ZMB'], colours: ['#198a00', '#de2010', '#000', '#ef7d00'] },
  { ids: ['GMB', 'GNQ', 'AZE', 'UZB', 'DJI'], colours: ['#ce1126', '#0c1c8c', '#3a7728', '#fff'] },
  { ids: ['PHL', 'MYS', 'VEN', 'CPV', 'KIR'], colours: ['#ce1126', '#fcd116', '#0038a8', '#fff'] },
  { ids: ['LKA'], colours: ['#8d153a', '#ffbe29', '#eb7400', '#00534e'] },
  { ids: ['UGA', 'PNG', 'TLS', 'BRN'], colours: ['#d90000', '#fcdc04', '#000', '#fff'] },
];

/** The emblems, cut out of the flags by scripts/emblems.mjs. */
export const EMBLEMS: { id: string; also?: string[]; hard?: true }[] = [
  ...['ALB', 'LBN', 'CYP', 'KAZ', 'KGZ', 'IND', 'UGA', 'PNG', 'MNG', 'BRB', 'LKA', 'BTN', 'EGY', 'KHM', 'CAN',
    'MDA', 'MNE', 'OMN', 'PHL', 'HRV', 'SVK', 'LIE', 'KIR', 'TJK', 'VUT', 'BRN', 'UNK', 'ATG', 'CHN', 'SGP', 'CPV', 'VEN', 'RWA', 'NPL', 'ETH', 'MKD', 'KOR', 'GEO'].map((id) => ({ id })),
  { id: 'ARG', also: ['URY'] }, { id: 'NAM', also: ['TWN'] }, { id: 'AUS', also: ['NZL'] },
  { id: 'TUR', also: ['TUN', 'DZA', 'PAK', 'AZE', 'LBY', 'MRT', 'CY-N', 'ESH'] },
  ...['SWZ', 'DMA', 'ZMB', 'AGO', 'MOZ', 'LSO', 'HKG', 'MAC', 'NCL', 'PYF', 'IMN', 'TKL', 'CXR', 'NFK', 'ASM', 'MNP', 'GIB', 'VIR', 'ATF'].map((id) => ({ id, hard: true as const })),
];

// ---- The mash-ups ------------------------------------------------------------------

export const PARTS = ['pattern', 'colours', 'emblem'] as const;
export type Part = (typeof PARTS)[number];
/** For each part every right answer, the one to show first. */
export type Mash = Record<Part, string[]> & { svg: string };
export const BLENDED = LEVELS.normal.plan.length * PARTS.length;

const light = (hex: string) => {
  const h = hex.length === 4 ? [...hex.slice(1)].map((x) => x + x) : hex.slice(1).match(/../g)!;
  const [r, g, b] = h.map((x) => { const v = parseInt(x, 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** The flag's own colour that shows best on the emblem's place, so that the emblem never gives a colour away. */
function inkFor(colours: string[], on: number[]): string | undefined {
  const score = (c: string) => Math.min(...on.map((i) => contrast(c, colours[i])));
  const best = [...colours].sort((a, b) => score(b) - score(a))[0];
  return score(best) >= 2 ? best : undefined;
}

let masks = 0;
function emblem(id: string, [x, y, r]: Pattern['spot'], ink: string): string {
  const at = `x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"`, m = `emblem${++masks}`;
  if (id === 'CAN') return `<path transform="translate(${x} ${y}) scale(${(r / 215).toFixed(3)}) translate(-500 -262)" d="${LEAF}" fill="${ink}"/>`;
  return `<mask id="${m}" maskUnits="userSpaceOnUse" ${at}><image href="${import.meta.env.BASE_URL}emblems/${id}.svg" ${at}/></mask><rect ${at} fill="${ink}" mask="url(#${m})"/>`;
}

/** `recent`: the parts of the last flags, newest last. They come up again only when nothing else is left. */
export function blends(level: Level = 'normal', random: Random = Math.random, recent: string[] = []): Mash[] {
  const hard = level === 'hard', seen = new Set<string>();
  const allowed = (ids: string[]) => hard ? ids : ids.filter((id) => byId.has(id));
  // In hard mode the rarer ones come first, but the famous ones still turn up. Normal has everything that belongs to a country.
  const order = <T extends { hard?: true }>(all: T[], key: (x: T) => string, head: (x: T) => string[]) => {
    const rank = (x: T) => recent.lastIndexOf(key(x)) + 1 + (hard && !x.hard ? 0.5 : 0);
    return shuffle(all.filter((x) => allowed(head(x)).length), random).map((x) => [rank(x), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  };
  const patterns = order(PATTERNS, (p) => p.id, (p) => [p.id]), palettes = order(PALETTES, (q) => q.colours.join(), (q) => q.ids), emblems = order(EMBLEMS, (e) => `e${e.id}`, (e) => [e.id]);
  return LEVELS[level].plan.map((n) => {
    for (const p of patterns) for (const q of palettes) {
      if (p.colours !== n || q.colours.length !== n || seen.has(p.id) || seen.has(q.colours.join())) continue;
      const pattern = allowed([p.id, ...p.also ?? []]), colours = allowed(q.ids);
      // Nobody may answer for two parts: that would be a real flag, or very close to one.
      if (pattern.some((id) => colours.includes(id))) continue;
      // The colours take different places every time, as long as the emblem can be seen.
      const orders = Array.from({ length: 12 }, () => shuffle(q.colours, random));
      const cloth = orders.find((c) => inkFor(c, p.spot.slice(3)));
      if (!cloth) continue;
      const ink = inkFor(cloth, p.spot.slice(3))!;
      const e = emblems.find((x) => !seen.has(`e${x.id}`) && ![x.id, ...x.also ?? []].some((id) => pattern.includes(id) || colours.includes(id)));
      if (!e) continue;
      seen.add(p.id).add(q.colours.join()).add(`e${e.id}`);
      recent.push(p.id, q.colours.join(), `e${e.id}`);
      return { svg: p.draw(...cloth) + emblem(e.id, p.spot, ink), pattern, colours, emblem: allowed([e.id, ...e.also ?? []]) };
    }
    throw new Error('No mash-up left');
  });
}

export function mix(m: Mash): HTMLElement {
  const box = el('div', { className: 'blend' });
  box.innerHTML = `<svg viewBox="0 0 900 600" preserveAspectRatio="none" role="img" aria-label="A made-up flag">${m.svg}</svg>`;
  return box;
}

/** What practice showed lately, so that the next round is about other flags. */
const lately: Record<Level, string[]> = { normal: [], hard: [] };
export const nameOf = (id: string) => placeById.get(id)!.name;
export const LABEL: Record<Part, string> = { pattern: 'Pattern', colours: 'Colours', emblem: 'Emblem' };
/** A flag of cloth, with its seam. */
export const sewn = (flag: HTMLElement) => el('div', { className: 'cloth' }, flag);
export const blendRecord = (level: Level) => `blend-${level}`;

export function blender(host: SideHost): Side {
  const { plate } = host;
  let level: Level | undefined;
  let rounds: Mash[] = [];
  let at = 0, wrong = 0, total = 0, settled = false, late = false, over = false, left = 0, last = 0;
  let named: Partial<Record<Part, string>> = {};
  let tried: string[] = [];
  let got: Partial<Record<Part, string>>[] = []; // what was found in every flag so far
  let picture: HTMLElement;
  const table = desk(plate);
  const saved = host.saved as { level?: Level; got: typeof got; named: typeof named; tried: string[]; wrong: number; left: number; settled: boolean; over: boolean; made?: string; seed?: string; before?: string[] } | undefined;
  /** Which flags these were: after an update of the game the day may have others. */
  const made = () => rounds.map((m) => PARTS.map((p) => m[p][0]).join('-')).join();
  /** For a round of practice, to deal the same one again after a reload. */
  let seed = '', before: string[] = [];
  const deal = (l: Level) => {
    if (!host.draw.practice) return blends(l, host.draw.random);
    lately[l] = lately[l].slice(-300);
    before = [...lately[l]];
    return blends(l, seeded(seed), lately[l]);
  };

  function choose() {
    table.open([el('p', { className: 'step', textContent: 'The sewing table' }), sewn(mix(blends()[0]))], [
      el('h2', { textContent: 'Three flags in one' }),
      el('p', { textContent: 'One gave the pattern, one the colours and one the emblem. Name all three before the time runs out.' }),
      el('div', { className: 'levels' }, ...(Object.keys(LEVELS) as Level[]).map((l) => {
        const best = store.record(blendRecord(l)), b = button('', () => start(l), 'level');
        b.append(el('b', { textContent: LEVELS[l].name }), el('span', { textContent: LEVELS[l].text }), el('small', { textContent: best === undefined ? 'Not played yet' : `Best: ${best} / ${BLENDED}` }));
        return b;
      })),
      ...(canMeet && host.draw.practice ? [button('Play with friends', () => host.versus(), 'plain')] : [])], true);
    host.refresh();
  }
  function start(l: Level) {
    level = l;
    seed = newSeed();
    watch.start(); // choosing a level is not playing yet
    rounds = deal(l);
    got = [];
    at = 0;
    show();
  }
  let shownAt = 0;
  function show() {
    wrong = 0; named = {}; tried = [];
    host.toast('', 0);
    settled = late = false;
    left = LEVELS[level!].ms;
    shownAt = last = performance.now();
    picture = sewn(mix(rounds[at]));
    draw(true);
  }
  function part(p: Part): HTMLElement {
    const answers = rounds[at][p], hit = named[p];
    const id = hit || (settled ? answers[0] : '');
    const title = el('i', { textContent: LABEL[p] });
    if (!id) return el('li', { className: 'open' }, title, el('b'), el('span', { textContent: '?' }));
    const rest = settled ? answers.filter((a) => a !== id).slice(0, 3).map(nameOf) : [];
    return el('li', { className: hit ? '' : 'wrong' }, title, el('img', { src: flagUrl({ id }), alt: '' }), el('span', { textContent: nameOf(id) }),
      ...(rest.length ? [el('small', { textContent: `Also right: ${rest.join(', ')}` })] : []));
  }
  function draw(turn = false) {
    const n = PARTS.filter((p) => named[p]).length;
    table.open([el('p', { className: 'step', textContent: `${LEVELS[level!].name}, flag ${at + 1} of ${rounds.length}` }), picture], [
      el('h2', { textContent: !settled ? 'Which three flags are in it?' : n === PARTS.length ? 'You got all three' : late ? 'Out of time' : 'It was made of these' }),
      el('ul', { className: 'parts' }, ...PARTS.map(part)),
      ...(settled ? [button(at + 1 < rounds.length ? 'Next flag' : 'See the result', next)]
        : [el('p', { textContent: `In any order. ${plural(TRIES - wrong, 'wrong guess', 'wrong guesses')} left.` }), button('Show answer', () => { if (performance.now() - shownAt > DOUBLE) settle(); }, 'plain')])], turn);
    host.refresh();
  }
  function settle(time = false) {
    if (settled || over) return;
    settled = true;
    got.push(named);
    late = time;
    host.clearInput();
    draw();
  }
  function next() {
    host.clearInput();
    if (at + 1 < rounds.length) { at++; return show(); }
    over = true;
    const best = finishRound(blendRecord(level!), total);
    table.open([
      el('p', { className: 'step', textContent: 'Flags you took apart' }), el('div', { className: 'big' }, String(total), el('small', { textContent: ` / ${BLENDED}` })),
      el('p', { textContent: `${LEVELS[level!].name}. Your best: ${best} / ${BLENDED}` }),
      ...(host.draw.practice ? [button(`${rounds.length} more flags`, () => { over = false; total = 0; start(level!); })] : []),
      ...host.ending(got.map((g) => PARTS.map((p) => (g[p] ? '🟩' : '🟥')).join('')).join(' '), `${total} / ${BLENDED}, ${LEVELS[level!].name.toLowerCase()}`)],
      rounds.map((m, i) => el('div', { className: 'recipe' }, mix(m), el('span', {}, ...PARTS.map((p) => el('em', { className: got[i][p] ? '' : 'wrong', textContent: `${LABEL[p]}: ${nameOf(got[i][p] ?? m[p][0])}${got[i][p] ? '' : ', missed'}` }))))), true);
    host.refresh();
  }
  if (saved?.level) {
    level = saved.level;
    if (host.draw.practice) { seed = saved.seed ?? newSeed(); lately[level] = saved.before ?? []; }
    rounds = deal(level);
    if (saved.made !== made()) throw new Error('These are not the flags of the saved round');
    got = saved.got;
    for (const g of [...got, ...(saved.settled ? [] : [saved.named])]) total += PARTS.filter((p) => g[p]).length;
    if (got.length) { at = got.length - 1; next(); } else show();
    if (!saved.settled && !over) { ({ named, tried, wrong, left } = saved); draw(); }
  } else choose();
  return {
    kind: 'blend',
    get names() { return level === 'hard' ? allFlags : undefined; },
    view: () => ({
      score: level ? String(total) : '', of: level ? `of ${BLENDED}` : '', over,
      clock: level && !settled && !over ? left : undefined,
      ask: over || !level ? undefined : settled ? 'Enter for the next one' : level === 'hard' ? 'Name a country or territory' : 'Name one of the three countries', auto: !!level && !over && !settled,
    }),
    enter(text) {
      if (over || !level) return;
      if (settled) return next();
      const c = level === 'hard' ? readFlag(text, host) : readCountry(text, host);
      if (!c) return;
      host.clearInput();
      const p = PARTS.find((x) => rounds[at][x].includes(c.id));
      if (p && named[p]) { host.flash(false); host.toast(`You already have the ${p}`); return; }
      host.flash(!!p, host.colour(c));
      if (!p && tried.includes(c.id)) return host.toast(`You tried ${c.name}`);
      if (!p) tried.push(c.id);
      if (p) { named[p] = c.id; total++; } else { wrong++; host.toast(`Not ${c.name}`); }
      if (wrong >= TRIES || PARTS.every((x) => named[x])) settle(); else draw();
    },
    tick() {
      if (!level || settled || over) return;
      const now = performance.now();
      left -= Math.min(1500, now - last); // a longer gap means the menu was open or the page asleep
      last = now;
      if (left <= 0) { left = 0; settle(true); }
    },
    pause(on) { if (!on) last = performance.now(); },
    wrap() { if (settled && !over && at + 1 >= rounds.length) next(); },
    close() {},
    state: () => ({ level, got, named, tried, wrong, left, settled, over, made: made(), ...(host.draw.practice ? { seed, before } : {}) }),
  };
}
