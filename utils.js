export const DEFAULT_STATE = {
  enabled: true,
  rules: [],
  cleanedCount: 0,
  ruleCounts: {},
  pausedUntil: 0,
  logEnabled: false,
  downloadsCleanEnabled: false,
  incognitoRedirectEnabled: false,
  schedule: {
    enabled: false,
    start: '09:00',
    end: '18:00',
    days: [1, 2, 3, 4, 5]
  },
  pin: {
    enabled: false,
    hash: '',
    salt: '',
    iterations: 100000
  },
  hiddenSearchEngines: [],
  cleanLinksEnabled: false,
  cleanedLinksCount: 0,
  disabledRules: [],
  ruleExpiries: {},
  language: 'tr'
};

export const PRESETS = [
  'youtube.com',
  'x.com',
  'instagram.com',
  'tiktok.com',
  'reddit.com',
  'eksisozluk.com'
];

export const PRESET_CATEGORIES = [
  {
    id: 'social',
    label: 'Sosyal',
    items: [
      'x.com',
      'instagram.com',
      'tiktok.com',
      'facebook.com',
      'threads.net',
      'linkedin.com',
      'pinterest.com',
      'bsky.app',
      'snapchat.com'
    ]
  },
  {
    id: 'video',
    label: 'Video & Müzik',
    items: [
      'youtube.com',
      'twitch.tv',
      'kick.com',
      'netflix.com',
      'spotify.com',
      'vimeo.com'
    ]
  },
  {
    id: 'community',
    label: 'Forum & Sözlük',
    items: [
      'reddit.com',
      'eksisozluk.com',
      'discord.com',
      'quora.com',
      'medium.com'
    ]
  },
  {
    id: 'messaging',
    label: 'Mesaj & Mail',
    items: [
      'web.whatsapp.com',
      'web.telegram.org',
      'mail.google.com'
    ]
  },
  {
    id: 'ai',
    label: 'Yapay Zeka',
    items: [
      'chatgpt.com',
      'gemini.google.com',
      'claude.ai',
      'perplexity.ai'
    ]
  },
  {
    id: 'shopping',
    label: 'Alışveriş',
    items: [
      'trendyol.com',
      'hepsiburada.com',
      'sahibinden.com',
      'amazon.com.tr'
    ]
  }
];

export const ALIAS_GROUPS = {
  'x.com': ['x.com', 'twitter.com', 't.co'],
  'youtube.com': ['youtube.com', 'youtu.be'],
  'instagram.com': ['instagram.com', 'instagr.am'],
  'facebook.com': ['facebook.com', 'fb.com', 'messenger.com'],
  'reddit.com': ['reddit.com', 'redd.it'],
  'linkedin.com': ['linkedin.com', 'lnkd.in'],
  'pinterest.com': ['pinterest.com', 'pin.it'],
  'discord.com': ['discord.com', 'discordapp.com', 'discord.gg'],
  'tiktok.com': ['tiktok.com', 'vm.tiktok.com'],
  'chatgpt.com': ['chatgpt.com', 'chat.openai.com'],
  'web.telegram.org': ['web.telegram.org', 't.me'],
  'amazon.com.tr': ['amazon.com.tr', 'amazon.com']
};

export const SESSION_LOG_KEY = 'deletedLog';
export const SESSION_UNLOCK_KEY = 'pinUnlocked';
export const MAX_LOG_ENTRIES = 150;

const BLOCKED_PROTOCOLS = new Set([
  'chrome:',
  'brave:',
  'edge:',
  'about:',
  'chrome-extension:',
  'moz-extension:',
  'file:',
  'data:',
  'javascript:'
]);

function stripLeadingWww(hostname) {
  return hostname.toLowerCase().replace(/^www\./, '');
}

function normalizePath(pathname) {
  if (!pathname || pathname === '/') return '';
  return pathname.toLowerCase().replace(/\/+$/, '');
}

/**
 * Sorgu parametrelerini anahtar adına göre sıralayıp normalize eder.
 * Parametre anahtarları küçük harfe çevrilir; değerler büyük/küçük harf duyarlı korunur
 * (örn. YouTube video kimlikleri: v=dQw4w9WgXcQ).
 */
