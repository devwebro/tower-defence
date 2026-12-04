export const TILE = 48;
export const COLS = 26;
export const ROWS = 15;
export const W = TILE * COLS;
export const H = TILE * ROWS;

export const START_LIVES = 20;
export const SELL_RATIO = 0.7;

export type TowerId = 'pulse' | 'rail' | 'tesla' | 'cryo' | 'mortar' | 'missile' | 'amp';
export type EnemyId =
  | 'drone' | 'grunt' | 'brute' | 'shield' | 'flyer' | 'splitter'
  | 'mini' | 'medic' | 'blinker' | 'boss' | 'titan';
export type Targeting = 'first' | 'last' | 'strong' | 'close';

export const TARGETING_LABEL: Record<Targeting, string> = {
  first: 'Primul',
  last: 'Ultimul',
  strong: 'Cel mai puternic',
  close: 'Cel mai apropiat',
};
export const TARGETING_ORDER: Targeting[] = ['first', 'last', 'strong', 'close'];

export interface TowerLevel {
  dmg: number;
  rate: number;
  range: number;
  cost: number;
  extra: number;
}

export interface TowerDef {
  id: TowerId;
  name: string;
  role: string;
  desc: string;
  color: string;
  hotkey: string;
  air: boolean;
  ground: boolean;
  extraLabel: (v: number) => string;
  levels: TowerLevel[];
}

const L = (dmg: number, rate: number, range: number, cost: number, extra = 0): TowerLevel => ({ dmg, rate, range, cost, extra });

export const TOWERS: Record<TowerId, TowerDef> = {
  pulse: {
    id: 'pulse', name: 'Laser Puls', role: 'Foc rapid', hotkey: '1', color: '#29e7ff',
    desc: 'Turelă ieftină cu cadență mare. Lovește sol și aer. Slabă contra armurii.',
    air: true, ground: true, extraLabel: () => '',
    levels: [L(8, 4, 125, 50), L(13, 4.5, 135, 60), L(21, 5, 145, 110), L(34, 6, 160, 220)],
  },
  rail: {
    id: 'rail', name: 'Railgun', role: 'Lunetist', hotkey: '2', color: '#b48cff',
    desc: 'Proiectil magnetic care străpunge mai mulți inamici în linie și ignoră armura.',
    air: true, ground: true, extraLabel: (v) => `Străpunge ${v} ținte`,
    levels: [L(80, 0.55, 270, 125, 2), L(130, 0.6, 290, 140, 3), L(210, 0.65, 310, 260, 4), L(360, 0.7, 340, 480, 6)],
  },
  tesla: {
    id: 'tesla', name: 'Arc Tesla', role: 'Lanț electric', hotkey: '3', color: '#ffe34d',
    desc: 'Fulger care sare între inamici. Daune duble contra scuturilor energetice.',
    air: true, ground: true, extraLabel: (v) => `${v} salturi`,
    levels: [L(20, 1.1, 115, 100, 3), L(30, 1.2, 120, 110, 4), L(46, 1.3, 130, 210, 5), L(75, 1.5, 140, 400, 7)],
  },
  cryo: {
    id: 'cryo', name: 'Criogen', role: 'Încetinire', hotkey: '4', color: '#8fe9ff',
    desc: 'Emite un câmp de frig care încetinește și rănește tot ce intră în rază.',
    air: true, ground: true, extraLabel: (v) => `Încetinire ${Math.round(v * 100)}%`,
    levels: [L(3, 4, 105, 80, 0.35), L(5, 4, 115, 80, 0.42), L(8, 4, 125, 160, 0.5), L(14, 4, 140, 300, 0.6)],
  },
  mortar: {
    id: 'mortar', name: 'Mortier Plasmă', role: 'Daune de zonă', hotkey: '5', color: '#ff8a2a',
    desc: 'Lansează globuri de plasmă care explodează în zonă. Doar ținte de la sol. De la nivelul 3 lasă plasmă arzândă.',
    air: false, ground: true, extraLabel: (v) => `Rază explozie ${v}`,
    levels: [L(50, 0.45, 210, 140, 60), L(80, 0.5, 220, 140, 68), L(130, 0.55, 235, 280, 78), L(220, 0.6, 250, 520, 90)],
  },
  missile: {
    id: 'missile', name: 'Lansator Roi', role: 'Antiaerian', hotkey: '6', color: '#b6ff3d',
    desc: 'Salve de rachete ghidate. Daune duble contra țintelor aeriene.',
    air: true, ground: true, extraLabel: (v) => `${v} rachete pe salvă`,
    levels: [L(28, 0.9, 215, 160, 2), L(40, 1, 230, 160, 2), L(60, 1.1, 245, 300, 3), L(95, 1.2, 260, 560, 4)],
  },
  amp: {
    id: 'amp', name: 'Releu Overclock', role: 'Suport', hotkey: '7', color: '#ff3df0',
    desc: 'Nu atacă. Supraîncarcă turelele din apropiere și le crește daunele.',
    air: false, ground: false, extraLabel: (v) => `+${Math.round(v * 100)}% daune`,
    levels: [L(0, 0, 100, 150, 0.2), L(0, 0, 110, 150, 0.3), L(0, 0, 120, 260, 0.4), L(0, 0, 135, 450, 0.55)],
  },
};

