

import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.13.0/firebase-app.js';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  signInAnonymously,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/12.13.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  where,
  limit,
  onSnapshot,
  getDocs,
  serverTimestamp,
  increment
} from 'https://www.gstatic.com/firebasejs/12.13.0/firebase-firestore.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

await setPersistence(auth, browserLocalPersistence);

const $ = (id) => document.getElementById(id);

const topNav = $('topNav');
const authView = $('authView');
const playView = $('playView');
const leaderboardView = $('leaderboardView');
const statsView = $('statsView');
const profileView = $('profileView');
const aboutView = $('aboutView');

const authStatus = $('authStatus');
const nicknameForm = $('nicknameForm');
const nicknameInput = $('nicknameInput');
const nicknameColor = $('nicknameColor');

const navTabs = [...document.querySelectorAll('.nav-tab')];
const navProfilePill = $('navProfilePill');

const gameStage = $('gameStage');
const gameButton = $('gameButton');
const stageCopy = $('stageCopy');
const feedbackZone = $('feedbackZone');
const feedbackMain = $('feedbackMain');
const feedbackSub = $('feedbackSub');
const feedbackKicker = document.querySelector('.feedback-kicker');
const ghostPbValue = $('ghostPbValue');
const sessionRecap = $('sessionRecap');
const sessionAvg = $('sessionAvg');
const sessionBest = $('sessionBest');
const sessionConsistency = $('sessionConsistency');
const aimModeToggle = $('aimModeToggle');
const feedbackAgainBtn = $('feedbackAgainBtn');
const lastResult = $('lastResult');
const bestResult = $('bestResult');
const tooSlowIndicator = $('tooSlowIndicator');

const leaderNickFull = $('leaderNickFull');
const leaderTimeFull = $('leaderTimeFull');
const leaderboardListFull = $('leaderboardListFull');

const statsBestTime = $('statsBestTime');
const statsAvgTime = $('statsAvgTime');
const statsWorstTime = $('statsWorstTime');
const statsAttempts = $('statsAttempts');
const statsRank = $('statsRank');
const statsSuccess = $('statsSuccess');
const statsMedianTime = $('statsMedianTime');
const statsSpread = $('statsSpread');
const focusModeToggle = $('focusModeToggle');
const focusModeState = $('focusModeState');
const hapticsToggle = $('hapticsToggle');
const hapticsState = $('hapticsState');
const exportStatsBtn = $('exportStatsBtn');

const profileNickname = $('profileNickname');
const profileNicknameColorPreview = $('profileNicknameColorPreview');

let currentUser = null;
let profile = null;
let leaderboard = [];
let currentView = 'auth';
let leaderboardUnsub = null;
let waitTimer = null;
let startTime = 0;
let phase = 'idle';
let currentDifficulty = 'easy';
let comboCount = 0;
let sessionHighestCombo = 0;
let dailyChallenge = null;
let recentTimes = [];
let sessionTimes = [];
let isAimMode = false;
let focusModeEnabled = false;
let hapticsEnabled = true;
try { hapticsEnabled = localStorage.getItem('rashreflex_haptics') !== 'off'; } catch {}
let badgeState = { pbCount: 0, unlocked: [], latest: '' };
let isEditingProfile = false;

let waitingSound = null;
let greenClickSound = null;
let failSound = null;

function setStatus(message) {
  if (authStatus) authStatus.textContent = message;
}

function triggerHaptic(pattern) {
  if (!hapticsEnabled || typeof navigator.vibrate !== 'function') return;
  navigator.vibrate(pattern);
}

function setFocusMode(enabled) {
  focusModeEnabled = Boolean(enabled);
  document.body.classList.toggle('rr-focus-mode', focusModeEnabled);
  if (focusModeToggle) {
    focusModeToggle.classList.toggle('active', focusModeEnabled);
    focusModeToggle.setAttribute('aria-pressed', String(focusModeEnabled));
  }
  if (focusModeState) focusModeState.textContent = focusModeEnabled ? 'ON' : 'OFF';
}

function setHapticsEnabled(enabled) {
  hapticsEnabled = Boolean(enabled);
  try { localStorage.setItem('rashreflex_haptics', hapticsEnabled ? 'on' : 'off'); } catch {}
  if (hapticsToggle) {
    hapticsToggle.classList.toggle('active', hapticsEnabled);
    hapticsToggle.setAttribute('aria-pressed', String(hapticsEnabled));
  }
  if (hapticsState) hapticsState.textContent = hapticsEnabled ? 'ON' : 'OFF';
}

function escapeNickname(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 20);
}

function formatMs(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
  return `${Math.round(ms)} ms`;
}

function formatDate(value) {
  if (!value) return '—';
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }).format(date);
}

function clearWaitTimer() {
  if (waitTimer) {
    clearTimeout(waitTimer);
    waitTimer = null;
  }
}

function createSound(src, { loop = false, volume = 1 } = {}) {
  const audio = new Audio(src);
  audio.preload = 'auto';
  audio.loop = loop;
  audio.volume = volume;
  return audio;
}

function stopSound(audio) {
  if (!audio) return;
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch (error) {
    console.warn('Unable to stop sound:', error);
  }
}

function playSound(audio) {
  if (!audio) return;
  try {
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise?.catch) {
      playPromise.catch(() => {});
    }
  } catch (error) {
    console.warn('Unable to play sound:', error);
  }
}

function stopAllGameSounds() {
  stopSound(waitingSound);
  stopSound(greenClickSound);
  stopSound(failSound);
}

function ensureGameSounds() {
  waitingSound = waitingSound || createSound('waiting.mp3', { loop: true, volume: 0.75 });
  greenClickSound = greenClickSound || createSound('green-click.mp3', { volume: 0.85 });
  failSound = failSound || createSound('fail.mp3', { volume: 0.85 });
}

function triggerFailFlash() {
  const flash = document.getElementById('failFlash');
  if (!flash) return;
  flash.classList.remove('active');
  void flash.offsetWidth;
  flash.classList.add('active');
  setTimeout(() => flash.classList.remove('active'), 600);
}

function triggerPBCeremony() {
  const flash = document.getElementById('pbFlash');
  if (flash) {
    flash.classList.remove('active');
    void flash.offsetWidth;
    flash.classList.add('active');
    setTimeout(() => flash.classList.remove('active'), 1000);
  }
  if (feedbackMain) {
    feedbackMain.classList.add('pb-glow');
    setTimeout(() => feedbackMain.classList.remove('pb-glow'), 1200);
  }
}

function triggerPerfectFlash() {
  if (!gameStage) return;
  gameStage.classList.remove('perfect-hit');
  void gameStage.offsetWidth;
  gameStage.classList.add('perfect-hit');
}

function startFakeCue() {
  if (!gameStage || phase !== 'waiting') return;
  gameStage.classList.add('fake-cue');
  setTimeout(() => gameStage.classList.remove('fake-cue'), 130);
}

const TOO_SOON_MESSAGES = [
  'JUMPED THE GUN',
  'TOO EAGER',
  'NOT YET!',
  'PATIENCE!',
  'WAIT FOR GREEN',
];

function getTooLateMessage(timeMs) {
  if (timeMs < 700) return { main: 'SO CLOSE', sub: `${Math.round(timeMs)}ms — only ${Math.round(timeMs - 600)}ms over. You were right there.` };
  if (timeMs < 900) return { main: 'TOO SLOW', sub: `${Math.round(timeMs)}ms. The limit is 600ms. Close though.` };
  if (timeMs < 1200) return { main: 'WAY TOO SLOW', sub: `${Math.round(timeMs)}ms? You can do better.` };
  if (timeMs < 1800) return { main: 'ARE YOU ASLEEP?', sub: `${Math.round(timeMs)}ms. The limit is 600ms. Wake up.` };
  return { main: 'HELLO?? 👋', sub: `${Math.round(timeMs)}ms. Anyone home?` };
}

