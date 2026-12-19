import {
  DEFAULT_STATE,
  PRESETS,
  PRESET_CATEGORIES,
  ALIAS_GROUPS,
  SEARCH_ENGINES,
  formatActiveTabHost,
  normalizeRule,
  parseRule,
  expandWithAliases,
  stripTrackingParams,
  computeRuleExpiry,
  formatExpiryRemaining,
  pruneExpiredRules,
  isWithinSchedule,
  isOutsideSchedule,
  isActiveProtection
} from './utils.js';
import { t, TRANSLATIONS } from './i18n.js';

// Lock screen & root
const pinLockScreen = document.getElementById('pinLockScreen');
const pinLockIcon = document.getElementById('pinLockIcon');
const pinUnlockForm = document.getElementById('pinUnlockForm');
const pinUnlockInput = document.getElementById('pinUnlockInput');
const pinUnlockFeedback = document.getElementById('pinUnlockFeedback');
const appRoot = document.getElementById('appRoot');

// Header & status
const enabledToggle = document.getElementById('enabledToggle');
const lockNowBtn = document.getElementById('lockNowBtn');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');

// Tabs
const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
const tabPanels = {
  rules: document.getElementById('panel-rules'),
  log: document.getElementById('panel-log'),
  settings: document.getElementById('panel-settings')
};

// Rules tab
const addCurrentTabBtn = document.getElementById('addCurrentTabBtn');
const addCurrentTabLabel = document.getElementById('addCurrentTabLabel');
const presetChips = document.getElementById('presetChips');
const togglePresetsBtn = document.getElementById('togglePresetsBtn');
const presetsDrawer = document.getElementById('presetsDrawer');
const presetCategoryPills = document.getElementById('presetCategoryPills');
const presetDrawerChips = document.getElementById('presetDrawerChips');
const expandAliasesToggle = document.getElementById('expandAliasesToggle');
const addRuleForm = document.getElementById('addRuleForm');
const ruleInput = document.getElementById('ruleInput');
const ruleDurationSelect = document.getElementById('ruleDurationSelect');
const addRuleBtn = document.getElementById('addRuleBtn');
const rulesFeedback = document.getElementById('rulesFeedback');
const ruleCount = document.getElementById('ruleCount');
const cleanedCounter = document.getElementById('cleanedCounter');
const resetCountersBtn = document.getElementById('resetCountersBtn');
const ruleList = document.getElementById('ruleList');
const rulesEmptyState = document.getElementById('rulesEmptyState');
const cleanNowBtn = document.getElementById('cleanNowBtn');

// Log tab
const logEnabledToggle = document.getElementById('logEnabledToggle');
const logSearchInput = document.getElementById('logSearchInput');
const clearLogBtn = document.getElementById('clearLogBtn');
const logList = document.getElementById('logList');
const logEmptyState = document.getElementById('logEmptyState');
const logFeedback = document.getElementById('logFeedback');

// Settings tab
const pauseStatePill = document.getElementById('pauseStatePill');
const pause15Btn = document.getElementById('pause15Btn');
const pause60Btn = document.getElementById('pause60Btn');
const resumeBtn = document.getElementById('resumeBtn');
const searchEnginePill = document.getElementById('searchEnginePill');
const searchEngineChips = document.getElementById('searchEngineChips');
const cleanLinksToggle = document.getElementById('cleanLinksToggle');
const linkCleanerInput = document.getElementById('linkCleanerInput');
const cleanLinkBtn = document.getElementById('cleanLinkBtn');
const cleanLinkResult = document.getElementById('cleanLinkResult');
const cleanLinkOutput = document.getElementById('cleanLinkOutput');
const copyCleanLinkBtn = document.getElementById('copyCleanLinkBtn');
const cleanedLinksCounter = document.getElementById('cleanedLinksCounter');
const removedParamsNote = document.getElementById('removedParamsNote');
const downloadsToggle = document.getElementById('downloadsToggle');
const incognitoToggle = document.getElementById('incognitoToggle');
const incognitoWarning = document.getElementById('incognitoWarning');
const scheduleToggle = document.getElementById('scheduleToggle');
const scheduleStatePill = document.getElementById('scheduleStatePill');
const scheduleControls = document.getElementById('scheduleControls');
const scheduleStartInput = document.getElementById('scheduleStartInput');
const scheduleEndInput = document.getElementById('scheduleEndInput');
const scheduleDayPills = Array.from(document.querySelectorAll('#scheduleDayPills .day-pill'));
const pinStatePill = document.getElementById('pinStatePill');
const pinSetupBox = document.getElementById('pinSetupBox');
const pinSetupForm = document.getElementById('pinSetupForm');
const pinNewInput = document.getElementById('pinNewInput');
const pinManageBox = document.getElementById('pinManageBox');
const pinLockCardBtn = document.getElementById('pinLockCardBtn');
const pinToggleChangeBtn = document.getElementById('pinToggleChangeBtn');
const pinToggleDisableBtn = document.getElementById('pinToggleDisableBtn');
const pinChangeForm = document.getElementById('pinChangeForm');
const pinChangeCurrentInput = document.getElementById('pinChangeCurrentInput');
const pinChangeNewInput = document.getElementById('pinChangeNewInput');
const pinDisableForm = document.getElementById('pinDisableForm');
const pinDisableCurrentInput = document.getElementById('pinDisableCurrentInput');
const pinCardFeedback = document.getElementById('pinCardFeedback');
const exportBtn = document.getElementById('exportBtn');
const importBtn = document.getElementById('importBtn');
const importFileInput = document.getElementById('importFileInput');
const themeDarkBtn = document.getElementById('themeDarkBtn');
const themeLightBtn = document.getElementById('themeLightBtn');
const langTrBtn = document.getElementById('langTrBtn');
const langEnBtn = document.getElementById('langEnBtn');
const settingsFeedback = document.getElementById('settingsFeedback');

const DEFAULT_SCHEDULE = {
  enabled: false,
  start: '09:00',
  end: '18:00',
  days: [1, 2, 3, 4, 5]
};

let state = {
  ...DEFAULT_STATE,
  rules: [],
  ruleCounts: {},
  schedule: { ...DEFAULT_SCHEDULE }
};
let pinStatus = { enabled: false, unlocked: true };
let incognitoAllowed = true;
let downloadsPermissionGranted = false;
let currentTheme = 'dark';
let activeTabHost = null;
let currentTab = 'rules';
let presetsExpanded = false;
let selectedPresetCategory = 'all';
let logEntries = [];
const revealedLogKeys = new Set();
const feedbackTimers = new Map();

