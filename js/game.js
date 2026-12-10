import { findMatchingAnswer } from './questions.js';
import {
  MOON_DISTANCE_KM,
  QUESTIONS_PER_GAME,
  SECONDS_PER_QUESTION,
  buildShareText,
  estimateDailyPercentile,
  evaluateRarity,
  formatCountdown,
  getDailyQuestions,
  getKstDateInfo,
  getMilestone,
  getUnlimitedQuestions,
  pickSampleAnswers
} from './scoring.js';
import {
  getDailyResult,
  getProfile,
  getSettings,
  getStats,
  recordGameResult,
  saveDailyResult,
  saveProfile,
  saveSettings
} from './storage.js';
import { StageRenderer } from './canvas-stage.js';
import { soundFX } from './sound.js';

const $ = (id) => document.getElementById(id);

const els = {
  bg: $('bg'),
  fx: $('fx'),
  pfx: $('pfx'),
  fsBtn: $('fsBtn'),
  soundBtn: $('soundBtn'),
  soundOnIcon: $('soundOnIcon'),
  soundOffIcon: $('soundOffIcon'),
  meBtn: $('meBtn'),

  home: $('home'),
  startBtn: $('startBtn'),
  unlimitedBtn: $('unlimitedBtn'),
  homeNo: $('homeNo'),
  infoBtn: $('infoBtn'),

  playHud: $('playHud'),
  modeBadge: $('modeBadge'),
  qProgress: $('qProgress'),
  qCategory: $('qCategory'),
  quitBtn: $('quitBtn'),
  hudAltitude: $('hudAltitude'),
  altFill: $('altFill'),
  hudMilestone: $('hudMilestone'),
  timerFill: $('timerFill'),
  timerText: $('timerText'),
  questionCard: $('questionCard'),
  questionPrompt: $('questionPrompt'),
  feedbackToast: $('feedbackToast'),
  roundResult: $('roundResult'),
  rrTierBadge: $('rrTierBadge'),
  rrRarityText: $('rrRarityText'),
  rrAnswerText: $('rrAnswerText'),
  rrGainText: $('rrGainText'),
  rrSamplesList: $('rrSamplesList'),
  nextQuestionBtn: $('nextQuestionBtn'),

  answerForm: $('answerForm'),
  answerInput: $('answerInput'),
  submitBtn: $('submitBtn'),
  passBtn: $('passBtn'),

  finalResult: $('finalResult'),
  finalModeBadge: $('finalModeBadge'),
  finalTitle: $('finalTitle'),
  finalMilestone: $('finalMilestone'),
  finalTotalKm: $('finalTotalKm'),
  finalPercentile: $('finalPercentile'),
  finalSummaryList: $('finalSummaryList'),
  copyShareBtn: $('copyShareBtn'),
  finalUnlimitedBtn: $('finalUnlimitedBtn'),
  finalProfileBtn: $('finalProfileBtn'),
  finalHomeBtn: $('finalHomeBtn'),
  nextResetText: $('nextResetText'),

  profileModal: $('profileModal'),
  nicknameInput: $('nicknameInput'),
  saveNicknameBtn: $('saveNicknameBtn'),
  statGames: $('statGames'),
  statStreak: $('statStreak'),
  statMaxStreak: $('statMaxStreak'),
  statBestKm: $('statBestKm'),
  tierBars: $('tierBars'),
  recentHistory: $('recentHistory'),

  infoModal: $('infoModal')
};

const stage = new StageRenderer(els.bg, els.fx, els.pfx);

const state = {
  mode: 'daily', // 'daily' | 'unlimited'
  dateInfo: getKstDateInfo(),
  questions: [],
  currentIndex: 0,
  totalKm: 0,
  results: [],
  roundLocked: false,
  timerInterval: null,
  roundDeadline: 0,
  lastTickSecond: SECONDS_PER_QUESTION,
  feedbackTimer: null,
  lastFinishedPayload: null
};

function syncSoundUI() {
  const settings = getSettings();
  soundFX.setMuted(settings.muted);
  els.soundOnIcon.classList.toggle('hidden', settings.muted);
  els.soundOffIcon.classList.toggle('hidden', !settings.muted);
}