const TIERS = [
  { name: 'RASH ELITE',      maxMs: 150,      color: '#ff00ff', glow: 'rgba(255,0,255,0.8)',    description: 'You are in the top 1% of all players.' },
  { name: 'DIAMOND REFLEX',  maxMs: 200,      color: '#b9f2ff', glow: 'rgba(0,255,247,0.7)',    description: 'Elite reaction speed. Genuinely fast.' },
  { name: 'PLATINUM STRIKE', maxMs: 250,      color: '#e5e4e2', glow: 'rgba(229,228,226,0.6)',  description: 'Among the fastest on the board.' },
  { name: 'GOLD FLASH',      maxMs: 350,      color: '#FFD700', glow: 'rgba(255,215,0,0.7)',    description: 'Sharp and consistent. Above average.' },
  { name: 'SILVER SNAP',     maxMs: 500,      color: '#C0C0C0', glow: 'rgba(192,192,192,0.5)',  description: 'Above average reflexes. Keep pushing.' },
  { name: 'COPPER NERVE',    maxMs: 700,      color: '#cd7f32', glow: 'rgba(205,127,50,0.5)',   description: 'Getting there. Keep clicking.' },
  { name: 'IRON REFLEX',     maxMs: Infinity, color: '#708090', glow: 'rgba(112,128,144,0.4)',  description: 'Everyone starts somewhere.' },
];

function getTier(bestTimeMs) {
  if (typeof bestTimeMs !== 'number') return null;
  return TIERS.find(t => bestTimeMs < t.maxMs) || TIERS[TIERS.length - 1];
}

function applyTierToElement(el, tier) {
  if (!el) return;
  if (!tier) { el.textContent = '—'; el.style.color = ''; el.style.textShadow = ''; return; }
  el.textContent = tier.name;
  el.style.color = tier.color;
  el.style.textShadow = `0 0 15px ${tier.glow}`;
}

let tierPromotionTimer = null;

function dismissTierPromotion() {
  const overlay = document.getElementById('tierPromotion');
  if (!overlay) return;
  overlay.classList.remove('active');
  setTimeout(() => overlay.classList.add('hidden'), 380);
}

function triggerTierPromotion(tier) {
  const overlay = document.getElementById('tierPromotion');
  const nameEl = document.getElementById('tierPromotionName');
  const descEl = document.getElementById('tierPromotionDesc');
  const threshEl = document.getElementById('tierPromotionThreshold');
  if (!overlay || !nameEl || !descEl) return;

  nameEl.textContent = tier.name;
  nameEl.style.color = tier.color;
  nameEl.style.textShadow = `0 0 30px ${tier.glow}, 0 0 60px ${tier.glow}`;
  descEl.textContent = tier.description;

  const nextTierIndex = TIERS.indexOf(tier) - 1;
  if (threshEl) {
    if (nextTierIndex >= 0) {
      threshEl.textContent = `Next tier: ${TIERS[nextTierIndex].name} (sub-${TIERS[nextTierIndex].maxMs}ms)`;
    } else {
      threshEl.textContent = 'You have reached the highest tier.';
    }
  }

  overlay.classList.remove('hidden');
  void overlay.offsetWidth;
  overlay.classList.add('active');

  clearTimeout(tierPromotionTimer);
  tierPromotionTimer = setTimeout(() => dismissTierPromotion(), 5000);
}

function checkAndTriggerTierPromotion(oldBestMs, newBestMs) {
  const oldTier = getTier(oldBestMs);
  const newTier = getTier(newBestMs);
  if (!oldTier || !newTier) return;
  if (oldTier.name !== newTier.name) {
    setTimeout(() => triggerTierPromotion(newTier), 900);
  }
}

function getTodayDateStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDailyChallengeTarget(dateStr) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (Math.imul(31, hash) + dateStr.charCodeAt(i)) | 0;
  }
  return 200 + Math.abs(hash) % 131;
}

async function loadDailyChallenge() {
  const dateStr = getTodayDateStr();
  const target = getDailyChallengeTarget(dateStr);
  try {
    const ref = doc(db, 'dailyChallenges', dateStr);
    const snap = await getDoc(ref);
    const completionCount = snap.exists() ? (snap.data().completionCount || 0) : 0;
    dailyChallenge = { target, completionCount, dateStr };
  } catch (e) {
    dailyChallenge = { target, completionCount: 0, dateStr };
  }
  renderDailyChallengeCard();
}

function renderDailyChallengeCard() {
  const card = document.getElementById('dailyChallengeCard');
  if (!card || !dailyChallenge) return;

  const alreadyCompleted = profile?.dailyChallengeDate === dailyChallenge.dateStr;
  const targetEl = document.getElementById('dcTarget');
  const completionsEl = document.getElementById('dcCompletions');
  const statusEl = document.getElementById('dcStatus');

  if (targetEl) targetEl.textContent = `sub-${dailyChallenge.target}ms`;
  if (completionsEl) {
    const n = dailyChallenge.completionCount;
    completionsEl.textContent = `${n} player${n !== 1 ? 's' : ''} completed today`;
  }
  if (statusEl) {
    statusEl.textContent = alreadyCompleted ? '✓ DONE' : 'ACTIVE';
    statusEl.className = `dc-status ${alreadyCompleted ? 'dc-done' : 'dc-active'}`;
  }

  card.classList.remove('hidden');
}

function showDCToast() {
  const toast = document.getElementById('dcToast');
  if (!toast) return;
  toast.classList.remove('hidden', 'dc-toast-out');
  void toast.offsetWidth;
  toast.classList.add('dc-toast-in');
  setTimeout(() => {
    toast.classList.remove('dc-toast-in');
    toast.classList.add('dc-toast-out');
    setTimeout(() => toast.classList.add('hidden'), 420);
  }, 3500);
}

async function checkDailyChallengeCompletion(timeMs) {
  if (!dailyChallenge || !currentUser || !profile?.nickname) return;
  if (profile.dailyChallengeDate === dailyChallenge.dateStr) return;
  if (timeMs >= dailyChallenge.target) return;

  try {
    const ref = doc(db, 'dailyChallenges', dailyChallenge.dateStr);
    await setDoc(ref, {
      completionCount: increment(1),
      target: dailyChallenge.target,
      updatedAt: serverTimestamp()
    }, { merge: true });

    await persistProfilePatch({ dailyChallengeDate: dailyChallenge.dateStr });

    const lbRef = doc(db, 'leaderboard', currentUser.uid);
    await setDoc(lbRef, { dailyChallengeDate: dailyChallenge.dateStr }, { merge: true });

    dailyChallenge.completionCount++;
    renderDailyChallengeCard();
    showDCToast();
  } catch (e) {
    console.error('Daily challenge update failed:', e);
  }
}

function setStageState(state) {
  if (!gameStage) return;
  gameStage.classList.remove('idle', 'waiting', 'go');
  gameStage.classList.add(state);
}

function loadRecentTimes() {
  if (!currentUser) return;
  try {
    const raw = localStorage.getItem(`rashreflex_recent_${currentUser.uid}`);
    recentTimes = raw ? JSON.parse(raw).slice(-20) : [];
  } catch { recentTimes = []; }
  renderSparkline();
}

function pushRecentTime(timeMs) {
  if (!currentUser) return;
  recentTimes.push(timeMs);
  if (recentTimes.length > 20) recentTimes = recentTimes.slice(-20);
  try {
    localStorage.setItem(`rashreflex_recent_${currentUser.uid}`, JSON.stringify(recentTimes));
  } catch {}
  renderSparkline();
}