function normalizeSchedule(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: Boolean(src.enabled),
    start: typeof src.start === 'string' && /^\d{2}:\d{2}$/.test(src.start)
      ? src.start
      : DEFAULT_SCHEDULE.start,
    end: typeof src.end === 'string' && /^\d{2}:\d{2}$/.test(src.end)
      ? src.end
      : DEFAULT_SCHEDULE.end,
    days: Array.isArray(src.days)
      ? src.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      : [...DEFAULT_SCHEDULE.days]
  };
}

function normalizeState(raw) {
  return {
    enabled: Boolean(raw.enabled),
    rules: Array.isArray(raw.rules) ? raw.rules : [],
    cleanedCount: Number.isFinite(raw.cleanedCount) ? raw.cleanedCount : 0,
    ruleCounts: raw.ruleCounts && typeof raw.ruleCounts === 'object' ? raw.ruleCounts : {},
    pausedUntil: Number.isFinite(raw.pausedUntil) ? raw.pausedUntil : 0,
    logEnabled: Boolean(raw.logEnabled),
    downloadsCleanEnabled: Boolean(raw.downloadsCleanEnabled),
    incognitoRedirectEnabled: Boolean(raw.incognitoRedirectEnabled),
    schedule: normalizeSchedule(raw.schedule),
    hiddenSearchEngines: Array.isArray(raw.hiddenSearchEngines)
      ? [...new Set(raw.hiddenSearchEngines.filter((id) => typeof id === 'string'))]
      : [],
    cleanLinksEnabled: Boolean(raw.cleanLinksEnabled),
    cleanedLinksCount: Number.isFinite(raw.cleanedLinksCount) ? raw.cleanedLinksCount : 0,
    disabledRules: Array.isArray(raw.disabledRules)
      ? [...new Set(raw.disabledRules.filter((r) => typeof r === 'string'))]
      : [],
    ruleExpiries:
      raw.ruleExpiries && typeof raw.ruleExpiries === 'object' && !Array.isArray(raw.ruleExpiries)
        ? raw.ruleExpiries
        : {},
    language: raw.language === 'en' ? 'en' : 'tr'
  };
}

function getPauseRemainingMs() {
  if (!state.pausedUntil) return 0;
  return Math.max(0, state.pausedUntil - Date.now());
}

function isPaused() {
  return state.enabled && getPauseRemainingMs() > 0;
}

function formatRemainingMinutes(ms) {
  return Math.max(1, Math.ceil(ms / 60000));
}

function formatTime(ts) {
  if (!Number.isFinite(ts)) return '--:--';
  const date = new Date(ts);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getLogEntryKey(entry, index) {
  return `${entry.ts ?? index}|${entry.rule ?? ''}|${entry.url || entry.masked || ''}`;
}

function setFeedback(el, message, type = '') {
  el.textContent = message;
  el.className = type ? `feedback ${type}` : 'feedback';
  const prevTimer = feedbackTimers.get(el);
  if (prevTimer) clearTimeout(prevTimer);
  if (message) {
    const timer = setTimeout(() => {
      el.textContent = '';
      el.className = 'feedback';
      feedbackTimers.delete(el);
    }, 3200);
    feedbackTimers.set(el, timer);
  }
}

function createEyeIcon(revealed) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z'
  );
  svg.appendChild(path);

  const circle = document.createElementNS(ns, 'circle');
  circle.setAttribute('cx', '12');
  circle.setAttribute('cy', '12');
  circle.setAttribute('r', '3');
  svg.appendChild(circle);

  if (revealed) {
    const slash = document.createElementNS(ns, 'path');
    slash.setAttribute('d', 'M3 3l18 18');
    svg.appendChild(slash);
  }

  return svg;
}

function createLockIcon(size = 15) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const rect = document.createElementNS(ns, 'rect');
  rect.setAttribute('x', '3');
  rect.setAttribute('y', '11');
  rect.setAttribute('width', '18');
  rect.setAttribute('height', '11');
  rect.setAttribute('rx', '2');
  rect.setAttribute('ry', '2');
  svg.appendChild(rect);

  const shackle = document.createElementNS(ns, 'path');
  shackle.setAttribute('d', 'M7 11V7a5 5 0 0 1 10 0v4');
  svg.appendChild(shackle);

  return svg;
}

function createThemeIcon(theme) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  if (theme === 'light') {
    // Moon icon -> switch to dark
    const moon = document.createElementNS(ns, 'path');
    moon.setAttribute('d', 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z');
    svg.appendChild(moon);
  } else {
    // Sun icon -> switch to light
    const sun = document.createElementNS(ns, 'circle');
    sun.setAttribute('cx', '12');
    sun.setAttribute('cy', '12');
    sun.setAttribute('r', '4');
    svg.appendChild(sun);
    const rays = [
      ['12', '2', '12', '4'],
      ['12', '20', '12', '22'],
      ['4.93', '4.93', '6.34', '6.34'],
      ['17.66', '17.66', '19.07', '19.07'],
      ['2', '12', '4', '12'],
      ['20', '12', '22', '12'],
      ['4.93', '19.07', '6.34', '17.66'],
      ['17.66', '6.34', '19.07', '4.93']
    ];
    for (const [x1, y1, x2, y2] of rays) {
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
      svg.appendChild(line);
    }
  }

  return svg;
}

let lastCleanedLink = '';
let lastCleanResultState = null; // null | { changed: boolean, removedParams: string[] }

function applyTheme(theme) {
  currentTheme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = currentTheme;
  const label = currentTheme === 'light' ? tr('themeToDark') : tr('themeToLight');
  themeToggleBtn.title = label;
  themeToggleBtn.setAttribute('aria-label', label);
  themeToggleBtn.replaceChildren(createThemeIcon(currentTheme));
  themeDarkBtn.classList.toggle('active', currentTheme === 'dark');
  themeLightBtn.classList.toggle('active', currentTheme === 'light');
}

async function setTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark';
  applyTheme(next);
  await chrome.storage.local.set({ theme: next });
}

function tr(key, vars = {}) {
  return t(state.language, key, vars);
}

function applyLanguage() {
  const lang = state.language === 'en' ? 'en' : 'tr';
  document.documentElement.lang = lang;
  langTrBtn?.classList.toggle('active', lang === 'tr');
  langEnBtn?.classList.toggle('active', lang === 'en');

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = tr(key);
  }
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', tr(key));
  }
  for (const el of document.querySelectorAll('[data-i18n-aria-label]')) {
    const key = el.getAttribute('data-i18n-aria-label');
    if (key) el.setAttribute('aria-label', tr(key));
  }
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', tr(key));
  }

  const dayNames = TRANSLATIONS[lang]?.days || TRANSLATIONS.tr.days;
  for (const pill of scheduleDayPills) {
    const day = Number(pill.dataset.day);
    if (dayNames[day]) pill.textContent = dayNames[day];
  }

  // Keep theme toggle tooltip/aria synced with current language
  const themeLabel = currentTheme === 'light' ? tr('themeToDark') : tr('themeToLight');
  themeToggleBtn.title = themeLabel;
  themeToggleBtn.setAttribute('aria-label', themeLabel);
}