function normalizeQuery(searchOrParams) {
  if (!searchOrParams) return '';
  const params =
    searchOrParams instanceof URLSearchParams
      ? searchOrParams
      : new URLSearchParams(searchOrParams);

  const entries = [];
  for (const [key, value] of params.entries()) {
    const cleanKey = key.trim().toLowerCase();
    if (!cleanKey) continue;
    entries.push([cleanKey, value]);
  }

  if (entries.length === 0) return '';

  entries.sort((a, b) => {
    if (a[0] !== b[0]) return a[0].localeCompare(b[0]);
    return a[1].localeCompare(b[1]);
  });

  const sorted = new URLSearchParams();
  for (const [key, value] of entries) {
    sorted.append(key, value);
  }
  return sorted.toString();
}

/**
 * Kullanıcı girdisini (alan adı, tam URL, profil yolu veya sorgu parametreli URL) kurala çevirir.
 * Örn:
 *   "https://www.youtube.com/"            -> "youtube.com"
 *   "https://www.youtube.com/watch?v=abc" -> "youtube.com/watch?v=abc"
 *   "https://x.com/kullanici/"            -> "x.com/kullanici"
 *   "instagram.com"                       -> "instagram.com"
 */
export function normalizeRule(raw) {
  if (typeof raw !== 'string') return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;

  // Şema yoksa https:// ekleyerek URL parser ile güvenli ayrıştır.
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    // chrome:// veya brave:// gibi şemasız internal adresleri engelle
    if (/^(chrome|brave|edge|about|chrome-extension|moz-extension|file|javascript|data):/i.test(trimmed)) {
      return null;
    }
    trimmed = 'https://' + trimmed;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (BLOCKED_PROTOCOLS.has(parsed.protocol)) return null;

  const host = stripLeadingWww(parsed.hostname);
  if (!host || !host.includes('.')) return null;

  // Alan adı karakter kontrolü
  if (!/^[a-z0-9.-]+$/i.test(host) || host.startsWith('.') || host.endsWith('.')) {
    return null;
  }

  const path = normalizePath(parsed.pathname);
  const query = normalizeQuery(parsed.searchParams);
  const base = path ? `${host}${path}` : host;
  return query ? `${base}?${query}` : base;
}

/**
 * Kuralı host, path ve query bileşenlerine ayırır.
 */
export function parseRule(rule) {
  if (typeof rule !== 'string' || !rule) {
    return { host: '', path: '', query: '' };
  }

  const qIdx = rule.indexOf('?');
  const base = qIdx === -1 ? rule : rule.slice(0, qIdx);
  const query = qIdx === -1 ? '' : rule.slice(qIdx + 1);

  const slashIdx = base.indexOf('/');
  if (slashIdx === -1) {
    return { host: base, path: '', query };
  }
  return {
    host: base.slice(0, slashIdx),
    path: base.slice(slashIdx),
    query
  };
}

/**
 * Verilen URL'nin kurala uyup uymadığını kontrol eder.
 * - Alan adı kuralı (örn. "youtube.com"): alt alan adları dahil eşleşir.
 * - Yol kuralı (örn. "x.com/kullanici"): aynı alan adı/alt alan adı ve
 *   aynı yol (veya alt yolları: /status/...) ile eşleşir.
 * - Sorgu kuralı (örn. "youtube.com/watch?v=abc"): belirtilen her key=value
 *   çiftinin URL sorgu parametrelerinde bulunmasını doğrular.
 */
export function matchesRule(urlString, rule) {
  if (!urlString || !rule) return false;

  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const urlHost = stripLeadingWww(parsed.hostname);
  const { host: ruleHost, path: rulePath, query: ruleQuery } = parseRule(rule);
  if (!ruleHost) return false;

  const hostMatches =
    urlHost === ruleHost || urlHost.endsWith(`.${ruleHost}`);

  if (!hostMatches) return false;

  if (rulePath) {
    const urlPath = normalizePath(parsed.pathname);
    if (urlPath !== rulePath && !urlPath.startsWith(`${rulePath}/`)) {
      return false;
    }
  }

  if (ruleQuery) {
    const requiredParams = new URLSearchParams(ruleQuery);
    const urlEntries = [];
    for (const [key, value] of parsed.searchParams.entries()) {
      urlEntries.push([key.trim().toLowerCase(), value]);
    }

    for (const [reqKey, reqVal] of requiredParams.entries()) {
      const normalizedKey = reqKey.trim().toLowerCase();
      if (!normalizedKey) continue;
      const found = urlEntries.some(
        ([k, v]) => k === normalizedKey && v === reqVal
      );
      if (!found) return false;
    }
  }

  return true;
}