function updateRecentSummary(times = recentTimes) {
  const values = times.filter((value) => typeof value === 'number' && Number.isFinite(value) && value > 0);
  if (!values.length) {
    if (statsMedianTime) statsMedianTime.textContent = '—';
    if (statsSpread) statsSpread.textContent = '—';
    return;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const spread = sorted[sorted.length - 1] - sorted[0];
  if (statsMedianTime) statsMedianTime.textContent = formatMs(median);
  if (statsSpread) statsSpread.textContent = Math.round(spread) + ' ms';
}

function renderSparkline() {
  const container = document.getElementById('sparklineContainer');
  if (!container) return;

  const times = recentTimes.filter(t => typeof t === 'number' && t > 0);
  updateRecentSummary(times);
  if (times.length < 2) {
    container.innerHTML = '<p class="sparkline-empty">Play a few rounds to see your trend.</p>';
    return;
  }

  const W = 300, H = 72, PAD = 10;
  const minV = Math.min(...times);
  const maxV = Math.max(...times);
  const range = maxV - minV || 1;

  const pts = times.map((t, i) => {
    const x = PAD + (i / (times.length - 1)) * (W - PAD * 2);
    const y = PAD + ((maxV - t) / range) * (H - PAD * 2);
    return [x, y];
  });

  const n = times.length;
  const half = Math.max(1, Math.floor(n / 2));
  const avgFirst = times.slice(0, half).reduce((a, b) => a + b, 0) / half;
  const avgLast = times.slice(half).reduce((a, b) => a + b, 0) / Math.max(1, n - half);
  const improving = avgLast < avgFirst;
  const lineColor = improving ? '#00ff41' : '#ff6b6b';
  const polyline = pts.map(([x, y]) => `${x},${y}`).join(' ');
  const last = pts[pts.length - 1];

  container.innerHTML = `
    <svg width="100%" viewBox="0 0 ${W} ${H}" class="sparkline-svg" preserveAspectRatio="none">
      <defs>
        <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="${lineColor}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <polyline points="${polyline} ${W - PAD},${H} ${PAD},${H}" fill="url(#sparkGrad)" stroke="none"/>
      <polyline points="${polyline}" fill="none" stroke="${lineColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      ${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === pts.length - 1 ? '4' : '2'}" fill="${lineColor}" opacity="${i === pts.length - 1 ? '1' : '0.35'}"/>`).join('')}
      <circle cx="${last[0]}" cy="${last[1]}" r="7" fill="none" stroke="${lineColor}" stroke-width="1.5" opacity="0.45"/>
    </svg>
    <div class="sparkline-footer">
      <span class="sparkline-stat"><span class="sparkline-stat-label">Best</span>${formatMs(Math.min(...times))}</span>
      <span class="sparkline-trend" style="color:${lineColor}">${improving ? '↓ Improving' : '↑ Slower'}</span>
      <span class="sparkline-stat"><span class="sparkline-stat-label">Last</span>${formatMs(times[times.length - 1])}</span>
    </div>
  `;
}


function badgeStorageKey() {
  return currentUser ? `rashreflex_badges_${currentUser.uid}` : null;
}

function saveBadgeState() {
  const key = badgeStorageKey();
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(badgeState)); } catch {}
}

function renderBadgeUnlock() {
  const badge = $('badgeUnlock');
  const label = $('badgeUnlockText');
  if (!badge || !label) return;
  if (!badgeState.latest) {
    badge.classList.add('hidden');
    return;
  }
  label.textContent = badgeState.latest;
  badge.classList.remove('hidden');
}

function loadBadgeState() {
  badgeState = { pbCount: 0, unlocked: [], latest: '' };
  const key = badgeStorageKey();
  if (key) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && typeof saved === 'object') {
        badgeState.pbCount = Number.isFinite(saved.pbCount) ? Math.max(0, saved.pbCount) : 0;
        badgeState.unlocked = Array.isArray(saved.unlocked)
          ? saved.unlocked.filter((item) => typeof item === 'string').slice(0, 20)
          : [];
        badgeState.latest = typeof saved.latest === 'string' ? saved.latest : '';
      }
    } catch {}
  }
  renderBadgeUnlock();
}

function unlockBadge(id, label) {
  if (badgeState.unlocked.includes(id)) return;
  badgeState.unlocked.push(id);
  badgeState.latest = label;
  saveBadgeState();
  renderBadgeUnlock();
}

function checkStreakBadges() {
  if (comboCount === 3) unlockBadge('streak-3', '3 IN A ROW · FIRST STREAK');
  if (comboCount === 5) unlockBadge('streak-5', '5 IN A ROW · HOT STREAK');
  if (comboCount === 10) unlockBadge('streak-10', '10 IN A ROW · UNSTOPPABLE');
}

function registerPersonalBestBadge() {
  badgeState.pbCount += 1;
  if (badgeState.pbCount >= 3) {
    unlockBadge('pb-3', 'RECORD BREAKER · 3 PERSONAL BESTS');
  } else {
    saveBadgeState();
  }
}

function exportRecentStats() {
  const values = recentTimes.filter((value) => typeof value === 'number' && Number.isFinite(value) && value > 0);
  if (!values.length) {
    setStatus('Play a few rounds before exporting your trend.');
    return;
  }
  const rows = ['attempt,reaction_ms', ...values.map((value, index) => (index + 1) + ',' + Math.round(value))];
  const blob = new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'rash-reflex-' + getTodayDateStr() + '.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus('Recent reaction history exported as CSV.');
}

function renderSessionRecap(times) {
  if (!sessionRecap || !Array.isArray(times) || times.length < 5) return;
  const average = times.reduce((sum, value) => sum + value, 0) / times.length;
  const best = Math.min(...times);
  const meanDeviation = times.reduce((sum, value) => sum + Math.abs(value - average), 0) / times.length;
  if (sessionAvg) sessionAvg.textContent = formatMs(average);
  if (sessionBest) sessionBest.textContent = formatMs(best);
  if (sessionConsistency) sessionConsistency.textContent = `±${Math.round(meanDeviation)} ms`;
  sessionRecap.classList.remove('hidden');
}

function updateGhostPb(resultMs = null, previousBestMs = undefined) {
  if (!ghostPbValue) return;
  const best = previousBestMs === undefined
    ? (typeof profile?.bestTimeMs === 'number' ? profile.bestTimeMs : null)
    : previousBestMs;
  if (typeof resultMs === 'number') {
    if (best === null) ghostPbValue.textContent = 'FIRST RECORD';
    else if (resultMs < best) ghostPbValue.textContent = `−${Math.round(best - resultMs)} MS`;
    else if (resultMs === best) ghostPbValue.textContent = 'MATCHED PB';
    else ghostPbValue.textContent = `+${Math.round(resultMs - best)} MS`;
    return;
  }
  ghostPbValue.textContent = best === null ? 'SET A RECORD' : formatMs(best).toUpperCase();
}

function placeAimTarget() {
  if (!isAimMode || !gameButton) return;
  const x = 19 + Math.random() * 62;
  const y = 48 + Math.random() * 28;
  gameButton.style.left = `${x.toFixed(1)}%`;
  gameButton.style.top = `${y.toFixed(1)}%`;
}

function syncAimModeUi() {
  if (gameStage) gameStage.classList.toggle('aim-mode', isAimMode);
  if (aimModeToggle) {
    aimModeToggle.classList.toggle('active', isAimMode);
    aimModeToggle.setAttribute('aria-pressed', String(isAimMode));
  }
  const state = $('aimModeState');
  if (state) state.textContent = isAimMode ? 'ON' : 'OFF';
  if (isAimMode) placeAimTarget();
  else if (gameButton) {
    gameButton.style.removeProperty('left');
    gameButton.style.removeProperty('top');
  }
}

function getDifficultyConfig(difficulty) {
  const configs = {
    easy: { waitMin: 800, waitMax: 1500, name: 'EASY', color: '#00ff41' },
    medium: { waitMin: 500, waitMax: 1200, name: 'MEDIUM', color: '#ffa500' },
    hard: { waitMin: 300, waitMax: 1000, name: 'HARD', color: '#ff3333' }
  };
  return configs[difficulty] || configs.easy;
}

function updateComboDisplay() {
  const comboElement = document.getElementById('comboValue');
  const comboDisplay = document.getElementById('comboDisplay');
  if (!comboElement || !comboDisplay) return;

  comboElement.textContent = comboCount;
  comboDisplay.classList.remove('combo-break', 'milestone', 'tier-5', 'tier-10', 'tier-20');

  if (comboCount >= 20) {
    comboDisplay.classList.add('tier-20');
  } else if (comboCount >= 10) {
    comboDisplay.classList.add('tier-10');
  } else if (comboCount >= 5) {
    comboDisplay.classList.add('tier-5');
  }

  if (comboCount > 0 && comboCount % 5 === 0) {
    comboDisplay.classList.add('milestone');
  }

  if (gameStage) {
    gameStage.classList.remove('combo-tier-5', 'combo-tier-10', 'combo-tier-20');
    if (comboCount >= 20) gameStage.classList.add('combo-tier-20');
    else if (comboCount >= 10) gameStage.classList.add('combo-tier-10');
    else if (comboCount >= 5) gameStage.classList.add('combo-tier-5');
  }
}

function breakCombo() {
  const previousCombo = comboCount;
  if (previousCombo > 0) {
    const comboDisplay = document.getElementById('comboDisplay');
    if (comboDisplay) {
      comboDisplay.classList.add('combo-break');
      setTimeout(() => comboDisplay.classList.remove('combo-break'), 400);
    }
    if (previousCombo >= 10 && gameStage) {
      gameStage.classList.add('combo-shatter');
      setTimeout(() => gameStage.classList.remove('combo-shatter'), 500);
    }
  }
  comboCount = 0;
  updateComboDisplay();
}

function showView(view) {
  if (view !== 'play' && focusModeEnabled) setFocusMode(false);
  if (authView) authView.classList.toggle('hidden', view !== 'auth');
  if (playView) playView.classList.toggle('hidden', view !== 'play');
  if (leaderboardView) leaderboardView.classList.toggle('hidden', view !== 'leaderboard');
  if (statsView) statsView.classList.toggle('hidden', view !== 'stats');
  if (profileView) profileView.classList.toggle('hidden', view !== 'profile');
  if (aboutView) aboutView.classList.toggle('hidden', view !== 'about');
  if (topNav) topNav.classList.toggle('hidden', view === 'auth');

  currentView = view;

  navTabs.forEach((btn) => btn.classList.remove('active'));
  const activeTab = document.querySelector(`[data-view="${view}"]`);
  if (activeTab) activeTab.classList.add('active');
}

function resetGameStage() {
  clearWaitTimer();
  stopAllGameSounds();
  const _rpf = document.getElementById('pressureFill');
  if (_rpf) { _rpf.style.transition = 'none'; _rpf.style.width = '0%'; }
  phase = 'idle';
  setStageState('idle');

  if (feedbackZone) {
    feedbackZone.classList.add('hidden');
    feedbackZone.classList.remove('record-break', 'too-soon');
  }

  // Remove share row when resetting
  const shareRow = document.getElementById('shareRow');
  if (shareRow) shareRow.remove();

  if (sessionRecap) sessionRecap.classList.add('hidden');
  syncAimModeUi();

  if (stageCopy) {
    stageCopy.innerHTML = isAimMode
      ? '<span class="stage-index">AIM MODE / READY</span><h3>Find the target.</h3><p>Wait for green, then hit the marked target.</p>'
      : '<h3>Click to get started</h3><p>Wait for the screen to turn green. Click too early and you will have to restart.</p>';
  }

  if (gameButton) {
    gameButton.textContent = isAimMode ? 'START' : 'Click to get started';
    gameButton.disabled = false;
    gameButton.classList.remove('hidden');
  }
}

async function ensureUserDoc(user) {
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    const fresh = {
      uid: user.uid,
      email: user.email || '',
      provider: user.providerData?.[0]?.providerId || 'anonymous',
      nickname: '',
      bestTimeMs: null,
      lastTimeMs: null,
      attempts: 0,
      failedAttempts: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(ref, fresh);
    return fresh;
  }

  return snap.data();
}

async function persistProfilePatch(patch) {
  if (!currentUser) return;

  const ref = doc(db, 'users', currentUser.uid);
  const nextProfile = {
    ...(profile || {}),
    ...patch,
    uid: currentUser.uid,
    email: currentUser.email || profile?.email || '',
    updatedAt: serverTimestamp()
  };

  await setDoc(ref, nextProfile, { merge: true });
  profile = { ...(profile || {}), ...patch };
  return profile;
}

async function syncLeaderboardDoc(timeMs, kind = 'score') {
  if (!currentUser || !profile?.nickname) return;

  const ref = doc(db, 'leaderboard', currentUser.uid);

  if (kind === 'nickname') {
    if (typeof profile.bestTimeMs !== 'number') return;

    await setDoc(
      ref,
      {
        uid: currentUser.uid,
        nickname: profile.nickname,
        nicknameColor: profile.nicknameColor || '#E8B923',
        bestTimeMs: profile.bestTimeMs,
        lastTimeMs: profile.lastTimeMs ?? profile.bestTimeMs,
        averageTimeMs: profile.averageTimeMs || profile.bestTimeMs,
        attempts: profile.attempts ?? 0,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    return;
  }

  const prevBest = typeof profile.bestTimeMs === 'number' ? profile.bestTimeMs : null;
  const newBest = prevBest === null ? timeMs : Math.min(prevBest, timeMs);
  const attempts = profile.attempts ?? 1;
  const prevAvg = typeof profile.averageTimeMs === 'number' ? profile.averageTimeMs : null;
  const newAvg = prevAvg === null ? timeMs : (prevAvg * (attempts - 1) + timeMs) / attempts;

  await setDoc(
    ref,
    {
      uid: currentUser.uid,
      nickname: profile.nickname,
      nicknameColor: profile.nicknameColor || '#E8B923',
      bestTimeMs: newBest,
      lastTimeMs: timeMs,
      averageTimeMs: newAvg,
      attempts,
      updatedAt: serverTimestamp(),
      createdAt: profile.createdAt || serverTimestamp()
    },
    { merge: true }
  );

  profile.bestTimeMs = newBest;
  profile.lastTimeMs = timeMs;
  profile.averageTimeMs = newAvg;
  profile.attempts = attempts;
}

async function saveNickname(rawNickname, rawColor) {
  const nickname = escapeNickname(rawNickname);
  if (!nickname) throw new Error('Nickname cannot be empty.');

  const nicknameColor = rawColor || '#E8B923';
  await persistProfilePatch({ nickname, nicknameColor });

  if (typeof profile?.bestTimeMs === 'number') {
    await syncLeaderboardDoc(profile.bestTimeMs, 'nickname');
  }
}

function safePlayerColor(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : '#D7FF45';
}
function createLeaderboardRow(row, index) {
  const li = document.createElement('li');
  const isYou = Boolean(currentUser && row.id === currentUser.uid);
  li.className = 'leaderboard-row' + (index === 0 ? ' top-rank-1' : '') + (isYou ? ' is-you' : '');
  const left = document.createElement('div'); left.className = 'lb-left';
  const rank = document.createElement('span'); rank.className = 'rank' + (index < 3 ? ' rank-' + (index + 1) : ''); rank.textContent = '#' + (index + 1);
  const nickname = document.createElement('span'); nickname.className = 'nick'; nickname.style.color = safePlayerColor(row.nicknameColor); nickname.textContent = row.nickname || 'Anonymous';
  if (row.dailyChallengeDate === getTodayDateStr()) { const badge = document.createElement('span'); badge.className = 'lb-daily-badge'; badge.title = "Completed today's challenge"; badge.textContent = '✦'; nickname.appendChild(badge); }
  if (isYou) { const you = document.createElement('span'); you.className = 'lb-you-tag'; you.textContent = 'YOU'; nickname.appendChild(you); }
  left.append(rank, nickname);
  const right = document.createElement('div'); right.className = 'lb-right';
  const best = document.createElement('div'); best.className = 'lb-metric'; const bestLabel = document.createElement('span'); bestLabel.textContent = 'BEST'; const bestValue = document.createElement('strong'); bestValue.textContent = formatMs(row.bestTimeMs); best.append(bestLabel, bestValue);
  const average = document.createElement('div'); average.className = 'lb-metric'; const avgLabel = document.createElement('span'); avgLabel.textContent = 'AVERAGE'; const avgValue = document.createElement('strong'); avgValue.textContent = formatMs(row.averageTimeMs || row.bestTimeMs); average.append(avgLabel, avgValue);
  right.append(best, average); li.append(left, right); return li;
}
function updatePersonalLeaderboardPosition() {
  const index = currentUser ? leaderboard.findIndex((row) => row.id === currentUser.uid) : -1;
  const mine = index >= 0 ? leaderboard[index] : null;
  const rankEl = document.getElementById('leaderRankMine'), nameEl = document.getElementById('leaderNameMine'), timeEl = document.getElementById('leaderTimeMine');
  if (rankEl) rankEl.textContent = mine ? '#' + (index + 1) + ' / ' + leaderboard.length : 'UNRANKED';
  if (nameEl) { nameEl.textContent = mine?.nickname || profile?.nickname || 'Play a round to appear'; nameEl.style.color = safePlayerColor(mine?.nicknameColor || profile?.nicknameColor); }
  if (timeEl) timeEl.textContent = mine ? formatMs(mine.bestTimeMs) : '—';
  if (leaderNickFull) { leaderNickFull.textContent = leaderboard[0]?.nickname || 'Waiting for a record'; leaderNickFull.style.color = safePlayerColor(leaderboard[0]?.nicknameColor); }
  if (leaderTimeFull) leaderTimeFull.textContent = leaderboard[0] ? formatMs(leaderboard[0].bestTimeMs) : '—';
}
function renderLeaderboard(rows) {
  leaderboard = rows.filter((row) => typeof row.bestTimeMs === 'number' && Number.isFinite(row.bestTimeMs) && row.bestTimeMs > 0).sort((a,b) => a.bestTimeMs-b.bestTimeMs);
  updatePersonalLeaderboardPosition();
  renderLeaderboardFullFromMemory();
}
function renderLeaderboardFullFromMemory() {
  if (!leaderboardListFull) return;
  leaderboardListFull.replaceChildren();
  if (!leaderboard.length) { const empty = document.createElement('li'); empty.className = 'state-row'; empty.textContent = 'No scores yet. Play a round and claim the first spot.'; leaderboardListFull.appendChild(empty); updatePersonalLeaderboardPosition(); return; }
  leaderboard.slice(0,50).forEach((row,index) => leaderboardListFull.appendChild(createLeaderboardRow(row,index)));
  const ownIndex = currentUser ? leaderboard.findIndex((row) => row.id === currentUser.uid) : -1;
  if (ownIndex >= 50) { const divider = document.createElement('li'); divider.className = 'leaderboard-more'; divider.textContent = 'YOUR PLACE'; leaderboardListFull.appendChild(divider); leaderboardListFull.appendChild(createLeaderboardRow(leaderboard[ownIndex],ownIndex)); }
  updatePersonalLeaderboardPosition();
}

function listenLeaderboard() {
  if (leaderboardUnsub) leaderboardUnsub();

  const leaderboardQuery = query(
    collection(db, 'leaderboard'),
    orderBy('bestTimeMs', 'asc')
  );

  leaderboardUnsub = onSnapshot(
    leaderboardQuery,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderLeaderboard(rows);
      if (currentView === 'stats') updateStats().catch(() => {});
    },
    (error) => {
      console.error(error);
      if (leaderboardListFull) leaderboardListFull.innerHTML = '<li style="justify-content:center;color:var(--muted);">Leaderboard unavailable right now.</li>';
    }
  );
}

async function updateStats() {
  if (!currentUser || !profile) return;
  const ref = doc(db, 'leaderboard', currentUser.uid);
  const snap = await getDoc(ref);
  const data = snap.exists() ? snap.data() : null;
  const bestTime = data?.bestTimeMs ?? profile.bestTimeMs ?? null;
  const lastTime = data?.lastTimeMs ?? profile.lastTimeMs ?? null;
  const attempts = profile.attempts ?? data?.attempts ?? 0;
  const averageTime = data?.averageTimeMs ?? profile.averageTimeMs ??
    (typeof bestTime === 'number' && typeof lastTime === 'number' ? (bestTime + lastTime) / 2 : bestTime);
  if (statsBestTime) statsBestTime.textContent = formatMs(bestTime);
  if (statsWorstTime) statsWorstTime.textContent = formatMs(lastTime);
  if (statsAttempts) statsAttempts.textContent = String(attempts);
  if (statsAvgTime) statsAvgTime.textContent = formatMs(averageTime);
  applyTierToElement(document.getElementById('statsTier'), getTier(bestTime));
  if (statsRank) { const rank = leaderboard.findIndex((row) => row.id === currentUser.uid) + 1; statsRank.textContent = typeof bestTime === 'number' && rank > 0 ? '#' + rank + ' of ' + leaderboard.length : '—'; }
}

async function updateProfileView() {
  if (!currentUser || !profile) return;

  if (profileNickname) profileNickname.textContent = profile.nickname || '—';
  if (profileNickname && profile.nicknameColor) profileNickname.style.color = profile.nicknameColor;
  if (profileNicknameColorPreview) {
    profileNicknameColorPreview.style.backgroundColor = safePlayerColor(profile.nicknameColor);
    const initial = document.createElement('span');
    initial.textContent = String(profile.nickname || 'R').trim().charAt(0).toUpperCase() || 'R';
    profileNicknameColorPreview.replaceChildren(initial);
  }

  applyTierToElement(document.getElementById('profileTier'), getTier(profile.bestTimeMs ?? null));

  if (navProfilePill) {
    navProfilePill.textContent = profile.nickname || currentUser.email || '—';
    navProfilePill.style.color = safePlayerColor(profile.nicknameColor);
  }

  if (lastResult) lastResult.textContent = formatMs(profile.lastTimeMs ?? null);
  if (bestResult) bestResult.textContent = formatMs(profile.bestTimeMs ?? null);
  updateGhostPb();

  if (profile.nickname && typeof profile.bestTimeMs === 'number') {
    syncLeaderboardDoc(profile.bestTimeMs, 'nickname').catch(console.error);
  }
}

function getFeedbackMessage(timeMs) {
  if (timeMs < 100) return { main: '🐐 GOAT LEVEL' };
  if (timeMs < 200) return { main: '⚡ INSANE' };
  if (timeMs < 300) return { main: '✓ GOOD' };
  if (timeMs > 700) return { main: '🐢 SLOW' };
  return { main: '✓ NOT BAD' };
}

function getRecordMessage(timeMs, bestTime) {
  if (bestTime === null || bestTime === undefined) return 'First attempt saved to your account.';
  if (timeMs < bestTime) {
    const improvement = Math.round(bestTime - timeMs);
    return `New personal best by ${improvement} ms.`;
  }
  const distance = Math.round(timeMs - bestTime);
  if (distance < 10) return `So close. Only ${distance} ms away from your record.`;
  if (distance < 50) return `${distance} ms away from your best time.`;
  return `Your best remains ${formatMs(bestTime)}.`;
}

// ============================================================
// SHARE BUTTON
// Shows Twitter/X, WhatsApp, and Copy buttons after each round.
// Each player who shares spreads the link automatically.
// ============================================================
function buildShareText(timeMs, tierName) {
  const nick = profile?.nickname || 'I';
  return `${nick} got ${Math.round(timeMs)}ms on Rash Reflex (${tierName}) ⚡ Can you beat me? rashreflex.vercel.app`;
}

function showShareButtons(timeMs) {
  const existing = document.getElementById('shareRow');
  if (existing) existing.remove();

  const tier = getTier(timeMs);
  const tierName = tier ? tier.name : 'IRON REFLEX';
  const shareText = buildShareText(timeMs, tierName);
  const encodedText = encodeURIComponent(shareText);

  const row = document.createElement('div');
  row.id = 'shareRow';
  row.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap;justify-content:center;';

  const btnBase = 'display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:8px;border:none;cursor:pointer;font-size:0.8rem;font-weight:600;font-family:inherit;letter-spacing:0.04em;text-decoration:none;transition:opacity 0.15s;';

  // Twitter/X
  const twitterBtn = document.createElement('a');
  twitterBtn.href = `https://twitter.com/intent/tweet?text=${encodedText}`;
  twitterBtn.target = '_blank';
  twitterBtn.rel = 'noopener noreferrer';
  twitterBtn.style.cssText = btnBase + 'background:#000;color:#fff;';
  twitterBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.737-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg> Share on X';

  // WhatsApp
  const waBtn = document.createElement('a');
  waBtn.href = `https://wa.me/?text=${encodedText}`;
  waBtn.target = '_blank';
  waBtn.rel = 'noopener noreferrer';
  waBtn.style.cssText = btnBase + 'background:#25D366;color:#fff;';
  waBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg> WhatsApp';

  // Copy
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.style.cssText = btnBase + 'background:rgba(255,255,255,0.1);color:#e8edf5;border:1px solid rgba(255,255,255,0.15);';
  copyBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy';

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareText;
      ta.style.cssText = 'position:fixed;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    copyBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Copied!';
    copyBtn.style.background = 'rgba(0,255,65,0.15)';
    copyBtn.style.color = '#00ff41';
    setTimeout(() => {
      copyBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy';
      copyBtn.style.background = 'rgba(255,255,255,0.1)';
      copyBtn.style.color = '#e8edf5';
    }, 2000);
  });

  row.appendChild(twitterBtn);
  row.appendChild(waBtn);
  row.appendChild(copyBtn);

  if (feedbackAgainBtn && feedbackAgainBtn.parentNode) {
    feedbackAgainBtn.parentNode.insertBefore(row, feedbackAgainBtn.nextSibling);
  } else if (feedbackZone) {
    feedbackZone.appendChild(row);
  }
}

