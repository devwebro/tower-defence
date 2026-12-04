import {
  ABILITIES, COLS, DIFFICULTY, Difficulty, ENEMIES, EnemyDef, EnemyId, ROWS, SELL_RATIO, TILE,
  TOWERS, TowerDef, TowerId, Targeting,
} from './config';
import { MapDef, Path, buildGrid } from './maps';
import { SpawnSpec, buildWave, hpMult, isBossWave, rewardMult } from './waves';

export interface Tower {
  id: number;
  def: TowerDef;
  tx: number;
  ty: number;
  x: number;
  y: number;
  level: number;
  cd: number;
  angle: number;
  targeting: Targeting;
  buff: number;
  dealt: number;
  kills: number;
  spent: number;
  recoil: number;
  barrel: number;
  hasTarget: boolean;
}

export interface Enemy {
  id: number;
  def: EnemyDef;
  path: number;
  dist: number;
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  armor: number;
  speed: number;
  slow: number;
  slowT: number;
  stun: number;
  reward: number;
  alive: boolean;
  hitFlash: number;
  shieldDelay: number;
  timer: number;
  age: number;
  hpMul: number;
}

export interface Projectile {
  kind: 'mortar' | 'missile';
  x: number;
  y: number;
  vx: number;
  vy: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  targetId: number;
  dmg: number;
  splash: number;
  owner: Tower;
  alive: boolean;
  burn: boolean;
}

export interface Hazard {
  x: number;
  y: number;
  r: number;
  dps: number;
  t: number;
  max: number;
  owner: Tower;
}

export type DmgKind = 'normal' | 'pierce' | 'tesla';

export type GEvent =
  | { type: 'pulse'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'rail'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'chain'; pts: { x: number; y: number }[]; x: number; y: number }
  | { type: 'cryo'; x: number; y: number; r: number }
  | { type: 'launch'; kind: 'mortar' | 'missile'; x: number; y: number }
  | { type: 'explode'; x: number; y: number; r: number; color: string; big?: boolean }
  | { type: 'hit'; x: number; y: number; color: string }
  | { type: 'kill'; x: number; y: number; enemy: EnemyDef; reward: number }
  | { type: 'leak'; x: number; y: number; dmg: number }
  | { type: 'shieldbreak'; x: number; y: number }
  | { type: 'blink'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'heal'; x: number; y: number }
  | { type: 'wave'; n: number; boss: boolean }
  | { type: 'build' | 'upgrade' | 'sell'; x: number; y: number; color: string }
  | { type: 'orbital'; x: number; y: number; r: number }
  | { type: 'emp' }
  | { type: 'bonus'; amount: number; reason: string }
  | { type: 'win' }
  | { type: 'lose' };

export type GameState = 'playing' | 'won' | 'lost';

export class Game {
  map: MapDef;
  mapIndex: number;
  difficulty: Difficulty;
  endless: boolean;
  paths: Path[];
  grid: Uint8Array;
  towerAt: (Tower | null)[];
  towers: Tower[] = [];
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  hazards: Hazard[] = [];
  events: GEvent[] = [];
  pending: (SpawnSpec & { t: number; hpMul: number; rMul: number })[] = [];
  credits: number;
  lives: number;
  maxLives: number;
  wave = 0;
  totalWaves: number;
  time = 0;
  countdown = -1;
  cleared = true;
  state: GameState = 'playing';
  orbitalCd = 0;
  empCd = 0;
  stats = { kills: 0, earned: 0, leaked: 0, built: 0 };
  private nextId = 1;

  constructor(map: MapDef, mapIndex: number, difficulty: Difficulty = 'normal', endless = false) {
    this.map = map;
    this.mapIndex = mapIndex;
    this.difficulty = difficulty;
    this.endless = endless;
    this.paths = map.paths.map((p) => new Path(p));
    this.grid = buildGrid(map);
    this.towerAt = new Array(COLS * ROWS).fill(null);
    const d = DIFFICULTY[difficulty];
    this.credits = Math.round(map.credits * d.credits);
    this.lives = this.maxLives = d.lives;
    this.totalWaves = map.waves;
  }

  /* ---------------- construcție ---------------- */

  canBuild(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return false;
    const i = ty * COLS + tx;
    return this.grid[i] === 0 && !this.towerAt[i];
  }

