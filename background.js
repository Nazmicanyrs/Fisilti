import {
  DEFAULT_STATE,
  SESSION_LOG_KEY,
  SESSION_UNLOCK_KEY,
  MAX_LOG_ENTRIES,
  findMatchingRule,
  findMatchingSearchEngine,
  getActiveRules,
  pruneExpiredRules,
  hasTrackingParams,
  stripTrackingParams,
  maskUrl,
  isActiveProtection,
  isOutsideSchedule,
  createPinRecord,
  verifyPin
} from './utils.js';

const RESUME_ALARM_NAME = 'resume-protection';
const SCHEDULE_TICK_ALARM = 'schedule-tick';
const DEDUPE_TTL_MS = 2000;
const INCOGNITO_GUARD_TTL_MS = 5000;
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

function normalizeSchedule(value) {
  const def = DEFAULT_STATE.schedule;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...def, days: [...def.days] };
  }
  const days = Array.isArray(value.days)
    ? [...new Set(value.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
    : [...def.days];
  return {
    enabled: Boolean(value.enabled),
    start: typeof value.start === 'string' && value.start ? value.start : def.start,
    end: typeof value.end === 'string' && value.end ? value.end : def.end,
    days
  };
}

function normalizePin(value) {
  const def = DEFAULT_STATE.pin;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...def };
  }
  return {
    enabled: Boolean(value.enabled),
    hash: typeof value.hash === 'string' ? value.hash : '',
    salt: typeof value.salt === 'string' ? value.salt : '',
    iterations:
      Number.isInteger(value.iterations) && value.iterations > 0
        ? value.iterations
        : def.iterations
  };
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
    logEnabled: Boolean(stored.logEnabled),
    downloadsCleanEnabled: Boolean(stored.downloadsCleanEnabled),
    incognitoRedirectEnabled: Boolean(stored.incognitoRedirectEnabled),
    schedule: normalizeSchedule(stored.schedule),
    pin: normalizePin(stored.pin),
    hiddenSearchEngines: Array.isArray(stored.hiddenSearchEngines)
      ? [...new Set(stored.hiddenSearchEngines.filter((id) => typeof id === 'string'))]
      : [],
    cleanLinksEnabled: Boolean(stored.cleanLinksEnabled),
    cleanedLinksCount: Number.isFinite(stored.cleanedLinksCount)
      ? stored.cleanedLinksCount
      : 0,
    disabledRules: Array.isArray(stored.disabledRules)
      ? [...new Set(stored.disabledRules.filter((r) => typeof r === 'string'))]
      : [],
    ruleExpiries:
      stored.ruleExpiries && typeof stored.ruleExpiries === 'object' && !Array.isArray(stored.ruleExpiries)
        ? stored.ruleExpiries
        : {},
    language: stored.language === 'en' ? 'en' : 'tr'
  };
}

async function pruneExpiredStateIfNeeded(state) {
  if (!state || !state.ruleExpiries || Object.keys(state.ruleExpiries).length === 0) {
    return state;
  }
  const pruned = pruneExpiredRules(
    state.rules,
    state.ruleExpiries,
    state.disabledRules
  );
  if (pruned.removed.length === 0) return state;

  const updated = {
    ...state,
    rules: pruned.rules,
    ruleExpiries: pruned.ruleExpiries,
    disabledRules: pruned.disabledRules
  };
  cachedState = updated;
  await chrome.storage.local.set({
    rules: pruned.rules,
    ruleExpiries: pruned.ruleExpiries,
    disabledRules: pruned.disabledRules
  });
  return updated;
}

