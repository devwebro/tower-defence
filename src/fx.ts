export type PKind = 'glow' | 'spark' | 'ring' | 'text' | 'smoke' | 'shard';

export interface Particle {
  kind: PKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  grow: number;
  color: string;
  drag: number;
  text?: string;
  rot?: number;
  vr?: number;
}

export interface Beam {
  kind: 'pulse' | 'rail' | 'chain' | 'blink' | 'orbital';
  pts: { x: number; y: number }[];
  life: number;
  max: number;
  color: string;
  width: number;
}

const MAX_PARTICLES = 1800;

export class FX {
  parts: Particle[] = [];
  beams: Beam[] = [];

  add(p: Partial<Particle> & { kind: PKind; x: number; y: number; color: string }) {
    if (this.parts.length >= MAX_PARTICLES) this.parts.shift();
    const max = p.max ?? p.life ?? 0.5;
    this.parts.push({
      vx: 0, vy: 0, size: 4, grow: 0, drag: 0, life: max, max, ...p,
    } as Particle);
  }

  burst(x: number, y: number, color: string, n: number, speed: number, life = 0.5, size = 2, kind: PKind = 'spark') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.add({ kind, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.6 + Math.random() * 0.6), size, color, drag: 3 });
    }
  }

  ring(x: number, y: number, color: string, r0: number, r1: number, life: number, width = 3) {
    this.add({ kind: 'ring', x, y, size: r0, grow: (r1 - r0) / life, life, color, rot: width });
  }

  beam(kind: Beam['kind'], pts: { x: number; y: number }[], color: string, life: number, width: number) {
    this.beams.push({ kind, pts, color, life, max: life, width });
  }

  update(dt: number) {
    for (const p of this.parts) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.drag) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      p.size += p.grow * dt;
      if (p.vr) p.rot = (p.rot ?? 0) + p.vr * dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const b of this.beams) b.life -= dt;
    this.beams = this.beams.filter((b) => b.life > 0);
  }

  clear() {
    this.parts = [];
    this.beams = [];
  }
}