  build(id: TowerId, tx: number, ty: number): Tower | null {
    const def = TOWERS[id];
    const cost = def.levels[0].cost;
    if (!this.canBuild(tx, ty) || this.credits < cost || this.state !== 'playing') return null;
    this.credits -= cost;
    const t: Tower = {
      id: this.nextId++, def, tx, ty, x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, level: 0, cd: 0.3,
      angle: -Math.PI / 2, targeting: id === 'rail' ? 'strong' : 'first', buff: 0, dealt: 0, kills: 0,
      spent: cost, recoil: 0, barrel: 0, hasTarget: false,
    };
    this.towers.push(t);
    this.towerAt[ty * COLS + tx] = t;
    this.stats.built++;
    this.recomputeBuffs();
    this.events.push({ type: 'build', x: t.x, y: t.y, color: def.color });
    return t;
  }

  upgradeCost(t: Tower): number | null {
    const next = t.def.levels[t.level + 1];
    return next ? next.cost : null;
  }

  upgrade(t: Tower): boolean {
    const c = this.upgradeCost(t);
    if (c === null || this.credits < c || this.state !== 'playing') return false;
    this.credits -= c;
    t.spent += c;
    t.level++;
    this.recomputeBuffs();
    this.events.push({ type: 'upgrade', x: t.x, y: t.y, color: t.def.color });
    return true;
  }

  sellValue(t: Tower): number {
    return Math.floor(t.spent * SELL_RATIO);
  }

  sell(t: Tower) {
    if (this.state !== 'playing') return;
    this.credits += this.sellValue(t);
    this.towers = this.towers.filter((o) => o !== t);
    this.towerAt[t.ty * COLS + t.tx] = null;
    this.recomputeBuffs();
    this.events.push({ type: 'sell', x: t.x, y: t.y, color: t.def.color });
  }

  recomputeBuffs() {
    const amps = this.towers.filter((t) => t.def.id === 'amp');
    for (const t of this.towers) {
      t.buff = 0;
      if (t.def.id === 'amp') continue;
      for (const a of amps) {
        const L = a.def.levels[a.level];
        if (Math.hypot(a.x - t.x, a.y - t.y) <= L.range) t.buff = Math.max(t.buff, L.extra);
      }
    }
  }

  stat(t: Tower) {
    return t.def.levels[t.level];
  }

  /* ---------------- valuri ---------------- */

  get finishedSpawning() {
    return !this.endless && this.wave >= this.totalWaves;
  }

  nextWaveSpecs(): SpawnSpec[] | null {
    if (this.finishedSpawning) return null;
    return buildWave(this.wave + 1, this.map, this.totalWaves, this.endless);
  }

  callWave() {
    if (this.state !== 'playing' || this.finishedSpawning) return;
    // bonus pentru apel anticipat
    if (this.wave > 0) {
      let bonus = 0;
      if (this.countdown > 0) bonus = Math.ceil(this.countdown * 2.5);
      else if (!this.cleared) bonus = 10 + this.wave * 2;
      if (bonus > 0) {
        this.credits += bonus;
        this.stats.earned += bonus;
        this.events.push({ type: 'bonus', amount: bonus, reason: 'Apel anticipat' });
      }
    }
    this.startWave();
  }

  private startWave() {
    this.wave++;
    const n = this.wave;
    const specs = buildWave(n, this.map, this.totalWaves, this.endless);
    const hm = hpMult(n, this.map, DIFFICULTY[this.difficulty].hp);
    const rm = rewardMult(n);
    for (const s of specs) this.pending.push({ ...s, t: this.time + s.delay + 0.5, hpMul: hm, rMul: rm });
    this.pending.sort((a, b) => a.t - b.t);
    this.countdown = -1;
    this.cleared = false;
    this.events.push({ type: 'wave', n, boss: isBossWave(n, this.endless ? 9999 : this.totalWaves) });
  }