async function getState() {
  if (cachedState) {
    return pruneExpiredStateIfNeeded(cachedState);
  }
  const stored = await chrome.storage.local.get(DEFAULT_STATE);
  cachedState = normalizeState(stored);
  return pruneExpiredStateIfNeeded(cachedState);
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

  if (isOutsideSchedule(state, now)) {
    await chrome.action.setBadgeText({ text: 'ZMN' });
    await chrome.action.setBadgeBackgroundColor({ color: '#3b82f6' });
    await chrome.action.setTitle({ title: 'Fisilti (Zaman dışı • Aktif değil)' });
    return;
  }

  const activeRules = getActiveRules(
    state.rules,
    state.disabledRules,
    state.ruleExpiries,
    now
  );
  const count = activeRules.length;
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

function isDuplicateEvent(key, now = Date.now()) {
  if (recentDeletes.size > 200) {
    for (const [k, ts] of recentDeletes.entries()) {
      if (now - ts >= DEDUPE_TTL_MS) {
        recentDeletes.delete(k);
      }
    }
  }
  const lastTs = recentDeletes.get(key);
  if (lastTs !== undefined && now - lastTs < DEDUPE_TTL_MS) {
    return true;
  }
  recentDeletes.set(key, now);
  return false;
}

// --- Gizli pencere yönlendirme döngü koruması (5 sn TTL) ---
const recentIncognitoRedirects = new Map();

function hasRecentIncognitoRedirect(key, now = Date.now()) {
  if (recentIncognitoRedirects.size > 100) {
    for (const [k, ts] of recentIncognitoRedirects.entries()) {
      if (now - ts >= INCOGNITO_GUARD_TTL_MS) {
        recentIncognitoRedirects.delete(k);
      }
    }
  }
  const lastTs = recentIncognitoRedirects.get(key);
  return lastTs !== undefined && now - lastTs < INCOGNITO_GUARD_TTL_MS;
}

function markRecentIncognitoRedirect(key, now = Date.now()) {
  recentIncognitoRedirects.set(key, now);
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

function matchHistoryTarget(url, state) {
  const activeRules = getActiveRules(
    state.rules,
    state.disabledRules,
    state.ruleExpiries
  );
  const matchedRule = findMatchingRule(url, activeRules);
  if (matchedRule) {
    return { kind: 'rule', rule: matchedRule };
  }
  const matchedEngine = findMatchingSearchEngine(url, state.hiddenSearchEngines);
  if (matchedEngine) {
    return { kind: 'search', rule: matchedEngine.label };
  }
  if (state.cleanLinksEnabled && hasTrackingParams(url)) {
    return { kind: 'cleanlink', rule: 'Link Arındırıcı' };
  }
  return null;
}

function incrementCleanedLinksCount(delta = 1) {
  if (delta <= 0) return stateWriteQueue;
  stateWriteQueue = stateWriteQueue
    .then(async () => {
      const state = await getState();
      const nextCleanedLinksCount = (state.cleanedLinksCount || 0) + delta;
      cachedState = { ...state, cleanedLinksCount: nextCleanedLinksCount };
      await chrome.storage.local.set({
        cleanedLinksCount: nextCleanedLinksCount
      });
    })
    .catch(() => {});
  return stateWriteQueue;
}

function recordRealtimeDeletion(url, matchedRule, kind = 'rule') {
  const now = Date.now();
  const dedupeKey = kind === 'cleanlink' ? `cleanlink:${url}` : url;
  if (isDuplicateEvent(dedupeKey, now)) return;

  if (kind === 'cleanlink') {
    incrementCleanedLinksCount(1);
    appendLogEntries([
      {
        url,
        masked: `Arındırıldı: ${maskUrl(url)}`,
        rule: matchedRule,
        ts: now
      }
    ]);
    return;
  }

  scheduleCountIncrement(matchedRule, 1);

  appendLogEntries([
    {
      url,
      masked: kind === 'search' ? `Arama: ${maskUrl(url)}` : maskUrl(url),
      rule: matchedRule,
      ts: now
    }
  ]);
}

async function applyHistoryTarget(url, target) {
  if (target.kind === 'cleanlink') {
    const { cleanUrl, changed } = stripTrackingParams(url);
    if (!changed || !cleanUrl || cleanUrl === url) return;
    await chrome.history.deleteUrl({ url });
    // Site geçmişten tamamen kaybolmasın: sadece takip kodsuz temiz halini koru.
    await chrome.history.addUrl({ url: cleanUrl }).catch(() => {});
    return;
  }
  await chrome.history.deleteUrl({ url });
}

// --- Silme iş mantığı ---
async function tryDeleteUrl(url, shouldRecord = true) {
  if (!url) return false;
  const state = await getState();
  if (!isActiveProtection(state)) return false;

  const target = matchHistoryTarget(url, state);
  if (!target) return false;

  if (shouldRecord) {
    const visits = await chrome.history.getVisits({ url });
    await applyHistoryTarget(url, target);
    if (visits.length > 0) {
      recordRealtimeDeletion(url, target.rule, target.kind);
      return true;
    }
    return false;
  }

  await applyHistoryTarget(url, target);
  return true;
}

// 1. Bir URL geçmişe yazıldığı anda sil (cleanlink için takip kodsuz temiz halini koru).
chrome.history.onVisited.addListener(async (historyItem) => {
  if (!historyItem || !historyItem.url) return;
  const state = await getState();
  if (!isActiveProtection(state)) return;

  const target = matchHistoryTarget(historyItem.url, state);
  if (!target) return;

  await applyHistoryTarget(historyItem.url, target);
  recordRealtimeDeletion(historyItem.url, target.rule, target.kind);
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

  if (typeof details.tabId === 'number' && details.tabId >= 0) {
    maybeRedirectToIncognito(details.tabId, url);
  }
}

chrome.webNavigation.onHistoryStateUpdated.addListener(handleNavigation);
chrome.webNavigation.onCommitted.addListener(handleNavigation);

// 3. Otomatik gizli pencereye yönlendirme (onBeforeNavigate + onCommitted + onHistoryStateUpdated + tabs.onUpdated)
async function openUrlInIncognito(url) {
  const allWindows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  const existingIncognito = allWindows.find((win) => win.incognito);

  if (existingIncognito && typeof existingIncognito.id === 'number') {
    await chrome.tabs.create({
      windowId: existingIncognito.id,
      url,
      active: true
    });
    await chrome.windows
      .update(existingIncognito.id, { focused: true })
      .catch(() => {});
    return;
  }

  await chrome.windows.create({ url, incognito: true, focused: true });
}

async function maybeRedirectToIncognito(tabId, url) {
  if (typeof tabId !== 'number' || tabId < 0 || !url) return;
  if (!url.startsWith('http://') && !url.startsWith('https://')) return;

  const guardKey = `${tabId}|${url}`;
  try {
    const state = await getState();
    if (!state.incognitoRedirectEnabled || !isActiveProtection(state)) return;

    const activeRules = getActiveRules(
      state.rules,
      state.disabledRules,
      state.ruleExpiries
    );
    const matchedRule = findMatchingRule(url, activeRules);
    if (!matchedRule) return;

    if (hasRecentIncognitoRedirect(guardKey)) return;

    const allowed = await chrome.extension.isAllowedIncognitoAccess();
    if (!allowed) return;

    const tab = await chrome.tabs.get(tabId);
    if (!tab || tab.incognito !== false) return;

    // Kilit anahtarını ancak tüm kontroller geçtikten sonra işaretle.
    markRecentIncognitoRedirect(guardKey);

    await chrome.history.deleteUrl({ url }).catch(() => {});
    await openUrlInIncognito(url);
    await chrome.tabs.remove(tabId).catch(() => {});
  } catch {
    recentIncognitoRedirects.delete(guardKey);
  }
}

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (!details || details.frameId !== 0 || details.tabId < 0 || !details.url) {
    return;
  }
  maybeRedirectToIncognito(details.tabId, details.url);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tab && tab.incognito) return;
  if (!changeInfo || !changeInfo.url) return;
  maybeRedirectToIncognito(tabId, changeInfo.url);
});

