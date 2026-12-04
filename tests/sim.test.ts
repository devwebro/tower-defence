import { describe, expect, it } from 'vitest';
import { COLS, ROWS, TILE, TOWERS, TowerId } from '../src/config';
import { Game } from '../src/game';
import { MAPS } from '../src/maps';

/** Bot simplu: construiește pe dalele cu cea mai bună acoperire a traseului, apoi face upgrade. */
export function playBot(mapIndex: number, difficulty: 'normal' | 'nightmare' = 'normal', maxWaves = 999) {
  const g = new Game(MAPS[mapIndex], mapIndex, difficulty);
  const samples: { x: number; y: number }[] = [];
  for (const p of g.paths) for (let d = 0; d < p.len; d += 12) samples.push(p.posAt(d));
  const spots: { tx: number; ty: number; cover: number }[] = [];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    if (!g.canBuild(tx, ty)) continue;
    const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE;
    const cover = samples.filter((s) => Math.hypot(s.x - x, s.y - y) < 130).length;
    spots.push({ tx, ty, cover });
  }
  spots.sort((a, b) => b.cover - a.cover);
  const plan: TowerId[] = ['pulse', 'pulse', 'tesla', 'cryo', 'mortar', 'rail', 'missile', 'pulse', 'tesla', 'amp', 'mortar', 'rail', 'missile', 'cryo'];
  let step = 0;
  g.callWave();
  const dt = 1 / 30;
  let acc = 0;
  while (g.state === 'playing' && g.wave <= maxWaves && g.time < 4000) {
    g.update(dt);
    g.drainEvents();
    acc += dt;
    if (acc > 0.5) {
      acc = 0;
      const want = plan[step % plan.length];
      const spot = spots.find((s) => g.canBuild(s.tx, s.ty));
      const cost = TOWERS[want].levels[0].cost;
      const cheapest = g.towers
        .filter((t) => g.upgradeCost(t) !== null)
        .sort((a, b) => a.level - b.level || g.upgradeCost(a)! - g.upgradeCost(b)!)[0];
      if (spot && (g.towers.length < 6 + g.wave || !cheapest) && g.credits >= cost) {
        if (g.build(want, spot.tx, spot.ty)) step++;
      } else if (cheapest && g.credits >= g.upgradeCost(cheapest)!) {
        g.upgrade(cheapest);
      }
    }
    for (const e of g.enemies) {
      if (!Number.isFinite(e.x) || !Number.isFinite(e.hp)) throw new Error('NaN la inamic ' + e.def.id);
    }
    if (g.credits < 0) throw new Error('credite negative');
  }
  return g;
}

describe('simulare', () => {
  it('harta 1 se poate câștiga de un bot simplu', () => {
    const g = playBot(0);
    expect(g.state).toBe('won');
  });

  it('toate hărțile rulează fără erori', () => {
    for (let i = 0; i < MAPS.length; i++) {
      const g = playBot(i);
      // raport pentru echilibrare
      console.log(`${MAPS[i].name}: ${g.state} val ${g.wave} vieți ${g.lives} kills ${g.stats.kills} turele ${g.towers.length}`);
      expect(['won', 'lost']).toContain(g.state);
    }
  });
});
