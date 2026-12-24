// Every game that can be played against a friend. The expedition and the atlas have no matches.
import type { Arena } from '../arena';
import { findDuel, typeDuel } from './big';
import { blendDuel } from './blend';
import { clockDuel } from './clock';
import { ghostsDuel } from './ghosts';
import { heatDuel } from './heat';
import { capitalsDuel, flagsDuel, outlineDuel } from './quiz';
import { routeDuel } from './route';
import { sizeDuel } from './size';

const ALL: Record<string, Arena | undefined> = {
  type: typeDuel, find: findDuel, capitals: capitalsDuel, flags: flagsDuel, outline: outlineDuel, size: sizeDuel,
  heat: heatDuel, route: routeDuel, clock: clockDuel, ghosts: ghostsDuel, blend: blendDuel,
};
export const ARENAS: Partial<Record<string, Arena>> = Object.fromEntries(Object.entries(ALL).filter(([, a]) => a));
export const canDuel = (id: string) => Object.hasOwn(ARENAS, id);
