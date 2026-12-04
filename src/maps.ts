import { COLS, ROWS, TILE } from './config';

export type Pt = [number, number];

export interface MapDef {
  id: string;
  name: string;
  subtitle: string;
  desc: string;
  paths: Pt[][];
  diff: number;
  credits: number;
  waves: number;
  seed: number;
  accent: string;
  buildings: number;
}

export const MAPS: MapDef[] = [
  {
    id: 'periferia', name: 'Periferia Sector 7', subtitle: 'Zona de carantină',
    desc: 'Primele unități ale Roiului străpung zidul exterior. Un singur traseu lung: învață-ți armele.',
    paths: [[[-1, 2], [5, 2], [5, 12], [10, 12], [10, 3], [15, 3], [15, 12], [20, 12], [20, 3], [24, 3], [24, 8]]],
    diff: 0.95, credits: 320, waves: 25, seed: 11, accent: '#29e7ff', buildings: 14,
  },
  {
    id: 'podul', name: 'Podul de Date', subtitle: 'Nodul de transfer',
    desc: 'Două breșe se unesc pe podul central. Apără punctul de întâlnire.',
    paths: [
      [[-1, 2], [7, 2], [7, 7], [15, 7], [15, 3], [21, 3], [21, 11], [24, 11]],
      [[-1, 12], [7, 12], [7, 7], [15, 7], [15, 3], [21, 3], [21, 11], [24, 11]],
    ],
    diff: 1.2, credits: 360, waves: 25, seed: 23, accent: '#ff3df0', buildings: 16,
  },
  {
    id: 'spirala', name: 'Spirala Abisului', subtitle: 'Puțul de răcire',
    desc: 'Traseul se înfășoară spre adâncuri. Inamici mai rezistenți, timp mai mult să-i oprești.',
    paths: [[[-1, 1], [24, 1], [24, 13], [2, 13], [2, 4], [20, 4], [20, 10], [6, 10], [6, 7], [14, 7]]],
    diff: 1.45, credits: 380, waves: 25, seed: 37, accent: '#b6ff3d', buildings: 12,
  },
  {
    id: 'nucleul', name: 'Nucleul Central', subtitle: 'Ultima citadelă',
    desc: 'Roiul atacă din ambele părți spre inima orașului. Nicio greșeală nu e permisă.',
    paths: [
      [[-1, 2], [4, 2], [4, 12], [9, 12], [9, 5], [12, 5], [12, 7]],
      [[26, 12], [21, 12], [21, 2], [15, 2], [15, 9], [12, 9], [12, 7]],
    ],
    diff: 1.1, credits: 520, waves: 25, seed: 53, accent: '#ff8a2a', buildings: 16,
  },
];

export interface PathPos { x: number; y: number; a: number }

export class Path {
  pts: { x: number; y: number }[];
  cum: number[] = [0];
  len = 0;

  constructor(wp: Pt[]) {
    this.pts = wp.map(([x, y]) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }));
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1], b = this.pts[i];
      this.len += Math.hypot(b.x - a.x, b.y - a.y);
      this.cum.push(this.len);
    }
  }

  posAt(d: number): PathPos {
    if (d <= 0) {
      const a = this.pts[0], b = this.pts[1];
      return { x: a.x, y: a.y, a: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    if (d >= this.len) {
      const a = this.pts[this.pts.length - 2], b = this.pts[this.pts.length - 1];
      return { x: b.x, y: b.y, a: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < d) i++;
    const a = this.pts[i - 1], b = this.pts[i];
    const seg = this.cum[i] - this.cum[i - 1];
    const t = seg > 0 ? (d - this.cum[i - 1]) / seg : 0;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
  }
}

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 = liber, 1 = traseu, 2 = clădire */
export function buildGrid(map: MapDef): Uint8Array {
  const g = new Uint8Array(COLS * ROWS);
  const set = (x: number, y: number, v: number) => {
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) g[y * COLS + x] = v;
  };
  for (const wp of map.paths) {
    for (let i = 1; i < wp.length; i++) {
      const [ax, ay] = wp[i - 1], [bx, by] = wp[i];
      const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
      for (let k = 0; k <= n; k++) {
        set(ax + Math.sign(bx - ax) * k, ay + Math.sign(by - ay) * k, 1);
      }
    }
  }
  const r = rng(map.seed * 7919);
  let placed = 0, tries = 0;
  const shapes: Pt[][] = [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]]];
  while (placed < map.buildings && tries < 600) {
    tries++;
    const x = Math.floor(r() * COLS), y = Math.floor(r() * ROWS);
    const shape = shapes[Math.floor(r() * shapes.length)];
    const ok = shape.every(([dx, dy]) => {
      const cx = x + dx, cy = y + dy;
      if (cx >= COLS || cy >= ROWS) return false;
      if (g[cy * COLS + cx] !== 0) return false;
      // ține clădirile la cel puțin o dală de traseu, ca să rămână loc de construit
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const nx = cx + ox, ny = cy + oy;
        if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && g[ny * COLS + nx] === 1) return false;
      }
      return true;
    });
    if (!ok) continue;
    for (const [dx, dy] of shape) set(x + dx, y + dy, 2);
    placed += shape.length;
  }
  return g;
}
