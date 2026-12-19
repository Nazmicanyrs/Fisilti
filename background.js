import {
  DEFAULT_STATE,
  SESSION_LOG_KEY,
  MAX_LOG_ENTRIES,
  findMatchingRule,
  maskUrl,
  isActiveProtection
} from './utils.js';

const RESUME_ALARM_NAME = 'resume-protection';
const DEDUPE_TTL_MS = 2000;
const BULK_LOG_THRESHOLD = 10;

let cachedState = null;

function normalizeRuleCounts(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const clean = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      clean[k] = v;
    }
  }
  return clean;
}

function normalizeState(stored = {}) {
  return {
    enabled:
      stored.enabled !== undefined
        ? Boolean(stored.enabled)
        : DEFAULT_STATE.enabled,
    rules: Array.isArray(stored.rules) ? stored.rules : DEFAULT_STATE.rules,
    cleanedCount: Number.isFinite(stored.cleanedCount)
      ? stored.cleanedCount
      : DEFAULT_STATE.cleanedCount,
    ruleCounts: normalizeRuleCounts(stored.ruleCounts),
    pausedUntil:
      Number.isFinite(stored.pausedUntil) && stored.pausedUntil > 0
        ? stored.pausedUntil
        : 0,
    logEnabled: Boolean(stored.logEnabled)
  };
}

async function getState() {
  if (cachedState) return cachedState;
  const stored = await chrome.storage.local.get(DEFAULT_STATE);
  cachedState = normalizeState(stored);
  return cachedState;
}

async function updateBadge(state) {
  const now = Date.now();
  if (!state.enabled) {
    await chrome.action.setBadgeText({ text: 'OFF' });
    await chrome.action.setBadgeBackgroundColor({ color: '#64748b' });
    await chrome.action.setTitle({ title: 'Fisilti (Kapalı)' });
    return;
  }

  if (state.pausedUntil && now < state.pausedUntil) {
    const minsLeft = Math.max(1, Math.ceil((state.pausedUntil - now) / 60000));
    await chrome.action.setBadgeText({ text: 'II' });
    await chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    await chrome.action.setTitle({
      title: `Fisilti (Duraklatıldı • ${minsLeft} dk)`
    });
    return;
  }

  const count = state.rules.length;
  await chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#fb542b' });
  await chrome.action.setTitle({
    title:
      count > 0
        ? `Fisilti (Aktif • ${count} kural)`
        : 'Fisilti (Aktif • Kural yok)'
  });
}

// --- Hızlı tekrarlayan olayları tekilleştirme (2 sn TTL) ---
const recentDeletes = new Map();

function isDuplicateEvent(url, now = Date.now()) {
  if (recentDeletes.size > 200) {
    for (const [key, ts] of recentDeletes.entries()) {
      if (now - ts >= DEDUPE_TTL_MS) {
        recentDeletes.delete(key);
      }
    }
  }
  const lastTs = recentDeletes.get(url);
  if (lastTs !== undefined && now - lastTs < DEDUPE_TTL_MS) {
    return true;
  }
  recentDeletes.set(url, now);
  return false;
}

// --- Sıralı sayaç ve kural sayacı yazma kuyruğu ---
let stateWriteQueue = Promise.resolve();
let pendingCountDelta = 0;
let pendingRuleDeltas = {};
let flushTimer = null;

function applyCounterDeltas(totalDelta, ruleDeltas) {
  const entries = Object.entries(ruleDeltas || {}).filter(([, v]) => v > 0);
  if (totalDelta <= 0 && entries.length === 0) {
    return stateWriteQueue;
  }

  stateWriteQueue = stateWriteQueue
    .then(async () => {
      const state = await getState();
      const nextCount = (state.cleanedCount || 0) + totalDelta;
      const nextRuleCounts = { ...state.ruleCounts };
      for (const [rule, delta] of entries) {
        nextRuleCounts[rule] = (nextRuleCounts[rule] || 0) + delta;
      }
      cachedState = {
        ...state,
        cleanedCount: nextCount,
        ruleCounts: nextRuleCounts
      };
      await chrome.storage.local.set({
        cleanedCount: nextCount,
        ruleCounts: nextRuleCounts
      });
    })
    .catch(() => {
      // Yazma hatası kuyruğu kilitlemesin.
    });

  return stateWriteQueue;
}

function flushPendingCounters() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  const amount = pendingCountDelta;
  const deltas = pendingRuleDeltas;
  pendingCountDelta = 0;
  pendingRuleDeltas = {};
  if (amount <= 0 && Object.keys(deltas).length === 0) {
    return stateWriteQueue;
  }
  return applyCounterDeltas(amount, deltas);
}

function scheduleCountIncrement(matchedRule, delta = 1) {
  pendingCountDelta += delta;
  if (matchedRule) {
    pendingRuleDeltas[matchedRule] =
      (pendingRuleDeltas[matchedRule] || 0) + delta;
  }
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushPendingCounters();
  }, 500);
}