async function setLanguage(lang) {
  const next = lang === 'en' ? 'en' : 'tr';
  state.language = next;
  await chrome.storage.local.set({ language: next });
  applyLanguage();
  render();
}

async function toggleRuleEnabled(rule) {
  const disabledSet = new Set(state.disabledRules || []);
  if (disabledSet.has(rule)) {
    disabledSet.delete(rule);
  } else {
    disabledSet.add(rule);
  }
  const nextDisabled = [...disabledSet];
  state.disabledRules = nextDisabled;
  await chrome.storage.local.set({ disabledRules: nextDisabled });
  renderRules();
}

async function loadState() {
  const stored = await chrome.storage.local.get({ ...DEFAULT_STATE, theme: 'dark' });
  state = normalizeState(stored);
  const pruned = pruneExpiredRules(
    state.rules,
    state.ruleExpiries,
    state.disabledRules
  );
  if (pruned.removed.length > 0) {
    state.rules = pruned.rules;
    state.ruleExpiries = pruned.ruleExpiries;
    state.disabledRules = pruned.disabledRules;
    await chrome.storage.local.set({
      rules: pruned.rules,
      ruleExpiries: pruned.ruleExpiries,
      disabledRules: pruned.disabledRules
    });
  }
  applyTheme(stored.theme);
  applyLanguage();
}

async function refreshPinStatus() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'PIN_STATUS' });
    if (response?.ok) {
      pinStatus = {
        enabled: Boolean(response.enabled),
        unlocked: Boolean(response.unlocked)
      };
    }
  } catch {
    pinStatus = { enabled: false, unlocked: true };
  }
  renderPinLockState();
}

async function refreshPermissionsStatus() {
  try {
    const [dlResp, incResp] = await Promise.all([
      chrome.runtime.sendMessage({ type: 'GET_DOWNLOADS_PERMISSION' }),
      chrome.runtime.sendMessage({ type: 'GET_INCOGNITO_ACCESS' })
    ]);
    downloadsPermissionGranted = Boolean(dlResp?.granted);
    incognitoAllowed = Boolean(incResp?.allowed);
  } catch {
    // keep previous values
  }
  renderSettingsFeatures();
}

async function loadActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTabHost = tab?.url ? formatActiveTabHost(tab.url) : null;
  } catch {
    activeTabHost = null;
  }
}

async function fetchLog() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_LOG' });
    if (response?.ok && Array.isArray(response.entries)) {
      logEntries = response.entries;
    } else {
      logEntries = [];
    }
  } catch {
    logEntries = [];
  }
  renderLog();
}

function switchTab(tabName) {
  currentTab = tabName;
  for (const btn of tabButtons) {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  }
  for (const [key, panel] of Object.entries(tabPanels)) {
    const active = key === tabName;
    panel.classList.toggle('active', active);
    panel.hidden = !active;
  }
  if (tabName === 'log') {
    fetchLog();
  } else if (tabName === 'settings') {
    refreshPermissionsStatus();
  }
}

function renderPinLockState() {
  const locked = pinStatus.enabled && !pinStatus.unlocked;
  pinLockScreen.hidden = !locked;
  appRoot.hidden = locked;
  lockNowBtn.hidden = !pinStatus.enabled;

  pinStatePill.textContent = pinStatus.enabled ? tr('pinActive') : tr('pinOff');
  pinStatePill.className = pinStatus.enabled ? 'status-pill' : 'status-pill off';
  pinSetupBox.hidden = pinStatus.enabled;
  pinManageBox.hidden = !pinStatus.enabled;

  if (locked) {
    pinUnlockInput.focus();
  }
}

function renderSearchEngines() {
  const selected = state.hiddenSearchEngines || [];
  searchEnginePill.textContent =
    selected.length > 0
      ? tr('searchEngineActive', { count: selected.length })
      : tr('searchEngineNone');
  searchEnginePill.className =
    selected.length > 0 ? 'status-pill' : 'status-pill off';

  searchEngineChips.innerHTML = '';
  for (const engine of SEARCH_ENGINES) {
    const active = selected.includes(engine.id);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = active ? 'chip added' : 'chip';
    chip.textContent = active ? `✓ ${engine.label}` : `+ ${engine.label}`;
    chip.title = active
      ? tr('searchEngineRemoveTitle', { label: engine.label })
      : tr('searchEngineAddTitle', { label: engine.label });
    chip.addEventListener('click', () => toggleSearchEngine(engine.id));
    searchEngineChips.appendChild(chip);
  }
}

async function toggleSearchEngine(engineId) {
  const current = new Set(state.hiddenSearchEngines || []);
  if (current.has(engineId)) {
    current.delete(engineId);
  } else {
    current.add(engineId);
  }
  const next = [...current];
  state.hiddenSearchEngines = next;
  await chrome.storage.local.set({ hiddenSearchEngines: next });
  renderSearchEngines();
  renderRules();
}

function renderRemovedParamsNote() {
  if (!lastCleanResultState) {
    removedParamsNote.textContent = '';
    return;
  }
  removedParamsNote.textContent = lastCleanResultState.changed
    ? tr('removedParamsLabel', { params: lastCleanResultState.removedParams.join(', ') })
    : tr('noTrackingParams');
}

function renderSettingsFeatures() {
  // Search engines & link cleaner
  renderSearchEngines();
  cleanLinksToggle.checked = Boolean(state.cleanLinksEnabled);
  cleanedLinksCounter.textContent = tr('cleanedLinksTotal', {
    count: state.cleanedLinksCount || 0
  });
  renderRemovedParamsNote();

  // Downloads toggle reflects both preference and granted permission
  downloadsToggle.checked = Boolean(
    state.downloadsCleanEnabled && downloadsPermissionGranted
  );

  // Incognito toggle + warning
  incognitoToggle.checked = Boolean(state.incognitoRedirectEnabled);
  incognitoWarning.hidden = !(state.incognitoRedirectEnabled && !incognitoAllowed);

  // Schedule controls
  const sched = state.schedule;
  scheduleToggle.checked = sched.enabled;
  scheduleControls.classList.toggle('disabled', !sched.enabled);
  scheduleStartInput.value = sched.start;
  scheduleEndInput.value = sched.end;

  for (const pill of scheduleDayPills) {
    const day = Number(pill.dataset.day);
    pill.classList.toggle('active', sched.days.includes(day));
  }

  if (!sched.enabled) {
    scheduleStatePill.textContent = tr('scheduleOff');
    scheduleStatePill.className = 'status-pill off';
  } else if (isWithinSchedule(sched)) {
    scheduleStatePill.textContent = tr('scheduleNowActive');
    scheduleStatePill.className = 'status-pill';
  } else {
    scheduleStatePill.textContent = tr('scheduleNowOutside');
    scheduleStatePill.className = 'status-pill schedule';
  }
}

