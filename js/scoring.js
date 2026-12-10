import { QUESTIONS } from './questions.js';

export const MOON_DISTANCE_KM = 384400;
export const QUESTIONS_PER_GAME = 7;
export const SECONDS_PER_QUESTION = 25;

const EPOCH_DATE_KEY = '2026-12-11'; // Issue #1

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

/**
 * Derive current KST date key, issue number, display string, and ms until KST midnight.
 */
export function getKstDateInfo(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  const second = Number(map.second);

  const dateKey = `${map.year}-${map.month}-${map.day}`;

  // Compute day difference safely via UTC midnight of the KST calendar date
  const kstMidnightUtcMs = Date.UTC(year, month - 1, day);
  const [ey, em, ed] = EPOCH_DATE_KEY.split('-').map(Number);
  const epochMidnightUtcMs = Date.UTC(ey, em - 1, ed);
  const diffDays = Math.round((kstMidnightUtcMs - epochMidnightUtcMs) / 86400000);
  const issueNumber = Math.max(1, diffDays + 1);

  const weekdayIdx = new Date(kstMidnightUtcMs).getUTCDay();
  const displayDate = `${month}월 ${day}일 (${WEEKDAYS_KO[weekdayIdx]})`;

  const elapsedTodayMs = ((hour * 60 + minute) * 60 + second) * 1000;
  const msUntilMidnight = Math.max(1000, 86400000 - elapsedTodayMs);

  return {
    dateKey,
    issueNumber,
    displayDate,
    msUntilMidnight
  };
}

/**
 * Format remaining ms as HH:MM:SS.
 */
export function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function hashDateKey(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickDiverseSeven(rng) {
  const pool = [...QUESTIONS];
  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const picked = [];
  const usedCategories = new Set();

  // First pass: prefer unique categories
  for (const q of pool) {
    if (picked.length >= QUESTIONS_PER_GAME) break;
    if (!usedCategories.has(q.category)) {
      picked.push(q);
      usedCategories.add(q.category);
    }
  }

  // Second pass: fill remaining if needed
  for (const q of pool) {
    if (picked.length >= QUESTIONS_PER_GAME) break;
    if (!picked.includes(q)) {
      picked.push(q);
    }
  }

  return picked;
}

/**
 * Deterministic 7 daily questions for a KST dateKey.
 */
export function getDailyQuestions(dateKey) {
  const rng = mulberry32(hashDateKey(`deonopi:${dateKey}`));
  return pickDiverseSeven(rng);
}

/**
 * Random 7 questions for Unlimited Practice Mode.
 */
export function getUnlimitedQuestions() {
  return pickDiverseSeven(Math.random);
}

/**
 * Evaluate answer rarity (1..100) into tier info and deterministic altitude gain.
 * 7 legendary (1%) answers reach 385,000 km -> exceeds Moon distance (384,400 km).
 */
export function evaluateRarity(rarity) {
  if (rarity === null || rarity === undefined) {
    return {
      tierKey: 'miss',
      label: '시간 초과',
      emoji: '⬛',
      color: '#6c7499',
      km: 0
    };
  }

  const r = Math.max(1, Math.min(100, Math.round(rarity)));
  // Smooth curve: rarer answers yield steeply higher altitude
  // r=1 -> 55,000 km, r=3 -> 46,200 km, r=10 -> 33,200 km, r=25 -> 19,800 km, r=50 -> 9,200 km, r=90 -> 3,200 km
  let km;
  if (r <= 3) {
    km = 55000 - (r - 1) * 4400; // 55,000 / 50,600 / 46,200
  } else if (r <= 10) {
    km = Math.round(44000 - ((r - 4) / 6) * 12000); // 44,000 .. 32,000
  } else if (r <= 22) {
    km = Math.round(30000 - ((r - 11) / 11) * 10000); // 30,000 .. 20,000
  } else if (r <= 45) {
    km = Math.round(19000 - ((r - 23) / 22) * 9000); // 19,000 .. 10,000
  } else {
    km = Math.round(9500 - ((r - 46) / 54) * 6300); // 9,500 .. 3,200
  }

  if (r <= 3) {
    return { tierKey: 'legend', label: '전설', emoji: '🟪', color: '#c77dff', km };
  }
  if (r <= 10) {
    return { tierKey: 'rare', label: '희귀', emoji: '🟦', color: '#4ee2ff', km };
  }
  if (r <= 22) {
    return { tierKey: 'uncommon', label: '특이', emoji: '🟩', color: '#57e389', km };
  }
  if (r <= 45) {
    return { tierKey: 'common', label: '보통', emoji: '🟨', color: '#ffd166', km };
  }
  return { tierKey: 'basic', label: '흔함', emoji: '🟧', color: '#ff9f5a', km };
}

export function getMilestone(totalKm) {
  if (totalKm >= MOON_DISTANCE_KM) return '🌕 달 도착!';
  if (totalKm >= 300000) return '🚀 달 착륙선 구간';
  if (totalKm >= 200000) return '🌙 달 궤도 접근';
  if (totalKm >= 100000) return '✨ 심우주 항해';
  if (totalKm >= 35786) return '🛰️ 정지궤도 돌파';
  if (totalKm >= 400) return '🛸 국제우주정거장 통과';
  if (totalKm >= 100) return '🌌 우주 진입 (카르만 라인)';
  if (totalKm >= 10) return '☁️ 성층권 진입';
  return '🏗️ 발사대 대기';
}

export function estimateDailyPercentile(totalKm) {
  if (totalKm <= 0) return '하위 1%';
  if (totalKm >= 320000) return '상위 1%';
  if (totalKm >= 260000) return '상위 3%';
  if (totalKm >= 210000) return '상위 6%';
  if (totalKm >= 165000) return '상위 12%';
  if (totalKm >= 120000) return '상위 22%';
  if (totalKm >= 85000) return '상위 35%';
  if (totalKm >= 55000) return '상위 52%';
  if (totalKm >= 30000) return '상위 70%';
  return '상위 85%';
}

export function pickSampleAnswers(question, matchedCanonical) {
  const others = question.answers.filter((a) => a.canonical !== matchedCanonical);
  const sorted = [...others].sort((a, b) => a.rarity - b.rarity);
  if (sorted.length <= 4) return sorted;

  // Pick 2 rare examples and 2 common/mid examples for balanced insight
  const rare = sorted.slice(0, 2);
  const common = sorted.slice(-2).reverse();
  return [...rare, ...common];
}

export function buildShareText({ mode, issueNumber, displayDate, totalKm, milestone, results, nickname }) {
  const header =
    mode === 'daily'
      ? `🚀 더높이 #${issueNumber} (${displayDate})`
      : `🚀 더높이 · 무제한 연습`;
  const pilot = nickname ? `조종사: ${nickname}\n` : '';
  const grid = results.map((r) => r.emoji).join('');
  return `${header}\n${pilot}총 고도: ${totalKm.toLocaleString('ko-KR')} km · ${milestone}\n${grid}`;
}
