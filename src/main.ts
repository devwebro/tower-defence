import './style.css';
import {
  ABILITIES, COLS, Difficulty, ENEMIES, H, ROWS, TARGETING_LABEL, TARGETING_ORDER, TILE, TOWERS, TOWER_ORDER, TowerId, W,
} from './config';
import { Sound } from './audio';
import { GEvent, Game, Tower } from './game';
import { MAPS } from './maps';
import { Renderer, drawMapPreview, iconCanvas } from './render';
import { Progress, loadProgress, saveProgress } from './save';
import { summarize } from './waves';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

class App {
  canvas = $<HTMLCanvasElement>('game');
  stage = $('stage');
  renderer = new Renderer(this.canvas);
  sound = new Sound();
  progress: Progress = loadProgress();
  game: Game | null = null;
  speed = 1;
  paused = false;
  difficulty: Difficulty = 'normal';
  endless = false;
  last = performance.now();
  panelSig = '';
  previewSig = '';
  hintStep = -1;
  hintTimer = 0;
  canvasRect = { x: 0, y: 0, w: 1, h: 1 };
  towerBtns = new Map<TowerId, HTMLButtonElement>();
  abilityBtns: Record<'orbital' | 'emp', HTMLButtonElement> = {} as never;
  uiTimer = 0;

  constructor() {
    this.renderer.rainOn = this.progress.rain;
    this.sound.sfxOn = this.progress.sfx;
    this.sound.musicOn = this.progress.music;
    this.buildDock();
    this.buildMenu();
    this.bindInput();
    window.addEventListener('resize', () => this.layout());
    new ResizeObserver(() => this.layout()).observe(this.stage);
    this.layout();
    requestAnimationFrame((t) => this.loop(t));
  }

  /* ================= meniu ================= */