async function saveResult(timeMs) {
  if (!currentUser || !profile?.nickname) return;

  const prevBest = typeof profile.bestTimeMs === 'number' ? profile.bestTimeMs : null;
  const bestTimeMs = prevBest === null ? timeMs : Math.min(prevBest, timeMs);
  const attempts = (profile.attempts ?? 0) + 1;

  profile.bestTimeMs = bestTimeMs;
  profile.lastTimeMs = timeMs;
  profile.attempts = attempts;

  await persistProfilePatch({ bestTimeMs, lastTimeMs: timeMs, attempts });
  await syncLeaderboardDoc(timeMs, 'score');

  if (lastResult) lastResult.textContent = formatMs(timeMs);
  if (bestResult) bestResult.textContent = formatMs(bestTimeMs);
}

function startRound() {
  if (!currentUser || !profile?.nickname) return;

  clearWaitTimer();
  phase = 'waiting';

  if (feedbackZone) {
    feedbackZone.classList.add('hidden');
    feedbackZone.classList.remove('record-break');
  }
  if (sessionRecap) sessionRecap.classList.add('hidden');

  setStageState('waiting');

  if (stageCopy) {
    stageCopy.innerHTML = isAimMode
      ? '<span class="stage-index">AIM MODE / LOCK ON</span><h3>Wait for green.</h3><p>The target will move when the signal appears.</p>'
      : '<h3>Red screen</h3><p>Stay calm. Wait for green.</p>';
  }

  if (gameButton) {
    gameButton.textContent = isAimMode ? 'WAIT' : 'Waiting...';
    gameButton.disabled = false;
    gameButton.classList.remove('hidden');
  }

  const config = getDifficultyConfig(currentDifficulty);
  const comboPressure = Math.min(comboCount, 20) / 20;
  const pressureFactor = 1 - comboPressure * 0.45;
  const scaledMin = Math.floor(config.waitMin * pressureFactor);
  const scaledMax = Math.floor(config.waitMax * pressureFactor);
  const delay = Math.floor(scaledMin + Math.random() * (scaledMax - scaledMin));

  const pressureFill = document.getElementById('pressureFill');
  if (pressureFill) {
    pressureFill.style.transition = 'none';
    pressureFill.style.width = '0%';
    void pressureFill.offsetWidth;
    pressureFill.style.transition = `width ${delay}ms linear`;
    pressureFill.style.width = '100%';
  }

  waitTimer = window.setTimeout(() => {
    phase = 'go';
    startTime = performance.now();
    setStageState('go');

    const pf = document.getElementById('pressureFill');
    if (pf) { pf.style.transition = 'none'; pf.style.width = '0%'; }

    if (isAimMode) placeAimTarget();
    if (stageCopy) {
      stageCopy.innerHTML = isAimMode
        ? '<span class="stage-index">AIM MODE / GO</span><h3>Target live.</h3><p>Hit it now.</p>'
        : '<h3>Green screen</h3><p>Click now.</p>';
    }

    if (gameButton) {
      gameButton.textContent = isAimMode ? 'TAP' : 'Click!';
    }
  }, delay);

  const fakeCueChance = comboCount >= 20 ? 0.40 : comboCount >= 10 ? 0.30 : comboCount >= 5 ? 0.22 : 0.15;
  if (Math.random() < fakeCueChance) {
    const fakeAt = Math.floor(delay * (0.35 + Math.random() * 0.3));
    setTimeout(() => startFakeCue(), fakeAt);
  }
}

