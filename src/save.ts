export interface Progress {
  stars: Record<string, number>;
  nightmare: Record<string, number>;
  endless: Record<string, number>;
  music: boolean;
  sfx: boolean;
  rain: boolean;
  tutorialDone: boolean;
}

const KEY = 'nexus9-progress-v1';

export function loadProgress(): Progress {
  const def: Progress = { stars: {}, nightmare: {}, endless: {}, music: true, sfx: true, rain: true, tutorialDone: false };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return def;
    return { ...def, ...JSON.parse(raw) };
  } catch {
    return def;
  }
}

export function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* stocare indisponibilă: jocul merge oricum */
  }
}