  private spawn(type: EnemyId, path: number, dist: number, hpMul: number, rMul: number) {
    const def = ENEMIES[type];
    const p = this.paths[path].posAt(dist);
    // bossii cresc mai încet, altfel devin ziduri de nestrăpuns
    const bm = def.boss ? 1 + (hpMul - 1) * 0.5 : hpMul;
    const e: Enemy = {
      id: this.nextId++, def, path, dist, x: p.x, y: p.y, angle: p.a,
      hp: def.hp * bm, maxHp: def.hp * bm,
      shield: def.shield * bm, maxShield: def.shield * bm,
      armor: def.armor * (1 + (hpMul - 1) * 0.08), speed: def.speed,
      slow: 0, slowT: 0, stun: 0, reward: Math.round(def.reward * rMul), alive: true,
      hitFlash: 0, shieldDelay: 0, timer: 0, age: 0, hpMul,
    };
    this.enemies.push(e);
    return e;
  }

  /* ---------------- abilități ---------------- */

  orbital(x: number, y: number): boolean {
    if (this.orbitalCd > 0 || this.state !== 'playing') return false;
    this.orbitalCd = ABILITIES.orbital.cooldown;
    const R = ABILITIES.orbital.radius;
    const dmg = 220 + 70 * this.wave;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= R + e.def.radius) this.damage(e, dmg * (1 - (d / R) * 0.4), 'pierce', null);
    }
    this.events.push({ type: 'orbital', x, y, r: R });
    return true;
  }

  emp(): boolean {
    if (this.empCd > 0 || this.state !== 'playing') return false;
    this.empCd = ABILITIES.emp.cooldown;
    for (const e of this.enemies) {
      e.stun = Math.max(e.stun, e.def.boss ? 1.2 : ABILITIES.emp.stun);
      if (e.shield > 0) {
        e.shield = 0;
        e.shieldDelay = 4;
        this.events.push({ type: 'shieldbreak', x: e.x, y: e.y });
      }
    }
    this.events.push({ type: 'emp' });
    return true;
  }

  /* ---------------- daune ---------------- */

  damage(e: Enemy, amount: number, kind: DmgKind, src: Tower | null) {
    if (!e.alive) return;
    let d = amount * (src ? 1 + src.buff : 1);
    if (e.shield > 0) {
      const mul = kind === 'tesla' ? 2 : 1;
      const raw = d * mul;
      const absorbed = Math.min(e.shield, raw);
      e.shield -= absorbed;
      d = (raw - absorbed) / mul;
      e.shieldDelay = 2.5;
      if (e.shield <= 0.01) {
        e.shield = 0;
        this.events.push({ type: 'shieldbreak', x: e.x, y: e.y });
      }
      if (src) src.dealt += absorbed / mul;
    }
    if (d <= 0) return;
    if (kind !== 'pierce') d = Math.max(d * 0.2, d - e.armor);
    const dealt = Math.min(d, e.hp);
    e.hp -= d;
    e.hitFlash = 0.08;
    if (src) src.dealt += dealt;
    if (e.hp <= 0) this.kill(e, src);
  }

  private kill(e: Enemy, src: Tower | null) {
    e.alive = false;
    this.credits += e.reward;
    this.stats.earned += e.reward;
    this.stats.kills++;
    if (src) src.kills++;
    this.events.push({ type: 'kill', x: e.x, y: e.y, enemy: e.def, reward: e.reward });
    if (e.def.id === 'splitter') {
      for (let i = 0; i < 4; i++) {
        const m = this.spawn('mini', e.path, Math.max(0, e.dist + (i - 1.5) * 9), e.hpMul, 1);
        m.stun = 0.15;
      }
    }
  }

  /* ---------------- țintire ---------------- */

  private inRange(t: Tower, e: Enemy, range: number) {
    if (!e.alive || e.dist < 4) return false;
    if (e.def.air ? !t.def.air : !t.def.ground) return false;
    const dx = e.x - t.x, dy = e.y - t.y;
    const r = range + e.def.radius * 0.5;
    return dx * dx + dy * dy <= r * r;
  }

  private score(t: Tower, e: Enemy): number {
    switch (t.targeting) {
      case 'first': return -(this.paths[e.path].len - e.dist);
      case 'last': return this.paths[e.path].len - e.dist;
      case 'strong': return e.hp + e.shield;
      case 'close': return -Math.hypot(e.x - t.x, e.y - t.y);
    }
  }

  findTarget(t: Tower, minRange = 0): Enemy | null {
    const range = this.stat(t).range;
    let best: Enemy | null = null, bs = -Infinity;
    for (const e of this.enemies) {
      if (!this.inRange(t, e, range)) continue;
      if (minRange > 0 && Math.hypot(e.x - t.x, e.y - t.y) < minRange) continue;
      const s = this.score(t, e);
      if (s > bs) { bs = s; best = e; }
    }
    return best;
  }

  private targetsSorted(t: Tower): Enemy[] {
    const range = this.stat(t).range;
    return this.enemies.filter((e) => this.inRange(t, e, range)).sort((a, b) => this.score(t, b) - this.score(t, a));
  }

  /* ---------------- bucla principală ---------------- */

  update(dt: number) {
    if (this.state !== 'playing') return;
    this.time += dt;
    this.orbitalCd = Math.max(0, this.orbitalCd - dt);
    this.empCd = Math.max(0, this.empCd - dt);

    // generare
    while (this.pending.length && this.pending[0].t <= this.time) {
      const s = this.pending.shift()!;
      this.spawn(s.type, s.path, 0, s.hpMul, s.rMul);
    }

    this.updateEnemies(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.enemies = this.enemies.filter((e) => e.alive);

    if (this.lives <= 0) {
      this.lives = 0;
      this.state = 'lost';
      this.events.push({ type: 'lose' });
      return;
    }

    // val curățat
    if (!this.cleared && this.pending.length === 0 && this.enemies.length === 0) {
      this.cleared = true;
      if (this.finishedSpawning) {
        this.state = 'won';
        this.events.push({ type: 'win' });
        return;
      }
      const bonus = 20 + this.wave * 4;
      this.credits += bonus;
      this.stats.earned += bonus;
      this.events.push({ type: 'bonus', amount: bonus, reason: `Val ${this.wave} respins` });
      this.countdown = 15;
    }
    if (this.countdown > 0) {
      this.countdown -= dt;
      if (this.countdown <= 0) this.startWave();
    }
  }

  private updateEnemies(dt: number) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.age += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slow = 0; }
      if (e.maxShield > 0 && e.shield < e.maxShield) {
        e.shieldDelay -= dt;
        if (e.shieldDelay <= 0) e.shield = Math.min(e.maxShield, e.shield + e.maxShield * 0.12 * dt);
      }
      const path = this.paths[e.path];
      if (e.stun > 0) {
        e.stun -= dt;
      } else {
        const sp = e.speed * (1 - e.slow);
        e.dist += sp * dt;
        // abilități speciale
        e.timer += dt;
        if (e.def.id === 'blinker' && e.timer >= 3.4) {
          e.timer = 0;
          const nd = Math.min(path.len - TILE * 0.6, e.dist + 85);
          if (nd > e.dist) {
            const p = path.posAt(nd);
            this.events.push({ type: 'blink', x1: e.x, y1: e.y, x2: p.x, y2: p.y });
            e.dist = nd;
          }
        } else if (e.def.id === 'medic' && e.timer >= 0.5) {
          e.timer = 0;
          let healed = false;
          for (const o of this.enemies) {
            if (o === e || !o.alive || o.hp >= o.maxHp) continue;
            if (Math.hypot(o.x - e.x, o.y - e.y) < 90) {
              o.hp = Math.min(o.maxHp, o.hp + o.maxHp * (o.def.boss ? 0.006 : 0.03));
              healed = true;
            }
          }
          if (healed) this.events.push({ type: 'heal', x: e.x, y: e.y });
        } else if ((e.def.id === 'boss' || e.def.id === 'titan') && e.timer >= 6.5) {
          e.timer = 0;
          for (let i = 0; i < (e.def.id === 'titan' ? 3 : 2); i++) {
            this.spawn('drone', e.path, Math.max(0, e.dist - 10 - i * 14), e.hpMul, 0.5);
          }
        }
      }
      const p = path.posAt(e.dist);
      e.x = p.x;
      e.y = p.y;
      let da = p.a - e.angle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      e.angle += da * Math.min(1, dt * 10);
      if (e.dist >= path.len) {
        e.alive = false;
        this.lives -= e.def.core;
        this.stats.leaked += e.def.core;
        this.events.push({ type: 'leak', x: e.x, y: e.y, dmg: e.def.core });
      }
    }
  }

  private updateTowers(dt: number) {
    for (const t of this.towers) {
      t.recoil = Math.max(0, t.recoil - dt * 5);
      const L = this.stat(t);
      if (t.def.id === 'amp') { t.angle += dt * 0.8; continue; }
      t.cd -= dt;
      if (t.def.id === 'cryo') {
        t.angle += dt * 1.5;
        if (t.cd <= 0) {
          t.cd = 1 / L.rate;
          let any = false;
          for (const e of this.enemies) {
            if (!this.inRange(t, e, L.range)) continue;
            any = true;
            const s = e.def.boss ? L.extra * 0.5 : L.extra;
            if (s >= e.slow) { e.slow = s; e.slowT = 0.6; }
            this.damage(e, L.dmg, 'pierce', t);
          }
          t.hasTarget = any;
          if (any) this.events.push({ type: 'cryo', x: t.x, y: t.y, r: L.range });
        }
        continue;
      }
      const minR = t.def.id === 'mortar' ? 55 : 0;
      const target = this.findTarget(t, minR);
      t.hasTarget = !!target;
      if (!target) continue;
      if (t.def.id !== 'tesla') {
        const want = Math.atan2(target.y - t.y, target.x - t.x);
        let da = want - t.angle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        t.angle += Math.sign(da) * Math.min(Math.abs(da), dt * 12);
      }
      if (t.cd > 0) continue;
      t.cd = 1 / L.rate;
      this.fire(t, target);
    }
  }

  private tip(t: Tower, len: number) {
    return { x: t.x + Math.cos(t.angle) * len, y: t.y + Math.sin(t.angle) * len };
  }

  private fire(t: Tower, target: Enemy) {
    const L = this.stat(t);
    t.recoil = 1;
    switch (t.def.id) {
      case 'pulse': {
        t.barrel ^= 1;
        const side = t.barrel ? 4 : -4;
        const tp = this.tip(t, 18);
        const x1 = tp.x + Math.cos(t.angle + Math.PI / 2) * side;
        const y1 = tp.y + Math.sin(t.angle + Math.PI / 2) * side;
        this.damage(target, L.dmg, 'normal', t);
        this.events.push({ type: 'pulse', x1, y1, x2: target.x, y2: target.y });
        break;
      }
      case 'rail': {
        const tp = this.tip(t, 24);
        const ang = Math.atan2(target.y - t.y, target.x - t.x);
        t.angle = ang;
        const len = L.range + 60;
        const ex = t.x + Math.cos(ang) * len, ey = t.y + Math.sin(ang) * len;
        const hits: { e: Enemy; d: number }[] = [];
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const px = e.x - t.x, py = e.y - t.y;
          const along = px * Math.cos(ang) + py * Math.sin(ang);
          if (along < 0 || along > len) continue;
          const perp = Math.abs(-px * Math.sin(ang) + py * Math.cos(ang));
          if (perp <= e.def.radius + 6) hits.push({ e, d: along });
        }
        hits.sort((a, b) => a.d - b.d);
        for (const h of hits.slice(0, L.extra)) {
          this.damage(h.e, L.dmg, 'pierce', t);
          this.events.push({ type: 'hit', x: h.e.x, y: h.e.y, color: t.def.color });
        }
        this.events.push({ type: 'rail', x1: tp.x, y1: tp.y, x2: ex, y2: ey });
        break;
      }
      case 'tesla': {
        const pts = [{ x: t.x, y: t.y - 14 }];
        const hit = new Set<Enemy>();
        let cur: Enemy | null = target;
        let dmg = L.dmg;
        for (let j = 0; j < L.extra && cur; j++) {
          hit.add(cur);
          pts.push({ x: cur.x, y: cur.y });
          this.damage(cur, dmg, 'tesla', t);
          dmg *= 0.85;
          let next: Enemy | null = null, nd = 90;
          for (const e of this.enemies) {
            if (!e.alive || hit.has(e)) continue;
            const d = Math.hypot(e.x - cur.x, e.y - cur.y);
            if (d < nd) { nd = d; next = e; }
          }
          cur = next;
        }
        this.events.push({ type: 'chain', pts, x: t.x, y: t.y });
        break;
      }
      case 'mortar': {
        const flight = 0.95;
        const lead = this.paths[target.path].posAt(target.dist + target.speed * (1 - target.slow) * flight * (target.stun > 0 ? 0 : 1));
        const tp = this.tip(t, 14);
        this.projectiles.push({
          kind: 'mortar', x: tp.x, y: tp.y, vx: 0, vy: 0, sx: tp.x, sy: tp.y, tx: lead.x, ty: lead.y,
          t: 0, dur: flight, targetId: target.id, dmg: L.dmg, splash: L.extra, owner: t, alive: true, burn: t.level >= 2,
        });
        this.events.push({ type: 'launch', kind: 'mortar', x: tp.x, y: tp.y });
        break;
      }
      case 'missile': {
        const list = this.targetsSorted(t);
        for (let i = 0; i < L.extra; i++) {
          const tg = list.length ? list[i % list.length] : target;
          const a = t.angle + (i - (L.extra - 1) / 2) * 0.5;
          this.projectiles.push({
            kind: 'missile', x: t.x, y: t.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, sx: t.x, sy: t.y,
            tx: tg.x, ty: tg.y, t: -i * 0.06, dur: 3, targetId: tg.id, dmg: L.dmg, splash: 38, owner: t, alive: true, burn: false,
          });
        }
        this.events.push({ type: 'launch', kind: 'missile', x: t.x, y: t.y });
        break;
      }
    }
  }

  private explode(x: number, y: number, r: number, dmg: number, owner: Tower, groundOnly: boolean, direct: Enemy | null, color: string) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (groundOnly && e.def.air) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d > r + e.def.radius) continue;
      let k = 1 - Math.min(1, d / (r + e.def.radius)) * 0.5;
      if (e === direct) k = Math.max(k, 1) * (e.def.air ? 2 : 1);
      else if (e.def.air && owner.def.id === 'missile') k *= 2;
      this.damage(e, dmg * k, 'normal', owner);
    }
    this.events.push({ type: 'explode', x, y, r, color });
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      p.t += dt;
      if (p.t < 0) continue;
      if (p.kind === 'mortar') {
        const k = Math.min(1, p.t / p.dur);
        p.x = p.sx + (p.tx - p.sx) * k;
        p.y = p.sy + (p.ty - p.sy) * k;
        if (k >= 1) {
          p.alive = false;
          this.explode(p.tx, p.ty, p.splash, p.dmg, p.owner, true, null, '#ff8a2a');
          if (p.burn) {
            this.hazards.push({ x: p.tx, y: p.ty, r: p.splash * 0.7, dps: p.dmg * 0.35, t: 0, max: 2.6, owner: p.owner });
          }
        }
      } else {
        let tg = this.enemies.find((e) => e.id === p.targetId && e.alive);
        if (!tg) {
          let best: Enemy | null = null, bd = 180;
          for (const e of this.enemies) {
            if (!e.alive) continue;
            const d = Math.hypot(e.x - p.x, e.y - p.y);
            if (d < bd) { bd = d; best = e; }
          }
          if (best) { tg = best; p.targetId = best.id; }
        }
        if (tg) { p.tx = tg.x; p.ty = tg.y; }
        const speed = Math.min(560, 160 + p.t * 900);
        const want = Math.atan2(p.ty - p.y, p.tx - p.x);
        const cur = Math.atan2(p.vy, p.vx);
        let da = want - cur;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const na = cur + Math.sign(da) * Math.min(Math.abs(da), dt * 9);
        p.vx = Math.cos(na) * speed;
        p.vy = Math.sin(na) * speed;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const hitR = tg ? tg.def.radius + 6 : 8;
        if (Math.hypot(p.tx - p.x, p.ty - p.y) < hitR || p.t > p.dur) {
          p.alive = false;
          this.explode(p.x, p.y, p.splash, p.dmg, p.owner, false, tg ?? null, '#b6ff3d');
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  private updateHazards(dt: number) {
    for (const h of this.hazards) {
      h.t += dt;
      for (const e of this.enemies) {
        if (!e.alive || e.def.air) continue;
        if (Math.hypot(e.x - h.x, e.y - h.y) < h.r + e.def.radius * 0.5) this.damage(e, h.dps * dt, 'pierce', h.owner);
      }
    }
    this.hazards = this.hazards.filter((h) => h.t < h.max);
  }

  stars(): number {
    if (this.state !== 'won') return 0;
    if (this.lives >= this.maxLives) return 3;
    if (this.lives >= this.maxLives / 2) return 2;
    return 1;
  }

  drainEvents(): GEvent[] {
    const ev = this.events;
    this.events = [];
    return ev;
  }
}