function updateHomeBanner() {
  state.dateInfo = getKstDateInfo();
  const { dateKey, issueNumber, displayDate } = state.dateInfo;
  els.homeNo.textContent = `더높이 #${issueNumber} · ${displayDate}`;

  const dailyDone = getDailyResult(dateKey);
  els.startBtn.textContent = dailyDone ? '오늘 결과 보기' : '오르기 시작';
}

function showScreen(screenName) {
  els.home.classList.toggle('active', screenName === 'home');
  els.playHud.classList.toggle('active', screenName === 'play');
  els.playHud.setAttribute('aria-hidden', screenName === 'play' ? 'false' : 'true');
}

function openModal(modalEl) {
  modalEl.classList.remove('hidden');
}

function closeModal(modalEl) {
  modalEl.classList.add('hidden');
}

function showToast(msg) {
  if (state.feedbackTimer) clearTimeout(state.feedbackTimer);
  els.feedbackToast.textContent = msg;
  els.feedbackToast.classList.remove('hidden');
  els.questionCard.classList.remove('shake');
  void els.questionCard.offsetWidth;
  els.questionCard.classList.add('shake');

  state.feedbackTimer = setTimeout(() => {
    els.feedbackToast.classList.add('hidden');
  }, 1500);
}

function clearRoundTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function updateAltitudeHud() {
  els.hudAltitude.textContent = `${state.totalKm.toLocaleString('ko-KR')} km`;
  const pct = Math.min(100, (state.totalKm / MOON_DISTANCE_KM) * 100);
  els.altFill.style.width = `${pct.toFixed(1)}%`;
  els.hudMilestone.textContent = getMilestone(state.totalKm);
}

function startGame(mode) {
  soundFX.playClick();
  closeModal(els.finalResult);

  state.dateInfo = getKstDateInfo();
  if (mode === 'daily') {
    const existing = getDailyResult(state.dateInfo.dateKey);
    if (existing) {
      stage.setAltitude(existing.totalKm, false);
      renderFinalModal(existing);
      return;
    }
    state.questions = getDailyQuestions(state.dateInfo.dateKey);
  } else {
    state.questions = getUnlimitedQuestions();
  }

  state.mode = mode;
  state.currentIndex = 0;
  state.totalKm = 0;
  state.results = [];
  state.roundLocked = false;

  stage.resetToGround();
  stage.setEngineActive(true);
  els.modeBadge.textContent = mode === 'daily' ? `오늘의 더높이 #${state.dateInfo.issueNumber}` : '무제한 연습';

  showScreen('play');
  loadRound();
}

function loadRound() {
  clearRoundTimer();
  state.roundLocked = false;

  const q = state.questions[state.currentIndex];
  els.qProgress.textContent = `${state.currentIndex + 1} / ${QUESTIONS_PER_GAME}`;
  els.qCategory.textContent = q.category;
  els.questionPrompt.textContent = q.prompt;

  els.roundResult.classList.add('hidden');
  els.feedbackToast.classList.add('hidden');
  els.answerForm.classList.remove('hidden');

  els.answerInput.disabled = false;
  els.submitBtn.disabled = false;
  els.passBtn.disabled = false;
  els.answerInput.value = '';

  updateAltitudeHud();
  startRoundTimer();

  setTimeout(() => {
    els.answerInput.focus();
  }, 40);
}

function startRoundTimer() {
  const totalMs = SECONDS_PER_QUESTION * 1000;
  state.roundDeadline = performance.now() + totalMs;
  state.lastTickSecond = SECONDS_PER_QUESTION;
  updateTimerUI(SECONDS_PER_QUESTION, 100);

  state.timerInterval = setInterval(() => {
    if (state.roundLocked) return;
    const remainingMs = Math.max(0, state.roundDeadline - performance.now());
    const sec = Math.ceil(remainingMs / 1000);
    const pct = (remainingMs / totalMs) * 100;

    if (sec !== state.lastTickSecond && sec > 0 && sec <= 5) {
      soundFX.playTick();
    }
    state.lastTickSecond = sec;
    updateTimerUI(sec, pct);

    if (remainingMs <= 0) {
      clearRoundTimer();
      handleRoundMiss('시간 초과');
    }
  }, 80);
}