async function finishRound(timeMs) {
  clearWaitTimer();
  stopAllGameSounds();
  phase = 'result';
  setStageState('idle');

  const prevBestMs = typeof profile?.bestTimeMs === 'number' ? profile.bestTimeMs : null;
  const isPB = prevBestMs === null || timeMs < prevBestMs;

  comboCount++;
  if (comboCount > sessionHighestCombo) sessionHighestCombo = comboCount;
  updateComboDisplay();
  checkStreakBadges();
  updateGhostPb(timeMs, prevBestMs);

  const feedback = getFeedbackMessage(timeMs);
  const recordText = getRecordMessage(timeMs, profile?.bestTimeMs ?? null);

  if (feedbackZone) {
    feedbackZone.classList.remove('hidden');
    feedbackZone.classList.toggle('record-break', isPB);
  }

  if (feedbackMain) feedbackMain.textContent = formatMs(timeMs);
  if (feedbackKicker) feedbackKicker.textContent = timeMs < 150 ? 'PERFECT REFLEX' : 'ROUND COMPLETE';
  if (feedbackSub) feedbackSub.textContent = `${feedback.main}. ${recordText}`;
  if (timeMs < 150) triggerPerfectFlash();
  if (stageCopy) stageCopy.innerHTML = '';
  if (gameButton) gameButton.classList.add('hidden');

  // Show share buttons after every successful round
  showShareButtons(timeMs);

  playSound(greenClickSound);

  if (isPB) {
    registerPersonalBestBadge();
    triggerPBCeremony();
    checkAndTriggerTierPromotion(prevBestMs, timeMs);
  }

  sessionTimes.push(timeMs);
  if (sessionTimes.length >= 5) {
    renderSessionRecap(sessionTimes.slice(0, 5));
    sessionTimes = [];
  }

  try {
    await saveResult(timeMs);
    updateStats().catch(() => {});
    checkDailyChallengeCompletion(timeMs).catch(() => {});
    pushRecentTime(timeMs);
    triggerHaptic(40);
  } catch (error) {
    console.error(error);
    setStatus('Saved locally, but the score could not be stored yet.');
  }
}