export const TOWER_ORDER: TowerId[] = ['pulse', 'rail', 'tesla', 'cryo', 'mortar', 'missile', 'amp'];

export interface EnemyDef {
  id: EnemyId;
  name: string;
  desc: string;
  hp: number;
  speed: number;
  reward: number;
  armor: number;
  shield: number;
  air: boolean;
  radius: number;
  color: string;
  core: number;
  spacing: number;
  weight: number;
  boss?: boolean;
}

const E = (d: EnemyDef) => d;

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  drone: E({ id: 'drone', name: 'Dronă', desc: 'Rapidă și fragilă.', hp: 28, speed: 100, reward: 4, armor: 0, shield: 0, air: false, radius: 9, color: '#4df3ff', core: 1, spacing: 0.45, weight: 0.7 }),
  grunt: E({ id: 'grunt', name: 'Sintetic', desc: 'Infanteria Roiului.', hp: 65, speed: 62, reward: 6, armor: 1, shield: 0, air: false, radius: 12, color: '#ff4d6d', core: 1, spacing: 0.75, weight: 1 }),
  brute: E({ id: 'brute', name: 'Blindat', desc: 'Armură groasă: armele slabe abia îl zgârie.', hp: 260, speed: 40, reward: 14, armor: 8, shield: 0, air: false, radius: 17, color: '#ff9f1c', core: 2, spacing: 1.4, weight: 3.2 }),
  shield: E({ id: 'shield', name: 'Scutier', desc: 'Scut energetic care se reface. Tesla îl topește.', hp: 90, speed: 55, reward: 11, armor: 0, shield: 140, air: false, radius: 13, color: '#7b6cff', core: 1, spacing: 1, weight: 2.4 }),
  flyer: E({ id: 'flyer', name: 'Vultur', desc: 'Unitate aeriană. Mortierul nu o poate lovi.', hp: 70, speed: 78, reward: 9, armor: 0, shield: 0, air: true, radius: 13, color: '#c6ff3d', core: 1, spacing: 0.9, weight: 1.6 }),
  splitter: E({ id: 'splitter', name: 'Roi-Matcă', desc: 'La distrugere eliberează patru Larve.', hp: 170, speed: 46, reward: 10, armor: 0, shield: 0, air: false, radius: 16, color: '#ff3df2', core: 2, spacing: 1.4, weight: 3.2 }),
  mini: E({ id: 'mini', name: 'Larvă', desc: 'Mică și iute.', hp: 22, speed: 105, reward: 1, armor: 0, shield: 0, air: false, radius: 7, color: '#ff8cf8', core: 1, spacing: 0.3, weight: 0.5 }),
  medic: E({ id: 'medic', name: 'Reparator', desc: 'Repară inamicii din jur. Prioritate maximă.', hp: 120, speed: 50, reward: 12, armor: 2, shield: 0, air: false, radius: 13, color: '#3dffa0', core: 1, spacing: 1.2, weight: 2.6 }),
  blinker: E({ id: 'blinker', name: 'Fantomă', desc: 'Se teleportează înainte pe traseu.', hp: 95, speed: 58, reward: 11, armor: 0, shield: 0, air: false, radius: 12, color: '#e8f0ff', core: 1, spacing: 1, weight: 2.2 }),
  boss: E({ id: 'boss', name: 'Colos', desc: 'Mecanoid de asediu. Lansează drone.', hp: 2600, speed: 24, reward: 250, armor: 10, shield: 0, air: false, radius: 30, color: '#ff2a2a', core: 8, spacing: 4, weight: 40, boss: true }),
  titan: E({ id: 'titan', name: 'Suveranul', desc: 'Inima Roiului. Scut colosal și armură.', hp: 6000, speed: 20, reward: 800, armor: 12, shield: 2500, air: false, radius: 38, color: '#ff1f5a', core: 20, spacing: 5, weight: 100, boss: true }),
};

export const ABILITIES = {
  orbital: { name: 'Lovitură orbitală', key: 'Q', cooldown: 45, radius: 95 },
  emp: { name: 'Impuls EMP', key: 'W', cooldown: 70, stun: 2.5 },
};

export type Difficulty = 'normal' | 'nightmare';
export const DIFFICULTY = {
  normal: { name: 'Normal', hp: 1, lives: 20, credits: 1 },
  nightmare: { name: 'Coșmar', hp: 1.45, lives: 10, credits: 0.9 },
};
