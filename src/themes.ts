import type { Palette } from './map';

// Muted inks on parchment, like the board of an old war game. Around the globe it is always night.
export const themes: Record<'light' | 'dark', Palette> = {
  light: {
    space: '#020309', table: '#e6d8b8', sea: '#a8c4cb', seaEdge: '#bcd3d6', grid: '#3f5f6b2b', land: '#f0e4c5', other: '#cfc9b4',
    border: '#33241a', missed: '#b8a988', wrong: '#a8261d', ink: '#24180f', hover: '#a01c16',
    outInk: '#24180f', outHalo: '#f3e9cf', water: '#4a7382', coast: '#f4f3e42e', ring: '#f3e9cf', ringInk: '#33241a', band: '#5a35152e',
    continents: {
      Africa: '#dda945', Europe: '#9c8cc2', Asia: '#cc7561', 'North America': '#83a870', 'South America': '#d793a6', Oceania: '#5aa39b',
    },
  },
  dark: {
    space: '#020309', table: '#17130f', sea: '#48646e', seaEdge: '#557580', grid: '#0f1c2233', land: '#cbbb95', other: '#8f8a78',
    border: '#21160f', missed: '#8d8067', wrong: '#b5382c', ink: '#1c120b', hover: '#ffe08a',
    outInk: '#1c120b', outHalo: '#dccda8', water: '#a5bfc4', coast: '#dfe8de17', ring: '#cbbb95', ringInk: '#21160f', band: '#3e220c38',
    continents: {
      Africa: '#c99639', Europe: '#8b7bb3', Asia: '#b96451', 'North America': '#739862', 'South America': '#c28093', Oceania: '#4b9089',
    },
  },
};