function renderStatus() {
  enabledToggle.checked = state.enabled;
  const paused = isPaused();
  const outsideSchedule = isOutsideSchedule(state);
  const active = isActiveProtection(state);
  const remainingMin = formatRemainingMinutes(getPauseRemainingMs());

  statusDot.classList.toggle('off', !state.enabled);
  statusDot.classList.toggle('paused', paused);
  statusDot.classList.toggle('schedule', outsideSchedule);
  statusText.classList.toggle('paused', paused);
  statusText.classList.toggle('schedule', outsideSchedule);

  if (!state.enabled) {
    statusText.textContent = tr('statusOff');
    pauseStatePill.textContent = tr('statusStateOff');
    pauseStatePill.className = 'status-pill off';
    resumeBtn.hidden = true;
    pause15Btn.disabled = true;
    pause60Btn.disabled = true;
  } else if (paused) {
    statusText.textContent = tr('statusPaused', { min: remainingMin });
    pauseStatePill.textContent = tr('statusPausedRemaining', { min: remainingMin });
    pauseStatePill.className = 'status-pill paused';
    resumeBtn.hidden = false;
    pause15Btn.disabled = false;
    pause60Btn.disabled = false;
  } else if (outsideSchedule) {
    statusText.textContent = tr('statusSchedule');
    pauseStatePill.textContent = tr('statusSchedule');
    pauseStatePill.className = 'status-pill schedule';
    resumeBtn.hidden = true;
    pause15Btn.disabled = false;
    pause60Btn.disabled = false;
  } else if (active) {
    statusText.textContent = tr('statusActive');
    pauseStatePill.textContent = tr('statusStateActive');
    pauseStatePill.className = 'status-pill';
    resumeBtn.hidden = true;
    pause15Btn.disabled = false;
    pause60Btn.disabled = false;
  }
}

function renderCurrentTabButton() {
  if (!activeTabHost) {
    addCurrentTabBtn.disabled = true;
    addCurrentTabLabel.textContent = tr('currentTabBlocked');
    return;
  }
  const alreadyAdded = state.rules.includes(activeTabHost);
  if (alreadyAdded) {
    addCurrentTabBtn.disabled = true;
    addCurrentTabLabel.textContent = tr('currentTabAdded', { host: activeTabHost });
  } else {
    addCurrentTabBtn.disabled = false;
    addCurrentTabLabel.textContent = tr('addCurrentTab', { host: activeTabHost });
  }
}

function getAllPresetItems() {
  const seen = new Set();
  const all = [];
  for (const cat of PRESET_CATEGORIES) {
    for (const item of cat.items) {
      if (!seen.has(item)) {
        seen.add(item);
        all.push(item);
      }
    }
  }
  return all;
}

function createPresetChip(preset) {
  const added = state.rules.includes(preset);
  const aliases = ALIAS_GROUPS?.[preset];
  const extraAliases = Array.isArray(aliases)
    ? aliases.filter((host) => host !== preset)
    : [];

  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = added ? 'chip added' : 'chip';
  chip.textContent = added ? `✓ ${preset}` : `+ ${preset}`;
  if (added) {
    chip.title = tr('presetRemoveTitle', { preset });
  } else if (extraAliases.length > 0) {
    chip.title = tr('presetAddAliasTitle', {
      preset,
      aliases: extraAliases.join(', ')
    });
  } else {
    chip.title = tr('presetAddTitle', { preset });
  }

  chip.addEventListener('click', () => {
    if (added) {
      removeRule(preset);
    } else {
      addRule(preset);
    }
  });
  return chip;
}

function renderPresetDrawer() {
  const totalCount = getAllPresetItems().length;
  togglePresetsBtn.setAttribute('aria-expanded', String(presetsExpanded));
  togglePresetsBtn.textContent = presetsExpanded
    ? tr('hideAll')
    : tr('showAll', { count: totalCount });
  presetsDrawer.hidden = !presetsExpanded;

  if (!presetsExpanded) return;

  presetCategoryPills.innerHTML = '';
  const filterOptions = [
    { id: 'all', label: tr('allCategory') },
    ...PRESET_CATEGORIES.map((cat) => {
      const key = `cat_${cat.id}`;
      const translated = tr(key);
      return { id: cat.id, label: translated !== key ? translated : cat.label };
    })
  ];
  for (const option of filterOptions) {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className =
      selectedPresetCategory === option.id ? 'cat-pill active' : 'cat-pill';
    pill.textContent = option.label;
    pill.addEventListener('click', () => {
      selectedPresetCategory = option.id;
      renderPresetDrawer();
    });
    presetCategoryPills.appendChild(pill);
  }

  presetDrawerChips.innerHTML = '';
  const items =
    selectedPresetCategory === 'all'
      ? getAllPresetItems()
      : PRESET_CATEGORIES.find((cat) => cat.id === selectedPresetCategory)?.items || [];

  for (const preset of items) {
    presetDrawerChips.appendChild(createPresetChip(preset));
  }
}

function renderPresets() {
  presetChips.innerHTML = '';
  for (const preset of PRESETS) {
    presetChips.appendChild(createPresetChip(preset));
  }
  renderPresetDrawer();
}

function getRuleBadgeMeta(rule) {
  const { path, query } = parseRule(rule);
  if (query) {
    return { cls: 'query', label: tr('badgeQuery') };
  }
  if (path) {
    return { cls: 'path', label: tr('badgePath') };
  }
  return { cls: 'domain', label: tr('badgeDomain') };
}