async function tooSoon() {
  clearWaitTimer();
  stopAllGameSounds();
  ensureGameSounds();
  phase = 'tooSoon';

  playSound(failSound);
  breakCombo();
  triggerFailFlash();

  if (gameStage) {
    gameStage.classList.add('stage-fail', 'stage-glitch');
    setTimeout(() => gameStage.classList.remove('stage-fail', 'stage-glitch'), 800);
  }
  const _pf = document.getElementById('pressureFill');
  if (_pf) { _pf.style.transition = 'none'; _pf.style.width = '0%'; }

  const tooSoonMsg = TOO_SOON_MESSAGES[Math.floor(Math.random() * TOO_SOON_MESSAGES.length)];

  if (tooSlowIndicator) {
    tooSlowIndicator.textContent = tooSoonMsg;
    tooSlowIndicator.classList.remove('hidden');
    setTimeout(() => {
      tooSlowIndicator.textContent = 'TOO SLOW';
      tooSlowIndicator.classList.add('hidden');
    }, 700);
  }

  triggerHaptic([100, 50, 100, 50, 200]);

  if (feedbackZone) {
    feedbackZone.classList.remove('hidden');
    feedbackZone.classList.add('too-soon');
  }

  if (feedbackMain) {
    feedbackMain.textContent = tooSoonMsg;
    feedbackMain.classList.add('too-soon-text');
    setTimeout(() => feedbackMain.classList.remove('too-soon-text'), 800);
  }

  if (feedbackSub) feedbackSub.textContent = 'You clicked during red. Wait for the screen to turn green.';

  if (stageCopy) {
    stageCopy.innerHTML = `
      <h3>Too early</h3>
      <p>Wait for the green screen next time.</p>
    `;
  }

  if (gameButton) {
    gameButton.textContent = 'Try again';
    gameButton.classList.remove('hidden');
  }

  try {
    if (currentUser) {
      profile.failedAttempts = (profile.failedAttempts ?? 0) + 1;
      await persistProfilePatch({ failedAttempts: profile.failedAttempts });
      updateStats().catch(() => {});
    }
  } catch (error) {
    console.error(error);
  }

  window.setTimeout(() => {
    if (phase === 'tooSoon') {
      if (feedbackZone) feedbackZone.classList.remove('too-soon');
      resetGameStage();
    }
  }, 1600);
}