// 4. İsteğe bağlı "downloads" izni ile indirme geçmişi temizliği
let downloadsListenersRegistered = false;

async function handleDownloadMatch(item) {
  if (!item || typeof item.id !== 'number') return;
  const state = await getState();
  if (!state.downloadsCleanEnabled || !isActiveProtection(state)) return;

  const targetUrl = item.finalUrl || item.url || '';
  const referrerUrl = item.referrer || '';

  const activeRules = getActiveRules(
    state.rules,
    state.disabledRules,
    state.ruleExpiries
  );
  let matchedUrl = '';
  let matchedRule = findMatchingRule(targetUrl, activeRules);
  if (matchedRule) {
    matchedUrl = targetUrl;
  } else if (referrerUrl) {
    matchedRule = findMatchingRule(referrerUrl, activeRules);
    if (matchedRule) matchedUrl = referrerUrl;
  }

  if (!matchedRule) return;

  try {
    await chrome.downloads.erase({ id: item.id });
    const now = Date.now();
    if (isDuplicateEvent(`download:${item.id}`, now)) return;

    scheduleCountIncrement(matchedRule, 1);
    appendLogEntries([
      {
        url: matchedUrl,
        masked: `İndirme: ${maskUrl(matchedUrl)}`,
        rule: matchedRule,
        ts: now
      }
    ]);
  } catch {
    // İndirme kaydı zaten silinmiş olabilir.
  }
}

function onDownloadCreated(item) {
  handleDownloadMatch(item);
}

function onDownloadChanged(delta) {
  if (!delta || typeof delta.id !== 'number') return;
  if (!delta.finalUrl && !delta.url && !delta.referrer) return;
  chrome.downloads.search({ id: delta.id }).then((results) => {
    if (Array.isArray(results) && results[0]) {
      handleDownloadMatch(results[0]);
    }
  }).catch(() => {});
}