function renderRules() {
  const liveCountEl = document.getElementById('ruleCount');
  if (liveCountEl) liveCountEl.textContent = String(state.rules.length);
  cleanedCounter.textContent = tr('cleanedTotal', { count: state.cleanedCount });
  const hasAnyCount =
    state.cleanedCount > 0 ||
    (state.cleanedLinksCount || 0) > 0 ||
    Object.values(state.ruleCounts || {}).some((v) => v > 0);
  if (resetCountersBtn) resetCountersBtn.disabled = !hasAnyCount;
  ruleList.innerHTML = '';

  if (state.rules.length === 0) {
    rulesEmptyState.style.display = 'block';
    cleanNowBtn.disabled = true;
    return;
  }

  rulesEmptyState.style.display = 'none';
  cleanNowBtn.disabled = false;

  const disabledSet = new Set(state.disabledRules || []);
  const expiries = state.ruleExpiries || {};

  for (const rule of state.rules) {
    const badgeMeta = getRuleBadgeMeta(rule);
    const isRuleEnabled = !disabledSet.has(rule);
    const expiresAt = expiries[rule];
    const hitCount = Number.isFinite(state.ruleCounts[rule]) ? state.ruleCounts[rule] : 0;

    const li = document.createElement('li');
    li.className = isRuleEnabled ? 'rule-item' : 'rule-item disabled';

    const info = document.createElement('div');
    info.className = 'rule-info';

    const badge = document.createElement('span');
    badge.className = `rule-badge ${badgeMeta.cls}`;
    badge.textContent = badgeMeta.label;

    const text = document.createElement('span');
    text.className = 'rule-text';
    text.textContent = rule;
    text.title = rule;

    info.appendChild(badge);
    info.appendChild(text);

    if (Number.isFinite(expiresAt) && expiresAt > 0) {
      const expPill = document.createElement('span');
      expPill.className = 'expiry-pill';
      expPill.textContent = formatExpiryRemaining(expiresAt, state.language);
      expPill.title = new Date(expiresAt).toLocaleString();
      info.appendChild(expPill);
    }

    const actions = document.createElement('div');
    actions.className = 'rule-actions';

    const hits = document.createElement('span');
    hits.className = hitCount > 0 ? 'hit-badge nonzero' : 'hit-badge';
    hits.textContent = String(hitCount);
    hits.title = tr('cleanedTotal', { count: hitCount });

    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'switch-xs';
    toggleLabel.title = isRuleEnabled
      ? tr('ruleEnabledTitle')
      : tr('ruleDisabledTitle');
    const toggleInput = document.createElement('input');
    toggleInput.type = 'checkbox';
    toggleInput.checked = isRuleEnabled;
    toggleInput.setAttribute(
      'aria-label',
      `${rule} — ${isRuleEnabled ? tr('ruleEnabledTitle') : tr('ruleDisabledTitle')}`
    );
    toggleInput.addEventListener('change', () => toggleRuleEnabled(rule));
    const toggleSlider = document.createElement('span');
    toggleSlider.className = 'slider';
    toggleLabel.appendChild(toggleInput);
    toggleLabel.appendChild(toggleSlider);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'delete-btn';
    delBtn.textContent = '×';
    delBtn.title = tr('ruleRemoveAria', { rule });
    delBtn.setAttribute('aria-label', tr('ruleRemoveAria', { rule }));
    delBtn.addEventListener('click', () => removeRule(rule));

    actions.appendChild(hits);
    actions.appendChild(toggleLabel);
    actions.appendChild(delBtn);

    li.appendChild(info);
    li.appendChild(actions);
    ruleList.appendChild(li);
  }
}

function renderLog() {
  logEnabledToggle.checked = state.logEnabled;
  const query = logSearchInput.value.trim().toLowerCase();

  const filtered = logEntries.filter((entry) => {
    if (!query) return true;
    const masked = String(entry.masked || '').toLowerCase();
    const rule = String(entry.rule || '').toLowerCase();
    const url = String(entry.url || '').toLowerCase();
    return masked.includes(query) || rule.includes(query) || url.includes(query);
  });

  logList.innerHTML = '';
  clearLogBtn.disabled = logEntries.length === 0;

  if (filtered.length === 0) {
    logEmptyState.style.display = 'block';
    if (!state.logEnabled && logEntries.length === 0) {
      logEmptyState.textContent = tr('logEmptyOff');
    } else if (query && logEntries.length > 0) {
      logEmptyState.textContent = tr('logEmptySearch');
    } else {
      logEmptyState.textContent = tr('logEmptyNone');
    }
    return;
  }

  logEmptyState.style.display = 'none';

  filtered.forEach((entry, index) => {
    const isBulk = Boolean(entry.bulkCount);
    const hasUrl = !isBulk && Boolean(entry.url);
    const entryKey = getLogEntryKey(entry, index);
    const isRevealed = hasUrl && revealedLogKeys.has(entryKey);

    const li = document.createElement('li');
    li.className = isBulk ? 'log-item bulk' : 'log-item';

    const top = document.createElement('div');
    top.className = 'log-top';

    const addr = document.createElement('span');
    addr.className = isRevealed ? 'log-address revealed' : 'log-address';
    addr.textContent = isRevealed ? entry.url : (entry.masked || entry.rule || '—');
    addr.title = isRevealed ? entry.url : (entry.masked || '');
    top.appendChild(addr);

    if (hasUrl) {
      const eyeBtn = document.createElement('button');
      eyeBtn.type = 'button';
      eyeBtn.className = isRevealed ? 'eye-btn active' : 'eye-btn';
      const eyeLabel = isRevealed ? tr('logHideUrl') : tr('logShowUrl');
      eyeBtn.title = eyeLabel;
      eyeBtn.setAttribute('aria-label', eyeLabel);
      eyeBtn.appendChild(createEyeIcon(isRevealed));
      eyeBtn.addEventListener('click', () => {
        if (revealedLogKeys.has(entryKey)) {
          revealedLogKeys.delete(entryKey);
        } else {
          revealedLogKeys.add(entryKey);
        }
        renderLog();
      });
      top.appendChild(eyeBtn);
    }

    const meta = document.createElement('div');
    meta.className = 'log-meta';

    const rulePill = document.createElement('span');
    rulePill.className = 'rule-pill';
    rulePill.textContent = entry.rule || tr('logRuleFallback');
    rulePill.title = entry.rule || '';

    const time = document.createElement('span');
    time.className = 'log-time';
    time.textContent = formatTime(entry.ts);

    meta.appendChild(rulePill);
    meta.appendChild(time);

    li.appendChild(top);
    li.appendChild(meta);
    logList.appendChild(li);
  });
}

function render() {
  renderStatus();
  renderCurrentTabButton();
  renderPresets();
  renderRules();
  renderLog();
  renderSettingsFeatures();
  renderPinLockState();
}

