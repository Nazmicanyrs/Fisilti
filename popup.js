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
  isWithinSchedule,
  isOutsideSchedule,
  isActiveProtection
} from './utils.js';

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
    cleanedLinksCount: Number.isFinite(raw.cleanedLinksCount) ? raw.cleanedLinksCount : 0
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

function applyTheme(theme) {
  currentTheme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = currentTheme;
  const label = currentTheme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç';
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

async function loadState() {
  const stored = await chrome.storage.local.get({ ...DEFAULT_STATE, theme: 'dark' });
  state = normalizeState(stored);
  applyTheme(stored.theme);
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

  pinStatePill.textContent = pinStatus.enabled ? 'Aktif' : 'Kapalı';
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
    selected.length > 0 ? `${selected.length} aktif` : '0 seçili';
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
      ? `${engine.label} gizlemesini kaldır`
      : `${engine.label} aramalarını geçmişten gizle`;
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

function renderSettingsFeatures() {
  // Search engines & link cleaner
  renderSearchEngines();
  cleanLinksToggle.checked = Boolean(state.cleanLinksEnabled);
  cleanedLinksCounter.textContent = `${state.cleanedLinksCount || 0} link temizlendi`;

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
    scheduleStatePill.textContent = 'Kapalı';
    scheduleStatePill.className = 'status-pill off';
  } else if (isWithinSchedule(sched)) {
    scheduleStatePill.textContent = 'Şu an aktif';
    scheduleStatePill.className = 'status-pill';
  } else {
    scheduleStatePill.textContent = 'Şu an zaman dışı';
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
    statusText.textContent = 'Koruma kapalı';
    pauseStatePill.textContent = 'Kapalı';
    pauseStatePill.className = 'status-pill off';
    resumeBtn.hidden = true;
    pause15Btn.disabled = true;
    pause60Btn.disabled = true;
  } else if (paused) {
    statusText.textContent = `Duraklatıldı (${remainingMin} dk)`;
    pauseStatePill.textContent = `${remainingMin} dk kaldı`;
    pauseStatePill.className = 'status-pill paused';
    resumeBtn.hidden = false;
    pause15Btn.disabled = false;
    pause60Btn.disabled = false;
  } else if (outsideSchedule) {
    statusText.textContent = 'Zaman dışı';
    pauseStatePill.textContent = 'Zaman dışı';
    pauseStatePill.className = 'status-pill schedule';
    resumeBtn.hidden = true;
    pause15Btn.disabled = false;
    pause60Btn.disabled = false;
  } else if (active) {
    statusText.textContent = 'Koruma aktif';
    pauseStatePill.textContent = 'Aktif';
    pauseStatePill.className = 'status-pill';
    resumeBtn.hidden = true;
    pause15Btn.disabled = false;
    pause60Btn.disabled = false;
  }
}

function renderCurrentTabButton() {
  if (!activeTabHost) {
    addCurrentTabBtn.disabled = true;
    addCurrentTabLabel.textContent = 'Bu sekme eklenemez';
    return;
  }
  const alreadyAdded = state.rules.includes(activeTabHost);
  if (alreadyAdded) {
    addCurrentTabBtn.disabled = true;
    addCurrentTabLabel.textContent = `✓ ${activeTabHost} listede`;
  } else {
    addCurrentTabBtn.disabled = false;
    addCurrentTabLabel.textContent = `+ Bu siteyi ekle: ${activeTabHost}`;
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
    chip.title = `${preset} kuralını kaldır`;
  } else if (extraAliases.length > 0) {
    chip.title = `${preset} ekle (ilişkili: ${extraAliases.join(', ')})`;
  } else {
    chip.title = `${preset} ekle`;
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
    ? 'Gizle ▴'
    : `Tümü (${totalCount}) ▾`;
  presetsDrawer.hidden = !presetsExpanded;

  if (!presetsExpanded) return;

  presetCategoryPills.innerHTML = '';
  const filterOptions = [
    { id: 'all', label: 'Tümü' },
    ...PRESET_CATEGORIES.map((cat) => ({ id: cat.id, label: cat.label }))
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
    return { cls: 'query', label: 'Sorgu' };
  }
  if (path) {
    return { cls: 'path', label: 'Sayfa' };
  }
  return { cls: 'domain', label: 'Site' };
}

function renderRules() {
  ruleCount.textContent = String(state.rules.length);
  cleanedCounter.textContent = `${state.cleanedCount} silindi`;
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

  for (const rule of state.rules) {
    const badgeMeta = getRuleBadgeMeta(rule);
    const hitCount = Number.isFinite(state.ruleCounts[rule]) ? state.ruleCounts[rule] : 0;

    const li = document.createElement('li');
    li.className = 'rule-item';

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

    const actions = document.createElement('div');
    actions.className = 'rule-actions';

    const hits = document.createElement('span');
    hits.className = hitCount > 0 ? 'hit-badge nonzero' : 'hit-badge';
    hits.textContent = String(hitCount);
    hits.title = `${hitCount} kez silindi`;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'delete-btn';
    delBtn.textContent = '×';
    delBtn.title = `${rule} kuralını kaldır`;
    delBtn.setAttribute('aria-label', `${rule} kuralını kaldır`);
    delBtn.addEventListener('click', () => removeRule(rule));

    actions.appendChild(hits);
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
      logEmptyState.textContent =
        "Günlük kaydı kapalı. Açtığında silinenler sadece RAM'de tutulur.";
    } else if (query && logEntries.length > 0) {
      logEmptyState.textContent = 'Aramayla eşleşen kayıt yok.';
    } else {
      logEmptyState.textContent = 'Henüz kaydedilmiş silme yok.';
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
      eyeBtn.title = isRevealed ? 'URL gizle' : 'Tam URL göster';
      eyeBtn.setAttribute('aria-label', isRevealed ? 'URL gizle' : 'Tam URL göster');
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
    rulePill.textContent = entry.rule || 'Kural';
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
    setFeedback(
      rulesFeedback,
      'Geçerli bir site veya URL gir (örn. youtube.com).',
      'error'
    );
    return;
  }

  const parsed = parseRule(normalized);
  const shouldExpand = expandAliasesToggle.checked && !parsed.path && !parsed.query;
  const candidates = shouldExpand ? expandWithAliases(normalized) : [normalized];
  const toAdd = candidates.filter((item) => !state.rules.includes(item));

  if (toAdd.length === 0) {
    setFeedback(rulesFeedback, `${normalized} zaten listede.`, 'error');
    return;
  }

  const nextRules = [...toAdd, ...state.rules];
  state = { ...state, rules: nextRules };
  await chrome.storage.local.set({ rules: nextRules });
  ruleInput.value = '';
  render();

  if (toAdd.length === 1) {
    setFeedback(rulesFeedback, `${toAdd[0]} eklendi.`, 'success');
  } else {
    setFeedback(rulesFeedback, `${toAdd.join(', ')} eklendi.`, 'success');
  }
}

async function removeRule(rule) {
  const nextRules = state.rules.filter((item) => item !== rule);
  state = { ...state, rules: nextRules };
  await chrome.storage.local.set({ rules: nextRules });
  render();
  setFeedback(rulesFeedback, `${rule} kaldırıldı.`);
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
        setFeedback(settingsFeedback, 'Koruma yeniden başlatıldı.', 'success');
      } else {
        const label = minutes === 60 ? '1 saat' : `${minutes} dk`;
        setFeedback(settingsFeedback, `Koruma ${label} duraklatıldı.`, 'success');
      }
    } else {
      setFeedback(settingsFeedback, 'Durum güncellenemedi.', 'error');
    }
  } catch {
    setFeedback(settingsFeedback, 'Arka plan servisine ulaşılamadı.', 'error');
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
  setFeedback(settingsFeedback, `${state.rules.length} kural dışa aktarıldı.`, 'success');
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
      setFeedback(settingsFeedback, 'Geçersiz yedek dosyası formatı.', 'error');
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
      setFeedback(settingsFeedback, 'Eklenecek yeni geçerli kural bulunamadı.');
      return;
    }

    const nextRules = [...added, ...state.rules];
    state = { ...state, rules: nextRules };
    await chrome.storage.local.set({ rules: nextRules });
    render();
    setFeedback(settingsFeedback, `${added.length} yeni kural içe aktarıldı.`, 'success');
  } catch {
    setFeedback(settingsFeedback, 'JSON dosyası okunamadı.', 'error');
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
    setFeedback(pinCardFeedback, 'Kilitlenemedi.', 'error');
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
    setFeedback(pinUnlockFeedback, 'PIN 4–6 haneli sayı olmalı.', 'error');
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
      setFeedback(pinUnlockFeedback, 'Hatalı PIN kodu.', 'error');
    }
  } catch {
    setFeedback(pinUnlockFeedback, 'Arka plan servisine ulaşılamadı.', 'error');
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
      setFeedback(settingsFeedback, 'İndirmeler izni verilmedi.', 'error');
      return;
    }
  }
  state = { ...state, downloadsCleanEnabled: wantEnabled };
  await chrome.storage.local.set({ downloadsCleanEnabled: wantEnabled });
  setFeedback(
    settingsFeedback,
    wantEnabled ? 'İndirme geçmişi temizliği açıldı.' : 'İndirme geçmişi temizliği kapatıldı.',
    'success'
  );
});