function updateTimerUI(sec, pct) {
  els.timerText.textContent = `${sec}초`;
  els.timerFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;

  els.timerFill.classList.remove('warning', 'danger');
  els.timerText.classList.remove('danger');
  if (sec <= 5) {
    els.timerFill.classList.add('danger');
    els.timerText.classList.add('danger');
  } else if (sec <= 10) {
    els.timerFill.classList.add('warning');
  }
}

function lockRoundInputs() {
  state.roundLocked = true;
  clearRoundTimer();
  els.answerInput.disabled = true;
  els.submitBtn.disabled = true;
  els.passBtn.disabled = true;
  els.answerForm.classList.add('hidden');
}

function handleAnswerSubmit() {
  if (state.roundLocked) return;
  const raw = els.answerInput.value.trim();
  if (!raw) {
    showToast('답을 입력해 주세요!');
    soundFX.playInvalid();
    return;
  }

  const q = state.questions[state.currentIndex];
  const matched = findMatchingAnswer(q, raw);

  if (!matched) {
    soundFX.playInvalid();
    showToast('목록에 없는 답이에요. 다른 답을 시도해 보세요!');
    els.answerInput.select();
    return;
  }

  lockRoundInputs();
  const evalResult = evaluateRarity(matched.rarity);
  state.totalKm += evalResult.km;

  const roundRecord = {
    questionId: q.id,
    prompt: q.prompt,
    answer: matched.canonical,
    rarity: matched.rarity,
    ...evalResult
  };
  state.results.push(roundRecord);

  // Trigger rocket climb, particles, and chiptune SFX
  updateAltitudeHud();
  stage.setAltitude(state.totalKm, true);
  stage.spawnFirework(evalResult.color, evalResult.tierKey === 'legend' ? 38 : 24);
  soundFX.playLaunch(evalResult.tierKey);

  showRoundSummary(q, roundRecord);
}

function handleRoundMiss(reasonLabel) {
  if (state.roundLocked) return;
  lockRoundInputs();

  const q = state.questions[state.currentIndex];
  const evalResult = evaluateRarity(null);
  const roundRecord = {
    questionId: q.id,
    prompt: q.prompt,
    answer: reasonLabel,
    rarity: null,
    ...evalResult
  };
  state.results.push(roundRecord);

  soundFX.playTimeout();
  showRoundSummary(q, roundRecord);
}

function showRoundSummary(question, record) {
  els.rrTierBadge.textContent = `${record.emoji} ${record.label}`;
  els.rrTierBadge.style.color = record.color;
  els.rrTierBadge.style.borderColor = record.color;
  els.rrTierBadge.style.background = `${record.color}22`;

  els.rrRarityText.textContent = record.rarity ? `응답률 ${record.rarity}%` : '미제출';
  els.rrAnswerText.textContent = `내 답: ${record.answer}`;
  els.rrGainText.textContent =
    record.km > 0 ? `+${record.km.toLocaleString('ko-KR')} km 상승!` : '+0 km';

  const samples = pickSampleAnswers(question, record.answer);
  els.rrSamplesList.innerHTML = '';
  for (const s of samples) {
    const chip = document.createElement('span');
    chip.className = 'sample-chip';
    chip.textContent = `${s.canonical} (${s.rarity}%)`;
    els.rrSamplesList.appendChild(chip);
  }

  els.nextQuestionBtn.textContent =
    state.currentIndex + 1 >= QUESTIONS_PER_GAME ? '최종 결과 보기' : '다음 문제';
  els.roundResult.classList.remove('hidden');
  els.nextQuestionBtn.focus();
}

function advanceRound() {
  soundFX.playClick();
  if (state.currentIndex + 1 >= QUESTIONS_PER_GAME) {
    finishGame();
    return;
  }
  state.currentIndex += 1;
  loadRound();
}