async function addRule(rawValue) {
  const normalized = normalizeRule(rawValue);
  if (!normalized) {
    setFeedback(rulesFeedback, tr('fbInvalidRule'), 'error');
    return;
  }

  const parsed = parseRule(normalized);
  const shouldExpand = expandAliasesToggle.checked && !parsed.path && !parsed.query;
  const candidates = shouldExpand ? expandWithAliases(normalized) : [normalized];
  const toAdd = candidates.filter((item) => !state.rules.includes(item));

  if (toAdd.length === 0) {
    setFeedback(rulesFeedback, tr('fbRuleExists', { rule: normalized }), 'error');
    return;
  }

  const duration = ruleDurationSelect?.value || 'permanent';
  const expiresAt = computeRuleExpiry(duration);
  const nextExpiries = { ...(state.ruleExpiries || {}) };
  if (expiresAt > 0) {
    for (const item of toAdd) {
      nextExpiries[item] = expiresAt;
    }
  }

  const nextRules = [...toAdd, ...state.rules];
  state = { ...state, rules: nextRules, ruleExpiries: nextExpiries };
  await chrome.storage.local.set({ rules: nextRules, ruleExpiries: nextExpiries });
  ruleInput.value = '';
  if (ruleDurationSelect) ruleDurationSelect.value = 'permanent';
  render();

  setFeedback(rulesFeedback, tr('fbRuleAdded', { rules: toAdd.join(', ') }), 'success');
}

async function removeRule(rule) {
  const nextRules = state.rules.filter((item) => item !== rule);
  const nextDisabled = (state.disabledRules || []).filter((item) => item !== rule);
  const nextExpiries = { ...(state.ruleExpiries || {}) };
  delete nextExpiries[rule];
  state = {
    ...state,
    rules: nextRules,
    disabledRules: nextDisabled,
    ruleExpiries: nextExpiries
  };
  await chrome.storage.local.set({
    rules: nextRules,
    disabledRules: nextDisabled,
    ruleExpiries: nextExpiries
  });
  render();
  setFeedback(rulesFeedback, tr('fbRuleRemoved', { rule }));
}

async function pauseFor(minutes) {
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'PAUSE_FOR',
      minutes
    });
    if (response?.ok) {
      state.pausedUntil = Number.isFinite(response.pausedUntil) ? response.pausedUntil : 0;
      renderStatus();
      if (minutes === 0) {
        setFeedback(settingsFeedback, tr('fbProtectionResumed'), 'success');
      } else {
        const duration =
          minutes === 60 ? tr('fbDurationHour') : tr('fbDurationMin', { min: minutes });
        setFeedback(settingsFeedback, tr('fbProtectionPaused', { duration }), 'success');
      }
    } else {
      setFeedback(settingsFeedback, tr('fbStatusUpdateFailed'), 'error');
    }
  } catch {
    setFeedback(settingsFeedback, tr('fbBgUnreachable'), 'error');
  }
}

function exportRulesJson() {
  const payload = {
    app: 'Fisilti',
    version: '2.1.0',
    exportedAt: new Date().toISOString(),
    rules: state.rules
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'fisilti-kurallar.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  setFeedback(settingsFeedback, tr('fbExported', { count: state.rules.length }), 'success');
}

async function importRulesJson(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.rules)
        ? parsed.rules
        : null;

    if (!rawList) {
      setFeedback(settingsFeedback, tr('fbInvalidBackup'), 'error');
      return;
    }

    const existing = new Set(state.rules);
    const added = [];
    for (const item of rawList) {
      const normalized = normalizeRule(typeof item === 'string' ? item : '');
      if (normalized && !existing.has(normalized)) {
        existing.add(normalized);
        added.push(normalized);
      }
    }

    if (added.length === 0) {
      setFeedback(settingsFeedback, tr('fbNoNewRules'));
      return;
    }

    const nextRules = [...added, ...state.rules];
    state = { ...state, rules: nextRules };
    await chrome.storage.local.set({ rules: nextRules });
    render();
    setFeedback(settingsFeedback, tr('fbImported', { count: added.length }), 'success');
  } catch {
    setFeedback(settingsFeedback, tr('fbJsonReadError'), 'error');
  } finally {
    importFileInput.value = '';
  }
}

async function updateSchedule(patch) {
  const nextSchedule = normalizeSchedule({ ...state.schedule, ...patch });
  state = { ...state, schedule: nextSchedule };
  await chrome.storage.local.set({ schedule: nextSchedule });
  renderStatus();
  renderSettingsFeatures();
}

async function lockPopupNow() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'PIN_LOCK' });
    if (response?.ok) {
      pinStatus.unlocked = false;
      pinUnlockInput.value = '';
      pinUnlockFeedback.textContent = '';
      pinChangeForm.hidden = true;
      pinDisableForm.hidden = true;
      renderPinLockState();
    }
  } catch {
    setFeedback(pinCardFeedback, tr('fbLockFailed'), 'error');
  }
}

// Event Listeners
for (const btn of tabButtons) {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
}

lockNowBtn.addEventListener('click', lockPopupNow);
pinLockCardBtn.addEventListener('click', lockPopupNow);

pinUnlockForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const pin = pinUnlockInput.value.trim();
  if (!/^\d{4,6}$/.test(pin)) {
    setFeedback(pinUnlockFeedback, tr('fbPinFormat'), 'error');
    return;
  }
  try {
    const response = await chrome.runtime.sendMessage({ type: 'PIN_UNLOCK', pin });
    if (response?.ok && response.valid) {
      pinStatus.unlocked = true;
      pinUnlockInput.value = '';
      pinUnlockFeedback.textContent = '';
      renderPinLockState();
      await Promise.all([loadState(), loadActiveTab(), refreshPermissionsStatus()]);
      render();
    } else {
      pinUnlockInput.value = '';
      pinUnlockInput.focus();
      setFeedback(pinUnlockFeedback, tr('fbPinWrong'), 'error');
    }
  } catch {
    setFeedback(pinUnlockFeedback, tr('fbBgUnreachable'), 'error');
  }
});

downloadsToggle.addEventListener('change', async () => {
  const wantEnabled = downloadsToggle.checked;
  if (wantEnabled) {
    let granted = downloadsPermissionGranted;
    if (!granted) {
      try {
        granted = await chrome.permissions.request({ permissions: ['downloads'] });
      } catch {
        granted = false;
      }
    }
    downloadsPermissionGranted = Boolean(granted);
    if (!granted) {
      downloadsToggle.checked = false;
      state.downloadsCleanEnabled = false;
      await chrome.storage.local.set({ downloadsCleanEnabled: false });
      setFeedback(settingsFeedback, tr('fbDownloadsDenied'), 'error');
      return;
    }
  }
  state = { ...state, downloadsCleanEnabled: wantEnabled };
  await chrome.storage.local.set({ downloadsCleanEnabled: wantEnabled });
  setFeedback(
    settingsFeedback,
    wantEnabled ? tr('fbDownloadsOn') : tr('fbDownloadsOff'),
    'success'
  );
});

incognitoToggle.addEventListener('change', async () => {
  const enabled = incognitoToggle.checked;
  state = { ...state, incognitoRedirectEnabled: enabled };
  await chrome.storage.local.set({ incognitoRedirectEnabled: enabled });
  await refreshPermissionsStatus();
  if (enabled && !incognitoAllowed) {
    setFeedback(settingsFeedback, tr('fbIncognitoNeeded'), 'error');
  } else {
    setFeedback(
      settingsFeedback,
      enabled ? tr('fbIncognitoOn') : tr('fbIncognitoOff'),
      'success'
    );
  }
});

