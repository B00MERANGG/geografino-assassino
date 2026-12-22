// Dev only: run `await bench()` in the console to time the map.
import type { WorldMap } from './map';

export function makeBench(map: WorldMap) {
  const m = map as any;
  const stats = (a: number[]) => {
    a.sort((x, y) => x - y);
    return `${a[a.length >> 1].toFixed(1)}/${a[Math.floor(a.length * 0.95)].toFixed(1)}`;
  };
  return async (scales = [260, 800, 2500, 9000]) => {
    const out: string[] = [];
    for (const mode of ['flat', 'globe'] as const) {
      map.setMode(mode);
      for (const s of scales) {
        const script: number[] = [], frames: number[] = [];
        let last = 0;
        for (let i = 0; i < 70; i++) {
          const now = await new Promise<number>((done, fail) => {
            requestAnimationFrame(done);
            setTimeout(() => fail(new Error('No animation frames: the page is hidden')), 5000);
          });
          if (last && i > 10) frames.push(now - last);
          last = now;
          m.place([10 + (i * 40) / s, 46], s);
          const t = performance.now();
          m.draw(now);
          if (i > 10) script.push(performance.now() - t);
          m.dirty = false;
        }
        out.push(`${mode} ${s}: script ${stats(script)} ms, frame ${stats(frames)} ms (median/p95)`);
      }
    }
    return out;
  };
}