function finishGame() {
  clearRoundTimer();
  stage.setEngineActive(false);
  stage.spawnConfetti(56);
  soundFX.playFinish();

  const milestone = getMilestone(state.totalKm);
  const payload = {
    mode: state.mode,
    dateKey: state.dateInfo.dateKey,
    issueNumber: state.dateInfo.issueNumber,
    displayDate: state.dateInfo.displayDate,
    totalKm: state.totalKm,
    milestone,
    results: state.results
  };

  if (state.mode === 'daily') {
    saveDailyResult(state.dateInfo.dateKey, payload);
  }
  recordGameResult(payload);
  updateHomeBanner();
  renderFinalModal(payload);
}

function renderFinalModal(payload) {
  state.lastFinishedPayload = payload;
  els.finalModeBadge.textContent =
    payload.mode === 'daily'
      ? `오늘의 더높이 #${payload.issueNumber}`
      : '무제한 연습';
  els.finalTitle.textContent =
    payload.totalKm >= MOON_DISTANCE_KM ? '🌕 달 착륙 성공!' : '비행 완료!';
  els.finalMilestone.textContent = payload.milestone;
  els.finalTotalKm.textContent = `${payload.totalKm.toLocaleString('ko-KR')} km`;
  els.finalPercentile.textContent = `일일 추정 ${estimateDailyPercentile(payload.totalKm)}`;

  els.finalSummaryList.innerHTML = '';
  payload.results.forEach((r, idx) => {
    const row = document.createElement('div');
    row.className = 'summary-row';

    const icon = document.createElement('span');
    icon.textContent = r.emoji;

    const qText = document.createElement('span');
    qText.className = 'summary-q';
    qText.textContent = `${idx + 1}. ${r.prompt}`;

    const aText = document.createElement('span');
    aText.className = 'summary-ans';
    aText.textContent =
      r.km > 0 ? `${r.answer} (+${r.km.toLocaleString('ko-KR')})` : `${r.answer} (0)`;

    row.append(icon, qText, aText);
    els.finalSummaryList.appendChild(row);
  });

  els.copyShareBtn.textContent = '결과 복사하기';
  openModal(els.finalResult);
}

function renderProfileModal() {
  const profile = getProfile();
  const stats = getStats();

  els.nicknameInput.value = profile.nickname || '';
  els.statGames.textContent = String(stats.gamesPlayed);
  els.statStreak.textContent = String(stats.currentStreak);
  els.statMaxStreak.textContent = String(stats.maxStreak);
  els.statBestKm.textContent = stats.bestKm.toLocaleString('ko-KR');

  const tiers = [
    { key: 'legend', label: '🟪 전설', color: '#c77dff' },
    { key: 'rare', label: '🟦 희귀', color: '#4ee2ff' },
    { key: 'uncommon', label: '🟩 특이', color: '#57e389' },
    { key: 'common', label: '🟨 보통', color: '#ffd166' },
    { key: 'basic', label: '🟧 흔함', color: '#ff9f5a' },
    { key: 'miss', label: '⬛ 초과', color: '#6c7499' }
  ];
  const maxCount = Math.max(1, ...tiers.map((t) => stats.tierCounts[t.key] || 0));

  els.tierBars.innerHTML = '';
  for (const t of tiers) {
    const count = stats.tierCounts[t.key] || 0;
    const row = document.createElement('div');
    row.className = 'tier-bar-row';

    const lbl = document.createElement('span');
    lbl.textContent = t.label;

    const track = document.createElement('div');
    track.className = 'tier-bar-track';
    const fill = document.createElement('div');
    fill.className = 'tier-bar-fill';
    fill.style.width = `${Math.round((count / maxCount) * 100)}%`;
    fill.style.background = t.color;
    track.appendChild(fill);

    const num = document.createElement('span');
    num.style.textAlign = 'right';
    num.textContent = String(count);

    row.append(lbl, track, num);
    els.tierBars.appendChild(row);
  }

  els.recentHistory.innerHTML = '';
  if (!stats.history.length) {
    const empty = document.createElement('p');
    empty.className = 'helper-hint';
    empty.textContent = '아직 완료한 비행 기록이 없습니다.';
    els.recentHistory.appendChild(empty);
  } else {
    for (const h of stats.history.slice(0, 6)) {
      const item = document.createElement('div');
      item.className = 'history-item';

      const left = document.createElement('span');
      left.textContent =
        h.mode === 'daily'
          ? `#${h.issueNumber} (${h.dateKey})`
          : `연습 (${h.dateKey})`;

      const right = document.createElement('span');
      right.textContent = `${h.grid} · ${h.totalKm.toLocaleString('ko-KR')} km`;

      item.append(left, right);
      els.recentHistory.appendChild(item);
    }
  }
}