scheduleToggle.addEventListener('change', () => {
  updateSchedule({ enabled: scheduleToggle.checked });
});

scheduleStartInput.addEventListener('change', () => {
  updateSchedule({ start: scheduleStartInput.value });
});

scheduleEndInput.addEventListener('change', () => {
  updateSchedule({ end: scheduleEndInput.value });
});

for (const pill of scheduleDayPills) {
  pill.addEventListener('click', () => {
    const day = Number(pill.dataset.day);
    const current = new Set(state.schedule.days);
    if (current.has(day)) {
      current.delete(day);
    } else {
      current.add(day);
    }
    updateSchedule({ days: Array.from(current) });
  });
}

pinSetupForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const pin = pinNewInput.value.trim();
  if (!/^\d{4,6}$/.test(pin)) {
    setFeedback(pinCardFeedback, tr('fbPinFormat'), 'error');
    return;
  }
  try {
    const response = await chrome.runtime.sendMessage({ type: 'PIN_SET', pin });
    if (response?.ok) {
      pinNewInput.value = '';
      pinStatus = { enabled: true, unlocked: true };
      renderPinLockState();
      setFeedback(pinCardFeedback, tr('fbPinEnabled'), 'success');
    } else {
      setFeedback(pinCardFeedback, response?.error || tr('fbPinSetFailed'), 'error');
    }
  } catch {
    setFeedback(pinCardFeedback, tr('fbBgUnreachable'), 'error');
  }
});

pinToggleChangeBtn.addEventListener('click', () => {
  const show = pinChangeForm.hidden;
  pinChangeForm.hidden = !show;
  pinDisableForm.hidden = true;
  if (show) pinChangeCurrentInput.focus();
});

pinToggleDisableBtn.addEventListener('click', () => {
  const show = pinDisableForm.hidden;
  pinDisableForm.hidden = !show;
  pinChangeForm.hidden = true;
  if (show) pinDisableCurrentInput.focus();
});

pinChangeForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const currentPin = pinChangeCurrentInput.value.trim();
  const pin = pinChangeNewInput.value.trim();
  if (!/^\d{4,6}$/.test(pin)) {
    setFeedback(pinCardFeedback, tr('fbNewPinFormat'), 'error');
    return;
  }
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'PIN_SET',
      pin,
      currentPin
    });
    if (response?.ok) {
      pinChangeCurrentInput.value = '';
      pinChangeNewInput.value = '';
      pinChangeForm.hidden = true;
      setFeedback(pinCardFeedback, tr('fbPinUpdated'), 'success');
    } else {
      setFeedback(pinCardFeedback, response?.error || tr('fbPinCurrentWrong'), 'error');
    }
  } catch {
    setFeedback(pinCardFeedback, tr('fbBgUnreachable'), 'error');
  }
});

pinDisableForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const currentPin = pinDisableCurrentInput.value.trim();
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'PIN_DISABLE',
      currentPin
    });
    if (response?.ok) {
      pinDisableCurrentInput.value = '';
      pinDisableForm.hidden = true;
      pinStatus = { enabled: false, unlocked: true };
      renderPinLockState();
      setFeedback(pinCardFeedback, tr('fbPinDisabled'), 'success');
    } else {
      setFeedback(pinCardFeedback, response?.error || tr('fbPinCurrentWrong'), 'error');
    }
  } catch {
    setFeedback(pinCardFeedback, tr('fbBgUnreachable'), 'error');
  }
});

enabledToggle.addEventListener('change', async () => {
  const enabled = enabledToggle.checked;
  state = { ...state, enabled };
  await chrome.storage.local.set({ enabled });
  renderStatus();
});

themeToggleBtn.addEventListener('click', () => {
  setTheme(currentTheme === 'light' ? 'dark' : 'light');
});

themeDarkBtn.addEventListener('click', () => setTheme('dark'));
themeLightBtn.addEventListener('click', () => setTheme('light'));
langTrBtn?.addEventListener('click', () => setLanguage('tr'));
langEnBtn?.addEventListener('click', () => setLanguage('en'));

addCurrentTabBtn.addEventListener('click', () => {
  if (activeTabHost) addRule(activeTabHost);
});

togglePresetsBtn.addEventListener('click', () => {
  presetsExpanded = !presetsExpanded;
  renderPresetDrawer();
});

addRuleForm.addEventListener('submit', (event) => {
  event.preventDefault();
  addRule(ruleInput.value);
});

cleanNowBtn.addEventListener('click', async () => {
  cleanNowBtn.disabled = true;
  cleanNowBtn.textContent = tr('cleaningBtn');

  try {
    const response = await chrome.runtime.sendMessage({ type: 'CLEAN_EXISTING' });
    if (response?.ok) {
      await loadState();
      renderRules();
      const deleted = response.deleted ?? 0;
      setFeedback(
        rulesFeedback,
        deleted > 0 ? tr('fbCleanResult', { count: deleted }) : tr('fbCleanNone'),
        'success'
      );
      if (currentTab === 'log') {
        fetchLog();
      }
    } else {
      setFeedback(rulesFeedback, response?.error || tr('fbCleanError'), 'error');
    }
  } catch {
    setFeedback(rulesFeedback, tr('fbBgUnreachable'), 'error');
  } finally {
    cleanNowBtn.textContent = tr('cleanExisting');
    cleanNowBtn.disabled = state.rules.length === 0;
  }
});

logEnabledToggle.addEventListener('change', async () => {
  const logEnabled = logEnabledToggle.checked;
  state = { ...state, logEnabled };
  await chrome.storage.local.set({ logEnabled });
  renderLog();
  setFeedback(
    logFeedback,
    logEnabled ? tr('fbLogOn') : tr('fbLogOff'),
    'success'
  );
});

logSearchInput.addEventListener('input', () => renderLog());

clearLogBtn.addEventListener('click', async () => {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'CLEAR_LOG' });
    if (response?.ok) {
      logEntries = [];
      revealedLogKeys.clear();
      renderLog();
      setFeedback(logFeedback, tr('fbLogCleared'), 'success');
    } else {
      setFeedback(logFeedback, tr('fbLogClearFailed'), 'error');
    }
  } catch {
    setFeedback(logFeedback, tr('fbBgUnreachable'), 'error');
  }
});

pause15Btn.addEventListener('click', () => pauseFor(15));
pause60Btn.addEventListener('click', () => pauseFor(60));
resumeBtn.addEventListener('click', () => pauseFor(0));