/**
 * Kurallar listesinde URL ile eşleşen ilk kuralı döner, yoksa null.
 */
export function findMatchingRule(urlString, rules) {
  if (!urlString || !Array.isArray(rules) || rules.length === 0) return null;
  for (const rule of rules) {
    if (matchesRule(urlString, rule)) {
      return rule;
    }
  }
  return null;
}

export function shouldHideUrl(urlString, rules) {
  return findMatchingRule(urlString, rules) !== null;
}

/**
 * Kural yalnızca alan adı ise ve ALIAS_GROUPS içinde ilişkili alan adları varsa
 * tüm grubu döner; yol veya sorgu içeren kurallarda [rule] döner.
 */
export function expandWithAliases(rule) {
  if (typeof rule !== 'string' || !rule) return [];
  const { host, path, query } = parseRule(rule);
  if (!path && !query && Object.prototype.hasOwnProperty.call(ALIAS_GROUPS, host)) {
    return [...ALIAS_GROUPS[host]];
  }
  return [rule];
}

/**
 * URL'yi gizlilik dostu şekilde maskeler (örn. "x.com/••••••").
 * Yol veya sorgu yoksa yalnızca alan adını döner.
 */
export function maskUrl(urlString) {
  if (typeof urlString !== 'string' || !urlString.trim()) {
    return '••••••';
  }
  try {
    const parsed = new URL(urlString);
    const host = stripLeadingWww(parsed.hostname);
    if (!host) return '••••••';
    const hasDetails =
      (parsed.pathname && parsed.pathname !== '/') ||
      Boolean(parsed.search) ||
      Boolean(parsed.hash);
    return hasDetails ? `${host}/••••••` : host;
  } catch {
    return '••••••';
  }
}

function parseTimeToMinutes(hhmm) {
  if (typeof hhmm !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Verilen zamanın aktif zamanlama penceresi içinde olup olmadığını döner.
 * Gece yarısını aşan aralıkları (örn. 22:00 - 07:00) ve hafta günlerini (0=Pazar..6=Cumartesi) destekler.
 */
export function isWithinSchedule(schedule, now = Date.now()) {
  if (!schedule || !schedule.enabled) return true;

  const startMin = parseTimeToMinutes(schedule.start);
  const endMin = parseTimeToMinutes(schedule.end);
  if (startMin === null || endMin === null) return true;

  const days = Array.isArray(schedule.days) ? schedule.days : [];
  if (days.length === 0) return false;

  const d = new Date(now);
  const currentMin = d.getHours() * 60 + d.getMinutes();
  const day = d.getDay();

  if (startMin === endMin) {
    return days.includes(day);
  }

  if (startMin < endMin) {
    return days.includes(day) && currentMin >= startMin && currentMin < endMin;
  }

  // Gece yarısını aşan aralık (örn. 22:00 -> 07:00)
  if (currentMin >= startMin) {
    return days.includes(day);
  }
  if (currentMin < endMin) {
    const prevDay = (day + 6) % 7;
    return days.includes(prevDay);
  }
  return false;
}

/**
 * Korumanın şu anda aktif olup olmadığını döner (açık, duraklatılmamış ve zamanlama içinde).
 */
export function isActiveProtection(state, now = Date.now()) {
  return Boolean(
    state &&
    state.enabled &&
    (!state.pausedUntil || now >= state.pausedUntil) &&
    isWithinSchedule(state.schedule, now)
  );
}

/**
 * Korumanın açık ve duraklatılmamış ancak aktif saatlerin dışında olup olmadığını döner.
 */
export function isOutsideSchedule(state, now = Date.now()) {
  return Boolean(
    state &&
    state.enabled &&
    (!state.pausedUntil || now >= state.pausedUntil) &&
    !isWithinSchedule(state.schedule, now)
  );
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function derivePinHashBytes(pinCode, saltBytes, iterations) {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pinCode),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );
  return new Uint8Array(derived);
}

function constantTimeEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array)) return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

/**
 * 4-6 haneli PIN kodu için PBKDF2-SHA256 hash ve tuzlu kayıt üretir.
 */