// --- RAM tabanlı silinenler günlüğü (opt-in) ---
let logWriteQueue = Promise.resolve();

function appendLogEntries(newEntries) {
  if (!Array.isArray(newEntries) || newEntries.length === 0) {
    return logWriteQueue;
  }

  logWriteQueue = logWriteQueue
    .then(async () => {
      const state = await getState();
      if (!state.logEnabled) return;
      const stored = await chrome.storage.session.get({
        [SESSION_LOG_KEY]: []
      });
      const existing = Array.isArray(stored[SESSION_LOG_KEY])
        ? stored[SESSION_LOG_KEY]
        : [];
      const merged = [...newEntries, ...existing].slice(0, MAX_LOG_ENTRIES);
      await chrome.storage.session.set({ [SESSION_LOG_KEY]: merged });
    })
    .catch(() => {
      // Günlük hatası korumayı aksatmasın.
    });

  return logWriteQueue;
}

function recordRealtimeDeletion(url, matchedRule) {
  const now = Date.now();
  if (isDuplicateEvent(url, now)) return;

  scheduleCountIncrement(matchedRule, 1);

  appendLogEntries([
    {
      url,
      masked: maskUrl(url),
      rule: matchedRule,
      ts: now
    }
  ]);
}

// --- Silme iş mantığı ---
async function tryDeleteUrl(url, shouldRecord = true) {
  if (!url) return false;
  const state = await getState();
  if (!isActiveProtection(state)) return false;

  const matchedRule = findMatchingRule(url, state.rules);
  if (!matchedRule) return false;

  if (shouldRecord) {
    const visits = await chrome.history.getVisits({ url });
    await chrome.history.deleteUrl({ url });
    if (visits.length > 0) {
      recordRealtimeDeletion(url, matchedRule);
      return true;
    }
    return false;
  }

  await chrome.history.deleteUrl({ url });
  return true;
}

// 1. Bir URL geçmişe yazıldığı anda sil.
chrome.history.onVisited.addListener(async (historyItem) => {
  if (!historyItem || !historyItem.url) return;
  const state = await getState();
  if (!isActiveProtection(state)) return;

  const matchedRule = findMatchingRule(historyItem.url, state.rules);
  if (!matchedRule) return;

  await chrome.history.deleteUrl({ url: historyItem.url });
  recordRealtimeDeletion(historyItem.url, matchedRule);
});

// 2. YouTube, X, Instagram gibi SPA sitelerde URL değişimlerini (pushState) yakala.
function handleNavigation(details) {
  if (!details || details.frameId !== 0 || !details.url) return;
  const url = details.url;
  tryDeleteUrl(url, true);
  // Chromium bazı durumlarda geçmiş kaydını olaydan hemen sonra işleyebilir.
  setTimeout(() => {
    tryDeleteUrl(url, false);
  }, 300);
}

chrome.webNavigation.onHistoryStateUpdated.addListener(handleNavigation);
chrome.webNavigation.onCommitted.addListener(handleNavigation);

// --- Geçici duraklatma (alarms) ---
async function pauseForMinutes(minutes) {
  const numeric = Number(minutes);
  const safeMinutes = Number.isFinite(numeric) && numeric > 0 ? numeric : 0;

  let nextPausedUntil = 0;
  if (safeMinutes > 0) {
    nextPausedUntil = Date.now() + Math.round(safeMinutes * 60000);
    await chrome.alarms.create(RESUME_ALARM_NAME, { when: nextPausedUntil });
  } else {
    await chrome.alarms.clear(RESUME_ALARM_NAME);
  }

  const state = await getState();
  cachedState = { ...state, pausedUntil: nextPausedUntil };
  await chrome.storage.local.set({ pausedUntil: nextPausedUntil });
  await updateBadge(cachedState);

  return { ok: true, pausedUntil: nextPausedUntil };
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm || alarm.name !== RESUME_ALARM_NAME) return;
  const state = await getState();
  cachedState = { ...state, pausedUntil: 0 };
  await chrome.storage.local.set({ pausedUntil: 0 });
  await updateBadge(cachedState);
});

// --- Klavye kısayolları ---
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-pause') {
    const state = await getState();
    const isPaused = state.pausedUntil && Date.now() < state.pausedUntil;
    await pauseForMinutes(isPaused ? 0 : 15);
    return;
  }

  if (command === 'panic-clean') {
    await cleanExistingHistory();
  }
});

// --- Depolama değişiklikleri ---
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (!cachedState) {
    getState().then(updateBadge);
    return;
  }
  const next = { ...cachedState };
  if (changes.enabled) next.enabled = Boolean(changes.enabled.newValue);
  if (changes.rules && Array.isArray(changes.rules.newValue)) {
    next.rules = changes.rules.newValue;
  }
  if (changes.cleanedCount && Number.isFinite(changes.cleanedCount.newValue)) {
    next.cleanedCount = changes.cleanedCount.newValue;
  }
  if (changes.ruleCounts) {
    next.ruleCounts = normalizeRuleCounts(changes.ruleCounts.newValue);
  }
  if (changes.pausedUntil) {
    next.pausedUntil =
      Number.isFinite(changes.pausedUntil.newValue) &&
      changes.pausedUntil.newValue > 0
        ? changes.pausedUntil.newValue
        : 0;
  }
  if (changes.logEnabled) {
    next.logEnabled = Boolean(changes.logEnabled.newValue);
  }
  cachedState = next;
  updateBadge(next);
});

