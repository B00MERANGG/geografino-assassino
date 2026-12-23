import { expect, it } from 'vitest';
import { counted } from '../src/visits';
it('counts visits only where the counter exists', () => {
  expect(['geografino-assassino.vercel.app', 'geografinoassassino.com'].map(counted)).toEqual([true, true]);
  expect(['localhost', 'check.localhost', '127.0.0.1', '[::1]', 'b00merangg.github.io'].map(counted)).toEqual([false, false, false, false, false]);
});