export async function createPinRecord(pinCode) {
  if (typeof pinCode !== 'string' || !/^\d{4,6}$/.test(pinCode)) {
    throw new Error('PIN 4 ila 6 haneli rakamlardan oluşmalıdır.');
  }
  const iterations = 100000;
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const hashBytes = await derivePinHashBytes(pinCode, saltBytes, iterations);

  return {
    enabled: true,
    hash: bytesToBase64(hashBytes),
    salt: bytesToBase64(saltBytes),
    iterations
  };
}

/**
 * Verilen PIN kodunu saklı PBKDF2 kaydıyla sabit zamanlı doğrular.
 */
export async function verifyPin(pinCode, pinRecord) {
  if (typeof pinCode !== 'string' || !/^\d{4,6}$/.test(pinCode)) return false;
  if (!pinRecord || !pinRecord.enabled || !pinRecord.hash || !pinRecord.salt) {
    return false;
  }
  try {
    const saltBytes = base64ToBytes(pinRecord.salt);
    const expectedBytes = base64ToBytes(pinRecord.hash);
    const iterations =
      Number.isInteger(pinRecord.iterations) && pinRecord.iterations > 0
        ? pinRecord.iterations
        : 100000;
    const actualBytes = await derivePinHashBytes(pinCode, saltBytes, iterations);
    return constantTimeEqual(actualBytes, expectedBytes);
  } catch {
    return false;
  }
}

export const SEARCH_ENGINES = [
  {
    id: 'google',
    label: 'Google Arama',
    matchHosts: ['google.com', 'google.com.tr'],
    excludePrefixes: [
      'mail.',
      'drive.',
      'docs.',
      'calendar.',
      'meet.',
      'maps.',
      'play.',
      'photos.',
      'accounts.',
      'translate.',
      'gemini.',
      'youtube.',
      'studio.',
      'music.'
    ],
    paths: ['/', '/search', '/webhp', '/url', '/imgres', '/imghp']
  },
  {
    id: 'brave',
    label: 'Brave Search',
    matchHosts: ['search.brave.com']
  },
  {
    id: 'bing',
    label: 'Bing',
    matchHosts: ['bing.com']
  },
  {
    id: 'duckduckgo',
    label: 'DuckDuckGo',
    matchHosts: ['duckduckgo.com']
  },
  {
    id: 'yandex',
    label: 'Yandex',
    matchHosts: ['yandex.com', 'yandex.com.tr', 'ya.ru']
  },
  {
    id: 'yahoo',
    label: 'Yahoo',
    matchHosts: ['search.yahoo.com']
  },
  {
    id: 'youtube_search',
    label: 'YouTube Arama',
    matchHosts: ['youtube.com'],
    paths: ['/results']
  }
];

const TRACKING_PARAM_EXACT = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'igsh',
  'igshid',
  'si',
  'mc_cid',
  'mc_eid',
  'ref_src',
  'ref_url',
  'spm',
  'yclid',
  '_ga',
  '_gl',
  'twclid',
  'ttclid',
  'li_fat_id',
  'scid',
  's_kwcid'
]);

function isTrackingParam(key) {
  const lower = String(key || '').toLowerCase();
  return lower.startsWith('utm_') || TRACKING_PARAM_EXACT.has(lower);
}

/**
 * Verilen URL seçili arama motorlarından biriyle eşleşiyorsa motor bilgisini döner.
 * Google için mail/drive/docs/gemini gibi alt servisleri hariç tutar.
 */
export function findMatchingSearchEngine(urlString, engineIds) {
  if (!urlString || !Array.isArray(engineIds) || engineIds.length === 0) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const rawHost = parsed.hostname.toLowerCase();
  const host = stripLeadingWww(rawHost);
  const path = (parsed.pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';

  for (const engine of SEARCH_ENGINES) {
    if (!engineIds.includes(engine.id)) continue;

    if (
      Array.isArray(engine.excludePrefixes) &&
      engine.excludePrefixes.some((prefix) => rawHost.startsWith(prefix))
    ) {
      continue;
    }

    const hostMatched = engine.matchHosts.some(
      (target) => host === target || host.endsWith(`.${target}`)
    );
    if (!hostMatched) continue;

    if (Array.isArray(engine.paths) && engine.paths.length > 0) {
      const pathMatched = engine.paths.some(
        (allowed) => path === allowed || (allowed !== '/' && path.startsWith(`${allowed}/`))
      );
      if (!pathMatched) continue;
    }

    return engine;
  }

  return null;
}

/**
 * URL'deki takip parametrelerini (utm_*, fbclid, gclid, igsh, si vb.) temizler.
 */
export function stripTrackingParams(urlString) {
  if (typeof urlString !== 'string' || !urlString.trim()) {
    return { cleanUrl: '', removedParams: [], changed: false };
  }

  let raw = urlString.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw)) {
    raw = `https://${raw}`;
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { cleanUrl: urlString.trim(), removedParams: [], changed: false };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { cleanUrl: urlString.trim(), removedParams: [], changed: false };
  }

  const removedParams = [];
  const keysToDelete = [];
  for (const key of parsed.searchParams.keys()) {
    if (isTrackingParam(key)) {
      keysToDelete.push(key);
    }
  }

  for (const key of keysToDelete) {
    if (!removedParams.includes(key)) {
      removedParams.push(key);
    }
    parsed.searchParams.delete(key);
  }

  return {
    cleanUrl: parsed.toString(),
    removedParams,
    changed: removedParams.length > 0
  };
}

