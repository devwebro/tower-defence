import { ABILITIES, COLS, ENEMIES, EnemyDef, EnemyId, H, ROWS, TILE, TOWERS, TowerId, W } from './config';
import { FX } from './fx';
import { Enemy, GEvent, Game, Tower } from './game';
import { MapDef, Path, buildGrid, rng } from './maps';

/* ---------------- utilitare de culoare ---------------- */

const rgbCache = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
  let v = rgbCache.get(hex);
  if (!v) {
    const h = hex.replace('#', '');
    v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    rgbCache.set(hex, v);
  }
  return v;
}
export function hexA(hex: string, a: number) {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

const glowCache = new Map<string, HTMLCanvasElement>();
function glowSprite(color: string) {
  let c = glowCache.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, hexA(color, 1));
    gr.addColorStop(0.2, hexA(color, 0.55));
    gr.addColorStop(0.5, hexA(color, 0.15));
    gr.addColorStop(1, hexA(color, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, c);
  }
  return c;
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a = 1) {
  if (a <= 0 || r <= 0) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

function poly(ctx: CanvasRenderingContext2D, n: number, r: number, rot = 0, x = 0, y = 0) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ---------------- turele ---------------- */

export function drawTowerShape(ctx: CanvasRenderingContext2D, id: TowerId, level: number, angle: number, time: number, recoil: number, active = true) {
  const def = TOWERS[id];
  const c = def.color;
  // umbră
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  poly(ctx, 8, 21, Math.PI / 8, 3, 4);
  ctx.fill();
  // placa de bază
  const base = ctx.createLinearGradient(-20, -20, 20, 20);
  base.addColorStop(0, '#222a44');
  base.addColorStop(1, '#0d111f');
  ctx.fillStyle = base;
  poly(ctx, 8, 20, Math.PI / 8);
  ctx.fill();
  ctx.strokeStyle = '#323d63';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = hexA(c, 0.5 + level * 0.1);
  ctx.lineWidth = 1.2;
  poly(ctx, 8, 16, Math.PI / 8);
  ctx.stroke();
  // nivel
  for (let i = 0; i <= level; i++) {
    ctx.fillStyle = c;
    ctx.fillRect(-11 + i * 6, 14.5, 4, 2.5);
  }

  ctx.save();
  switch (id) {
    case 'pulse': {
      ctx.rotate(angle);
      ctx.fillStyle = '#1b2440';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const len = 19 - recoil * 3;
      for (const s of [-4, 4]) {
        ctx.fillStyle = '#8b9bc4';
        ctx.fillRect(3, s - 1.6, len - 3, 3.2);
        ctx.fillStyle = c;
        ctx.fillRect(len - 3, s - 1.6, 3, 3.2);
      }
      if (level >= 2) {
        ctx.fillStyle = '#2b375e';
        ctx.fillRect(-9, -7, 5, 14);
      }
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'rail': {
      ctx.rotate(angle);
      ctx.fillStyle = '#1e1a36';
      rrect(ctx, -11, -8, 18, 16, 3);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const len = 27 - recoil * 6;
      ctx.fillStyle = '#a9a0d8';
      ctx.fillRect(2, -5.5, len - 2, 2.5);
      ctx.fillRect(2, 3, len - 2, 2.5);
      ctx.fillStyle = hexA(c, 0.35 + 0.35 * Math.sin(time * 6) ** 2);
      ctx.fillRect(4, -2, len - 6, 4);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#4b4280';
        ctx.fillRect(6 + i * 6, -7, 2, 14);
      }
      ctx.fillStyle = c;
      ctx.fillRect(-9, -2, 5, 4);
      break;
    }
    case 'tesla': {
      ctx.strokeStyle = '#c98a3a';
      ctx.lineWidth = 2;
      for (let r = 13; r >= 7; r -= 3) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#2a2a1a';
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = active ? '#fff7c2' : c;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5 + Math.sin(time * 9) * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hexA(c, 0.8);
      ctx.lineWidth = 1;
      for (let i = 0; i < 3 + level; i++) {
        const a = time * 3 + (i / (3 + level)) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
        ctx.lineTo(Math.cos(a + 0.3) * 10, Math.sin(a + 0.3) * 10);
        ctx.lineTo(Math.cos(a + 0.1) * 14, Math.sin(a + 0.1) * 14);
        ctx.stroke();
      }
      break;
    }
    case 'cryo': {
      ctx.rotate(angle);
      ctx.fillStyle = '#12304a';
      poly(ctx, 6, 12);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = hexA(c, 0.9);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
        ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
        ctx.stroke();
      }
      ctx.fillStyle = '#e6fbff';
      poly(ctx, 6, 4, Math.PI / 6);
      ctx.fill();
      break;
    }
    case 'mortar': {
      ctx.rotate(angle);
      ctx.fillStyle = '#2b201b';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const len = 17 - recoil * 5;
      ctx.fillStyle = '#5a4136';
      rrect(ctx, -2, -6.5, len + 2, 13, 3);
      ctx.fill();
      ctx.strokeStyle = '#8a6450';
      ctx.stroke();
      ctx.fillStyle = hexA(c, 0.9);
      ctx.beginPath();
      ctx.arc(len - 1, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a120e';
      ctx.beginPath();
      ctx.arc(len - 1, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'missile': {
      ctx.rotate(angle);
      ctx.fillStyle = '#1d2816';
      rrect(ctx, -11, -11, 22, 22, 4);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      const n = level >= 2 ? 3 : 2;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
        const y = (i - (n - 1) / 2) * 7, x = j * 8 - 2;
        ctx.fillStyle = '#0b1008';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = recoil > 0.5 ? '#334' : c;
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'amp': {
      ctx.rotate(angle);
      ctx.strokeStyle = hexA(c, 0.8);
      ctx.lineWidth = 1.5;
      for (let i = 0; i <= Math.min(level, 2); i++) {
        ctx.save();
        ctx.rotate(i % 2 ? -angle * 2.5 : angle * 0.5);
        poly(ctx, 3, 9 + i * 4);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#2a0f2c';
      poly(ctx, 4, 6);
      ctx.fill();
      ctx.fillStyle = c;
      poly(ctx, 4, 3.5 + Math.sin(time * 4) * 0.8);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

/* ---------------- inamici ---------------- */

export function drawEnemyShape(ctx: CanvasRenderingContext2D, def: EnemyDef, angle: number, time: number, shieldFrac = 0) {
  const c = def.color;
  const r = def.radius;
  ctx.save();
  if (def.air) {
    ctx.save();
    ctx.translate(7, 11);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(-r, -r);
    ctx.lineTo(-r * 0.5, 0);
    ctx.lineTo(-r, r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(2, 4, r, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(angle);
  switch (def.id) {
    case 'drone': {
      for (const [dx, dy] of [[5, 5], [5, -5], [-5, 5], [-5, -5]]) {
        ctx.strokeStyle = hexA(c, 0.5);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(dx, dy, 4, 0, Math.PI * 2);
        ctx.stroke();
        const a = time * 40 + dx;
        ctx.beginPath();
        ctx.moveTo(dx + Math.cos(a) * 4, dy + Math.sin(a) * 4);
        ctx.lineTo(dx - Math.cos(a) * 4, dy - Math.sin(a) * 4);
        ctx.stroke();
      }
      ctx.fillStyle = '#132b36';
      poly(ctx, 4, 5);
      ctx.fill();
      ctx.fillStyle = c;
      ctx.fillRect(2, -1.5, 3, 3);
      break;
    }
    case 'mini': {
      ctx.fillStyle = '#3a1438';
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(-r, -r * 0.8);
      ctx.lineTo(-r * 0.4, 0);
      ctx.lineTo(-r, r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    }
    case 'grunt': {
      const step = Math.sin(time * 10) * 2.5;
      ctx.fillStyle = '#2a0f18';
      ctx.fillRect(-4 + step, -9, 7, 4);
      ctx.fillRect(-4 - step, 5, 7, 4);
      ctx.fillStyle = '#3a1522';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hexA(c, 0.8);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.strokeStyle = c;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 6, -0.7, 0.7);
      ctx.stroke();
      break;
    }
    case 'brute': {
      ctx.fillStyle = '#1b1510';
      ctx.fillRect(-r, -r, r * 2, 7);
      ctx.fillRect(-r, r - 7, r * 2, 7);
      ctx.strokeStyle = '#3d3022';
      ctx.lineWidth = 1;
      const off = (time * 30) % 5;
      for (let x = -r + off; x < r; x += 5) {
        ctx.beginPath();
        ctx.moveTo(x, -r); ctx.lineTo(x, -r + 7);
        ctx.moveTo(x, r - 7); ctx.lineTo(x, r);
        ctx.stroke();
      }
      ctx.fillStyle = '#4a3017';
      rrect(ctx, -r + 2, -r + 5, r * 2 - 4, r * 2 - 10, 3);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#6b451f';
      ctx.beginPath();
      ctx.arc(-2, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c;
      ctx.fillRect(2, -1.5, 12, 3);
      break;
    }
    case 'shield': {
      ctx.fillStyle = '#1e1844';
      ctx.beginPath();
      ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.fillRect(3, -4, 4, 8);
      ctx.restore();
      ctx.save();
      if (shieldFrac > 0) {
        ctx.strokeStyle = hexA('#9d92ff', 0.25 + shieldFrac * 0.6);
        ctx.fillStyle = hexA('#7b6cff', 0.08 + shieldFrac * 0.12);
        ctx.lineWidth = 1.5;
        poly(ctx, 6, r + 5, time * 0.8);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'flyer': {
      const wob = Math.sin(time * 5) * 1.5;
      ctx.translate(0, wob * 0.3);
      ctx.fillStyle = '#1f2a0e';
      ctx.beginPath();
      ctx.moveTo(r + 2, 0);
      ctx.lineTo(-r, -r);
      ctx.lineTo(-r * 0.4, 0);
      ctx.lineTo(-r, r);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(2, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'splitter': {
      const p = 1 + Math.sin(time * 4) * 0.08;
      ctx.scale(p, p);
      ctx.fillStyle = '#3a0f38';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + time;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 7, Math.sin(a) * 7, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + time;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 7, Math.sin(a) * 7, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'medic': {
      ctx.fillStyle = '#103828';
      ctx.beginPath();
      ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.fillRect(-1.8, -6, 3.6, 12);
      ctx.fillRect(-6, -1.8, 12, 3.6);
      break;
    }
    case 'blinker': {
      const f = 0.55 + 0.45 * Math.abs(Math.sin(time * 7));
      ctx.globalAlpha = f;
      ctx.fillStyle = '#20263a';
      poly(ctx, 4, r);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = hexA('#8fe9ff', 0.7);
      poly(ctx, 4, r * 0.55, time * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      break;
    }
    case 'boss': {
      ctx.strokeStyle = '#4a1a1a';
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        const side = i < 3 ? -1 : 1;
        const k = i % 3;
        const ph = Math.sin(time * 4 + i * 1.7) * 5;
        const bx = -12 + k * 12;
        ctx.beginPath();
        ctx.moveTo(bx, side * 10);
        ctx.lineTo(bx + ph, side * (r + 4));
        ctx.lineTo(bx + ph + 6, side * (r + 8));
        ctx.stroke();
      }
      ctx.fillStyle = '#2a0a0e';
      poly(ctx, 6, r - 4);
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#4a1218';
      poly(ctx, 6, r - 12, Math.PI / 6);
      ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(8, 0, 5 + Math.sin(time * 6), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd0d0';
      ctx.beginPath();
      ctx.arc(9, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'titan': {
      ctx.fillStyle = '#1e0610';
      ctx.beginPath();
      ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(time * (i % 2 ? -0.8 : 0.6) * (1 + i * 0.3));
        ctx.strokeStyle = hexA(c, 0.9 - i * 0.2);
        ctx.lineWidth = 3;
        const rr = r - 6 - i * 8;
        for (let s = 0; s < 6; s++) {
          ctx.beginPath();
          ctx.arc(0, 0, rr, (s / 6) * Math.PI * 2, (s / 6) * Math.PI * 2 + 0.7);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(0, 0, 7 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(2, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      if (shieldFrac > 0) {
        ctx.strokeStyle = hexA('#ff7aa8', 0.3 + shieldFrac * 0.6);
        ctx.lineWidth = 2;
        poly(ctx, 8, r + 8, -time * 0.5);
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

/* ---------------- fundal pre-randat ---------------- */

interface Light { x: number; y: number; color: string; phase: number; speed: number; size: number }

function buildBackground(game: Game, k: number, lights: Light[]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(W * k);
  c.height = Math.ceil(H * k);
  const g = c.getContext('2d')!;
  g.scale(k, k);
  const r = rng(game.map.seed * 31 + 5);
  const accent = game.map.accent;

  g.fillStyle = '#05060c';
  g.fillRect(0, 0, W, H);

  // ceață colorată de jos
  for (let i = 0; i < 7; i++) {
    const x = r() * W, y = r() * H, rad = 150 + r() * 250;
    const col = ['#2a0f4a', '#06283a', '#3a0a2a'][i % 3];
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, hexA(col, 0.55));
    gr.addColorStop(1, hexA(col, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }

  // dale
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const v = game.grid[ty * COLS + tx];
    const x = tx * TILE, y = ty * TILE;
    if (v !== 0) continue;
    const l = 7 + r() * 3;
    g.fillStyle = `hsla(228, 32%, ${l}%, 0.92)`;
    g.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
    g.strokeStyle = 'rgba(110,150,255,0.07)';
    g.lineWidth = 1;
    g.strokeRect(x + 3.5, y + 3.5, TILE - 7, TILE - 7);
    const d = r();
    if (d < 0.12) {
      // grilaj de ventilație
      g.fillStyle = '#05070d';
      g.fillRect(x + 12, y + 12, TILE - 24, TILE - 24);
      g.strokeStyle = 'rgba(120,160,255,0.12)';
      for (let i = 14; i < TILE - 12; i += 4) {
        g.beginPath(); g.moveTo(x + 12, y + i); g.lineTo(x + TILE - 12, y + i); g.stroke();
      }
    } else if (d < 0.24) {
      g.fillStyle = 'rgba(150,180,255,0.15)';
      for (const [ox, oy] of [[7, 7], [TILE - 9, 7], [7, TILE - 9], [TILE - 9, TILE - 9]]) g.fillRect(x + ox, y + oy, 2, 2);
    } else if (d < 0.3) {
      g.save();
      g.beginPath();
      g.rect(x + 4, y + 4, TILE - 8, 8);
      g.clip();
      for (let i = -10; i < TILE; i += 8) {
        g.fillStyle = 'rgba(255,190,40,0.18)';
        g.beginPath();
        g.moveTo(x + i, y + 12); g.lineTo(x + i + 4, y + 4); g.lineTo(x + i + 8, y + 4); g.lineTo(x + i + 4, y + 12);
        g.fill();
      }
      g.restore();
    } else if (d < 0.36) {
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      g.lineWidth = 1;
      g.beginPath();
      let cx = x + r() * TILE, cy = y + r() * TILE;
      g.moveTo(cx, cy);
      for (let i = 0; i < 4; i++) { cx += (r() - 0.5) * 18; cy += (r() - 0.5) * 18; g.lineTo(cx, cy); }
      g.stroke();
    } else if (d < 0.41) {
      g.strokeStyle = 'rgba(120,160,255,0.1)';
      g.beginPath();
      g.arc(x + TILE / 2, y + TILE / 2, 12, 0, Math.PI * 2);
      g.stroke();
    }
  }

  // bălți cu reflexii neon
  for (let i = 0; i < 12; i++) {
    const tx = Math.floor(r() * COLS), ty = Math.floor(r() * ROWS);
    if (game.grid[ty * COLS + tx] !== 0) continue;
    const x = (tx + r()) * TILE, y = (ty + r()) * TILE;
    const col = [accent, '#ff3df0', '#29e7ff'][i % 3];
    const gr = g.createRadialGradient(x, y, 0, x, y, 22);
    gr.addColorStop(0, hexA(col, 0.16));
    gr.addColorStop(1, hexA(col, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(x, y, 24, 12, r() * 3, 0, Math.PI * 2);
    g.fill();
  }

  // canale (traseele)
  for (const p of game.paths) {
    const trace = () => {
      g.beginPath();
      p.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    };
    g.lineJoin = 'miter';
    g.lineCap = 'square';
    g.save();
    g.shadowColor = accent;
    g.shadowBlur = 22;
    g.strokeStyle = hexA(accent, 0.55);
    g.lineWidth = TILE * 0.94;
    trace();
    g.stroke();
    g.restore();
  }
  for (const p of game.paths) {
    const trace = () => {
      g.beginPath();
      p.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    };
    g.strokeStyle = '#04050a';
    g.lineWidth = TILE * 0.84;
    trace();
    g.stroke();
    g.strokeStyle = '#0a0c17';
    g.lineWidth = TILE * 0.62;
    trace();
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.035)';
    g.lineWidth = 1;
    g.setLineDash([2, 10]);
    for (const off of [-TILE * 0.2, TILE * 0.2]) {
      g.save();
      g.beginPath();
      p.pts.forEach((q, i) => {
        const nx = q.x + off, ny = q.y + off;
        if (i) g.lineTo(nx, ny);
        else g.moveTo(nx, ny);
      });
      g.stroke();
      g.restore();
    }
    g.setLineDash([]);
  }

  // clădiri (acoperișuri văzute de sus)
  const isB = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS && game.grid[y * COLS + x] === 2;
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    if (!isB(tx, ty)) continue;
    const x = tx * TILE, y = ty * TILE;
    const ex = isB(tx + 1, ty) ? 0 : 3, ey = isB(tx, ty + 1) ? 0 : 3;
    const sx = isB(tx - 1, ty) ? 0 : 3, sy = isB(tx, ty - 1) ? 0 : 3;
    // umbra clădirii
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(x + sx + 6, y + sy + 8, TILE - sx - ex, TILE - sy - ey);
    const gr = g.createLinearGradient(x, y, x + TILE, y + TILE);
    gr.addColorStop(0, '#1a1f35');
    gr.addColorStop(1, '#0c0f1c');
    g.fillStyle = gr;
    g.fillRect(x + sx, y + sy, TILE - sx - ex, TILE - sy - ey);
    g.strokeStyle = 'rgba(160,180,255,0.12)';
    g.lineWidth = 1;
    if (sy) { g.beginPath(); g.moveTo(x + sx, y + sy + 0.5); g.lineTo(x + TILE - ex, y + sy + 0.5); g.stroke(); }
    if (sx) { g.beginPath(); g.moveTo(x + sx + 0.5, y + sy); g.lineTo(x + sx + 0.5, y + TILE - ey); g.stroke(); }
    // echipamente pe acoperiș
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const w = 6 + r() * 12, h = 6 + r() * 10;
      const ux = x + 6 + r() * (TILE - 12 - w), uy = y + 6 + r() * (TILE - 12 - h);
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(ux + 2, uy + 2, w, h);
      g.fillStyle = '#252b45';
      g.fillRect(ux, uy, w, h);
      g.strokeStyle = 'rgba(180,200,255,0.1)';
      g.strokeRect(ux + 0.5, uy + 0.5, w - 1, h - 1);
    }
    if (r() < 0.45) {
      // reclamă neon
      const col = ['#ff3df0', '#29e7ff', '#ffe34d', '#ff4d6d', accent][Math.floor(r() * 5)];
      const vertical = r() < 0.5;
      const lx = x + 8 + r() * 20, ly = y + 8 + r() * 20;
      const w = vertical ? 3 : 14 + r() * 10, h = vertical ? 14 + r() * 10 : 3;
      g.save();
      g.shadowColor = col;
      g.shadowBlur = 14;
      g.fillStyle = col;
      g.fillRect(lx, ly, Math.min(w, x + TILE - 4 - lx), Math.min(h, y + TILE - 4 - ly));
      g.restore();
      lights.push({ x: lx + w / 2, y: ly + h / 2, color: col, phase: r() * 10, speed: 0.5 + r() * 3, size: 26 });
    }
    if (r() < 0.35) {
      const ax = x + 10 + r() * 28, ay = y + 10 + r() * 28;
      g.strokeStyle = '#3a4266';
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + 8, ay - 8); g.stroke();
      lights.push({ x: ax + 8, y: ay - 8, color: '#ff2a3a', phase: r() * 10, speed: 1.2, size: 10 });
    }
  }

  // linii de grilă discrete
  g.strokeStyle = 'rgba(80,200,255,0.035)';
  g.lineWidth = 1;
  for (let x = 0; x <= W; x += TILE) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); }
  for (let y = 0; y <= H; y += TILE) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke(); }
  return c;
}

function buildOverlay(k: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(W * k);
  c.height = Math.ceil(H * k);
  const g = c.getContext('2d')!;
  g.scale(k, k);
  const gr = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, 'rgba(0,0,5,0.7)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,0.13)';
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  return c;
}

/* ---------------- previzualizare hartă (meniu) ---------------- */

export function drawMapPreview(canvas: HTMLCanvasElement, map: MapDef) {
  const g = canvas.getContext('2d')!;
  const s = canvas.width / W;
  g.setTransform(s, 0, 0, s, 0, 0);
  g.fillStyle = '#070912';
  g.fillRect(0, 0, W, H);
  const grid = buildGrid(map);
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const v = grid[ty * COLS + tx];
    g.fillStyle = v === 2 ? '#1c2240' : v === 1 ? '#05060b' : '#0e1222';
    g.fillRect(tx * TILE + 2, ty * TILE + 2, TILE - 4, TILE - 4);
  }
  for (const wp of map.paths) {
    const p = new Path(wp);
    g.save();
    g.shadowColor = map.accent;
    g.shadowBlur = 30;
    g.strokeStyle = map.accent;
    g.lineWidth = 10;
    g.lineJoin = 'miter';
    g.beginPath();
    p.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    g.stroke();
    g.restore();
    const end = p.pts[p.pts.length - 1];
    g.fillStyle = '#e8fbff';
    g.beginPath();
    g.arc(end.x, end.y, 22, 0, Math.PI * 2);
    g.fill();
    const st = p.posAt(TILE);
    g.fillStyle = '#ff2a3a';
    g.beginPath();
    g.arc(st.x, st.y, 18, 0, Math.PI * 2);
    g.fill();
  }
}

/* ---------------- randare principală ---------------- */

interface Drop { x: number; y: number; s: number; l: number }

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  k = 1;
  game: Game | null = null;
  fx = new FX();
  time = 0;
  shake = 0;
  flash = { color: '#ff0000', a: 0 };
  coreHit = 0;
  bg: HTMLCanvasElement | null = null;
  overlay: HTMLCanvasElement | null = null;
  lights: Light[] = [];
  rain: Drop[] = [];
  rainOn = true;
  hoverTile: { tx: number; ty: number } | null = null;
  mouse: { x: number; y: number } | null = null;
  placing: TowerId | null = null;
  selected: Tower | null = null;
  orbitalMode = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 160; i++) {
      this.rain.push({ x: Math.random() * W, y: Math.random() * H, s: 500 + Math.random() * 300, l: 8 + Math.random() * 10 });
    }
  }

  resize(cssW: number, cssH: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.k = this.canvas.width / W;
    this.rebuild();
  }

  setGame(g: Game | null) {
    this.game = g;
    this.fx.clear();
    this.selected = null;
    this.placing = null;
    this.orbitalMode = false;
    this.coreHit = 0;
    this.rebuild();
  }

  private rebuild() {
    if (!this.game) return;
    this.lights = [];
    this.bg = buildBackground(this.game, this.k, this.lights);
    this.overlay = buildOverlay(this.k);
  }

  /* ---- evenimente => efecte ---- */

  onEvent(ev: GEvent) {
    const fx = this.fx;
    switch (ev.type) {
      case 'pulse':
        fx.beam('pulse', [{ x: ev.x1, y: ev.y1 }, { x: ev.x2, y: ev.y2 }], '#29e7ff', 0.07, 2);
        fx.add({ kind: 'glow', x: ev.x1, y: ev.y1, size: 10, life: 0.06, color: '#29e7ff' });
        fx.burst(ev.x2, ev.y2, '#9ff6ff', 2, 120, 0.2, 1.5);
        break;
      case 'rail': {
        fx.beam('rail', [{ x: ev.x1, y: ev.y1 }, { x: ev.x2, y: ev.y2 }], '#b48cff', 0.35, 7);
        fx.add({ kind: 'glow', x: ev.x1, y: ev.y1, size: 30, life: 0.15, color: '#d8c4ff' });
        const n = 8;
        for (let i = 0; i < n; i++) {
          const t = Math.random();
          fx.add({
            kind: 'glow', x: ev.x1 + (ev.x2 - ev.x1) * t, y: ev.y1 + (ev.y2 - ev.y1) * t,
            vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, size: 6, grow: -6, life: 0.5, color: '#b48cff',
          });
        }
        this.shake = Math.max(this.shake, 2);
        break;
      }
      case 'chain':
        fx.beam('chain', ev.pts, '#ffe34d', 0.14, 2);
        fx.add({ kind: 'glow', x: ev.x, y: ev.y - 14, size: 26, life: 0.15, color: '#fff3a0' });
        for (const p of ev.pts.slice(1)) fx.burst(p.x, p.y, '#ffe34d', 3, 140, 0.25, 1.5);
        break;
      case 'cryo':
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2, d = Math.random() * ev.r;
          fx.add({ kind: 'glow', x: ev.x + Math.cos(a) * d, y: ev.y + Math.sin(a) * d, vy: 10, size: 4, life: 0.8, color: '#bff4ff' });
        }
        break;
      case 'launch':
        if (ev.kind === 'mortar') {
          fx.add({ kind: 'glow', x: ev.x, y: ev.y, size: 26, life: 0.15, color: '#ff8a2a' });
          fx.burst(ev.x, ev.y, '#555a70', 4, 50, 0.7, 5, 'smoke');
        } else {
          fx.add({ kind: 'glow', x: ev.x, y: ev.y, size: 18, life: 0.1, color: '#b6ff3d' });
        }
        break;
      case 'explode': {
        const big = ev.r > 70 || ev.big;
        fx.add({ kind: 'glow', x: ev.x, y: ev.y, size: ev.r * 1.6, life: 0.25, color: ev.color });
        fx.add({ kind: 'glow', x: ev.x, y: ev.y, size: ev.r * 0.7, life: 0.15, color: '#fff2d0' });
        fx.ring(ev.x, ev.y, ev.color, 6, ev.r * 1.1, 0.35, 3);
        fx.burst(ev.x, ev.y, ev.color, big ? 18 : 10, 260, 0.45, 2);
        fx.burst(ev.x, ev.y, '#3a3d4d', big ? 6 : 3, 40, 1, 8, 'smoke');
        this.shake = Math.max(this.shake, big ? 5 : 2.5);
        break;
      }
      case 'hit':
        fx.burst(ev.x, ev.y, ev.color, 5, 180, 0.3, 1.5);
        break;
      case 'kill': {
        const c = ev.enemy.color;
        const big = !!ev.enemy.boss;
        fx.add({ kind: 'glow', x: ev.x, y: ev.y, size: ev.enemy.radius * (big ? 6 : 3), life: big ? 0.8 : 0.3, color: c });
        fx.burst(ev.x, ev.y, c, big ? 60 : 12, big ? 380 : 220, big ? 1 : 0.5, 2);
        for (let i = 0; i < (big ? 14 : 4); i++) {
          const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 140;
          fx.add({ kind: 'shard', x: ev.x, y: ev.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, drag: 3, size: 3 + Math.random() * 3, life: 0.8, color: c, rot: a, vr: (Math.random() - 0.5) * 20 });
        }
        if (big) {
          fx.ring(ev.x, ev.y, c, 10, 220, 0.8, 5);
          this.shake = Math.max(this.shake, 14);
          this.flash = { color: c, a: 0.35 };
        }
        fx.add({ kind: 'text', x: ev.x, y: ev.y - 10, vy: -40, drag: 2, life: 0.9, color: '#ffd84d', text: `+${ev.reward}`, size: big ? 22 : 13 });
        break;
      }
      case 'leak':
        this.shake = Math.max(this.shake, 6 + ev.dmg);
        this.flash = { color: '#ff1030', a: 0.28 };
        this.coreHit = 1;
        fx.burst(ev.x, ev.y, '#ff3a50', 20, 260, 0.6, 2);
        break;
      case 'shieldbreak':
        fx.ring(ev.x, ev.y, '#9d92ff', 10, 40, 0.3, 2);
        fx.burst(ev.x, ev.y, '#b4abff', 8, 200, 0.4, 2, 'shard');
        break;
      case 'blink':
        fx.beam('blink', [{ x: ev.x1, y: ev.y1 }, { x: ev.x2, y: ev.y2 }], '#e8f0ff', 0.3, 3);
        fx.add({ kind: 'glow', x: ev.x1, y: ev.y1, size: 30, life: 0.3, color: '#8fe9ff' });
        fx.add({ kind: 'glow', x: ev.x2, y: ev.y2, size: 30, life: 0.3, color: '#ffffff' });
        break;
      case 'heal':
        fx.ring(ev.x, ev.y, '#3dffa0', 6, 90, 0.5, 1.5);
        break;
      case 'build':
      case 'upgrade':
        fx.ring(ev.x, ev.y, ev.color, 4, ev.type === 'upgrade' ? 50 : 34, 0.4, 2);
        for (let i = 0; i < 14; i++) {
          fx.add({ kind: 'glow', x: ev.x + (Math.random() - 0.5) * 34, y: ev.y + 14, vy: -60 - Math.random() * 60, size: 4, life: 0.6, color: ev.color });
        }
        break;
      case 'sell':
        fx.burst(ev.x, ev.y, ev.color, 16, 160, 0.5, 2);
        fx.burst(ev.x, ev.y, '#40445a', 5, 40, 0.9, 8, 'smoke');
        break;
      case 'orbital':
        fx.beam('orbital', [{ x: ev.x, y: ev.y }], '#ffffff', 0.7, ev.r);
        fx.add({ kind: 'glow', x: ev.x, y: ev.y, size: ev.r * 2.4, life: 0.6, color: '#7fd8ff' });
        fx.ring(ev.x, ev.y, '#bdf0ff', 10, ev.r * 1.5, 0.6, 6);
        fx.ring(ev.x, ev.y, '#29e7ff', 10, ev.r * 2.2, 0.9, 2);
        fx.burst(ev.x, ev.y, '#d6f6ff', 50, 420, 0.8, 2.5);
        fx.burst(ev.x, ev.y, '#30364a', 12, 70, 1.6, 12, 'smoke');
        this.shake = 16;
        this.flash = { color: '#bfefff', a: 0.5 };
        break;
      case 'emp': {
        const g = this.game;
        if (g) {
          const end = g.paths[0].pts[g.paths[0].pts.length - 1];
          fx.ring(end.x, end.y, '#29e7ff', 10, W * 1.2, 1.2, 8);
          fx.ring(end.x, end.y, '#ffffff', 10, W, 0.9, 2);
          for (const e of g.enemies) fx.burst(e.x, e.y, '#7fdcff', 6, 160, 0.5, 1.5);
        }
        this.flash = { color: '#29e7ff', a: 0.35 };
        this.shake = 8;
        break;
      }
      default:
        break;
    }
  }

  /* ---- desen ---- */

  frame(dt: number) {
    const ctx = this.ctx;
    const g = this.game;
    this.time += dt;
    this.fx.update(dt);
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash.a = Math.max(0, this.flash.a - dt * 1.2);
    this.coreHit = Math.max(0, this.coreHit - dt * 1.5);
    const k = this.k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05060c';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!g || !this.bg) return;
    const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
    ctx.setTransform(k, 0, 0, k, sx * k, sy * k);
    ctx.drawImage(this.bg, 0, 0, W, H);
    const t = this.time;

    this.drawFlow(ctx, g, t);
    this.drawLights(ctx, t);
    this.drawPortals(ctx, g, t);
    this.drawCore(ctx, g, t);
    this.drawHazards(ctx, g, t);
    this.drawRanges(ctx, g, t);

    // inamici de la sol
    for (const e of g.enemies) if (!e.def.air) this.drawEnemy(ctx, e, t);
    // turele
    for (const tw of g.towers) {
      ctx.save();
      ctx.translate(tw.x, tw.y);
      drawTowerShape(ctx, tw.def.id, tw.level, tw.angle, t, tw.recoil, tw.hasTarget);
      ctx.restore();
    }
    // inamici aerieni
    for (const e of g.enemies) if (e.def.air) this.drawEnemy(ctx, e, t);
    this.drawProjectiles(ctx, g, t);

    // strat aditiv
    ctx.globalCompositeOperation = 'lighter';
    this.drawTowerGlows(ctx, g, t);
    for (const e of g.enemies) {
      glow(ctx, e.x, e.y, e.def.radius * 2.2, e.def.color, e.def.boss ? 0.5 : 0.28);
      if (e.hitFlash > 0) glow(ctx, e.x, e.y, e.def.radius * 1.6, '#ffffff', e.hitFlash * 6);
      if (e.slow > 0) glow(ctx, e.x, e.y, e.def.radius * 1.8, '#8fe9ff', 0.35);
      if (e.stun > 0) {
        ctx.strokeStyle = 'rgba(140,230,255,0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2, rr = e.def.radius + 2;
          ctx.moveTo(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr);
          ctx.lineTo(e.x + Math.cos(a + 0.4) * (rr + 5), e.y + Math.sin(a + 0.4) * (rr + 5));
        }
        ctx.stroke();
      }
    }
    this.drawBeams(ctx);
    this.drawParticles(ctx);
    ctx.globalCompositeOperation = 'source-over';

    this.drawSmoke(ctx);
    for (const e of g.enemies) this.drawBars(ctx, e);
    this.drawTexts(ctx);
    this.drawPlacement(ctx, g, t);
    if (this.rainOn) this.drawRain(ctx, dt);

    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (this.overlay) ctx.drawImage(this.overlay, 0, 0, W, H);
    if (this.flash.a > 0) {
      ctx.fillStyle = hexA(this.flash.color, this.flash.a * 0.5);
      ctx.fillRect(0, 0, W, H);
    }
    const lowLives = g.lives / g.maxLives;
    if (lowLives <= 0.3 && g.state === 'playing') {
      const a = (0.5 + 0.5 * Math.sin(t * 5)) * 0.25;
      const gr = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.7);
      gr.addColorStop(0, 'rgba(255,0,40,0)');
      gr.addColorStop(1, `rgba(255,0,40,${a})`);
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, W, H);
    }
  }

  private drawFlow(ctx: CanvasRenderingContext2D, g: Game, t: number) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'miter';
    for (const p of g.paths) {
      ctx.beginPath();
      p.pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.strokeStyle = hexA(g.map.accent, 0.1);
      ctx.lineWidth = 10;
      ctx.setLineDash([16, 32]);
      ctx.lineDashOffset = -t * 70;
      ctx.stroke();
      ctx.strokeStyle = hexA(g.map.accent, 0.35);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawLights(ctx: CanvasRenderingContext2D, t: number) {
    ctx.globalCompositeOperation = 'lighter';
    for (const l of this.lights) {
      let a: number;
      if (l.color === '#ff2a3a') a = Math.sin(t * l.speed * 3 + l.phase) > 0.6 ? 0.9 : 0.1;
      else a = 0.35 + 0.25 * Math.sin(t * l.speed + l.phase) * (Math.random() < 0.02 ? 0 : 1);
      glow(ctx, l.x, l.y, l.size, l.color, a);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawPortals(ctx: CanvasRenderingContext2D, g: Game, t: number) {
    const seen = new Set<string>();
    for (const p of g.paths) {
      const a = p.posAt(TILE * 0.5);
      const key = `${Math.round(a.x)},${Math.round(a.y)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.a);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, 0, 0, 60, '#ff1f3a', 0.55 + 0.2 * Math.sin(t * 3));
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = hexA('#ff3a50', 0.6 - i * 0.15);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6 + i * 3, 20 + i * 4 + Math.sin(t * 4 + i) * 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,220,220,0.8)';
      ctx.fillRect(-1, -16, 2, 32);
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
    }
  }

  private drawCore(ctx: CanvasRenderingContext2D, g: Game, t: number) {
    const p = g.paths[0].pts[g.paths[0].pts.length - 1];
    const health = g.lives / g.maxLives;
    const col = health > 0.6 ? '#29e7ff' : health > 0.3 ? '#ffe34d' : '#ff3a50';
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    poly(ctx, 6, 30, 0, 3, 5);
    ctx.fill();
    ctx.fillStyle = '#121830';
    poly(ctx, 6, 28);
    ctx.fill();
    ctx.strokeStyle = hexA(col, 0.9);
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.rotate(t * (i ? -1.2 : 0.7));
      ctx.strokeStyle = hexA(col, 0.7);
      ctx.lineWidth = 2.5;
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.arc(0, 0, 18 - i * 6, (s / 3) * Math.PI * 2, (s / 3) * Math.PI * 2 + 1.2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.6 + 0.2 * Math.sin(t * 2.5) + this.coreHit * 0.8;
    glow(ctx, 0, 0, 70 + this.coreHit * 40, this.coreHit > 0.3 ? '#ff3a50' : col, pulse * 0.7);
    glow(ctx, 0, 0, 16, '#ffffff', 0.9);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }

  private drawHazards(ctx: CanvasRenderingContext2D, g: Game, t: number) {
    ctx.globalCompositeOperation = 'lighter';
    for (const h of g.hazards) {
      const a = Math.min(1, (h.max - h.t) / 0.6);
      glow(ctx, h.x, h.y, h.r * 1.4, '#ff6a1a', a * (0.5 + 0.15 * Math.sin(t * 12 + h.x)));
      if (Math.random() < 0.3) {
        this.fx.add({ kind: 'glow', x: h.x + (Math.random() - 0.5) * h.r, y: h.y + (Math.random() - 0.5) * h.r, vy: -40, size: 4, life: 0.5, color: '#ffb04d' });
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawRanges(ctx: CanvasRenderingContext2D, g: Game, t: number) {
    // aura criogenică permanentă
    for (const tw of g.towers) {
      if (tw.def.id !== 'cryo') continue;
      const r = g.stat(tw).range;
      ctx.fillStyle = hexA('#8fe9ff', tw.hasTarget ? 0.07 : 0.03);
      ctx.beginPath();
      ctx.arc(tw.x, tw.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const s = this.selected;
    if (s && g.towers.includes(s)) {
      const r = g.stat(s).range;
      ctx.fillStyle = hexA(s.def.color, 0.07);
      ctx.strokeStyle = hexA(s.def.color, 0.6);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -t * 20;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = hexA(s.def.color, 0.9);
      ctx.lineWidth = 2;
      ctx.strokeRect(s.tx * TILE + 2, s.ty * TILE + 2, TILE - 4, TILE - 4);
      if (s.def.id === 'amp') {
        ctx.strokeStyle = hexA('#ff3df0', 0.5);
        ctx.setLineDash([3, 5]);
        for (const o of g.towers) {
          if (o === s || o.def.id === 'amp') continue;
          if (Math.hypot(o.x - s.x, o.y - s.y) <= r) {
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(o.x, o.y);
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
      }
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, t: number) {
    ctx.save();
    ctx.translate(e.x, e.y);
    const bob = e.def.air ? Math.sin(t * 3 + e.id) * 2 - 6 : 0;
    ctx.translate(0, bob);
    drawEnemyShape(ctx, e.def, e.angle, t + e.id * 0.37, e.maxShield > 0 ? e.shield / e.maxShield : 0);
    ctx.restore();
  }

  private drawTowerGlows(ctx: CanvasRenderingContext2D, g: Game, t: number) {
    for (const tw of g.towers) {
      const c = tw.def.color;
      const base = 0.18 + tw.level * 0.05;
      glow(ctx, tw.x, tw.y, 30, c, base + tw.recoil * 0.4);
      if (tw.def.id === 'tesla') glow(ctx, tw.x, tw.y, 16, '#fff6b0', 0.4 + 0.3 * Math.sin(t * 10 + tw.id));
      if (tw.def.id === 'amp') glow(ctx, tw.x, tw.y, 40, c, 0.25 + 0.1 * Math.sin(t * 3));
      if (tw.buff > 0) glow(ctx, tw.x, tw.y + 15, 10, '#ff3df0', 0.6);
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, g: Game, t: number) {
    for (const p of g.projectiles) {
      if (p.t < 0) continue;
      if (p.kind === 'mortar') {
        const k = Math.min(1, p.t / p.dur);
        const h = Math.sin(k * Math.PI) * 70;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, p.x, p.y - h, 22, '#ff8a2a', 0.9);
        glow(ctx, p.x, p.y - h, 8, '#fff0c0', 1);
        ctx.globalCompositeOperation = 'source-over';
        if (Math.random() < 0.6) this.fx.add({ kind: 'glow', x: p.x, y: p.y - h, size: 6, grow: -8, life: 0.35, color: '#ff8a2a' });
      } else {
        const a = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(a);
        ctx.fillStyle = '#dfe8d0';
        ctx.fillRect(-5, -1.5, 9, 3);
        ctx.restore();
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, p.x - Math.cos(a) * 6, p.y - Math.sin(a) * 6, 10, '#b6ff3d', 0.9);
        ctx.globalCompositeOperation = 'source-over';
        this.fx.add({ kind: 'smoke', x: p.x - Math.cos(a) * 6, y: p.y - Math.sin(a) * 6, size: 3, grow: 10, life: 0.5, color: '#5a6070' });
      }
    }
    void t;
  }

  private drawBeams(ctx: CanvasRenderingContext2D) {
    for (const b of this.fx.beams) {
      const a = b.life / b.max;
      if (b.kind === 'orbital') {
        const p = b.pts[0];
        const w = b.width * (0.3 + a * 0.5);
        const gr = ctx.createLinearGradient(p.x - w, 0, p.x + w, 0);
        gr.addColorStop(0, 'rgba(120,220,255,0)');
        gr.addColorStop(0.5, `rgba(220,250,255,${a})`);
        gr.addColorStop(1, 'rgba(120,220,255,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(p.x - w, -20, w * 2, p.y + 20);
        continue;
      }
      let pts = b.pts;
      if (b.kind === 'chain') {
        pts = [];
        for (let i = 0; i < b.pts.length - 1; i++) {
          const p0 = b.pts[i], p1 = b.pts[i + 1];
          const segs = 6;
          for (let s = 0; s < segs; s++) {
            const k = s / segs;
            const j = s === 0 ? 0 : 9;
            pts.push({ x: p0.x + (p1.x - p0.x) * k + (Math.random() - 0.5) * j, y: p0.y + (p1.y - p0.y) * k + (Math.random() - 0.5) * j });
          }
        }
        pts.push(b.pts[b.pts.length - 1]);
      }
      const trace = () => {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      };
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (b.kind === 'blink') ctx.setLineDash([4, 6]);
      ctx.strokeStyle = hexA(b.color, 0.25 * a);
      ctx.lineWidth = b.width * 4;
      trace();
      ctx.stroke();
      ctx.strokeStyle = hexA(b.color, 0.8 * a);
      ctx.lineWidth = b.width * 1.5;
      trace();
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = Math.max(1, b.width * 0.5);
      trace();
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D) {
    for (const p of this.fx.parts) {
      const a = Math.max(0, p.life / p.max);
      switch (p.kind) {
        case 'glow':
          glow(ctx, p.x, p.y, Math.max(0.5, p.size) * 2, p.color, a);
          break;
        case 'spark':
          ctx.strokeStyle = hexA(p.color, a);
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
          break;
        case 'ring':
          ctx.strokeStyle = hexA(p.color, a * 0.9);
          ctx.lineWidth = (p.rot ?? 2) * a + 0.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0, p.size), 0, Math.PI * 2);
          ctx.stroke();
          break;
        case 'shard':
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot ?? 0);
          ctx.fillStyle = hexA(p.color, a);
          ctx.fillRect(-p.size / 2, -1, p.size, 2);
          ctx.restore();
          break;
        default:
          break;
      }
    }
  }

  private drawSmoke(ctx: CanvasRenderingContext2D) {
    for (const p of this.fx.parts) {
      if (p.kind !== 'smoke') continue;
      const a = Math.max(0, p.life / p.max);
      ctx.fillStyle = hexA(p.color, a * 0.35);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, p.size), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawTexts(ctx: CanvasRenderingContext2D) {
    ctx.textAlign = 'center';
    for (const p of this.fx.parts) {
      if (p.kind !== 'text' || !p.text) continue;
      const a = Math.min(1, (p.life / p.max) * 2);
      ctx.font = `700 ${p.size}px Rajdhani, sans-serif`;
      ctx.fillStyle = `rgba(0,0,0,${a * 0.7})`;
      ctx.fillText(p.text, p.x + 1, p.y + 1);
      ctx.fillStyle = hexA(p.color, a);
      ctx.fillText(p.text, p.x, p.y);
    }
  }

  private drawBars(ctx: CanvasRenderingContext2D, e: Enemy) {
    const showHp = e.hp < e.maxHp - 0.01;
    const showSh = e.maxShield > 0;
    if (!showHp && !showSh && !e.def.boss) return;
    const w = e.def.boss ? 60 : e.def.radius * 2 + 6;
    const x = e.x - w / 2, y = e.y - e.def.radius - (e.def.air ? 18 : 10);
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(x - 1, y - 1, w + 2, showSh ? 7 : 4);
    const f = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = f > 0.5 ? '#3dff8a' : f > 0.25 ? '#ffd84d' : '#ff3a50';
    ctx.fillRect(x, y, w * f, 2.5);
    if (showSh) {
      ctx.fillStyle = '#9d92ff';
      ctx.fillRect(x, y + 3.5, w * (e.shield / e.maxShield), 2);
    }
  }

  private drawPlacement(ctx: CanvasRenderingContext2D, g: Game, t: number) {
    if (this.orbitalMode && this.mouse) {
      const { x, y } = this.mouse;
      const R = ABILITIES.orbital.radius;
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = 'rgba(140,230,255,0.9)';
      ctx.fillStyle = 'rgba(80,200,255,0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.rotate(t * 1.5);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(R - 14, 0);
        ctx.lineTo(R + 8, 0);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    if (!this.placing || !this.hoverTile) return;
    const { tx, ty } = this.hoverTile;
    const def = TOWERS[this.placing];
    const ok = g.canBuild(tx, ty) && g.credits >= def.levels[0].cost;
    const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
    ctx.fillStyle = ok ? 'rgba(60,255,160,0.12)' : 'rgba(255,40,70,0.2)';
    ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
    ctx.strokeStyle = ok ? 'rgba(60,255,160,0.7)' : 'rgba(255,60,80,0.8)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tx * TILE + 1, ty * TILE + 1, TILE - 2, TILE - 2);
    const r = def.levels[0].range;
    ctx.fillStyle = hexA(def.color, 0.06);
    ctx.strokeStyle = hexA(def.color, 0.5);
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.65;
    ctx.save();
    ctx.translate(cx, cy);
    drawTowerShape(ctx, def.id, 0, -Math.PI / 2, t, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  private drawRain(ctx: CanvasRenderingContext2D, dt: number) {
    ctx.strokeStyle = 'rgba(160,200,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of this.rain) {
      d.y += d.s * dt;
      d.x -= d.s * 0.18 * dt;
      if (d.y > H) {
        if (Math.random() < 0.15) this.fx.add({ kind: 'ring', x: d.x, y: H * Math.random(), size: 1, grow: 14, life: 0.25, color: '#a8c8ff', rot: 0.6 });
        d.y = -20;
        d.x = Math.random() * (W + 100);
      }
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + d.l * 0.18, d.y - d.l);
    }
    ctx.stroke();
  }
}

/** Iconiță mică pentru UI (butoane de turele, previzualizarea valului). */
export function iconCanvas(kind: 'tower' | 'enemy', id: TowerId | EnemyId, size = 44): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = c.height = size * dpr;
  c.style.width = c.style.height = size + 'px';
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  g.translate(size / 2, size / 2);
  if (kind === 'tower') {
    g.scale(size / 48, size / 48);
    drawTowerShape(g, id as TowerId, 0, -Math.PI / 2, 0.3, 0);
  } else {
    const def = ENEMIES[id as EnemyId];
    const s = Math.min(1.4, (size * 0.36) / def.radius);
    g.scale(s, s);
    drawEnemyShape(g, def, -Math.PI / 2, 0.3, def.shield ? 1 : 0);
  }
  return c;
}