incognitoToggle.addEventListener('change', async () => {
  const enabled = incognitoToggle.checked;
  state = { ...state, incognitoRedirectEnabled: enabled };
  await chrome.storage.local.set({ incognitoRedirectEnabled: enabled });
  await refreshPermissionsStatus();
  if (enabled && !incognitoAllowed) {
    setFeedback(settingsFeedback, 'Gizli mod izni gerekli.', 'error');
  } else {
    setFeedback(
      settingsFeedback,
      enabled ? 'Otomatik gizli pencere açıldı.' : 'Otomatik gizli pencere kapatıldı.',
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
    setFeedback(pinCardFeedback, 'PIN 4–6 haneli sayı olmalı.', 'error');
    return;
  }
  try {
    const response = await chrome.runtime.sendMessage({ type: 'PIN_SET', pin });
    if (response?.ok) {
      pinNewInput.value = '';
      pinStatus = { enabled: true, unlocked: true };
      renderPinLockState();
      setFeedback(pinCardFeedback, 'PIN kilidi etkinleştirildi.', 'success');
    } else {
      setFeedback(pinCardFeedback, response?.error || 'PIN ayarlanamadı.', 'error');
    }
  } catch {
    setFeedback(pinCardFeedback, 'Arka plan servisine ulaşılamadı.', 'error');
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
    setFeedback(pinCardFeedback, 'Yeni PIN 4–6 haneli sayı olmalı.', 'error');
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
      setFeedback(pinCardFeedback, 'PIN güncellendi.', 'success');
    } else {
      setFeedback(pinCardFeedback, response?.error || 'Mevcut PIN hatalı.', 'error');
    }
  } catch {
    setFeedback(pinCardFeedback, 'Arka plan servisine ulaşılamadı.', 'error');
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
      setFeedback(pinCardFeedback, 'PIN kilidi kaldırıldı.', 'success');
    } else {
      setFeedback(pinCardFeedback, response?.error || 'Mevcut PIN hatalı.', 'error');
    }
  } catch {
    setFeedback(pinCardFeedback, 'Arka plan servisine ulaşılamadı.', 'error');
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
  const originalText = cleanNowBtn.textContent;
  cleanNowBtn.textContent = 'Temizleniyor...';

  try {
    const response = await chrome.runtime.sendMessage({ type: 'CLEAN_EXISTING' });
    if (response?.ok) {
      await loadState();
      renderRules();
      const deleted = response.deleted ?? 0;
      setFeedback(
        rulesFeedback,
        deleted > 0
          ? `${deleted} geçmiş kaydı silindi.`
          : 'Eşleşen geçmiş kaydı bulunamadı.',
        'success'
      );
      if (currentTab === 'log') {
        fetchLog();
      }
    } else {
      setFeedback(
        rulesFeedback,
        response?.error || 'Temizleme sırasında hata oluştu.',
        'error'
      );
    }
  } catch {
    setFeedback(rulesFeedback, 'Arka plan servisine ulaşılamadı.', 'error');
  } finally {
    cleanNowBtn.textContent = originalText;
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
    logEnabled ? 'RAM günlüğü açıldı.' : 'RAM günlüğü kapatıldı.',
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
      setFeedback(logFeedback, 'Günlük temizlendi.', 'success');
    } else {
      setFeedback(logFeedback, 'Günlük temizlenemedi.', 'error');
    }
  } catch {
    setFeedback(logFeedback, 'Arka plan servisine ulaşılamadı.', 'error');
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

let lastCleanedLink = '';

cleanLinksToggle.addEventListener('change', async () => {
  const next = cleanLinksToggle.checked;
  state.cleanLinksEnabled = next;
  await chrome.storage.local.set({ cleanLinksEnabled: next });
  renderRules();
  setFeedback(
    settingsFeedback,
    next ? 'Sessiz Link Arındırıcı aktif.' : 'Sessiz Link Arındırıcı kapalı.',
    next ? 'success' : ''
  );
});

cleanLinkBtn.addEventListener('click', () => {
  const raw = linkCleanerInput.value.trim();
  if (!raw) {
    setFeedback(settingsFeedback, 'Temizlenecek bir link yapıştır.', 'error');
    return;
  }
  const { cleanUrl, removedParams, changed } = stripTrackingParams(raw);
  if (!cleanUrl) {
    setFeedback(settingsFeedback, 'Geçerli bir URL gir.', 'error');
    return;
  }
  lastCleanedLink = cleanUrl;
  cleanLinkOutput.textContent = cleanUrl;
  cleanLinkOutput.title = cleanUrl;
  cleanLinkResult.hidden = false;
  removedParamsNote.textContent = changed
    ? `Kaldırılan: ${removedParams.join(', ')}`
    : 'Takip kodu bulunamadı';
  setFeedback(
    settingsFeedback,
    changed ? `${removedParams.length} takip kodu kaldırıldı.` : 'Link zaten temiz.',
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
      setFeedback(rulesFeedback, 'Sayaçlar sıfırlandı.', 'success');
    } else {
      setFeedback(rulesFeedback, response?.error || 'Sayaç sıfırlanamadı.', 'error');
    }
  } catch {
    setFeedback(rulesFeedback, 'Arka plan servisine ulaşılamadı.', 'error');
  }
});

copyCleanLinkBtn.addEventListener('click', async () => {
  if (!lastCleanedLink) return;
  try {
    await navigator.clipboard.writeText(lastCleanedLink);
    setFeedback(settingsFeedback, 'Temiz link panoya kopyalandı.', 'success');
  } catch {
    setFeedback(settingsFeedback, 'Kopyalanamadı, elle kopyalayabilirsin.', 'error');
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
  chrome.storage.local.get({ theme: 'dark' }).then(({ theme }) => applyTheme(theme));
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