async function syncDownloadsListeners() {
  if (!chrome.permissions || typeof chrome.permissions.contains !== 'function') {
    return;
  }
  const hasPermission = await chrome.permissions
    .contains({ permissions: ['downloads'] })
    .catch(() => false);

  if (hasPermission && !downloadsListenersRegistered && chrome.downloads) {
    chrome.downloads.onCreated.addListener(onDownloadCreated);
    chrome.downloads.onChanged.addListener(onDownloadChanged);
    downloadsListenersRegistered = true;
  } else if (!hasPermission && downloadsListenersRegistered && chrome.downloads) {
    chrome.downloads.onCreated.removeListener(onDownloadCreated);
    chrome.downloads.onChanged.removeListener(onDownloadChanged);
    downloadsListenersRegistered = false;
  }
}

if (chrome.permissions) {
  chrome.permissions.onAdded.addListener(() => {
    syncDownloadsListeners();
  });
  chrome.permissions.onRemoved.addListener(() => {
    syncDownloadsListeners();
  });
}

// --- Zamanlama ve geçici duraklatma (alarms) ---
async function ensureScheduleTickAlarm() {
  const existing = await chrome.alarms.get(SCHEDULE_TICK_ALARM);
  if (!existing) {
    await chrome.alarms.create(SCHEDULE_TICK_ALARM, { periodInMinutes: 1 });
  }
}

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
  if (!alarm) return;
  if (alarm.name === RESUME_ALARM_NAME) {
    const state = await getState();
    cachedState = { ...state, pausedUntil: 0 };
    await chrome.storage.local.set({ pausedUntil: 0 });
    await updateBadge(cachedState);
    return;
  }
  if (alarm.name === SCHEDULE_TICK_ALARM) {
    const state = await getState();
    await updateBadge(state);
  }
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
  if (changes.downloadsCleanEnabled) {
    next.downloadsCleanEnabled = Boolean(changes.downloadsCleanEnabled.newValue);
  }
  if (changes.incognitoRedirectEnabled) {
    next.incognitoRedirectEnabled = Boolean(
      changes.incognitoRedirectEnabled.newValue
    );
  }
  if (changes.schedule) {
    next.schedule = normalizeSchedule(changes.schedule.newValue);
  }
  if (changes.pin) {
    next.pin = normalizePin(changes.pin.newValue);
  }
  if (changes.hiddenSearchEngines && Array.isArray(changes.hiddenSearchEngines.newValue)) {
    next.hiddenSearchEngines = [
      ...new Set(changes.hiddenSearchEngines.newValue.filter((id) => typeof id === 'string'))
    ];
  }
  if (changes.cleanLinksEnabled) {
    next.cleanLinksEnabled = Boolean(changes.cleanLinksEnabled.newValue);
  }
  if (changes.cleanedLinksCount && Number.isFinite(changes.cleanedLinksCount.newValue)) {
    next.cleanedLinksCount = changes.cleanedLinksCount.newValue;
  }
  if (changes.disabledRules) {
    next.disabledRules = Array.isArray(changes.disabledRules.newValue)
      ? [...new Set(changes.disabledRules.newValue.filter((r) => typeof r === 'string'))]
      : [];
  }
  if (changes.ruleExpiries) {
    next.ruleExpiries =
      changes.ruleExpiries.newValue &&
      typeof changes.ruleExpiries.newValue === 'object' &&
      !Array.isArray(changes.ruleExpiries.newValue)
        ? changes.ruleExpiries.newValue
        : {};
  }
  if (changes.language) {
    next.language = changes.language.newValue === 'en' ? 'en' : 'tr';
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
  await ensureScheduleTickAlarm();
  await syncDownloadsListeners();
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
  await ensureScheduleTickAlarm();
  await syncDownloadsListeners();
  await updateBadge(cachedState);
});