exportBtn.addEventListener('click', exportRulesJson);
importBtn.addEventListener('click', () => importFileInput.click());
importFileInput.addEventListener('change', () => {
  importRulesJson(importFileInput.files?.[0]);
});

cleanLinksToggle.addEventListener('change', async () => {
  const next = cleanLinksToggle.checked;
  state.cleanLinksEnabled = next;
  await chrome.storage.local.set({ cleanLinksEnabled: next });
  renderRules();
  setFeedback(
    settingsFeedback,
    next ? tr('fbLinkCleanerOn') : tr('fbLinkCleanerOff'),
    next ? 'success' : ''
  );
});

cleanLinkBtn.addEventListener('click', () => {
  const raw = linkCleanerInput.value.trim();
  if (!raw) {
    setFeedback(settingsFeedback, tr('fbPasteLink'), 'error');
    return;
  }
  const { cleanUrl, removedParams, changed } = stripTrackingParams(raw);
  if (!cleanUrl) {
    setFeedback(settingsFeedback, tr('fbInvalidUrl'), 'error');
    return;
  }
  lastCleanedLink = cleanUrl;
  lastCleanResultState = { changed, removedParams };
  cleanLinkOutput.textContent = cleanUrl;
  cleanLinkOutput.title = cleanUrl;
  cleanLinkResult.hidden = false;
  renderRemovedParamsNote();
  setFeedback(
    settingsFeedback,
    changed ? tr('fbParamsRemoved', { count: removedParams.length }) : tr('fbLinkAlreadyClean'),
    'success'
  );
});

resetCountersBtn.addEventListener('click', async () => {
  resetCountersBtn.disabled = true;
  try {
    const response = await chrome.runtime.sendMessage({ type: 'RESET_COUNTERS' });
    if (response?.ok) {
      state.cleanedCount = 0;
      state.ruleCounts = {};
      state.cleanedLinksCount = 0;
      renderRules();
      renderSettingsFeatures();
      setFeedback(rulesFeedback, tr('fbCountersReset'), 'success');
    } else {
      setFeedback(rulesFeedback, response?.error || tr('fbCountersResetFailed'), 'error');
    }
  } catch {
    setFeedback(rulesFeedback, tr('fbBgUnreachable'), 'error');
  }
});

copyCleanLinkBtn.addEventListener('click', async () => {
  if (!lastCleanedLink) return;
  try {
    await navigator.clipboard.writeText(lastCleanedLink);
    setFeedback(settingsFeedback, tr('fbCopied'), 'success');
  } catch {
    setFeedback(settingsFeedback, tr('fbCopyFailed'), 'error');
  }
});

// Keep synced across windows / background updates
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;

  let shouldRender = false;
  if (changes.enabled) {
    state.enabled = Boolean(changes.enabled.newValue);
    shouldRender = true;
  }
  if (changes.rules) {
    state.rules = Array.isArray(changes.rules.newValue) ? changes.rules.newValue : [];
    shouldRender = true;
  }
  if (changes.cleanedCount && Number.isFinite(changes.cleanedCount.newValue)) {
    state.cleanedCount = changes.cleanedCount.newValue;
    shouldRender = true;
  }
  if (changes.ruleCounts) {
    state.ruleCounts =
      changes.ruleCounts.newValue && typeof changes.ruleCounts.newValue === 'object'
        ? changes.ruleCounts.newValue
        : {};
    shouldRender = true;
  }
  if (changes.pausedUntil) {
    state.pausedUntil = Number.isFinite(changes.pausedUntil.newValue)
      ? changes.pausedUntil.newValue
      : 0;
    shouldRender = true;
  }
  if (changes.logEnabled) {
    state.logEnabled = Boolean(changes.logEnabled.newValue);
    shouldRender = true;
  }
  if (changes.downloadsCleanEnabled) {
    state.downloadsCleanEnabled = Boolean(changes.downloadsCleanEnabled.newValue);
    shouldRender = true;
  }
  if (changes.incognitoRedirectEnabled) {
    state.incognitoRedirectEnabled = Boolean(changes.incognitoRedirectEnabled.newValue);
    shouldRender = true;
  }
  if (changes.schedule) {
    state.schedule = normalizeSchedule(changes.schedule.newValue);
    shouldRender = true;
  }
  if (changes.hiddenSearchEngines) {
    state.hiddenSearchEngines = Array.isArray(changes.hiddenSearchEngines.newValue)
      ? [...new Set(changes.hiddenSearchEngines.newValue.filter((id) => typeof id === 'string'))]
      : [];
    shouldRender = true;
  }
  if (changes.cleanLinksEnabled) {
    state.cleanLinksEnabled = Boolean(changes.cleanLinksEnabled.newValue);
    shouldRender = true;
  }
  if (changes.cleanedLinksCount && Number.isFinite(changes.cleanedLinksCount.newValue)) {
    state.cleanedLinksCount = changes.cleanedLinksCount.newValue;
    shouldRender = true;
  }
  if (changes.disabledRules) {
    state.disabledRules = Array.isArray(changes.disabledRules.newValue)
      ? [...new Set(changes.disabledRules.newValue.filter((r) => typeof r === 'string'))]
      : [];
    shouldRender = true;
  }
  if (changes.ruleExpiries) {
    state.ruleExpiries =
      changes.ruleExpiries.newValue &&
      typeof changes.ruleExpiries.newValue === 'object' &&
      !Array.isArray(changes.ruleExpiries.newValue)
        ? changes.ruleExpiries.newValue
        : {};
    shouldRender = true;
  }
  if (changes.language) {
    state.language = changes.language.newValue === 'en' ? 'en' : 'tr';
    applyLanguage();
    shouldRender = true;
  }
  if (changes.pin) {
    refreshPinStatus();
  }
  if (changes.theme) {
    applyTheme(changes.theme.newValue);
  }

  if (shouldRender) {
    render();
  }
});

(async () => {
  lockNowBtn.replaceChildren(createLockIcon(14));
  pinLockIcon.replaceChildren(createLockIcon(20));
  try {
    const prefs = await chrome.storage.local.get({ theme: 'dark', language: 'tr' });
    state.language = prefs.language === 'en' ? 'en' : 'tr';
    applyTheme(prefs.theme);
    applyLanguage();
  } catch {
    applyTheme('dark');
    applyLanguage();
  }
  await refreshPinStatus();
  if (!(pinStatus.enabled && !pinStatus.unlocked)) {
    await Promise.all([loadState(), loadActiveTab(), refreshPermissionsStatus()]);
    render();
  }
  // Refresh pause countdown & schedule status if popup stays open
  setInterval(() => {
    if (state.pausedUntil || state.schedule.enabled) {
      renderStatus();
      renderSettingsFeatures();
    }
  }, 15000);
})();