  buildMenu() {
    const wrap = $('maps');
    wrap.innerHTML = '';
    MAPS.forEach((m, i) => {
      const unlocked = i === 0 || (this.progress.stars[MAPS[i - 1].id] ?? 0) > 0 || (this.progress.nightmare[MAPS[i - 1].id] ?? 0) > 0;
      const stars = this.progress.stars[m.id] ?? 0;
      const nstars = this.progress.nightmare[m.id] ?? 0;
      const best = this.progress.endless[m.id];
      const card = document.createElement('button');
      card.className = 'mcard' + (unlocked ? '' : ' locked');
      card.style.setProperty('--mc', m.accent);
      const cv = document.createElement('canvas');
      cv.width = 416;
      cv.height = 240;
      drawMapPreview(cv, m);
      const starStr = (n: number) => [0, 1, 2].map((k) => `<span class="${k < n ? 'on' : ''}">★</span>`).join('');
      card.innerHTML = `<div class="num">0${i + 1}</div>`;
      card.prepend(cv);
      const info = document.createElement('div');
      info.className = 'mi';
      info.innerHTML = `<h3>${m.name}</h3><div class="sub">${m.subtitle} · ${m.paths.length > 1 ? 'două breșe' : 'o breșă'}</div>
        <p>${m.desc}</p>
        <div class="stars" title="Normal">${starStr(stars)}${nstars ? ` <span style="color:var(--red)" title="Coșmar">☠${nstars}</span>` : ''}
        ${best ? `<span class="best">Infinit: val ${best}</span>` : ''}</div>`;
      card.appendChild(info);
      card.addEventListener('click', () => {
        this.sound.init();
        if (!unlocked) {
          this.sound.play('error');
          return;
        }
        this.sound.play('click');
        this.start(i);
      });
      wrap.appendChild(card);
    });

    const diff = $('diff');
    diff.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === this.difficulty);
      b.onclick = () => {
        this.difficulty = b.dataset.v as Difficulty;
        diff.querySelectorAll('button').forEach((o) => o.classList.toggle('on', o === b));
        this.sound.init();
        this.sound.play('click');
      };
    });
    const endless = $<HTMLInputElement>('endless');
    endless.checked = this.endless;
    endless.onchange = () => (this.endless = endless.checked);
    const opt = (id: string, key: 'music' | 'sfx' | 'rain') => {
      const el = $<HTMLInputElement>(id);
      el.checked = this.progress[key];
      el.onchange = () => {
        this.progress[key] = el.checked;
        saveProgress(this.progress);
        this.applySettings();
      };
    };
    opt('opt-music', 'music');
    opt('opt-sfx', 'sfx');
    opt('opt-rain', 'rain');
  }

  applySettings() {
    this.sound.setMusic(this.progress.music);
    this.sound.setSfx(this.progress.sfx);
    this.renderer.rainOn = this.progress.rain;
    $('b-sound').classList.toggle('on', !this.progress.music && !this.progress.sfx);
    $('b-sound').textContent = this.progress.music || this.progress.sfx ? '♪' : '✕';
  }

  showMenu() {
    this.game = null;
    this.renderer.setGame(null);
    this.hideModal();
    $('panel').classList.add('hidden');
    $('hint').classList.add('hidden');
    this.buildMenu();
    $('menu').classList.remove('hidden');
    this.sound.intensity = 0.2;
  }

  start(mapIndex: number) {
    this.sound.init();
    this.applySettings();
    this.game = new Game(MAPS[mapIndex], mapIndex, this.difficulty, this.endless);
    this.renderer.setGame(this.game);
    this.renderer.resize(this.canvasRect.w, this.canvasRect.h);
    this.speed = 1;
    this.paused = false;
    this.panelSig = '';
    this.previewSig = '';
    $('b-speed').textContent = '1x';
    $('menu').classList.add('hidden');
    this.hideModal();
    this.layout();
    this.hintStep = !this.progress.tutorialDone && mapIndex === 0 ? 0 : -1;
    this.updateHint();
    this.banner(MAPS[mapIndex].name.toUpperCase(), this.endless ? 'MOD INFINIT' : `${MAPS[mapIndex].subtitle.toUpperCase()} · ${this.difficulty === 'nightmare' ? 'COȘMAR' : 'NORMAL'}`);
  }

  /* ================= bara de jos ================= */

  buildDock() {
    const tw = $('towers');
    for (const id of TOWER_ORDER) {
      const d = TOWERS[id];
      const b = document.createElement('button');
      b.className = 'tbtn';
      b.style.setProperty('--tc', d.color);
      b.appendChild(iconCanvas('tower', id, 40));
      b.insertAdjacentHTML('beforeend', `<span class="key">${d.hotkey}</span><span class="nm">${d.name}</span><span class="cost">◈ ${d.levels[0].cost}</span>`);
      b.onclick = () => this.selectBuild(id);
      b.onpointerenter = () => this.showTip(b, id);
      b.onpointerleave = () => this.hideTip();
      tw.appendChild(b);
      this.towerBtns.set(id, b);
    }
    const ab = $('abilities');
    const mk = (key: 'orbital' | 'emp', ico: string, color: string, desc: string) => {
      const a = ABILITIES[key];
      const b = document.createElement('button');
      b.className = 'tbtn abtn';
      b.style.setProperty('--tc', color);
      b.innerHTML = `<span class="key">${a.key}</span><div class="ico" style="color:${color};text-shadow:0 0 12px ${color}">${ico}</div><span class="nm">${a.name}</span><span class="cdt"></span>`;
      b.onclick = () => (key === 'orbital' ? this.toggleOrbital() : this.useEmp());
      b.onpointerenter = () => this.showTextTip(b, a.name, desc, color);
      b.onpointerleave = () => this.hideTip();
      ab.appendChild(b);
      this.abilityBtns[key] = b;
    };
    mk('orbital', '◎', '#7fd8ff', 'Satelitul de apărare lovește o zonă aleasă cu un fascicul care ignoră armura. Daunele cresc cu fiecare val. Reîncărcare 45 s.');
    mk('emp', 'ϟ', '#ffe34d', 'Undă electromagnetică pe toată harta: paralizează inamicii 2,5 s (bossii mai puțin) și le distruge scuturile. Reîncărcare 70 s.');

    $('b-wave').onclick = () => this.callWave();
    $('b-speed').onclick = () => this.cycleSpeed();
    $('b-pause').onclick = () => this.togglePause();
    $('b-sound').onclick = () => {
      this.sound.init();
      const on = !(this.progress.music || this.progress.sfx);
      this.progress.music = on;
      this.progress.sfx = on;
      saveProgress(this.progress);
      this.applySettings();
    };
    $('b-menu').onclick = () => this.openPause();
  }

  showTip(el: HTMLElement, id: TowerId) {
    const d = TOWERS[id];
    const L = d.levels[0];
    const rows = id === 'amp'
      ? `<div class="row">Rază <em>${L.range}</em></div><div class="row">Efect <em>${d.extraLabel(L.extra)}</em></div>`
      : `<div class="row">Daune <em>${L.dmg}</em></div><div class="row">Cadență <em>${L.rate}/s</em></div><div class="row">Rază <em>${L.range}</em></div>
         ${d.extraLabel(L.extra) ? `<div class="row">Special <em>${d.extraLabel(L.extra)}</em></div>` : ''}
         <div class="row">Ținte <em>${d.ground && d.air ? 'sol și aer' : d.ground ? 'doar sol' : 'doar aer'}</em></div>`;
    this.tipAt(el, `<b>${d.name}</b><span class="role">${d.role}</span><p>${d.desc}</p>${rows}<div class="row">Cost <em style="color:var(--yel)">◈ ${L.cost}</em></div>`, d.color);
  }

  showTextTip(el: HTMLElement, title: string, text: string, color: string) {
    this.tipAt(el, `<b>${title}</b><p>${text}</p>`, color);
  }

  tipAt(el: HTMLElement, html: string, color: string) {
    const tip = $('tip');
    tip.innerHTML = html;
    tip.style.setProperty('--tc', color);
    tip.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    tip.style.left = Math.max(6, Math.min(window.innerWidth - tr.width - 6, r.left + r.width / 2 - tr.width / 2)) + 'px';
    tip.style.top = Math.max(6, r.top - tr.height - 8) + 'px';
  }

  hideTip() {
    $('tip').classList.add('hidden');
  }

  /* ================= acțiuni ================= */

  selectBuild(id: TowerId) {
    this.sound.init();
    const g = this.game;
    if (!g) return;
    this.renderer.orbitalMode = false;
    if (this.renderer.placing === id) {
      this.renderer.placing = null;
    } else {
      this.renderer.placing = id;
      this.renderer.selected = null;
      if (g.credits < TOWERS[id].levels[0].cost) this.toast('Credite insuficiente', true);
    }
    this.sound.play('click');
  }

  toggleOrbital() {
    const g = this.game;
    if (!g) return;
    this.sound.init();
    if (g.orbitalCd > 0) {
      this.toast(`Satelitul se reîncarcă: ${Math.ceil(g.orbitalCd)} s`, true);
      this.sound.play('error');
      return;
    }
    this.renderer.orbitalMode = !this.renderer.orbitalMode;
    this.renderer.placing = null;
    if (this.renderer.orbitalMode) this.toast('Alege ținta loviturii orbitale');
  }

  useEmp() {
    const g = this.game;
    if (!g) return;
    this.sound.init();
    if (!g.emp()) {
      this.toast(`EMP în reîncărcare: ${Math.ceil(g.empCd)} s`, true);
      this.sound.play('error');
    }
  }

  callWave() {
    const g = this.game;
    if (!g || g.state !== 'playing') return;
    this.sound.init();
    if (g.finishedSpawning) return;
    g.callWave();
    if (this.hintStep === 1) {
      this.hintStep = 2;
      this.updateHint();
    }
  }

  cycleSpeed() {
    this.speed = this.speed >= 3 ? 1 : this.speed + 1;
    $('b-speed').textContent = this.speed + 'x';
    $('b-speed').classList.toggle('on', this.speed > 1);
  }

  togglePause() {
    if (!this.game || this.game.state !== 'playing') return;
    if (this.paused) this.resume();
    else this.openPause();
  }

  openPause() {
    if (!this.game) return;
    if (this.game.state !== 'playing') return;
    this.paused = true;
    $('b-pause').classList.add('on');
    this.modal('PAUZĂ', `<p>${this.game.map.name} · val ${this.game.wave}${this.game.endless ? '' : ' din ' + this.game.totalWaves}</p>`, [
      ['Continuă', () => this.resume(), true],
      ['Reia harta', () => this.start(this.game!.mapIndex)],
      ['Meniu principal', () => this.showMenu()],
    ]);
  }

  resume() {
    this.paused = false;
    $('b-pause').classList.remove('on');
    this.hideModal();
  }

  upgradeSelected() {
    const g = this.game, t = this.renderer.selected;
    if (!g || !t) return;
    if (!g.upgrade(t)) {
      this.sound.play('error');
      if (g.upgradeCost(t) !== null) this.toast('Credite insuficiente', true);
    }
  }

  sellSelected() {
    const g = this.game, t = this.renderer.selected;
    if (!g || !t) return;
    g.sell(t);
    this.renderer.selected = null;
  }

  cycleTargeting(dir = 1) {
    const t = this.renderer.selected;
    if (!t || t.def.id === 'amp' || t.def.id === 'cryo') return;
    const i = TARGETING_ORDER.indexOf(t.targeting);
    t.targeting = TARGETING_ORDER[(i + dir + TARGETING_ORDER.length) % TARGETING_ORDER.length];
    this.sound.play('click');
  }

  /* ================= intrare ================= */

  toWorld(e: PointerEvent | MouseEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  bindInput() {
    const c = this.canvas;
    c.addEventListener('pointermove', (e) => {
      const p = this.toWorld(e);
      this.renderer.mouse = p;
      this.renderer.hoverTile = { tx: Math.floor(p.x / TILE), ty: Math.floor(p.y / TILE) };
    });
    c.addEventListener('pointerleave', () => {
      if (this.renderer.placing === null) this.renderer.hoverTile = null;
    });
    c.addEventListener('pointerdown', (e) => {
      this.sound.init();
      const g = this.game;
      if (!g || this.paused) return;
      if (e.button === 2) return;
      const p = this.toWorld(e);
      this.renderer.mouse = p;
      const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
      this.renderer.hoverTile = { tx, ty };
      if (this.renderer.orbitalMode) {
        if (g.orbital(p.x, p.y)) this.renderer.orbitalMode = false;
        return;
      }
      if (this.renderer.placing) {
        const id = this.renderer.placing;
        if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return;
        const existing = g.towerAt[ty * COLS + tx];
        if (existing) {
          this.renderer.placing = null;
          this.renderer.selected = existing;
          return;
        }
        if (!g.canBuild(tx, ty)) {
          this.toast('Aici nu se poate construi', true);
          this.sound.play('error');
          return;
        }
        if (g.credits < TOWERS[id].levels[0].cost) {
          this.toast('Credite insuficiente', true);
          this.sound.play('error');
          return;
        }
        const t = g.build(id, tx, ty);
        if (t && !e.shiftKey) {
          this.renderer.placing = null;
          if (e.pointerType === 'mouse') this.renderer.selected = null;
        }
        if (t && this.hintStep === 0) {
          this.hintStep = 1;
          this.updateHint();
        }
        return;
      }
      const t = tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS ? g.towerAt[ty * COLS + tx] : null;
      this.renderer.selected = t && t !== this.renderer.selected ? t : null;
      if (t) this.sound.play('click');
    });
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.cancel();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.game) return;
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      const tower = TOWER_ORDER.find((id) => TOWERS[id].hotkey === e.key);
      if (k === 'escape') {
        if (this.paused) this.resume();
        else if (this.renderer.placing || this.renderer.selected || this.renderer.orbitalMode) this.cancel();
        else this.openPause();
        return;
      }
      if (k === 'p') return this.togglePause();
      if (this.paused || this.game.state !== 'playing') return;
      if (tower) this.selectBuild(tower);
      else if (k === 'q') this.toggleOrbital();
      else if (k === 'w') this.useEmp();
      else if (k === ' ') {
        e.preventDefault();
        this.callWave();
      } else if (k === 'f') this.cycleSpeed();
      else if (k === 'u') this.upgradeSelected();
      else if (k === 's') this.sellSelected();
      else if (k === 't') this.cycleTargeting(1);
    });
  }

  cancel() {
    this.renderer.placing = null;
    this.renderer.selected = null;
    this.renderer.orbitalMode = false;
  }

  /* ================= aranjare ================= */

  layout() {
    const sw = this.stage.clientWidth, sh = this.stage.clientHeight;
    if (sw <= 0 || sh <= 0) return;
    const s = Math.min(sw / W, sh / H);
    const w = Math.floor(W * s), h = Math.floor(H * s);
    const x = Math.floor((sw - w) / 2), y = Math.floor((sh - h) / 2);
    this.canvas.style.left = x + 'px';
    this.canvas.style.top = y + 'px';
    if (w !== this.canvasRect.w || h !== this.canvasRect.h) this.renderer.resize(w, h);
    this.canvasRect = { x, y, w, h };
    this.panelSig = '';
  }

  /* ================= bucla ================= */

  loop(ts: number) {
    const dt = Math.min(0.05, (ts - this.last) / 1000);
    this.last = ts;
    const g = this.game;
    let simDt = 0;
    if (g && !this.paused && g.state === 'playing') {
      simDt = dt * this.speed;
      let left = simDt;
      while (left > 1e-6) {
        const step = Math.min(1 / 60, left);
        g.update(step);
        left -= step;
        for (const ev of g.drainEvents()) this.onEvent(ev);
        if (g.state !== 'playing') break;
      }
    } else if (g && g.state !== 'playing') {
      for (const ev of g.drainEvents()) this.onEvent(ev);
      simDt = dt;
    }
    if (g && this.renderer.selected && !g.towers.includes(this.renderer.selected)) this.renderer.selected = null;
    this.renderer.frame(this.paused ? 0 : g ? simDt || dt * 0.3 : dt);
    if (g) this.updateUI(dt);
    if (g) {
      const boss = g.enemies.some((e) => e.def.boss);
      this.sound.intensity = boss ? 1 : !g.cleared ? 0.8 : 0.4;
    }
    requestAnimationFrame((t) => this.loop(t));
  }

  onEvent(ev: GEvent) {
    this.renderer.onEvent(ev);
    const s = this.sound;
    switch (ev.type) {
      case 'pulse': s.play('pulse'); break;
      case 'rail': s.play('rail'); break;
      case 'chain': s.play('zap'); break;
      case 'cryo': s.play('cryo'); break;
      case 'launch': s.play(ev.kind === 'mortar' ? 'mortar' : 'missile'); break;
      case 'explode': s.play('explode'); break;
      case 'kill': s.play(ev.enemy.boss ? 'bigexplode' : 'kill'); break;
      case 'leak': s.play('leak'); break;
      case 'shieldbreak': s.play('shield'); break;
      case 'build': s.play('build'); break;
      case 'upgrade': s.play('upgrade'); break;
      case 'sell': s.play('sell'); break;
      case 'orbital': s.play('orbital'); break;
      case 'emp': s.play('emp'); break;
      case 'bonus':
        s.play('bonus');
        this.toast(`${ev.reason}: +${ev.amount} ◈`);
        break;
      case 'wave': {
        const g = this.game!;
        const specs = summarize(g.pending.map((p) => ({ delay: 0, type: p.type, path: p.path })));
        const bossName = specs.find(([id]) => ENEMIES[id].boss)?.[0];
        if (ev.boss && bossName) {
          s.play('boss');
          this.banner(`VALUL ${ev.n}`, `ALERTĂ: ${ENEMIES[bossName].name.toUpperCase()} DETECTAT`, true);
        } else {
          s.play('wave');
          const fresh = specs.find(([id]) => ev.n > 1 && this.isNewType(id, ev.n));
          this.banner(`VALUL ${ev.n}`, fresh ? `INAMIC NOU: ${ENEMIES[fresh[0]].name.toUpperCase()}` : 'ROIUL ATACĂ');
        }
        break;
      }
      case 'win': s.play('win'); this.endGame(true); break;
      case 'lose': s.play('lose'); this.endGame(false); break;
      default: break;
    }
  }

  isNewType(id: string, n: number) {
    const intro: Record<string, number> = { drone: 2, flyer: 4, brute: 5, shield: 7, splitter: 9, medic: 11, blinker: 13 };
    return intro[id] === n;
  }

  /* ================= interfața ================= */

  updateUI(dt: number) {
    const g = this.game!;
    this.uiTimer -= dt;
    const set = (id: string, v: string) => {
      const el = $(id);
      if (el.textContent !== v) el.textContent = v;
    };
    set('s-credits', String(Math.floor(g.credits)));
    set('s-lives', String(g.lives));
    set('s-wave', g.endless ? `${g.wave} ∞` : `${g.wave}/${g.totalWaves}`);
    set('s-foes', String(g.enemies.length + g.pending.length));
    const lf = g.lives / g.maxLives;
    $('s-lifebar').style.width = lf * 100 + '%';
    $('s-lives').parentElement!.classList.toggle('low', lf <= 0.3);

    for (const [id, b] of this.towerBtns) {
      b.classList.toggle('sel', this.renderer.placing === id);
      b.classList.toggle('poor', g.credits < TOWERS[id].levels[0].cost);
    }
    const cd = (key: 'orbital' | 'emp', v: number, max: number) => {
      const b = this.abilityBtns[key];
      b.style.setProperty('--cd', String(v / max));
      const txt = v > 0 ? String(Math.ceil(v)) : '';
      const el = b.querySelector('.cdt')!;
      if (el.textContent !== txt) el.textContent = txt;
      b.classList.toggle('sel', key === 'orbital' && this.renderer.orbitalMode);
    };
    cd('orbital', g.orbitalCd, ABILITIES.orbital.cooldown);
    cd('emp', g.empCd, ABILITIES.emp.cooldown);

    // butonul de val
    const wb = $<HTMLButtonElement>('b-wave');
    let label: string;
    if (g.finishedSpawning) label = 'Ultimul val<small>rezistă!</small>';
    else if (g.wave === 0) label = 'Începe valul 1<small>Spațiu</small>';
    else if (g.countdown > 0) label = `Valul ${g.wave + 1} în ${Math.ceil(g.countdown)}s<small>acum: +${Math.ceil(g.countdown * 2.5)} ◈</small>`;
    else label = `Cheamă valul ${g.wave + 1}<small>bonus +${10 + g.wave * 2} ◈</small>`;
    if (wb.innerHTML !== label) wb.innerHTML = label;
    wb.disabled = g.finishedSpawning || g.state !== 'playing';
    wb.classList.toggle('pulse', g.wave === 0);

    // previzualizarea valului următor
    const sig = `${g.wave}`;
    if (sig !== this.previewSig) {
      this.previewSig = sig;
      const pv = $('preview');
      pv.innerHTML = '';
      const specs = g.nextWaveSpecs();
      if (specs) {
        pv.insertAdjacentHTML('beforeend', '<span class="lbl">URMEAZĂ</span>');
        for (const [id, n] of summarize(specs)) {
          const d = document.createElement('div');
          d.className = 'pv';
          d.appendChild(iconCanvas('enemy', id, 34));
          d.insertAdjacentHTML('beforeend', `<span>${n}</span>`);
          d.onpointerenter = () => this.showTextTip(d, ENEMIES[id].name, ENEMIES[id].desc + (ENEMIES[id].armor ? ` Armură ${ENEMIES[id].armor}.` : '') + (ENEMIES[id].air ? ' Zboară.' : ''), ENEMIES[id].color);
          d.onpointerleave = () => this.hideTip();
          pv.appendChild(d);
        }
      }
    }

    this.updatePanel();
    if (this.hintStep === 2) {
      this.hintTimer += dt;
      if (this.hintTimer > 14) {
        this.hintStep = -1;
        this.progress.tutorialDone = true;
        saveProgress(this.progress);
        this.updateHint();
      }
    }
  }

  updatePanel() {
    const g = this.game!;
    const t = this.renderer.selected;
    const panel = $('panel');
    if (!t) {
      if (this.panelSig) {
        panel.classList.add('hidden');
        this.panelSig = '';
      }
      return;
    }
    const cost = g.upgradeCost(t);
    const sig = `${t.id}|${t.level}|${t.targeting}|${cost !== null && g.credits >= cost}|${this.canvasRect.w}`;
    if (sig !== this.panelSig) {
      this.panelSig = sig;
      this.renderPanel(t);
    }
    const dealt = panel.querySelector('#p-dealt');
    if (dealt) dealt.textContent = formatNum(t.dealt);
    const kills = panel.querySelector('#p-kills');
    if (kills) kills.textContent = String(t.kills);
  }

  renderPanel(t: Tower) {
    const g = this.game!;
    const panel = $('panel');
    const d = t.def;
    const L = d.levels[t.level];
    const N = d.levels[t.level + 1];
    const cost = g.upgradeCost(t);
    const arrow = (a: number, b: number | undefined, f = (v: number) => String(v)) =>
      b !== undefined && b !== a ? `${f(a)} <i>➜ ${f(b)}</i>` : f(a);
    const rows: string[] = [];
    if (d.id !== 'amp') {
      rows.push(`<span>Daune</span><em>${arrow(L.dmg, N?.dmg)}${t.buff ? ` <i>(+${Math.round(t.buff * 100)}%)</i>` : ''}</em>`);
      rows.push(`<span>Cadență</span><em>${arrow(L.rate, N?.rate, (v) => v + '/s')}</em>`);
    }
    rows.push(`<span>Rază</span><em>${arrow(L.range, N?.range)}</em>`);
    if (d.extraLabel(L.extra)) rows.push(`<span>Special</span><em>${arrow(L.extra, N?.extra, (v) => d.extraLabel(v))}</em>`);
    if (d.id !== 'amp') {
      rows.push(`<span>Daune totale</span><em id="p-dealt">${formatNum(t.dealt)}</em>`);
      rows.push(`<span>Eliminări</span><em id="p-kills">${t.kills}</em>`);
    }
    const canTarget = d.id !== 'amp' && d.id !== 'cryo';
    panel.style.setProperty('--pc', d.color);
    panel.innerHTML = `
      <div class="p-head"><div class="ic"></div><div><b>${d.name}</b><small>Nivel ${t.level + 1}/${d.levels.length} · ${d.role}</small></div><button class="x" title="Închide">×</button></div>
      <div class="p-stats">${rows.join('')}</div>
      ${canTarget ? `<div class="p-target"><span>Țintă</span><button data-d="-1">◀</button><button data-d="1" style="flex:3">${TARGETING_LABEL[t.targeting]}</button><button data-d="1">▶</button></div>` : ''}
      <div class="p-actions">
        <button class="btn-up" ${cost === null || g.credits < cost ? 'disabled' : ''}>${cost === null ? 'Nivel maxim' : `Îmbunătățește<br>◈ ${cost}`}</button>
        <button class="btn-sell">Vinde<br>+${g.sellValue(t)}</button>
      </div>`;
    panel.querySelector('.ic')!.appendChild(iconCanvas('tower', d.id, 40));
    panel.querySelector<HTMLButtonElement>('.x')!.onclick = () => (this.renderer.selected = null);
    panel.querySelector<HTMLButtonElement>('.btn-up')!.onclick = () => this.upgradeSelected();
    panel.querySelector<HTMLButtonElement>('.btn-sell')!.onclick = () => this.sellSelected();
    panel.querySelectorAll<HTMLButtonElement>('.p-target button').forEach((b) => (b.onclick = () => this.cycleTargeting(Number(b.dataset.d))));
    panel.classList.remove('hidden');
    // poziționare lângă turelă
    const sc = this.canvasRect.w / W;
    const px = this.canvasRect.x + t.x * sc, py = this.canvasRect.y + t.y * sc;
    const pw = panel.offsetWidth, ph = panel.offsetHeight;
    let left = px + TILE * sc * 0.8;
    if (left + pw > this.stage.clientWidth - 6) left = px - TILE * sc * 0.8 - pw;
    const top = Math.max(6, Math.min(this.stage.clientHeight - ph - 6, py - ph / 2));
    panel.style.left = Math.max(6, left) + 'px';
    panel.style.top = top + 'px';
  }

  updateHint() {
    const h = $('hint');
    const texts = [
      'Alege o turelă din bara de jos (sau apasă <b>1</b>) și plaseaz-o pe o dală liberă lângă canalul de energie.',
      'Bun. Construiește încă câteva, apoi apasă <b>Începe valul 1</b> (sau <b>Spațiu</b>). Inamicii ies din breșa roșie.',
      'Dă clic pe o turelă ca s-o <b>îmbunătățești</b> sau s-o vinzi. Abilitățile <b>Q</b> și <b>W</b> salvează situații disperate.',
    ];
    if (this.hintStep < 0) {
      h.classList.add('hidden');
      return;
    }
    h.innerHTML = texts[this.hintStep];
    h.classList.remove('hidden');
    this.hintTimer = 0;
  }

  banner(title: string, sub: string, boss = false) {
    const b = $('banner');
    b.className = '';
    b.innerHTML = `${title}<small>${sub}</small>`;
    void b.offsetWidth;
    b.className = 'show' + (boss ? ' boss' : '');
  }

  toast(text: string, err = false) {
    const wrap = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast' + (err ? ' err' : '');
    el.textContent = text;
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.firstElementChild!.remove();
    setTimeout(() => el.remove(), 2400);
  }

  modal(title: string, body: string, buttons: [string, () => void, boolean?][], cls = 'good') {
    const card = $('modal-card');
    card.className = cls;
    card.innerHTML = `<h2>${title}</h2>${body}<div class="mbtns"></div>`;
    const bw = card.querySelector('.mbtns')!;
    for (const [label, fn, primary] of buttons) {
      const b = document.createElement('button');
      b.className = 'mbtn' + (primary ? ' primary' : '');
      b.textContent = label;
      b.onclick = () => {
        this.sound.play('click');
        fn();
      };
      bw.appendChild(b);
    }
    $('modal').classList.remove('hidden');
  }

  hideModal() {
    $('modal').classList.add('hidden');
  }

  endGame(won: boolean) {
    const g = this.game!;
    this.renderer.placing = null;
    this.renderer.selected = null;
    this.renderer.orbitalMode = false;
    const stars = g.stars();
    const id = g.map.id;
    if (won) {
      const table = g.difficulty === 'nightmare' ? this.progress.nightmare : this.progress.stars;
      table[id] = Math.max(table[id] ?? 0, stars);
    }
    if (g.endless) this.progress.endless[id] = Math.max(this.progress.endless[id] ?? 0, g.wave);
    saveProgress(this.progress);
    const stats = `<div class="grid">
      <span>Valuri</span><em>${g.wave}${g.endless ? '' : ' / ' + g.totalWaves}</em>
      <span>Inamici distruși</span><em>${g.stats.kills}</em>
      <span>Credite câștigate</span><em>${formatNum(g.stats.earned)}</em>
      <span>Turele construite</span><em>${g.stats.built}</em>
      <span>Integritate nucleu</span><em>${g.lives} / ${g.maxLives}</em>
    </div>`;
    const next = g.mapIndex + 1 < MAPS.length ? g.mapIndex + 1 : -1;
    setTimeout(() => {
      if (won) {
        const st = [0, 1, 2].map((k) => `<span class="${k < stars ? 'on' : ''}">★</span>`).join('');
        const btns: [string, () => void, boolean?][] = [];
        if (next >= 0) btns.push(['Harta următoare', () => this.start(next), true]);
        btns.push(['Joacă din nou', () => this.start(g.mapIndex)], ['Meniu', () => this.showMenu()]);
        this.modal('CITADELA REZISTĂ', `<div class="bigstars">${st}</div><p>Roiul a fost respins din ${g.map.name}.${next < 0 ? ' Ai salvat ultimul oraș al oamenilor.' : ''}</p>${stats}`, btns, 'good');
      } else {
        this.modal(g.endless ? 'SFÂRȘITUL REZISTENȚEI' : 'NUCLEUL A CĂZUT', `<p>${g.endless ? `Ai rezistat ${g.wave} valuri.` : 'Roiul a pătruns în citadelă. Reconstruiește apărarea și încearcă din nou.'}</p>${stats}`, [
          ['Încearcă din nou', () => this.start(g.mapIndex), true],
          ['Meniu', () => this.showMenu()],
        ], 'bad');
      }
    }, won ? 1400 : 1100);
  }
}

function formatNum(n: number) {
  n = Math.floor(n);
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'k';
  return String(n);
}

const app = new App();
(window as unknown as { app: App }).app = app;