export function hasTrackingParams(urlString) {
  if (!urlString) return false;
  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  for (const key of parsed.searchParams.keys()) {
    if (isTrackingParam(key)) return true;
  }
  return false;
}

export function computeRuleExpiry(duration, now = Date.now()) {
  if (!duration || duration === 'permanent') return 0;
  if (duration === 'today') {
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    return end.getTime();
  }
  if (duration === '3d') {
    return now + 3 * 24 * 60 * 60 * 1000;
  }
  if (duration === '7d') {
    return now + 7 * 24 * 60 * 60 * 1000;
  }
  return 0;
}

export function getActiveRules(rules, disabledRules = [], ruleExpiries = {}, now = Date.now()) {
  if (!Array.isArray(rules) || rules.length === 0) return [];
  const disabledSet = new Set(Array.isArray(disabledRules) ? disabledRules : []);
  const expiries =
    ruleExpiries && typeof ruleExpiries === 'object' ? ruleExpiries : {};

  return rules.filter((rule) => {
    if (typeof rule !== 'string' || !rule.trim()) return false;
    if (disabledSet.has(rule)) return false;
    const exp = expiries[rule];
    if (Number.isFinite(exp) && exp > 0 && now >= exp) return false;
    return true;
  });
}

export function pruneExpiredRules(rules, ruleExpiries = {}, disabledRules = [], now = Date.now()) {
  const safeRules = Array.isArray(rules) ? rules : [];
  const safeDisabled = Array.isArray(disabledRules) ? disabledRules : [];
  const safeExpiries =
    ruleExpiries && typeof ruleExpiries === 'object' ? ruleExpiries : {};

  const removed = [];
  const nextRules = [];
  const nextExpiries = {};

  for (const rule of safeRules) {
    const exp = safeExpiries[rule];
    if (Number.isFinite(exp) && exp > 0 && now >= exp) {
      removed.push(rule);
      continue;
    }
    nextRules.push(rule);
    if (Number.isFinite(exp) && exp > 0) {
      nextExpiries[rule] = exp;
    }
  }

  const nextRuleSet = new Set(nextRules);
  const nextDisabled = safeDisabled.filter((rule) => nextRuleSet.has(rule));

  return {
    rules: nextRules,
    ruleExpiries: nextExpiries,
    disabledRules: nextDisabled,
    removed
  };
}

export function formatExpiryRemaining(expiresAt, lang = 'tr', now = Date.now()) {
  if (!Number.isFinite(expiresAt) || expiresAt <= now) {
    return lang === 'en' ? 'Expired' : 'Süresi doldu';
  }
  const diffMin = Math.max(1, Math.ceil((expiresAt - now) / 60000));
  if (diffMin < 60) {
    return lang === 'en' ? `${diffMin}m` : `${diffMin} dk`;
  }
  const diffHours = Math.ceil(diffMin / 60);
  if (diffHours < 24) {
    return lang === 'en' ? `${diffHours}h` : `${diffHours} sa`;
  }
  const diffDays = Math.ceil(diffHours / 24);
  return lang === 'en' ? `${diffDays}d` : `${diffDays} gün`;
}

export function formatActiveTabHost(urlString) {
  return normalizeRule(urlString ? getOriginOnly(urlString) : '');
}

function getOriginOnly(urlString) {
  try {
    const parsed = new URL(urlString);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}