async function tooLate(timeMs) {
  clearWaitTimer();
  stopAllGameSounds();
  ensureGameSounds();
  phase = 'tooLate';

  playSound(failSound);
  breakCombo();
  triggerFailFlash();

  if (gameStage) {
    gameStage.classList.add('stage-fail', 'stage-glitch');
    setTimeout(() => gameStage.classList.remove('stage-fail', 'stage-glitch'), 800);
  }
  const _pf = document.getElementById('pressureFill');
  if (_pf) { _pf.style.transition = 'none'; _pf.style.width = '0%'; }

  const lateMsg = getTooLateMessage(timeMs);

  if (tooSlowIndicator) {
    tooSlowIndicator.textContent = lateMsg.main;
    tooSlowIndicator.classList.remove('hidden');
    setTimeout(() => {
      tooSlowIndicator.textContent = 'TOO SLOW';
      tooSlowIndicator.classList.add('hidden');
    }, 700);
  }

  triggerHaptic([100, 50, 100, 50, 200]);

  if (feedbackZone) {
    feedbackZone.classList.remove('hidden');
    feedbackZone.classList.add('too-soon');
  }

  if (feedbackMain) feedbackMain.textContent = lateMsg.main;
  if (feedbackSub) feedbackSub.textContent = lateMsg.sub;
  if (stageCopy) {
    stageCopy.innerHTML = `
      <h3>Too late</h3>
      <p>You were over the 600 ms limit.</p>
    `;
  }

  if (gameButton) {
    gameButton.textContent = 'Try again';
    gameButton.classList.remove('hidden');
  }

  try {
    if (currentUser) {
      profile.failedAttempts = (profile.failedAttempts ?? 0) + 1;
      await persistProfilePatch({ failedAttempts: profile.failedAttempts });
      updateStats().catch(() => {});
    }
  } catch (error) {
    console.error(error);
  }

  window.setTimeout(() => {
    if (phase === 'tooLate') {
      if (feedbackZone) feedbackZone.classList.remove('too-soon');
      resetGameStage();
    }
  }, 1600);
}

async function enterApp() {
  showView('play');
  listenLeaderboard();
  await updateStats();
  await updateProfileView();
  sessionTimes = [];
  loadBadgeState();
  resetGameStage();
  loadRecentTimes();
  loadDailyChallenge().catch(() => {});
}

async function routeAfterLogin(user) {
  currentUser = user;

  profile = await ensureUserDoc(user);
  await updateProfileView();

  if (!profile.nickname) {
    showView('auth');
    if (nicknameInput && user.displayName) {
      nicknameInput.value = escapeNickname(user.displayName);
    }
    return;
  }

  await enterApp();
}

function safeErrorMessage(error) {
  const code = error?.code || '';
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized in Firebase Authentication. Add your localhost or deployment domain in Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/popup-blocked') return 'Popup blocked by the browser.';
  if (code === 'auth/popup-closed-by-user') return 'Sign-in was closed before it finished.';
  return error?.message || 'Something went wrong.';
}