async function copyShareResult() {
  if (!state.lastFinishedPayload) return;
  const profile = getProfile();
  const text = buildShareText({
    ...state.lastFinishedPayload,
    nickname: profile.nickname
  });

  try {
    await navigator.clipboard.writeText(text);
    els.copyShareBtn.textContent = '복사 완료! 📋';
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    els.copyShareBtn.textContent = '복사 완료! 📋';
  }
  soundFX.playClick();
}

function toggleFullscreen() {
  soundFX.playClick();
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

function exitToHome() {
  clearRoundTimer();
  closeModal(els.finalResult);
  stage.resetToGround();
  showScreen('home');
  updateHomeBanner();
}

function bindEvents() {
  window.addEventListener('resize', () => stage.resize());

  els.fsBtn.addEventListener('click', toggleFullscreen);
  els.soundBtn.addEventListener('click', () => {
    const next = saveSettings({ muted: !getSettings().muted });
    syncSoundUI();
    if (!next.muted) soundFX.playClick();
  });

  els.meBtn.addEventListener('click', () => {
    soundFX.playClick();
    renderProfileModal();
    openModal(els.profileModal);
  });

  els.startBtn.addEventListener('click', () => startGame('daily'));
  els.unlimitedBtn.addEventListener('click', () => startGame('unlimited'));
  els.infoBtn.addEventListener('click', () => {
    soundFX.playClick();
    openModal(els.infoModal);
  });

  els.quitBtn.addEventListener('click', () => {
    soundFX.playClick();
    exitToHome();
  });

  // Korean IME-safe Enter handling
  els.answerInput.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAnswerSubmit();
    }
  });

  els.answerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleAnswerSubmit();
  });

  els.passBtn.addEventListener('click', () => {
    handleRoundMiss('패스');
  });

  els.nextQuestionBtn.addEventListener('click', advanceRound);

  els.copyShareBtn.addEventListener('click', copyShareResult);
  els.finalUnlimitedBtn.addEventListener('click', () => startGame('unlimited'));
  els.finalProfileBtn.addEventListener('click', () => {
    closeModal(els.finalResult);
    renderProfileModal();
    openModal(els.profileModal);
  });
  els.finalHomeBtn.addEventListener('click', exitToHome);

  els.saveNicknameBtn.addEventListener('click', () => {
    const nick = els.nicknameInput.value.trim() || '익명 우주인';
    saveProfile({ nickname: nick });
    els.nicknameInput.value = nick;
    soundFX.playClick();
    els.saveNicknameBtn.textContent = '저장됨';
    setTimeout(() => {
      els.saveNicknameBtn.textContent = '저장';
    }, 1000);
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundFX.playClick();
      const targetId = btn.getAttribute('data-close');
      closeModal($(targetId));
    });
  });

  [els.profileModal, els.infoModal].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        closeModal(backdrop);
      }
    });
  });
}

function startMidnightTicker() {
  setInterval(() => {
    const info = getKstDateInfo();
    if (info.dateKey !== state.dateInfo.dateKey) {
      updateHomeBanner();
    }
    if (!els.finalResult.classList.contains('hidden')) {
      els.nextResetText.textContent = `다음 오늘의 더높이까지 ${formatCountdown(info.msUntilMidnight)}`;
    }
  }, 1000);
}

function init() {
  syncSoundUI();
  updateHomeBanner();
  bindEvents();
  startMidnightTicker();
  stage.start();
}

init();
