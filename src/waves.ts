import { ENEMIES, EnemyId } from './config';
import { MapDef, rng } from './maps';

export interface SpawnSpec {
  delay: number;
  type: EnemyId;
  path: number;
}

const UNLOCK: [EnemyId, number][] = [
  ['grunt', 1], ['drone', 2], ['flyer', 4], ['brute', 5], ['shield', 7],
  ['splitter', 9], ['medic', 11], ['blinker', 13],
];

export function hpMult(n: number, map: MapDef, diffHp: number): number {
  const k = n - 1;
  return (1 + 0.12 * k + 0.021 * k * k) * map.diff * diffHp;
}

export function rewardMult(n: number): number {
  return 1 + 0.025 * (n - 1);
}

export function isBossWave(n: number, total: number): boolean {
  return n % 10 === 0 || n === total;
}

export function buildWave(n: number, map: MapDef, total: number, endless = false): SpawnSpec[] {
  const r = rng(map.seed * 1000 + n * 17 + 3);
  const nPaths = map.paths.length;
  const out: SpawnSpec[] = [];
  const pool = UNLOCK.filter(([, w]) => w <= n).map(([id]) => id);
  const fresh = UNLOCK.find(([, w]) => w === n)?.[0];
  let budget = 9 + n * 3.4 + n * n * 0.06;
  let t = 0;

  const addGroup = (type: EnemyId, count: number, pathMode: number) => {
    const def = ENEMIES[type];
    for (let i = 0; i < count; i++) {
      const path = pathMode < 0 ? i % nPaths : pathMode % nPaths;
      out.push({ delay: t, type, path });
      t += def.spacing * (nPaths > 1 && pathMode < 0 ? 0.6 : 1);
    }
    t += 1.6;
  };

  const finalWave = !endless && n === total;
  if (finalWave) {
    addGroup('brute', 4, -1);
    addGroup('shield', 6, -1);
    addGroup('titan', 1, 0);
    if (nPaths > 1) addGroup('boss', 1, 1);
    addGroup('blinker', 6, -1);
    budget *= 0.5;
  } else if (n % 10 === 0) {
    const bosses = Math.max(1, Math.floor(n / 10));
    addGroup('grunt', 6, -1);
    for (let b = 0; b < bosses; b++) addGroup('boss', 1, b);
    budget *= 0.5;
  }

  const groups = Math.min(4, 1 + Math.floor(n / 4));
  for (let g = 0; g < groups; g++) {
    let type: EnemyId;
    if (g === 0 && fresh) type = fresh;
    else type = pool[Math.floor(r() * pool.length)];
    const def = ENEMIES[type];
    const count = Math.max(2, Math.round(budget / groups / def.weight));
    addGroup(type, count, nPaths > 1 ? (r() < 0.5 ? -1 : g) : 0);
  }
  return out;
}

/** Rezumat pentru previzualizarea valului: tip => număr */
export function summarize(specs: SpawnSpec[]): [EnemyId, number][] {
  const m = new Map<EnemyId, number>();
  for (const s of specs) m.set(s.type, (m.get(s.type) ?? 0) + 1);
  return [...m.entries()];
}