function initializeEventListeners() {
  setHapticsEnabled(hapticsEnabled);
  setFocusMode(false);

  const onGlobalKeydown = (event) => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape' && focusModeEnabled) {
      setFocusMode(false);
      return;
    }
    const target = event.target;
    const typing = target instanceof HTMLElement && (
      target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)
    );
    if (typing || target instanceof HTMLButtonElement) return;

    if ((event.key === 'f' || event.key === 'F') && currentView === 'play') {
      event.preventDefault();
      setFocusMode(!focusModeEnabled);
      return;
    }
    if ((event.key === 'm' || event.key === 'M') && currentView === 'play') {
      event.preventDefault();
      setHapticsEnabled(!hapticsEnabled);
      return;
    }
    if (event.code === 'Space' && currentView === 'play') {
      event.preventDefault();
      if (gameButton && !gameButton.disabled && !gameButton.classList.contains('hidden')) gameButton.click();
      return;
    }
    if ((event.key === 'r' || event.key === 'R') && currentView === 'play' &&
      ['idle', 'result', 'tooSoon', 'tooLate'].includes(phase)) {
      event.preventDefault();
      resetGameStage();
      startRound();
    }
  };
  window.addEventListener('keydown', onGlobalKeydown);

  focusModeToggle?.addEventListener('click', () => setFocusMode(!focusModeEnabled));
  hapticsToggle?.addEventListener('click', () => setHapticsEnabled(!hapticsEnabled));
  exportStatsBtn?.addEventListener('click', exportRecentStats);

  const tierPromotionClose = document.getElementById('tierPromotionClose');
  if (tierPromotionClose) {
    tierPromotionClose.addEventListener('click', dismissTierPromotion);
  }

  const navBrandClick = $('navBrandClick');
  if (navBrandClick) {
    navBrandClick.addEventListener('click', (e) => {
      e.preventDefault();
      if (currentView === 'play') return;
      showView('play');
    });
  }

  const colorBtns = document.querySelectorAll('.color-btn');
  if (colorBtns.length > 0) {
    colorBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const color = btn.dataset.color;
        const colorInput = $('nicknameColor');
        if (colorInput) colorInput.value = color;
        colorBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
    if (colorBtns[0]) colorBtns[0].classList.add('active');
  }

  const profileEditBtn = $('profileEditBtn');
  const cancelProfileEdit = $('cancelProfileEdit');
  if (profileEditBtn) {
    profileEditBtn.addEventListener('click', () => {
      if (!profile) return;
      isEditingProfile = true;
      const heading = document.getElementById('entryHeading'), copy = document.getElementById('entryCopy');
      if (heading) heading.textContent = 'Update your player.';
      if (copy) copy.textContent = 'Change the nickname or color attached to your scores.';
      if (nicknameInput) nicknameInput.value = profile.nickname || '';
      if (nicknameColor) nicknameColor.value = safePlayerColor(profile.nicknameColor);
      document.querySelectorAll('.color-btn').forEach((btn) => btn.classList.toggle('active', safePlayerColor(btn.dataset.color) === safePlayerColor(profile.nicknameColor)));
      cancelProfileEdit?.classList.remove('hidden');
      showView('auth'); setStatus('Edit your player identity, then save your changes.'); nicknameInput?.focus();
    });
  }
  if (cancelProfileEdit) {
    cancelProfileEdit.addEventListener('click', () => {
      isEditingProfile = false;
      const heading = document.getElementById('entryHeading'), copy = document.getElementById('entryCopy');
      if (heading) heading.textContent = 'Make your mark.';
      if (copy) copy.textContent = 'Choose a nickname and a color. Your scores will follow this player profile.';
      cancelProfileEdit.classList.add('hidden'); showView('profile'); setStatus('Profile edit cancelled.');
    });
  }

  const resetStatsBtn = $('resetStatsBtn');
  if (resetStatsBtn) {
    resetStatsBtn.addEventListener('click', async () => {
      if (!currentUser) return;

      const confirm = window.confirm('Reset your performance data? This removes your leaderboard score, attempt counts, and local trend history. Your nickname and player identity will stay.');
      if (!confirm) return;

      try {
        setStatus('Resetting your stats...');

        const leaderboardRef = doc(db, 'leaderboard', currentUser.uid);
        await deleteDoc(leaderboardRef);

        profile = await persistProfilePatch({
          bestTimeMs: null,
          lastTimeMs: null,
          averageTimeMs: null,
          attempts: 0,
          failedAttempts: 0
        });

        if (lastResult) lastResult.textContent = '—';
        if (bestResult) bestResult.textContent = '—';
        if (statsBestTime) statsBestTime.textContent = '—';
        if (statsWorstTime) statsWorstTime.textContent = '—';
        if (statsAttempts) statsAttempts.textContent = '0';
        if (statsAvgTime) statsAvgTime.textContent = '—';
        if (statsRank) statsRank.textContent = '—';
        applyTierToElement(document.getElementById('statsTier'), null);
        applyTierToElement(document.getElementById('profileTier'), null);

        leaderboard = [];
        recentTimes = [];
        sessionTimes = [];
        badgeState = { pbCount: 0, unlocked: [], latest: '' };
        try {
          localStorage.removeItem('rashreflex_recent_' + currentUser.uid);
          localStorage.removeItem('rashreflex_badges_' + currentUser.uid);
        } catch {}
        renderSparkline();
        renderBadgeUnlock();
        updateGhostPb();
        if (leaderboardListFull) leaderboardListFull.innerHTML = '<li style="justify-content:center;color:var(--muted);">Be the first on the board.</li>';
        listenLeaderboard();

        setStatus('Stats reset successfully!');
        if (currentView === 'leaderboard') renderLeaderboardFullFromMemory();
      } catch (error) {
        console.error(error);
        setStatus('Failed to reset stats.');
      }
    });
  }

  if (nicknameForm) {
    nicknameForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nickname = escapeNickname(nicknameInput?.value);
      const color = safePlayerColor(nicknameColor?.value || '#D7FF45');
      if (!nickname || nickname.length < 2) { setStatus('Use a nickname with at least 2 characters.'); return; }
      const editingExistingProfile = isEditingProfile;
      try {
        setStatus(editingExistingProfile ? 'Saving your player identity…' : 'Checking nickname availability…');
        const leaderboardQuery = query(collection(db, 'leaderboard'), where('nickname', '==', nickname), where('nicknameColor', '==', color));
        const leaderboardDocs = await getDocs(leaderboardQuery);
        const takenByAnotherPlayer = leaderboardDocs.docs.some((item) => item.id !== currentUser?.uid);
        if (takenByAnotherPlayer) { setStatus('That nickname and color combination is already taken. Choose another.'); return; }
        if (!auth.currentUser) await signInAnonymously(auth);
        currentUser = auth.currentUser || currentUser;
        if (!currentUser) throw new Error('Unable to start your player session.');
        profile = await ensureUserDoc(currentUser);
        await saveNickname(nickname, color);
        if (editingExistingProfile) {
          isEditingProfile = false;
          const heading = document.getElementById('entryHeading'), copy = document.getElementById('entryCopy');
          if (heading) heading.textContent = 'Make your mark.';
          if (copy) copy.textContent = 'Choose a nickname and a color. Your scores will follow this player profile.';
          $('cancelProfileEdit')?.classList.add('hidden');
          await updateProfileView(); showView('profile'); setStatus('Player profile updated.');
        } else { await enterApp(); }
      } catch (error) { console.error('Player setup error:', error); setStatus(safeErrorMessage(error)); }
    });
  }

  if (navTabs.length) {
    navTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        showView(view);
        if (view === 'leaderboard') renderLeaderboardFullFromMemory();
        if (view === 'stats') updateStats().catch(console.error);
        if (view === 'profile') updateProfileView().catch(() => {});
      });
    });
  }

  if (gameButton) {
    gameButton.addEventListener('click', () => {
      if (!currentUser || !profile?.nickname) return;

      if (phase === 'idle' || phase === 'result' || phase === 'tooSoon') {
        startRound();
        return;
      }

      if (phase === 'waiting') {
        tooSoon();
        return;
      }

      if (phase === 'go') {
        const timeMs = performance.now() - startTime;
        if (timeMs > 600) {
          tooLate(timeMs);
          return;
        }

        stopAllGameSounds();
        ensureGameSounds();
        playSound(greenClickSound);
        finishRound(timeMs).catch(console.error);
      }
    });
  }

  if (aimModeToggle) {
    aimModeToggle.addEventListener('click', () => {
      if (phase === 'waiting' || phase === 'go') return;
      isAimMode = !isAimMode;
      syncAimModeUi();
      resetGameStage();
    });
  }

  const difficultyBtns = document.querySelectorAll('.difficulty-btn');
  if (difficultyBtns.length > 0) {
    difficultyBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const difficulty = btn.dataset.difficulty;
        if (!difficulty) return;
        currentDifficulty = difficulty;
        difficultyBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (phase !== 'idle') resetGameStage();
      });
    });
    const easyBtn = document.querySelector('[data-difficulty="easy"]');
    if (easyBtn) easyBtn.classList.add('active');
  }

  if (gameStage) {
    gameStage.addEventListener('click', (e) => {
      if (e.target === gameButton || isAimMode) return;
      gameButton?.click();
    });
  }

  if (feedbackAgainBtn) {
    feedbackAgainBtn.addEventListener('click', () => {
      resetGameStage();
      startRound();
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeEventListeners);
} else {
  initializeEventListeners();
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    currentUser = null;
    profile = null;
    isEditingProfile = false;
    leaderboard = [];
    sessionTimes = [];
    badgeState = { pbCount: 0, unlocked: [], latest: '' };
    renderBadgeUnlock();
    clearWaitTimer();
    stopAllGameSounds();
    showView('auth');
    setStatus('Not signed in.');

    if (nicknameInput) nicknameInput.value = '';

    if (leaderboardUnsub) {
      leaderboardUnsub();
      leaderboardUnsub = null;
    }

    if (leaderboardListFull) leaderboardListFull.innerHTML = '';
    if (leaderNickFull) leaderNickFull.textContent = '—';
    if (leaderTimeFull) leaderTimeFull.textContent = '—';

    resetGameStage();
    return;
  }

  try {
    await routeAfterLogin(user);
  } catch (error) {
    console.error(error);
    setStatus(safeErrorMessage(error));
  }
});

resetGameStage();
showView('auth');
setStatus('Enter a nickname to begin.');