// --- Popup'tan gelen "Mevcut Geçmişi Temizle" isteğini işle ---
// YALNIZCA kullanıcının "Kurallar" listesinde tanımladığı filtrelere uyan kayıtları siler.
async function cleanExistingHistory() {
  const state = await getState();
  const activeRules = getActiveRules(
    state.rules,
    state.disabledRules,
    state.ruleExpiries
  );

  if (activeRules.length === 0) {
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
    const matchedRule = findMatchingRule(item.url, activeRules);
    if (matchedRule) {
      targets.push({ url: item.url, rule: matchedRule, kind: 'rule' });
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

  if (message.type === 'RESET_COUNTERS') {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    pendingCountDelta = 0;
    pendingRuleDeltas = {};
    stateWriteQueue = stateWriteQueue
      .then(async () => {
        const state = await getState();
        cachedState = {
          ...state,
          cleanedCount: 0,
          ruleCounts: {},
          cleanedLinksCount: 0
        };
        await chrome.storage.local.set({
          cleanedCount: 0,
          ruleCounts: {},
          cleanedLinksCount: 0
        });
      })
      .catch(() => {});
    stateWriteQueue
      .then(() => sendResponse({ ok: true }))
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'Sayaç sıfırlanamadı' })
      );
    return true;
  }

  if (message.type === 'GET_DOWNLOADS_PERMISSION') {
    chrome.permissions
      .contains({ permissions: ['downloads'] })
      .then((granted) => sendResponse({ ok: true, granted: Boolean(granted) }))
      .catch(() => sendResponse({ ok: true, granted: false }));
    return true;
  }

  if (message.type === 'GET_INCOGNITO_ACCESS') {
    chrome.extension
      .isAllowedIncognitoAccess()
      .then((allowed) => sendResponse({ ok: true, allowed: Boolean(allowed) }))
      .catch(() => sendResponse({ ok: true, allowed: false }));
    return true;
  }

  if (message.type === 'PIN_STATUS') {
    Promise.all([
      getState(),
      chrome.storage.session.get({ [SESSION_UNLOCK_KEY]: false })
    ])
      .then(([state, sessionData]) => {
        const enabled = Boolean(state.pin && state.pin.enabled);
        const unlocked = !enabled || Boolean(sessionData[SESSION_UNLOCK_KEY]);
        sendResponse({ ok: true, enabled, unlocked });
      })
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'PIN durumu okunamadı' })
      );
    return true;
  }

  if (message.type === 'PIN_UNLOCK') {
    getState()
      .then(async (state) => {
        if (!state.pin || !state.pin.enabled) {
          await chrome.storage.session.set({ [SESSION_UNLOCK_KEY]: true });
          return { ok: true, valid: true };
        }
        const valid = await verifyPin(String(message.pin || ''), state.pin);
        if (valid) {
          await chrome.storage.session.set({ [SESSION_UNLOCK_KEY]: true });
        }
        return { ok: true, valid };
      })
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'PIN doğrulanamadı' })
      );
    return true;
  }

  if (message.type === 'PIN_LOCK') {
    chrome.storage.session
      .remove(SESSION_UNLOCK_KEY)
      .then(() => sendResponse({ ok: true }))
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'Kilitleme hatası' })
      );
    return true;
  }

  if (message.type === 'PIN_SET') {
    getState()
      .then(async (state) => {
        if (state.pin && state.pin.enabled) {
          const validCurrent = await verifyPin(
            String(message.currentPin || ''),
            state.pin
          );
          if (!validCurrent) {
            return { ok: false, error: 'Mevcut PIN hatalı.' };
          }
        }
        const nextPin = await createPinRecord(String(message.pin || ''));
        cachedState = { ...state, pin: nextPin };
        await chrome.storage.local.set({ pin: nextPin });
        await chrome.storage.session.set({ [SESSION_UNLOCK_KEY]: true });
        return { ok: true };
      })
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'PIN kaydedilemedi.' })
      );
    return true;
  }

  if (message.type === 'PIN_DISABLE') {
    getState()
      .then(async (state) => {
        if (state.pin && state.pin.enabled) {
          const validCurrent = await verifyPin(
            String(message.currentPin || ''),
            state.pin
          );
          if (!validCurrent) {
            return { ok: false, error: 'Mevcut PIN hatalı.' };
          }
        }
        const emptyPin = { ...DEFAULT_STATE.pin };
        cachedState = { ...state, pin: emptyPin };
        await chrome.storage.local.set({ pin: emptyPin });
        await chrome.storage.session.remove(SESSION_UNLOCK_KEY);
        return { ok: true };
      })
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({ ok: false, error: err?.message || 'PIN kaldırılamadı.' })
      );
    return true;
  }

  return false;
});

// Service worker uyandığında rozeti, alarmı ve indirme dinleyicilerini senkron tut.
getState().then(async (state) => {
  if (state.pausedUntil && state.pausedUntil <= Date.now()) {
    cachedState = { ...state, pausedUntil: 0 };
    await chrome.storage.local.set({ pausedUntil: 0 });
    await chrome.alarms.clear(RESUME_ALARM_NAME);
  }
  await ensureScheduleTickAlarm();
  await syncDownloadsListeners();
  await updateBadge(cachedState);
});