// --- Kurulum/güncelleme ve tarayıcı açılışı ---
chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(null);
  const initial = normalizeState(existing);

  if (initial.pausedUntil && initial.pausedUntil <= Date.now()) {
    initial.pausedUntil = 0;
    await chrome.alarms.clear(RESUME_ALARM_NAME);
  } else if (initial.pausedUntil > Date.now()) {
    await chrome.alarms.create(RESUME_ALARM_NAME, {
      when: initial.pausedUntil
    });
  }

  cachedState = initial;
  await chrome.storage.local.set(initial);
  await updateBadge(initial);
});

chrome.runtime.onStartup.addListener(async () => {
  cachedState = null;
  const state = await getState();
  if (state.pausedUntil && state.pausedUntil <= Date.now()) {
    cachedState = { ...state, pausedUntil: 0 };
    await chrome.storage.local.set({ pausedUntil: 0 });
    await chrome.alarms.clear(RESUME_ALARM_NAME);
  } else if (state.pausedUntil > Date.now()) {
    await chrome.alarms.create(RESUME_ALARM_NAME, { when: state.pausedUntil });
  }
  await updateBadge(cachedState);
});

// --- Popup'tan gelen "Mevcut Geçmişi Temizle" isteğini işle ---
async function cleanExistingHistory() {
  const state = await getState();
  if (state.rules.length === 0) {
    return { ok: true, deleted: 0 };
  }

  const items = await chrome.history.search({
    text: '',
    startTime: 0,
    maxResults: 10000
  });

  const targets = [];
  for (const item of items) {
    if (!item.url) continue;
    const matchedRule = findMatchingRule(item.url, state.rules);
    if (matchedRule) {
      targets.push({ url: item.url, rule: matchedRule });
    }
  }

  let deleted = 0;
  const ruleDeltas = {};

  // Küçük gruplar halinde paralel silme (tarayıcıyı kilitlemeden hızlı)
  const batchSize = 25;
  for (let i = 0; i < targets.length; i += batchSize) {
    const batch = targets.slice(i, i + batchSize);
    await Promise.all(
      batch.map((target) => chrome.history.deleteUrl({ url: target.url }))
    );
    deleted += batch.length;
    for (const target of batch) {
      ruleDeltas[target.rule] = (ruleDeltas[target.rule] || 0) + 1;
    }
  }

  if (deleted > 0) {
    await flushPendingCounters();
    await applyCounterDeltas(deleted, ruleDeltas);

    const now = Date.now();
    if (targets.length > BULK_LOG_THRESHOLD) {
      await appendLogEntries([
        {
          url: '',
          masked: `Toplu temizlik (${deleted} kayıt)`,
          rule: 'Toplu',
          ts: now,
          bulkCount: deleted
        }
      ]);
    } else {
      const entries = targets.map((t) => ({
        url: t.url,
        masked: maskUrl(t.url),
        rule: t.rule,
        ts: now
      }));
      await appendLogEntries(entries);
    }
  }

  return { ok: true, deleted };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;

  if (message.type === 'CLEAN_EXISTING') {
    cleanExistingHistory()
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'Bilinmeyen hata' })
      );
    return true;
  }

  if (message.type === 'GET_LOG') {
    logWriteQueue
      .then(() => chrome.storage.session.get({ [SESSION_LOG_KEY]: [] }))
      .then((stored) => {
        const entries = Array.isArray(stored[SESSION_LOG_KEY])
          ? stored[SESSION_LOG_KEY]
          : [];
        sendResponse({ ok: true, entries });
      })
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'Günlük okunamadı' })
      );
    return true;
  }

  if (message.type === 'CLEAR_LOG') {
    logWriteQueue = logWriteQueue
      .then(() => chrome.storage.session.remove(SESSION_LOG_KEY))
      .then(() => sendResponse({ ok: true }))
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'Günlük temizlenemedi' })
      );
    return true;
  }

  if (message.type === 'PAUSE_FOR') {
    pauseForMinutes(message.minutes)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'Duraklatma hatası' })
      );
    return true;
  }

  return false;
});

// Service worker uyandığında rozeti senkron tut.
getState().then(async (state) => {
  if (state.pausedUntil && state.pausedUntil <= Date.now()) {
    cachedState = { ...state, pausedUntil: 0 };
    await chrome.storage.local.set({ pausedUntil: 0 });
    await chrome.alarms.clear(RESUME_ALARM_NAME);
  }
  await updateBadge(cachedState);
});
