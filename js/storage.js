const KEYS = {
  dailyPrefix: 'deonopi.daily.',
  stats: 'deonopi.stats',
  profile: 'deonopi.profile',
  settings: 'deonopi.settings'
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getSettings() {
  return {
    muted: false,
    ...readJson(KEYS.settings, {})
  };
}

export function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  writeJson(KEYS.settings, next);
  return next;
}

export function getProfile() {
  return {
    nickname: '익명 우주인',
    ...readJson(KEYS.profile, {})
  };
}

export function saveProfile(partial) {
  const next = { ...getProfile(), ...partial };
  writeJson(KEYS.profile, next);
  return next;
}

export function getDailyResult(dateKey) {
  return readJson(`${KEYS.dailyPrefix}${dateKey}`, null);
}

export function saveDailyResult(dateKey, record) {
  writeJson(`${KEYS.dailyPrefix}${dateKey}`, record);
}

export function getStats() {
  return {
    gamesPlayed: 0,
    currentStreak: 0,
    maxStreak: 0,
    lastDailyDate: null,
    bestKm: 0,
    tierCounts: {
      legend: 0,
      rare: 0,
      uncommon: 0,
      common: 0,
      basic: 0,
      miss: 0
    },
    history: [],
    ...readJson(KEYS.stats, {})
  };
}

function isYesterdayKst(prevKey, currentKey) {
  if (!prevKey || !currentKey) return false;
  const [py, pm, pd] = prevKey.split('-').map(Number);
  const [cy, cm, cd] = currentKey.split('-').map(Number);
  const prevMs = Date.UTC(py, pm - 1, pd);
  const currMs = Date.UTC(cy, cm - 1, cd);
  return Math.round((currMs - prevMs) / 86400000) === 1;
}

export function recordGameResult({ mode, dateKey, issueNumber, totalKm, milestone, results }) {
  const stats = getStats();
  stats.gamesPlayed += 1;
  stats.bestKm = Math.max(stats.bestKm, totalKm);

  for (const r of results) {
    const k = r.tierKey || 'miss';
    stats.tierCounts[k] = (stats.tierCounts[k] || 0) + 1;
  }

  if (mode === 'daily') {
    if (stats.lastDailyDate === dateKey) {
      // Already counted today
    } else if (isYesterdayKst(stats.lastDailyDate, dateKey)) {
      stats.currentStreak += 1;
    } else {
      stats.currentStreak = 1;
    }
    stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
    stats.lastDailyDate = dateKey;
  }

  stats.history.unshift({
    mode,
    dateKey,
    issueNumber,
    totalKm,
    milestone,
    grid: results.map((r) => r.emoji).join(''),
    timestamp: Date.now()
  });
  stats.history = stats.history.slice(0, 20);

  writeJson(KEYS.stats, stats);
  return stats;
}
