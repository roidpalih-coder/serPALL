/* serPALL - Pemantau Peringkat SERP Lokal (Vanilla JS) */
(function (globalScope) {
  'use strict';

  // =========================================================================
  // 1. KONSTANTA & PENYIMPANAN (localStorage + fallback memori)
  // =========================================================================
  var STORAGE_KEYS = {
    API_KEY: 'serp_api_key',
    API_KEYS: 'serp_api_keys',
    USE_PROXY: 'serp_use_proxy',
    PROVIDER: 'serp_provider',
    FALLBACK: 'serp_fallback',
    CONFIRM_MISSING: 'serp_confirm_missing',
    FORM: 'serp_form',
    RUNS_PREFIX: 'serp_runs:'
  };

  var MAX_KEYWORDS = 300;
  var MAX_RUNS_PER_SCOPE = 30;
  var HIGH_CREDIT_THRESHOLD = 1000;
  var STORAGE_WARN_BYTES = 4000000; // ~4 MB mendekati batas ~5 MB

  var REGIONS = {
    'id|id': { gl: 'id', hl: 'id', label: 'Indonesia (id/id)' },
    'us|en': { gl: 'us', hl: 'en', label: 'Amerika Serikat (us/en)' },
    'my|ms': { gl: 'my', hl: 'ms', label: 'Malaysia (my/ms)' },
    'sg|en': { gl: 'sg', hl: 'en', label: 'Singapura (sg/en)' }
  };

  var PROVIDER_ORDER = ['serper', 'serpapi', 'searchapi', 'scrapingdog'];
  var PROVIDERS = {
    serper: { label: 'Serper.dev' },
    serpapi: { label: 'SerpApi' },
    searchapi: { label: 'SearchApi' },
    scrapingdog: { label: 'Scrapingdog' }
  };
  var API_KEY_LINKS = [
    { id: 'serper', name: 'Serper.dev', keyUrl: 'https://serper.dev/api-keys', note: '2.500 query gratis saat daftar' },
    { id: 'serpapi', name: 'SerpApi', keyUrl: 'https://serpapi.com/manage-api-key', note: '250 pencarian gratis per bulan' }
  ];
  var DEBUG_MODE = typeof window !== 'undefined' && /(?:^|[?&])debug=1(?:&|$)/.test(window.location.search);
  var CREATOR_INFO = {
    name: 'roidpalih-coder',
    links: [
      { label: 'GitHub', text: 'roidpalih-coder', href: 'https://github.com/roidpalih-coder/' },
      { label: 'Instagram', text: '@rdfllh__', href: 'https://instagram.com/rdfllh__/' },
      { label: 'TikTok', text: '@pallnggolekmochaaa', href: 'https://www.tiktok.com/@pallnggolekmochaaa' },
      { label: 'Email', text: 'roidpalih@gmail.com', href: 'mailto:roidpalih@gmail.com' }
    ]
  };

  var memoryStorage = Object.create(null);
  var storageState = { available: true, nearLimit: false, lastError: null };

  function probeStorage() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        storageState.available = false;
        return false;
      }
      var probeKey = '__serpall_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      storageState.available = true;
      storageState.nearLimit = estimateStorageUsageBytes() >= STORAGE_WARN_BYTES;
      return true;
    } catch (e) {
      storageState.available = false;
      storageState.lastError = e && e.message ? e.message : 'localStorage tidak tersedia';
      return false;
    }
  }

  function estimateStorageUsageBytes() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return 0;
      var total = 0;
      for (var i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i);
        var v = window.localStorage.getItem(k) || '';
        total += (k.length + v.length) * 2;
      }
      return total;
    } catch (e) {
      return 0;
    }
  }

  function storageGet(key, fallback) {
    if (fallback === undefined) fallback = null;
    if (Object.prototype.hasOwnProperty.call(memoryStorage, key)) return memoryStorage[key];
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        var val = window.localStorage.getItem(key);
        if (val !== null) return val;
      }
    } catch (e) {
      storageState.available = false;
      storageState.lastError = e && e.message ? e.message : 'Gagal membaca localStorage';
    }
    return Object.prototype.hasOwnProperty.call(memoryStorage, key) ? memoryStorage[key] : fallback;
  }

  function storageSet(key, value) {
    memoryStorage[key] = value;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
        storageState.available = true;
        storageState.nearLimit = estimateStorageUsageBytes() >= STORAGE_WARN_BYTES;
        return true;
      }
      storageState.available = false;
      return false;
    } catch (e) {
      storageState.available = false;
      storageState.lastError = e && e.message ? e.message : 'Gagal menulis localStorage';
      if (e && (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014)) {
        storageState.nearLimit = true;
      }
      return false;
    }
  }

  function storageRemove(key) {
    delete memoryStorage[key];
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
        storageState.nearLimit = estimateStorageUsageBytes() >= STORAGE_WARN_BYTES;
      }
    } catch (e) {
      storageState.available = false;
    }
  }

  // =========================================================================
  // 2. UTILITAS & ESTIMASI
  // =========================================================================
  function normalizeDomain(raw) {
    if (!raw || typeof raw !== 'string') return '';
    var s = raw.trim();
    if (!s) return '';
    s = s.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '').replace(/^\/\//, '');
    var cutIdx = s.search(/[/?#]/);
    if (cutIdx !== -1) s = s.slice(0, cutIdx);
    var atIdx = s.lastIndexOf('@');
    if (atIdx !== -1) s = s.slice(atIdx + 1);
    s = s.replace(/:\d+$/, '').toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
    return s;
  }

  function isValidDomain(domain) {
    return Boolean(
      domain && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain)
    );
  }

  function hostOf(urlStr) {
    if (!urlStr || typeof urlStr !== 'string') return '';
    try {
      var u = new URL(urlStr.indexOf('://') === -1 ? 'https://' + urlStr : urlStr);
      return u.hostname.toLowerCase().replace(/\.+$/, '');
    } catch (e) {
      var cleaned = urlStr.trim().replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '').split(/[/?#]/)[0];
      return cleaned.replace(/:\d+$/, '').toLowerCase().replace(/\.+$/, '');
    }
  }

  function displayHostOf(urlStr) {
    return hostOf(urlStr).replace(/^www\./, '');
  }

  function safeWebUrl(urlStr) {
    try {
      var url = new URL(urlStr);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch (e) {
      return '';
    }
  }

  function canonicalUrl(link) {
    try {
      var url = new URL(link);
      url.hostname = url.hostname.toLowerCase().replace(/^www\./, '');
      url.hash = '';
      url.pathname = url.pathname.replace(/\/+$/, '') || '/';
      Array.from(url.searchParams.keys()).forEach(function (key) {
        if (/^utm_/i.test(key) || /^(gclid|fbclid)$/i.test(key)) url.searchParams.delete(key);
      });
      var query = url.searchParams.toString();
      return url.protocol.toLowerCase() + '//' + url.host.toLowerCase() + url.pathname + (query ? '?' + query : '');
    } catch (e) { return ''; }
  }

  function matchesDomain(urlStr, targetDomain) {
    var target = normalizeDomain(targetDomain);
    if (!target) return false;
    var host = hostOf(urlStr);
    if (!host) return false;
    return host === target || host.endsWith('.' + target);
  }

  function parseKeywords(rawText) {
    var lines = (rawText || '').split(/\r?\n/);
    var seen = Object.create(null);
    var keywords = [];
    var emptyRemoved = 0;
    var duplicateRemoved = 0;

    for (var i = 0; i < lines.length; i++) {
      var cleaned = lines[i].trim().replace(/\s+/g, ' ');
      if (!cleaned) {
        emptyRemoved++;
        continue;
      }
      var key = cleaned.toLowerCase();
      if (seen[key]) {
        duplicateRemoved++;
        continue;
      }
      seen[key] = true;
      keywords.push(cleaned);
    }

    return {
      keywords: keywords,
      emptyRemoved: emptyRemoved,
      duplicateRemoved: duplicateRemoved,
      overLimit: keywords.length > MAX_KEYWORDS
    };
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sleep(ms, signal) {
    if (ms <= 0) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      if (signal && signal.aborted) {
        var abortedErr = new Error('Dibatalkan oleh pengguna.');
        abortedErr.name = 'AbortError';
        reject(abortedErr);
        return;
      }
      var timer = setTimeout(function () {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      function onAbort() {
        clearTimeout(timer);
        var err = new Error('Dibatalkan oleh pengguna.');
        err.name = 'AbortError';
        reject(err);
      }
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  function formatInt(n) {
    return Number(n || 0).toLocaleString('id-ID');
  }

  function formatFloat(n) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return Number(n).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  function formatDateShort(ts) {
    var d = new Date(ts);
    return (
      d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) +
      ' ' +
      d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    );
  }

  function formatDateCsv(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function formatEta(ms) {
    if (!ms || ms < 0) return 'Sisa ±1 detik';
    var totalSec = Math.max(1, Math.ceil(ms / 1000));
    var min = Math.floor(totalSec / 60);
    var sec = totalSec % 60;
    return min === 0 ? 'Sisa ±' + sec + ' detik' : 'Sisa ±' + min + ' menit ' + sec + ' detik';
  }

  function estimateCredits(count, depth) {
    return Math.max(0, Number(count) || 0) * Math.max(1, Math.ceil((Number(depth) || 10) / 10));
  }

  // =========================================================================
  // 3. PROVIDER, PROXY & MODE DEMO
  // =========================================================================
  function createTypedError(type, message) {
    var err = new Error(message);
    err.errorType = type;
    return err;
  }

  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var DEMO_COMPETITORS = {
    id: [
      'tokopedia.com', 'shopee.co.id', 'blibli.com', 'lazada.co.id', 'kompas.com',
      'detik.com', 'zalora.co.id', 'bukalapak.com', 'kumparan.com', 'grid.id',
      'cnnindonesia.com', 'ruparupa.com', 'bhinneka.com', 'gramedia.com'
    ],
    us: [
      'amazon.com', 'walmart.com', 'target.com', 'wikipedia.org', 'nytimes.com',
      'forbes.com', 'rei.com', 'bestbuy.com', 'reddit.com', 'wired.com',
      'cnet.com', 'healthline.com', 'ebay.com', 'homedepot.com'
    ],
    my: [
      'shopee.com.my', 'lazada.com.my', 'zalora.com.my', 'bharian.com.my', 'thestar.com.my',
      'astroawani.com', 'mudah.my', 'lowyat.net', 'harveynorman.com.my', 'watsons.com.my'
    ],
    sg: [
      'shopee.sg', 'lazada.sg', 'carousell.sg', 'straitstimes.com', 'channelnewsasia.com',
      'qoo10.sg', 'fairprice.com.sg', 'courts.com.sg', 'zalora.sg', 'hardwarezone.com.sg'
    ]
  };

  function computeDemoTargetRank(q, domain, gl, demoGen) {
    var cleanKw = (q || '').trim().toLowerCase();
    var cleanDomain = normalizeDomain(domain) || 'contoh.com';
    var rng = mulberry32(hashString(cleanKw + '|' + cleanDomain + '|' + (gl || 'id')));
    var roll = rng();

    var baseRank = null;
    if (roll < 0.18) baseRank = 1 + Math.floor(rng() * 3);
    else if (roll < 0.44) baseRank = 4 + Math.floor(rng() * 7);
    else if (roll < 0.67) baseRank = 11 + Math.floor(rng() * 20);
    else if (roll < 0.84) baseRank = 31 + Math.floor(rng() * 70);

    var gen = Number(demoGen) || 0;
    if (gen <= 0) return baseRank;

    var curr = baseRank;
    for (var g = 1; g <= gen; g++) {
      var stepRng = mulberry32(hashString(cleanKw + '|' + cleanDomain + '|' + (gl || 'id') + '|gen:' + g));
      var move = stepRng();
      if (curr === null) {
        if (move < 0.28) curr = 6 + Math.floor(stepRng() * 25);
      } else if (move >= 0.34) {
        if (move < 0.64) curr = Math.max(1, curr - (1 + Math.floor(stepRng() * 7)));
        else if (move < 0.93) {
          var down = 1 + Math.floor(stepRng() * 8);
          curr = curr + down > 100 ? null : curr + down;
        } else {
          curr = null;
        }
      }
    }
    return curr;
  }

  function demoPage(key, q, gl, hl, page, context) {
    if (context && context.debugMode && context.debugFault === 'empty-once' && page === Number(context.debugPage || 1) && !context.debugRecovered) {
      context.debugRecovered = true;
      return Promise.resolve([]);
    }
    if (context && context.debugMode && context.debugFault === 'empty-always' && page === Number(context.debugPage || 2)) return Promise.resolve([]);
    var domain = normalizeDomain((context && context.domain) || 'contoh.com') || 'contoh.com';
    var demoGen = (context && context.demoGen) || 0;
    var targetRank = context && context.debugMode && context.debugFault === 'overfull' ? 12 : computeDemoTargetRank(q, domain, gl, demoGen);
    var pool = DEMO_COMPETITORS[gl] || DEMO_COMPETITORS.id;
    var slug = encodeURIComponent((q || 'keyword').trim().toLowerCase().replace(/\s+/g, '-'));
    var pageRng = mulberry32(hashString((q || '') + '|' + (gl || 'id') + '|page:' + page));

    var items = [];
    for (var i = 0; i < 10; i++) {
      var absRank = (page - 1) * 10 + i + 1;
      if (targetRank !== null && absRank === targetRank) {
        var hostPrefix = pageRng() < 0.3 ? 'blog.' : 'www.';
        items.push({ link: 'https://' + hostPrefix + domain + '/artikel/' + slug, title: q + ' - ' + domain });
      } else {
        var compIdx = Math.floor(pageRng() * pool.length);
        var compHost = pool[compIdx];
        if (compHost === domain) compHost = pool[(compIdx + 1) % pool.length];
        items.push({ link: 'https://www.' + compHost + '/cari/' + slug + '?p=' + absRank, title: q + ' | ' + compHost });
      }
    }
    if (context && context.debugMode) {
      var fault = context.debugFault;
      if (fault === 'short') targetRank = 9;
      if (fault === 'short' && page === 1) items = items.slice(0, 8);
      if (fault === 'short' && page === 2 && targetRank === 9) items[0] = { link: 'https://www.' + domain + '/artikel/' + slug, title: q + ' - ' + domain };
      if (fault === 'missing-link' && page === 1) items[0] = { title: 'Tanpa URL' };
      if (fault === 'duplicate' && page === 2 && context.debugPriorLink) items[0] = { link: context.debugPriorLink.replace(/#.*$/, '') + (context.debugPriorLink.indexOf('?') === -1 ? '?utm_source=test' : '&utm_source=test') };
      if (fault === 'overfull' && page === 1) {
        items.push({ link: 'https://overflow.example/result-11' }, { link: 'https://' + domain + '/artikel/' + slug });
      }
    }
    return Promise.resolve(items);
  }

  function interpretProviderResponse(provider, res, data) {
    var label = PROVIDERS[provider] ? PROVIDERS[provider].label : provider;
    if (res.status === 401 || res.status === 402 || res.status === 403) {
      throw createTypedError(
        'fatal',
        'API key ' + label + ' tidak valid atau kredit habis (HTTP ' + res.status + '). Periksa API key atau kuota akun Anda.'
      );
    }
    if (res.status === 429) {
      throw createTypedError('ratelimit', 'Batas kecepatan ' + label + ' tercapai (HTTP 429).');
    }

    var errMsg = (data && (data.error || data.message)) ? String(data.error || data.message) : '';
    var lower = errMsg.toLowerCase();
    if (
      lower.indexOf('invalid api key') !== -1 ||
      lower.indexOf('run out of searches') !== -1 ||
      lower.indexOf('not enough credits') !== -1 ||
      lower.indexOf('insufficient credits') !== -1 ||
      lower.indexOf('insufficient balance') !== -1 ||
      lower.indexOf('credits exhausted') !== -1 ||
      lower.indexOf('credit limit') !== -1 ||
      lower.indexOf('quota exceeded') !== -1 ||
      lower.indexOf('unauthorized') !== -1
    ) {
      throw createTypedError('fatal', label + ' menolak akses: ' + errMsg + '. Periksa API key atau sisa kredit Anda.');
    }
    if (errMsg && (provider !== 'serper' || !res.ok)) {
      throw createTypedError('request', label + ' gagal (' + errMsg + '). Ulangi keyword ini.');
    }
    if (!res.ok) {
      throw createTypedError('request', label + ' gagal (HTTP ' + res.status + '). Ulangi keyword ini.');
    }

    if (provider === 'serpapi' || provider === 'searchapi' || provider === 'scrapingdog') {
      return data && Array.isArray(data.organic_results) ? data.organic_results : [];
    }
    return data && Array.isArray(data.organic) ? data.organic : [];
  }

  async function serperPage(key, q, gl, hl, page, signal) {
    var res;
    try {
      res = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: q, gl: gl, hl: hl, num: 10, page: page }),
        signal: signal
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      throw createTypedError(
        'network',
        'Gagal terhubung ke Serper.dev. Periksa koneksi internet atau aktifkan toggle Lewat proxy bila di Vercel.'
      );
    }
    var data = await res.json().catch(function () { return null; });
    return interpretProviderResponse('serper', res, data);
  }

  async function serpapiPage(key, q, gl, hl, page, signal) {
    var start = (page - 1) * 10;
    var url =
      'https://serpapi.com/search.json?engine=google&q=' + encodeURIComponent(q) +
      '&gl=' + encodeURIComponent(gl) +
      '&hl=' + encodeURIComponent(hl) +
      '&num=10&start=' + start +
      '&api_key=' + encodeURIComponent(key);

    var res;
    try {
      res = await fetch(url, { method: 'GET', signal: signal });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      throw createTypedError(
        'network',
        'Gagal mengakses SerpApi dari browser (umumnya terblokir CORS). Aktifkan Lewat proxy setelah deploy ke Vercel.'
      );
    }
    var data = await res.json().catch(function () { return null; });
    return interpretProviderResponse('serpapi', res, data);
  }

  async function searchapiPage(key, q, gl, hl, page, signal) {
    var url = 'https://www.searchapi.io/api/v1/search?engine=google&q=' + encodeURIComponent(q) +
      '&gl=' + encodeURIComponent(gl) + '&hl=' + encodeURIComponent(hl) + '&page=' + page +
      '&api_key=' + encodeURIComponent(key);
    var res;
    try {
      res = await fetch(url, { method: 'GET', signal: signal });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      throw createTypedError('network', 'Gagal mengakses SearchApi. Periksa koneksi atau gunakan proxy bila CORS memblokir permintaan.');
    }
    var data = await res.json().catch(function () { return null; });
    return interpretProviderResponse('searchapi', res, data);
  }

  async function scrapingdogPage(key, q, gl, hl, page, signal) {
    var url = 'https://api.scrapingdog.com/google/?api_key=' + encodeURIComponent(key) +
      '&query=' + encodeURIComponent(q) + '&country=' + encodeURIComponent(gl) +
      '&language=' + encodeURIComponent(hl) + '&page=' + (page - 1);
    var res;
    try {
      res = await fetch(url, { method: 'GET', signal: signal });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      throw createTypedError('network', 'Gagal mengakses Scrapingdog. Periksa koneksi atau gunakan proxy bila CORS memblokir permintaan.');
    }
    var data = await res.json().catch(function () { return null; });
    return interpretProviderResponse('scrapingdog', res, data);
  }

  async function viaProxy(provider, apiKey, params, signal) {
    var res;
    try {
      res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: provider, apiKey: apiKey, params: params }),
        signal: signal
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      throw createTypedError('network', 'Gagal menghubungi /api/proxy. Periksa koneksi atau status deployment Vercel.');
    }
    var data = await res.json().catch(function () { return null; });
    return interpretProviderResponse(provider, res, data);
  }

  async function detectProxy() {
    if (typeof fetch !== 'function') return false;
    try {
      var res = await fetch('/api/proxy', { method: 'GET', cache: 'no-store' });
      if (!res.ok) return false;
      var ct = res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '';
      if (ct.toLowerCase().indexOf('application/json') === -1) return false;
      var data = await res.json().catch(function () { return null; });
      return Boolean(data && data.proxy === true);
    } catch (e) {
      return false;
    }
  }

  function fetchPage(provider, key, q, gl, hl, page, signal, context) {
    if (provider === 'demo') return demoPage(key, q, gl, hl, page, context);
    if (context && context.useProxy) {
      var params = provider === 'serpapi'
        ? { engine: 'google', q: q, gl: gl, hl: hl, num: 10, start: (page - 1) * 10 }
        : provider === 'searchapi'
        ? { engine: 'google', q: q, gl: gl, hl: hl, page: page }
        : provider === 'scrapingdog'
        ? { query: q, country: gl, language: hl, page: page - 1 }
        : { q: q, gl: gl, hl: hl, num: 10, page: page };
      return viaProxy(provider, key, params, signal);
    }
    if (provider === 'serpapi') return serpapiPage(key, q, gl, hl, page, signal);
    if (provider === 'searchapi') return searchapiPage(key, q, gl, hl, page, signal);
    if (provider === 'scrapingdog') return scrapingdogPage(key, q, gl, hl, page, signal);
    return serperPage(key, q, gl, hl, page, signal);
  }

  // =========================================================================
  // 4. PENGECEKAN KEYWORD & RETRY 429
  // =========================================================================
  async function fetchPageWithRetry(provider, key, q, gl, hl, page, signal, context) {
    var attempts = 0;
    var maxRetries = 2;
    while (true) {
      try {
        return await fetchPage(provider, key, q, gl, hl, page, signal, context);
      } catch (err) {
        if (err && err.errorType === 'ratelimit' && attempts < maxRetries) {
          attempts++;
          await sleep(attempts * 2000, signal);
          continue;
        }
        throw err;
      }
    }
  }

  async function checkKeyword(opts) {
    var provider = opts.provider;
    var apiKey = opts.apiKey;
    var keyword = opts.keyword;
    var domain = normalizeDomain(opts.domain);
    var gl = opts.gl;
    var hl = opts.hl;
    var depth = Number(opts.depth) || 100;
    var signal = opts.signal;
    var demoGen = opts.demoGen || 0;
    var useProxy = Boolean(opts.useProxy);
    // ponytail: Mode Demo memakai jeda 15ms agar 300 kw selesai cepat & tombol Batalkan tetap teruji; API live tetap 500ms.
    var delayMs = opts.delayMs != null ? opts.delayMs : (provider === 'demo' ? 15 : 500);
    var maxPages = Math.max(1, Math.ceil(depth / 10));
    var organicLimit = 10;

    var cumulativeRank = 0;
    var seenUrls = new Set();
    var top1 = '';
    var madeReq = Boolean(opts.hasMadeRequest);
    var meta = { scanned: 0, pageSizes: [], retries: 0, confirmed: false, endedEarly: false };
    var debugRecovered = false;
    var debugPriorLink = '';
    var debugFault = DEBUG_MODE ? new URLSearchParams(window.location.search).get('fault') : '';
    var debugPage = Number(DEBUG_MODE ? new URLSearchParams(window.location.search).get('page') : 1) || 1;

    for (var page = 1; page <= maxPages; page++) {
      if (madeReq && delayMs > 0) await sleep(delayMs, signal);
      madeReq = true;
      if (opts.onRequestTick) opts.onRequestTick();

      var context = {
        domain: domain,
        demoGen: demoGen,
        useProxy: useProxy,
        debugMode: DEBUG_MODE && provider === 'demo',
        debugFault: dom.debugFaultSelect && DEBUG_MODE ? (dom.debugFaultSelect.value || debugFault) : debugFault,
        debugPage: debugPage,
        debugRecovered: debugRecovered,
        debugPriorLink: debugPriorLink
      };
      var items = await fetchPageWithRetry(provider, apiKey, keyword, gl, hl, page, signal, context);
      debugRecovered = context.debugRecovered;
      if (page === 1 && items[0] && items[0].link) debugPriorLink = items[0].link;
      var emptyRetries = 0;
      while (!items.length && emptyRetries < 2) {
        emptyRetries++;
        meta.retries++;
        await sleep(emptyRetries * 1000, signal);
        madeReq = true;
        if (opts.onRequestTick) opts.onRequestTick();
        items = await fetchPageWithRetry(provider, apiKey, keyword, gl, hl, page, signal, context);
        debugRecovered = context.debugRecovered;
      }
      meta.pageSizes.push(items.length);
      if (page === 1 && items.length > 0 && items.length < 10) organicLimit = items.length;

      if (!items.length) {
        if (page === 1) {
          var emptyError = createTypedError('empty', 'Penyedia mengembalikan hasil kosong. Coba ulang beberapa saat lagi.');
          emptyError.retries = meta.retries;
          throw emptyError;
        }
        meta.endedEarly = true;
        meta.scanned = cumulativeRank;
        break;
      }

      if (page === 1 && items.length > 0 && items[0] && items[0].link) {
        top1 = displayHostOf(items[0].link);
      }

      for (var i = 0; i < items.length; i++) {
        var link = items[i] && items[i].link ? items[i].link : '';
        if (!link) continue;
        var canonical = canonicalUrl(link);
        if (!canonical || seenUrls.has(canonical)) continue;
        seenUrls.add(canonical);
        cumulativeRank += 1;
        if (cumulativeRank > depth) { meta.scanned = depth; break; }
        if (matchesDomain(link, domain) && (!opts.targetUrl || canonicalUrl(link) === canonicalUrl(opts.targetUrl))) {
          meta.scanned = cumulativeRank;
          return {
            keyword: keyword,
            rank: cumulativeRank,
            page: page,
            url: link,
            top1: top1,
            depth: depth,
            source: provider,
            foundOnPage: page,
            meta: meta,
            error: null
          };
        }
      }
      meta.scanned = Math.min(cumulativeRank, depth);
      if (cumulativeRank >= depth) break;
    }

    return {
      keyword: keyword,
      rank: null,
      page: null,
      url: '',
      top1: top1,
      depth: depth,
      source: provider,
      meta: meta,
      error: null
    };
  }

  function applyRankStability(runs) {
    var sourceRuns = Array.isArray(runs) ? runs.slice(0, 5) : [];
    var map = new Map();
    sourceRuns.forEach(function (run) {
      (run.results || []).forEach(function (row) {
        if (!row.error && !row.pending && !map.has(row.keyword.toLowerCase())) map.set(row.keyword.toLowerCase(), []);
      });
    });
    map.forEach(function (_, keyword) {
      var sequence = [];
      sourceRuns.slice().reverse().forEach(function (run) {
        var row = (run.results || []).find(function (item) { return item.keyword.toLowerCase() === keyword; });
        if (!row) { sequence.push('-'); return; }
        if (row.error || row.pending) return;
        sequence.push(row.rank === null ? '-' : String(row.rank));
      });
      var found = sequence.filter(function (rank) { return rank !== '-'; }).map(Number);
      map.set(keyword, { unstable: sequence.indexOf('-') !== -1 && found.length > 0 || found.length > 1 && Math.max.apply(Math, found) - Math.min.apply(Math, found) >= 10, title: 'Peringkat 5 run terakhir: ' + sequence.join(', ') });
    });
    return map;
  }

  function getProviderOrder(primary) {
    return [primary].concat(PROVIDER_ORDER.filter(function (id) { return id !== primary; }));
  }

  async function checkKeywordWithFallback(opts) {
    var order = opts.fallbackEnabled && opts.provider !== 'demo' ? getProviderOrder(opts.provider) : [opts.provider];
    var keys = opts.providerKeys || {};
    var candidates = order.filter(function (id) {
      return !(opts.blockedProviders && opts.blockedProviders[id]) &&
        (id === 'demo' || typeof keys[id] === 'string' && Boolean(keys[id].trim()));
    });
    var failures = [];
    var queried = [];
    var hasMadeRequest = Boolean(opts.hasMadeRequest);
    var fatalProviders = opts.blockedProviders || Object.create(null);
    for (var i = 0; i < candidates.length; i++) {
      var provider = candidates[i];
      try {
        var result = await checkKeyword(Object.assign({}, opts, {
          provider: provider,
          apiKey: provider === 'demo' ? '' : keys[provider].trim(),
          hasMadeRequest: hasMadeRequest,
          useProxy: Boolean(opts.useProxy || provider === 'serpapi' && opts.proxyAvailable || opts.fallbackEnabled && opts.proxyAvailable),
          onRequestTick: function () {
            hasMadeRequest = true;
            if (opts.onRequestTick) opts.onRequestTick();
          }
        }));
        queried.push(provider);
        result.usedFallback = queried.length > 1 || order.indexOf(provider) > 0;
        result.sources = queried;
        result.providerFailures = failures.map(function (item) {
          return { provider: item.provider, errorType: item.error.errorType || 'request', message: item.error.message };
        });
        return result;
      } catch (err) {
        if (err && err.name === 'AbortError') throw err;
        failures.push({ provider: provider, error: err });
        queried.push(provider);
        if (err && err.errorType === 'fatal') fatalProviders[provider] = true;
        if (err && err.errorType === 'empty') break;
      }
    }
    var last = failures.length ? failures[failures.length - 1].error : createTypedError('fatal', 'Tidak ada provider dengan API key yang tersedia.');
    var allFatal = failures.every(function (item) { return item.error && item.error.errorType === 'fatal'; });
    var lastRecoverable = failures.slice().reverse().find(function (item) { return !item.error || item.error.errorType !== 'fatal'; });
    return {
      keyword: opts.keyword,
      rank: null,
      page: null,
      url: '',
      top1: '',
      depth: opts.depth,
      source: failures.length ? failures[failures.length - 1].provider : opts.provider,
      foundOnPage: null,
      sources: queried,
      providerFailures: failures.map(function (item) {
        return { provider: item.provider, errorType: item.error.errorType || 'request', message: item.error.message };
      }),
      errorType: failures.length && failures[failures.length - 1].error.errorType === 'empty' ? 'empty' : allFatal ? 'fatal' : (lastRecoverable ? lastRecoverable.error.errorType || 'request' : 'request'),
      meta: { retries: failures.reduce(function (sum, item) { return sum + (Number(item.error.retries) || 0); }, 0), scanned: 0, pageSizes: [], confirmed: false, endedEarly: false },
      error: failures.length > 1 && failures[failures.length - 1].error.errorType !== 'empty'
        ? failures.map(function (item) { return PROVIDERS[item.provider].label + ': ' + item.error.message; }).join(' | ')
        : last.message
    };
  }

  // =========================================================================
  // 5. RIWAYAT & PERBANDINGAN
  // =========================================================================
  function getRunsStorageKey(domain, gl) {
    return STORAGE_KEYS.RUNS_PREFIX + normalizeDomain(domain) + ':' + (gl || 'id');
  }

  function loadRuns(domain, gl) {
    var clean = normalizeDomain(domain);
    if (!clean) return [];
    var raw = storageGet(getRunsStorageKey(clean, gl), null);
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(function (run) {
        if (Array.isArray(run.results)) run.results.forEach(function (row) {
          if (!Object.prototype.hasOwnProperty.call(row, 'foundOnPage')) row.foundOnPage = null;
          if (!row.meta) row.meta = null;
        });
        return run;
      }) : [];
    } catch (e) {
      return [];
    }
  }

  function saveRun(run) {
    if (!run || !run.domain) return [];
    var key = getRunsStorageKey(run.domain, run.gl);
    var runs = loadRuns(run.domain, run.gl);
    var idx = runs.findIndex(function (r) { return r.id === run.id; });

    var copy = {
      id: run.id,
      at: run.at,
      domain: run.domain,
      gl: run.gl,
      hl: run.hl,
      depth: run.depth,
      provider: run.provider,
      sources: Array.isArray(run.sources) ? run.sources.slice() : [],
      fallbackEnabled: Boolean(run.fallbackEnabled),
      confirmMissing: run.confirmMissing !== false,
      fallbackUsed: Boolean(run.fallbackUsed),
      providerStatus: Object.assign({}, run.providerStatus || {}),
      status: run.status,
      demoGen: run.demoGen || 0,
      pendingKeywords: Array.isArray(run.pendingKeywords) ? run.pendingKeywords.slice() : [],
      results: Array.isArray(run.results) ? run.results.map(function (row) {
        return Object.assign({}, row, {
          foundOnPage: row.foundOnPage,
          meta: row.meta && typeof row.meta === 'object' ? Object.assign({}, row.meta, { pageSizes: Array.isArray(row.meta.pageSizes) ? row.meta.pageSizes.slice() : [] }) : undefined
        });
      }) : [],
      totalRetries: Number(run.totalRetries) || 0,
      totalConfirmations: Number(run.totalConfirmations) || 0
    };

    if (idx !== -1) runs[idx] = copy;
    else runs.unshift(copy);

    if (runs.length > MAX_RUNS_PER_SCOPE) runs = runs.slice(0, MAX_RUNS_PER_SCOPE);

    var ok = storageSet(key, JSON.stringify(runs));
    if (!ok && storageState.nearLimit && runs.length > 5) {
      while (runs.length > 1) {
        runs.pop();
        if (storageSet(key, JSON.stringify(runs))) break;
      }
    }
    return runs;
  }

  function deleteRun(domain, gl, runId) {
    var key = getRunsStorageKey(domain, gl);
    var runs = loadRuns(domain, gl).filter(function (r) { return r.id !== runId; });
    if (runs.length === 0) storageRemove(key);
    else storageSet(key, JSON.stringify(runs));
    return runs;
  }

  function clearAllRuns(domain, gl) {
    storageRemove(getRunsStorageKey(domain, gl));
    return [];
  }

  function compareRuns(currentResults, baselineRun) {
    var map = new Map();
    if (!Array.isArray(currentResults)) return map;

    if (!baselineRun || !Array.isArray(baselineRun.results)) {
      for (var i = 0; i < currentResults.length; i++) {
        map.set(currentResults[i].keyword.toLowerCase(), { type: 'none', label: '-', delta: null });
      }
      return map;
    }

    var baseByKw = Object.create(null);
    for (var j = 0; j < baselineRun.results.length; j++) {
      var b = baselineRun.results[j];
      baseByKw[b.keyword.toLowerCase()] = b;
    }

    for (var k = 0; k < currentResults.length; k++) {
      var row = currentResults[k];
      var kLower = row.keyword.toLowerCase();
      var prev = baseByKw[kLower];

        if (row.error || row.pending || prev && prev.error) {
        map.set(kLower, { type: 'none', label: '-', delta: null });
        continue;
      }
      if (!prev) {
        map.set(kLower, row.rank !== null ? { type: 'new', label: 'Baru', delta: null } : { type: 'same', label: '-', delta: 0 });
        continue;
      }

      if (prev.rank === null && row.rank !== null) {
        map.set(kLower, { type: 'new', label: 'Baru', delta: null });
      } else if (prev.rank !== null && row.rank === null) {
        map.set(kLower, { type: 'lost', label: 'Hilang', delta: null });
      } else if (prev.rank === null && row.rank === null) {
        map.set(kLower, { type: 'same', label: '-', delta: 0 });
      } else {
        var diff = prev.rank - row.rank;
        if (diff > 0) map.set(kLower, { type: 'up', label: '+' + diff, delta: diff });
        else if (diff < 0) map.set(kLower, { type: 'down', label: String(diff), delta: diff });
        else map.set(kLower, { type: 'same', label: '-', delta: 0 });
      }
    }
    return map;
  }

  function buildTrend(keyword, runs) {
    if (!Array.isArray(runs) || runs.length === 0) return [];
    var slice = runs.slice(0, 10).reverse();
    var target = keyword.toLowerCase();
    var points = [];
    for (var i = 0; i < slice.length; i++) {
      var run = slice[i];
      var match = null;
      if (Array.isArray(run.results)) {
        for (var j = 0; j < run.results.length; j++) {
          if (run.results[j].keyword.toLowerCase() === target) {
            match = run.results[j];
            break;
          }
        }
      }
      points.push({
        at: run.at,
        rank: match && !match.error ? match.rank : null,
        depth: (match && match.depth) || run.depth || 100
      });
    }
    return points;
  }

  // =========================================================================
  // 6. STATISTIK & DISTRIBUSI
  // =========================================================================
  function computeBasicMetrics(results) {
    var valid = (results || []).filter(function (r) { return !r.pending && !r.error; });
    var found = valid.filter(function (r) { return r.rank !== null; });
    var sumRank = 0, top3 = 0, top10 = 0, top30 = 0;
    for (var i = 0; i < found.length; i++) {
      var rk = found[i].rank;
      sumRank += rk;
      if (rk <= 3) top3++;
      if (rk <= 10) top10++;
      if (rk <= 30) top30++;
    }
    var total = valid.length;
    return {
      total: total,
      foundCount: found.length,
      avgRank: found.length > 0 ? sumRank / found.length : null,
      top3: top3,
      top10: top10,
      top10Pct: total > 0 ? (top10 / total) * 100 : 0,
      top30: top30,
      notFound: total - found.length
    };
  }

  function computeStats(results, baselineRun) {
    var curr = computeBasicMetrics(results);
    var changeMap = compareRuns(results || [], baselineRun);

    var upCount = 0, downCount = 0, newCount = 0, lostCount = 0;
    changeMap.forEach(function (item) {
      if (item.type === 'up') upCount++;
      else if (item.type === 'down') downCount++;
      else if (item.type === 'new') newCount++;
      else if (item.type === 'lost') lostCount++;
    });

    if (!baselineRun || !Array.isArray(baselineRun.results)) {
      return {
        curr: curr, hasBaseline: false,
        avgDelta: null, top3Delta: null, top10Delta: null, top30Delta: null, notFoundDelta: null,
        upCount: 0, downCount: 0, newCount: 0, lostCount: 0
      };
    }

    var base = computeBasicMetrics(baselineRun.results);
    return {
      curr: curr,
      hasBaseline: true,
      avgDelta: curr.avgRank !== null && base.avgRank !== null ? base.avgRank - curr.avgRank : null,
      top3Delta: curr.top3 - base.top3,
      top10Delta: curr.top10 - base.top10,
      top30Delta: curr.top30 - base.top30,
      notFoundDelta: curr.notFound - base.notFound,
      upCount: upCount,
      downCount: downCount,
      newCount: newCount,
      lostCount: lostCount
    };
  }

  function computeDistribution(results) {
    var counts = { top3: 0, '4-10': 0, '11-30': 0, '31-100': 0, not_found: 0, error: 0, totalValid: 0 };
    var list = results || [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.pending) continue;
      if (r.error) { counts.error++; continue; }
      counts.totalValid++;
      if (r.rank === null) counts.not_found++;
      else if (r.rank <= 3) counts.top3++;
      else if (r.rank <= 10) counts['4-10']++;
      else if (r.rank <= 30) counts['11-30']++;
      else counts['31-100']++;
    }
    return counts;
  }

  // =========================================================================
  // 7. FILTER, SORTIR, PAGINASI, EKSPOR CSV
  // =========================================================================
  function matchesRankRange(row, range) {
    if (!range || range === 'all') return true;
    if (range === 'error') return Boolean(row.error);
    if (row.error || row.pending) return false;
    if (range === 'not_found') return row.rank === null;
    if (row.rank === null) return false;
    if (range === 'top3') return row.rank >= 1 && row.rank <= 3;
    if (range === '4-10') return row.rank >= 4 && row.rank <= 10;
    if (range === 'top10') return row.rank >= 1 && row.rank <= 10;
    if (range === '11-30') return row.rank >= 11 && row.rank <= 30;
    if (range === '31-100') return row.rank >= 31 && row.rank <= 100;
    return true;
  }

  function applyFilters(rows, filters, changeMap) {
    var search = (filters && filters.search ? filters.search : '').trim().toLowerCase();
    var rankRange = (filters && filters.rankRange) || 'all';
    var changeType = (filters && filters.changeType) || 'all';

    return (rows || []).filter(function (row) {
      if (search && row.keyword.toLowerCase().indexOf(search) === -1) return false;
      if (!matchesRankRange(row, rankRange)) return false;
      if (changeType !== 'all') {
        if (changeType === 'unstable') { if (!row.unstable) return false; return true; }
        var ch = changeMap ? changeMap.get(row.keyword.toLowerCase()) : null;
        if (!ch || ch.type !== changeType) return false;
      }
      return true;
    });
  }

  function changeSortWeight(ch) {
    if (!ch || ch.type === 'none') return -99999;
    if (ch.type === 'new') return 10000;
    if (ch.type === 'up') return 1000 + (ch.delta || 0);
    if (ch.type === 'same') return 0;
    if (ch.type === 'down') return -1000 + (ch.delta || 0);
    if (ch.type === 'lost') return -10000;
    return -99999;
  }

  function trendSortWeight(points) {
    if (!points || points.length === 0) return 9999;
    var valid = points.filter(function (p) { return p.rank !== null; });
    if (valid.length === 0) return 9999;
    if (valid.length === 1) return valid[0].rank;
    return -(valid[0].rank - valid[valid.length - 1].rank) * 1000 + valid[valid.length - 1].rank;
  }

  function applySort(rows, sortState, changeMap, trendMap) {
    if (!sortState || !sortState.col || sortState.dir === 'none') return (rows || []).slice();
    var col = sortState.col;
    var dir = sortState.dir === 'desc' ? -1 : 1;
    var indexed = (rows || []).map(function (row, idx) { return { row: row, idx: idx }; });

    indexed.sort(function (aWrap, bWrap) {
      var a = aWrap.row, b = bWrap.row, cmp = 0;

      if (col === 'keyword') {
        cmp = a.keyword.localeCompare(b.keyword, 'id', { sensitivity: 'base' }) * dir;
      } else if (col === 'rank' || col === 'page') {
        var aMiss = a.pending || a.error || a.rank === null;
        var bMiss = b.pending || b.error || b.rank === null;
        if (aMiss && bMiss) {
          cmp = (a.error ? 1 : a.pending ? 2 : 0) - (b.error ? 1 : b.pending ? 2 : 0);
        } else if (aMiss) {
          cmp = 1;
        } else if (bMiss) {
          cmp = -1;
        } else {
          cmp = ((col === 'rank' ? a.rank : a.page) - (col === 'rank' ? b.rank : b.page)) * dir;
        }
      } else if (col === 'change') {
        var chA = changeMap ? changeMap.get(a.keyword.toLowerCase()) : null;
        var chB = changeMap ? changeMap.get(b.keyword.toLowerCase()) : null;
        var aNone = !chA || chA.type === 'none', bNone = !chB || chB.type === 'none';
        if (aNone && bNone) cmp = 0;
        else if (aNone) cmp = 1;
        else if (bNone) cmp = -1;
        else cmp = (changeSortWeight(chB) - changeSortWeight(chA)) * dir;
      } else if (col === 'trend') {
        var wA = trendSortWeight(trendMap ? trendMap.get(a.keyword.toLowerCase()) : null);
        var wB = trendSortWeight(trendMap ? trendMap.get(b.keyword.toLowerCase()) : null);
        if (wA === 9999 && wB === 9999) cmp = 0;
        else if (wA === 9999) cmp = 1;
        else if (wB === 9999) cmp = -1;
        else cmp = (wA - wB) * dir;
      } else if (col === 'url' || col === 'top1') {
        var sA = (col === 'url' ? a.url : a.top1) || '';
        var sB = (col === 'url' ? b.url : b.top1) || '';
        if (!sA && !sB) cmp = 0;
        else if (!sA) cmp = 1;
        else if (!sB) cmp = -1;
        else cmp = sA.localeCompare(sB, 'en', { sensitivity: 'base' }) * dir;
      }

      return cmp !== 0 ? cmp : aWrap.idx - bWrap.idx;
    });

    return indexed.map(function (w) { return w.row; });
  }

  function paginate(rows, currentPage, pageSize) {
    var list = rows || [];
    var size = Math.max(1, Number(pageSize) || 50);
    var totalPages = Math.max(1, Math.ceil(list.length / size));
    var safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
    var start = (safePage - 1) * size;
    return {
      items: list.slice(start, start + size),
      page: safePage,
      pageSize: size,
      totalPages: totalPages,
      totalItems: list.length
    };
  }

  function csvCell(val) {
    var str = String(val == null ? '' : val);
    return /[",\r\n]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
  }

  function buildCsvString(rows, runMeta, changeMap) {
    var dateStr = formatDateCsv((runMeta && runMeta.at) || Date.now());
    var header = ['keyword', 'posisi', 'perubahan', 'halaman', 'halaman_api', 'dipindai', 'tidak_stabil', 'URL', 'kompetitor #1', 'tanggal'];
    var lines = [header.map(csvCell).join(',')];

    for (var i = 0; i < (rows || []).length; i++) {
      var r = rows[i];
      var posText = r.error
        ? 'Gagal: ' + r.error
        : r.pending
        ? 'Menunggu'
        : r.rank === null
        ? r.meta && r.meta.endedEarly ? 'Tidak ditemukan (dipindai sampai #' + r.meta.scanned + ')' : 'Tidak ditemukan di Top ' + r.depth
        : String(r.rank);
      var ch = changeMap ? changeMap.get(r.keyword.toLowerCase()) : null;
      var pageText = r.foundOnPage || (r.rank ? Math.ceil(r.rank / 10) : r.page || '-');
      var apiPage = r.foundOnPage || (r.rank ? Math.ceil(r.rank / 10) : '-');
      var scanned = r.meta && r.meta.scanned != null ? r.meta.scanned : '-';
      lines.push([r.keyword, posText, ch ? ch.label : '-', pageText, apiPage, scanned, r.unstable ? 'ya' : 'tidak', r.url || '', r.top1 || '', dateStr].map(csvCell).join(','));
    }
    return '\uFEFF' + lines.join('\r\n');
  }

  function exportCsv(rows, runMeta, changeMap) {
    var meta = runMeta || (typeof state !== 'undefined' ? state.currentRun : null);
    var cMap = changeMap;
    if (!cMap && typeof state !== 'undefined' && state.currentRun) {
      cMap = compareRuns(rows || [], getCurrentBaselineRun());
    }
    var csvContent = buildCsvString(rows, meta, cMap);
    var domain = normalizeDomain((meta && meta.domain) || 'domain') || 'domain';
    var region = (meta && meta.gl) || 'id';
    var filename = 'serp-' + domain + '-' + region + '-' + formatDateCsv((meta && meta.at) || Date.now()) + '.csv';

    if (typeof document !== 'undefined' && typeof Blob !== 'undefined') {
      var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      showToast('CSV diunduh');
    }
    return { filename: filename, content: csvContent };
  }

  // =========================================================================
  // 8. GRAFIK SVG (SPARKLINE & SEBARAN PERINGKAT)
  // =========================================================================
  function rankSemanticToken(rank) {
    if (rank === null || rank === undefined) return 'var(--miss)';
    if (rank <= 10) return 'var(--top)';
    if (rank <= 30) return 'var(--mid)';
    return 'var(--low)';
  }

  function renderSparkline(points) {
    var width = 80, height = 24;
    if (!points || points.length === 0) {
      return '<span class="text-[var(--text-2)] text-[12px]">—</span>';
    }

    var foundCount = 0, maxDepth = 100;
    for (var i = 0; i < points.length; i++) {
      if (points[i].rank !== null) foundCount++;
      if (points[i].depth && points[i].depth > maxDepth) maxDepth = points[i].depth;
    }

    var titleText = esc(
      points.map(function (p) {
        var d = new Date(p.at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
        return d + ': ' + (p.rank !== null ? '#' + p.rank : 'Tidak ditemukan');
      }).join(' | ')
    );

    if (foundCount === 0) {
      return (
        '<svg width="80" height="24" viewBox="0 0 80 24" class="inline-block align-middle" role="img" aria-label="Tren belum masuk peringkat">' +
        '<title>' + titleText + '</title>' +
        '<line x1="4" y1="18" x2="76" y2="18" stroke="var(--miss)" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.65" />' +
        '</svg>'
      );
    }

    var padX = 5, padY = 4, usableW = width - padX * 2, usableH = height - padY * 2;
    var stepX = points.length > 1 ? usableW / (points.length - 1) : 0;
    function yForRank(rank) {
      var clamped = Math.min(Math.max(1, rank), maxDepth);
      return padY + (maxDepth > 1 ? (clamped - 1) / (maxDepth - 1) : 0) * usableH;
    }

    var segments = [], currentSeg = [];
    for (var j = 0; j < points.length; j++) {
      var x = points.length === 1 ? width / 2 : padX + j * stepX;
      var rk = points[j].rank;
      if (rk !== null) {
        currentSeg.push(x.toFixed(1) + ',' + yForRank(rk).toFixed(1));
      } else {
        if (currentSeg.length > 1) segments.push(currentSeg.join(' '));
        currentSeg = [];
      }
    }
    if (currentSeg.length > 1) segments.push(currentSeg.join(' '));

    var polylines = segments.map(function (pts) {
      return '<polyline fill="none" stroke="var(--text)" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" points="' + pts + '" />';
    }).join('');

    var last = points[points.length - 1];
    var lastX = points.length === 1 ? width / 2 : +(padX + (points.length - 1) * stepX).toFixed(1);
    var lastY = last.rank !== null ? +yForRank(last.rank).toFixed(1) : height - padY;
    var dotColor = rankSemanticToken(last.rank);
    var lastDot =
      last.rank !== null
        ? '<circle cx="' + lastX + '" cy="' + lastY + '" r="2.8" fill="' + dotColor + '" />'
        : '<circle cx="' + lastX + '" cy="' + lastY + '" r="2.5" fill="var(--bg)" stroke="' + dotColor + '" stroke-width="1.5" />';

    return (
      '<svg width="80" height="24" viewBox="0 0 80 24" class="inline-block align-middle" role="img" aria-label="Grafik tren peringkat">' +
      '<title>' + titleText + '</title>' +
      polylines +
      lastDot +
      '</svg>'
    );
  }

  var DIST_SEGMENTS = [
    { key: 'top3', label: 'Top 3', fill: 'var(--top)', opacity: '1', minLabelW: 68 },
    { key: '4-10', label: '4–10', fill: 'var(--top)', opacity: '0.62', minLabelW: 68 },
    { key: '11-30', label: '11–30', fill: 'var(--mid)', opacity: '1', minLabelW: 72 },
    { key: '31-100', label: '31–100', fill: 'var(--low)', opacity: '1', minLabelW: 76 },
    { key: 'not_found', label: 'Tidak ditemukan', fill: 'var(--miss)', opacity: '1', minLabelW: 112 }
  ];

  // =========================================================================
  // 9. STATE APLIKASI & KONTROLER UI
  // =========================================================================
  var state = {
    provider: 'serper',
    apiKey: '',
    providerKeys: {},
    fallbackEnabled: false,
    confirmMissing: true,
    useProxy: false,
    proxyAvailable: false,
    proxyChecked: false,
    region: 'id|id',
    domain: '',
    depth: 100,
    keywordsText: '',
    theme: 'system',
    sidebarOpen: true,

    runs: [],
    currentRun: null,
    compareRunId: '',

    isRunning: false,
    abortController: null,
    filters: { search: '', rankRange: 'all', changeType: 'all' },
    sort: { col: null, dir: 'none' },
    pagination: { page: 1, pageSize: 50 },
    pendingTableRows: []
  };

  var dom = {};
  var confirmCallback = null;
  var lastFocusedBeforeModal = null;
  var lastFocusedBeforeAbout = null;
  var bodyOverflowBeforeAbout = '';
  var activeFatalAlert = '';
  var proxyCheckPromise = null;

  function cacheDom() {
    var ids = [
      'demoModeBadge', 'headerCreditValue', 'aboutBtn', 'openSidebarBtn', 'collapseSidebarBtn',
      'controlSidebar', 'formHeading', 'themeToggleBtn', 'themeIcon', 'themeLabel', 'globalAlertWrap',
      'apiKeyLinksList', 'debugControls', 'debugFaultSelect',
      'checkForm', 'providerSelect', 'apiKeyGroup', 'apiKeyInput', 'apiKeyErrorMsg',
      'toggleApiKeyVisBtn', 'proxyToggleRow', 'useProxyToggle', 'proxyStatusNote',
      'serpapiCorsNote', 'fallbackToggle', 'confirmMissingToggle', 'regionSelect', 'domainInput', 'domainPreview', 'domainErrorMsg',
      'depthSelect', 'keywordsInput', 'keywordCounter', 'keywordMetaInfo', 'keywordErrorMsg',
      'creditEstimateText', 'creditWarningText', 'formErrorMsg', 'startCheckBtn', 'cancelCheckBtn',
      'historyScopeLabel', 'clearHistoryBtn', 'historyList',
      'emptyState', 'tryDemoBtn', 'dashboardContent',
      'runDomainLabel', 'runRegionBadge', 'runStatusBadge', 'runTimestampLabel', 'runSourceLabel', 'runProviderStatusLabel',
      'resumeRunBtn', 'retryFailedBtn', 'runRefreshBtn',
      'progressSection', 'progressStatusText', 'progressEtaText', 'progressBarFill',
      'statAvgRank', 'statAvgDelta', 'statTop3', 'statTop3Delta',
      'statTop10', 'statTop10Pct', 'statTop10Delta',
      'statTop30', 'statTop30Delta', 'statNotFound', 'statNotFoundDelta',
      'statMovers', 'statMoversSub',
      'distActiveFilterLabel', 'distributionSvgWrap', 'distributionLabels', 'distributionTooltip',
      'searchInput', 'rankFilterSelect', 'changeFilterSelect', 'compareSelect',
      'resetFilterBtn', 'exportCsvBtn',
      'tableSummaryText', 'pageSizeSelect', 'resultsTableBody',
      'paginationInfo', 'prevPageBtn', 'nextPageBtn',
      'confirmModal', 'confirmModalTitle', 'confirmModalDesc', 'confirmCancelBtn', 'confirmAcceptBtn',
      'aboutModal', 'aboutCreatorName', 'aboutLinks', 'aboutCloseBtn',
      'toastContainer'
    ];
    for (var i = 0; i < ids.length; i++) {
      dom[ids[i]] = document.getElementById(ids[i]);
    }
  }

  function showToast(message) {
    if (!dom.toastContainer) return;
    var el = document.createElement('div');
    el.className = 'pointer-events-auto px-4 py-2 bg-[var(--text)] text-[var(--bg)] text-[14px] font-medium';
    el.textContent = message;
    dom.toastContainer.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 4000);
  }

  function renderAboutDialog() {
    dom.aboutCreatorName.textContent = CREATOR_INFO.name;
    dom.aboutLinks.innerHTML = CREATOR_INFO.links.map(function (link) {
      var email = link.label === 'Email';
      return '<div class="min-h-[48px] flex items-center justify-between gap-4 border-b border-[var(--rule)]">' +
        '<span class="text-[12px] font-medium text-[var(--text-2)]">' + esc(link.label) + '</span>' +
        '<div class="flex items-center gap-2 text-right">' +
        '<a class="min-h-[40px] inline-flex items-center text-[14px] text-[var(--text)] underline" href="' + esc(link.href) + '"' + (email ? '' : ' target="_blank" rel="noopener noreferrer"') + '>' + esc(link.text) + '</a>' +
        (email ? '<button id="copyEmailBtn" type="button" class="min-h-[40px] px-2 text-[12px] font-medium btn-secondary">Salin</button>' : '') +
        '</div></div>';
    }).join('');
  }

  function closeAboutDialog() {
    if (!dom.aboutModal || dom.aboutModal.classList.contains('hidden')) return;
    var focusTarget = lastFocusedBeforeAbout;
    dom.aboutModal.classList.add('hidden');
    document.body.style.overflow = bodyOverflowBeforeAbout;
    if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    lastFocusedBeforeAbout = null;
  }

  function openAboutDialog() {
    if (!dom.aboutModal || confirmCallback || !dom.confirmModal.classList.contains('hidden')) return;
    renderAboutDialog();
    lastFocusedBeforeAbout = dom.aboutBtn;
    bodyOverflowBeforeAbout = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dom.aboutModal.classList.remove('hidden');
    var firstLink = dom.aboutLinks.querySelector('a');
    if (firstLink) firstLink.focus();
    else dom.aboutCloseBtn.focus();
  }

  function copyEmail() {
    var email = CREATOR_INFO.links.filter(function (link) { return link.label === 'Email'; })[0].text;
    var fallbackCopy = function () {
      var input = document.createElement('textarea');
      input.value = email;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      var copied = false;
      try { copied = document.execCommand('copy'); } catch (e) { copied = false; }
      document.body.removeChild(input);
      var copyButton = dom.aboutLinks.querySelector('#copyEmailBtn');
      if (copyButton) copyButton.focus();
      return copied;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        navigator.clipboard.writeText(email).then(function () { showToast('Email disalin'); }).catch(function () {
          showToast(fallbackCopy() ? 'Email disalin' : 'Gagal menyalin, salin manual');
        });
        return;
      } catch (e) { /* pakai fallback */ }
    }
    showToast(fallbackCopy() ? 'Email disalin' : 'Gagal menyalin, salin manual');
  }

  function showConfirm(opts) {
    if (!dom.confirmModal || dom.aboutModal && !dom.aboutModal.classList.contains('hidden')) return Promise.resolve(false);
    lastFocusedBeforeModal = document.activeElement;
    dom.confirmModalTitle.textContent = opts.title || 'Konfirmasi';
    dom.confirmModalDesc.textContent = opts.message || '';
    dom.confirmAcceptBtn.textContent = opts.confirmLabel || 'Lanjutkan';
    dom.confirmCancelBtn.textContent = opts.cancelLabel || 'Batal';
    dom.confirmAcceptBtn.className =
      'min-h-[40px] px-4 text-[14px] font-medium ' + (opts.danger ? 'btn-danger-solid' : 'btn-primary');

    dom.confirmModal.classList.remove('hidden');
    dom.confirmAcceptBtn.focus();

    return new Promise(function (resolve) {
      confirmCallback = function (result) {
        dom.confirmModal.classList.add('hidden');
        confirmCallback = null;
        if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
          lastFocusedBeforeModal.focus();
        }
        resolve(result);
      };
    });
  }

  function setTheme(themePref) {
    state.theme = themePref || 'system';
    var prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = state.theme === 'dark' || (state.theme === 'system' && prefersDark);

    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
      document.documentElement.dataset.themePref = state.theme;
    }

    if (dom.themeLabel && dom.themeIcon) {
      var labelMap = { system: 'Sistem', light: 'Terang', dark: 'Gelap' };
      dom.themeLabel.textContent = labelMap[state.theme] || 'Sistem';
      dom.themeIcon.innerHTML = isDark
        ? '<svg class="w-4 h-4" viewBox="0 0 20 20" fill="currentColor"><path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z"/></svg>'
        : '<svg class="w-4 h-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clip-rule="evenodd"/></svg>';
    }
    saveFormToStorage();
  }

  function saveFormToStorage() {
    storageSet(STORAGE_KEYS.PROVIDER, state.provider);
    state.providerKeys[state.provider] = state.apiKey;
    storageSet(STORAGE_KEYS.API_KEYS, JSON.stringify(state.providerKeys));
    storageSet(STORAGE_KEYS.API_KEY, state.apiKey);
    storageSet(STORAGE_KEYS.USE_PROXY, state.useProxy ? '1' : '0');
    storageSet(STORAGE_KEYS.FALLBACK, state.fallbackEnabled ? '1' : '0');
    storageSet(STORAGE_KEYS.CONFIRM_MISSING, state.confirmMissing ? '1' : '0');
    storageSet(
      STORAGE_KEYS.FORM,
      JSON.stringify({
        domain: state.domain,
        keywordsText: state.keywordsText,
        region: state.region,
        depth: state.depth,
        theme: state.theme
      })
    );
    renderGlobalAlerts();
  }

  function loadFormFromStorage() {
    var savedProvider = storageGet(STORAGE_KEYS.PROVIDER, 'serper');
    if (savedProvider === 'serper' || savedProvider === 'serpapi' || savedProvider === 'searchapi' || savedProvider === 'scrapingdog' || savedProvider === 'demo') {
      state.provider = savedProvider;
    }
    try {
      var savedKeys = JSON.parse(storageGet(STORAGE_KEYS.API_KEYS, '{}'));
      state.providerKeys = {};
      if (savedKeys && typeof savedKeys === 'object' && !Array.isArray(savedKeys)) {
        Object.keys(savedKeys).forEach(function (id) {
          if (typeof savedKeys[id] === 'string') state.providerKeys[id] = savedKeys[id];
        });
      }
    } catch (e) { state.providerKeys = {}; }
    if (!storageGet(STORAGE_KEYS.API_KEYS, null)) state.providerKeys[state.provider] = storageGet(STORAGE_KEYS.API_KEY, '') || '';
    state.apiKey = state.providerKeys[state.provider] || '';
    state.useProxy = storageGet(STORAGE_KEYS.USE_PROXY, '0') === '1';
    state.fallbackEnabled = storageGet(STORAGE_KEYS.FALLBACK, '0') === '1';
    state.confirmMissing = storageGet(STORAGE_KEYS.CONFIRM_MISSING, '1') !== '0';

    var rawForm = storageGet(STORAGE_KEYS.FORM, null);
    if (rawForm) {
      try {
        var f = JSON.parse(rawForm);
        if (typeof f.domain === 'string') state.domain = f.domain;
        if (typeof f.keywordsText === 'string') state.keywordsText = f.keywordsText;
        if (f.region && REGIONS[f.region]) state.region = f.region;
        if (f.depth && [10, 30, 50, 100].indexOf(Number(f.depth)) !== -1) state.depth = Number(f.depth);
        if (f.theme && ['system', 'light', 'dark'].indexOf(f.theme) !== -1) state.theme = f.theme;
      } catch (e) { /* Abaikan form rusak */ }
    }
  }

  function renderGlobalAlerts() {
    if (!dom.globalAlertWrap) return;
    var alerts = [];
    if (!storageState.available) {
      alerts.push({
        color: 'var(--mid)',
        text: 'Penyimpanan lokal browser tidak tersedia atau penuh. Aplikasi tetap berjalan, namun riwayat run tidak tersimpan permanen.'
      });
    } else if (storageState.nearLimit) {
      alerts.push({
        color: 'var(--mid)',
        text: 'Ukuran data di browser mendekati batas 5 MB. Hapus sebagian riwayat lama agar pengecekan berikutnya tetap tersimpan.'
      });
    }
    if (activeFatalAlert) {
      alerts.push({ color: 'var(--miss)', text: activeFatalAlert, dismissible: true });
    }

    if (alerts.length === 0) {
      dom.globalAlertWrap.classList.add('hidden');
      dom.globalAlertWrap.innerHTML = '';
      return;
    }

    dom.globalAlertWrap.classList.remove('hidden');
    dom.globalAlertWrap.innerHTML = alerts.map(function (a) {
      return (
        '<div role="alert" class="p-4 border border-[var(--rule-strong)] border-l-4 bg-[var(--surface)] text-[14px] flex items-center justify-between gap-4" style="border-left-color:' + a.color + '">' +
        '<span>' + esc(a.text) + '</span>' +
        (a.dismissible
          ? '<button type="button" id="dismissFatalAlertBtn" class="shrink-0 text-[12px] font-semibold underline px-2 min-h-[40px]">Tutup</button>'
          : '') +
        '</div>'
      );
    }).join('');

    var dismissBtn = document.getElementById('dismissFatalAlertBtn');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        activeFatalAlert = '';
        renderGlobalAlerts();
      });
    }
  }

  function setProgress(opts) {
    if (!dom.progressSection) return;
    if (!opts || !opts.active) {
      dom.progressSection.classList.add('hidden');
      return;
    }
    dom.progressSection.classList.remove('hidden');
    var pct = opts.total > 0 ? Math.min(100, Math.round((opts.current / opts.total) * 100)) : 0;
    dom.progressBarFill.style.width = pct + '%';
    dom.progressStatusText.textContent = "Mengecek '" + opts.keyword + "' (" + opts.current + '/' + opts.total + ')';

    if (opts.completedCount > 0 && opts.startedAt) {
      var avgMs = (Date.now() - opts.startedAt) / opts.completedCount;
      var remaining = Math.max(0, opts.total - opts.completedCount);
      dom.progressEtaText.textContent = formatEta(avgMs * remaining);
    } else {
      dom.progressEtaText.textContent = 'Menghitung sisa waktu...';
    }
  }

  function syncSidebarUi() {
    if (!dom.controlSidebar || !dom.openSidebarBtn) return;
    if (state.sidebarOpen) {
      dom.controlSidebar.classList.remove('hidden');
      dom.openSidebarBtn.classList.add('hidden');
      dom.openSidebarBtn.setAttribute('aria-expanded', 'true');
    } else {
      dom.controlSidebar.classList.add('hidden');
      dom.openSidebarBtn.classList.remove('hidden');
      dom.openSidebarBtn.setAttribute('aria-expanded', 'false');
    }
  }

  function clearFieldErrors() {
    if (dom.apiKeyErrorMsg) { dom.apiKeyErrorMsg.classList.add('hidden'); dom.apiKeyErrorMsg.textContent = ''; }
    if (dom.domainErrorMsg) { dom.domainErrorMsg.classList.add('hidden'); dom.domainErrorMsg.textContent = ''; }
    if (dom.apiKeyInput) dom.apiKeyInput.style.borderColor = '';
    if (dom.domainInput) dom.domainInput.style.borderColor = '';
  }

  function syncFormUi() {
    var parsed = parseKeywords(state.keywordsText);
    var normDomain = normalizeDomain(state.domain);
    var credits = estimateCredits(parsed.keywords.length, state.depth);
    var isDemo = state.provider === 'demo';

    dom.providerSelect.value = state.provider;
    if (dom.debugControls) dom.debugControls.classList.toggle('hidden', !DEBUG_MODE || state.provider !== 'demo');
    if (dom.debugFaultSelect && DEBUG_MODE) dom.debugFaultSelect.value = new URLSearchParams(window.location.search).get('fault') || '';
    renderApiKeyLinks();
    dom.apiKeyInput.value = state.apiKey;
    dom.fallbackToggle.checked = state.fallbackEnabled;
    dom.confirmMissingToggle.checked = state.confirmMissing;
    dom.regionSelect.value = state.region;
    dom.depthSelect.value = String(state.depth);

    if (isDemo) {
      dom.apiKeyGroup.classList.add('hidden');
      dom.demoModeBadge.classList.remove('hidden');
    } else {
      dom.apiKeyGroup.classList.remove('hidden');
      dom.demoModeBadge.classList.add('hidden');
    }

    // Proxy toggle state
    if (dom.useProxyToggle && dom.proxyStatusNote) {
      if (!state.proxyChecked) {
        dom.useProxyToggle.disabled = true;
        dom.useProxyToggle.checked = false;
        dom.proxyStatusNote.textContent = 'Memeriksa ketersediaan /api/proxy...';
      } else if (!state.proxyAvailable) {
        dom.useProxyToggle.disabled = true;
        dom.useProxyToggle.checked = false;
        dom.proxyStatusNote.textContent = 'Nonaktif di server statis lokal (tersedia saat di-deploy ke Vercel).';
      } else if (state.provider === 'serpapi') {
        state.useProxy = true;
        dom.useProxyToggle.checked = true;
        dom.useProxyToggle.disabled = true;
        dom.proxyStatusNote.textContent = 'Aktif otomatis (wajib untuk SerpApi; tidak menyimpan API key).';
      } else {
        dom.useProxyToggle.disabled = state.isRunning;
        dom.useProxyToggle.checked = state.useProxy;
        dom.proxyStatusNote.textContent = 'Opsional bila provider diblokir CORS. Proxy hanya meneruskan ke host API yang diizinkan.';
      }
    }

    if (state.provider === 'serpapi' || state.provider === 'searchapi' || state.provider === 'scrapingdog') {
      dom.serpapiCorsNote.classList.remove('hidden');
      dom.serpapiCorsNote.textContent = state.proxyAvailable
        ? 'Jika provider memblokir CORS, aktifkan Lewat proxy. SerpApi menggunakan proxy otomatis.'
        : 'Jika provider memblokir CORS, deploy ke Vercel untuk memakai Lewat proxy.';
    } else {
      dom.serpapiCorsNote.classList.add('hidden');
    }

    // Domain live preview
    if (!state.domain.trim()) {
      dom.domainPreview.textContent = 'Contoh: https://www.contoh.com/artikel/ menjadi contoh.com';
      dom.domainPreview.className = 'mt-2 text-[12px] text-[var(--text-2)] truncate';
    } else if (isValidDomain(normDomain)) {
      dom.domainPreview.innerHTML = 'Normalisasi: <strong class="font-semibold text-[var(--text)]">' + esc(normDomain) + '</strong>';
      dom.domainPreview.className = 'mt-2 text-[12px] text-[var(--text-2)] truncate';
    } else {
      dom.domainPreview.textContent = 'Format domain belum valid (contoh: contoh.com)';
      dom.domainPreview.className = 'mt-2 text-[12px] text-[var(--miss)] truncate';
    }

    // Keyword counter & limit
    dom.keywordCounter.textContent = parsed.keywords.length + ' / ' + MAX_KEYWORDS;
    dom.keywordCounter.className =
      'text-[12px] font-medium tabular-nums ' + (parsed.overLimit ? 'text-[var(--miss)]' : 'text-[var(--text-2)]');

    var metaNotes = [];
    if (parsed.duplicateRemoved > 0) metaNotes.push(parsed.duplicateRemoved + ' duplikat dihapus');
    if (parsed.emptyRemoved > 0) metaNotes.push(parsed.emptyRemoved + ' baris kosong diabaikan');
    dom.keywordMetaInfo.textContent =
      metaNotes.length > 0 ? metaNotes.join(', ') + '.' : 'Baris kosong dan duplikat dihapus otomatis.';

    if (parsed.overLimit) {
      dom.keywordErrorMsg.classList.remove('hidden');
      dom.keywordErrorMsg.textContent =
        'Maksimal 300 keyword per pengecekan (' + parsed.keywords.length + ' unik). Hapus ' +
        (parsed.keywords.length - MAX_KEYWORDS) + ' keyword untuk melanjutkan.';
      dom.keywordsInput.style.borderColor = 'var(--miss)';
    } else {
      dom.keywordErrorMsg.classList.add('hidden');
      dom.keywordErrorMsg.textContent = '';
      dom.keywordsInput.style.borderColor = '';
    }

    // Credit estimate
    dom.creditEstimateText.textContent = 'Maksimal ' + formatInt(credits) + ' kredit';
    dom.headerCreditValue.textContent = formatInt(credits);
    if (credits > HIGH_CREDIT_THRESHOLD) dom.creditWarningText.classList.remove('hidden');
    else dom.creditWarningText.classList.add('hidden');

    if (state.isRunning) {
      dom.startCheckBtn.classList.add('hidden');
      dom.cancelCheckBtn.classList.remove('hidden');
    } else {
      dom.startCheckBtn.classList.remove('hidden');
      dom.cancelCheckBtn.classList.add('hidden');
      dom.startCheckBtn.disabled = parsed.overLimit;
    }

    var lock = state.isRunning;
    dom.providerSelect.disabled = lock;
    dom.apiKeyInput.disabled = lock;
    dom.regionSelect.disabled = lock;
    dom.domainInput.disabled = lock;
    dom.depthSelect.disabled = lock;
    dom.keywordsInput.disabled = lock;
  }

  function renderApiKeyLinks() {
    if (!dom.apiKeyLinksList) return;
    dom.apiKeyLinksList.innerHTML = API_KEY_LINKS.map(function (entry) {
      var selected = state.provider !== 'demo' && state.provider === entry.id;
      return '<div class="min-h-[48px] flex items-center justify-between gap-2 border-b border-[var(--rule)]">' +
        '<div class="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">' +
        '<a class="min-h-[40px] inline-flex items-center text-[14px] font-medium text-[var(--text)] underline" href="' + esc(entry.keyUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(entry.name) + '<span class="sr-only"> (membuka tab baru)</span></a>' +
        '<span class="text-[12px] text-[var(--text-2)]">' + esc(entry.note) + '</span>' +
        '</div>' +
        (selected ? '<span class="shrink-0 text-[12px] font-semibold text-[var(--text)]">Dipilih</span>' : '') +
        '</div>';
    }).join('');
  }

  function getRegionParts() {
    return REGIONS[state.region] || REGIONS['id|id'];
  }

  function getCurrentBaselineRun() {
    if (!state.compareRunId) return null;
    for (var i = 0; i < state.runs.length; i++) {
      if (state.runs[i].id === state.compareRunId) return state.runs[i];
    }
    return null;
  }

  function pickDefaultBaselineId(currentRun, runs) {
    if (!currentRun || !Array.isArray(runs) || runs.length < 2) return '';
    var idx = runs.findIndex(function (r) { return r.id === currentRun.id; });
    if (idx !== -1 && idx + 1 < runs.length) return runs[idx + 1].id;
    for (var i = 0; i < runs.length; i++) {
      if (runs[i].id !== currentRun.id) return runs[i].id;
    }
    return '';
  }

  function getActiveRows() {
    if (!state.currentRun) return [];
    if (state.isRunning && state.pendingTableRows.length > 0) {
      return state.currentRun.results.concat(state.pendingTableRows);
    }
    return state.currentRun.results || [];
  }

  function formatDeltaText(val, suffix, invertGood) {
    if (val === null || val === undefined) return { text: '—', color: 'var(--text-2)' };
    if (val === 0) return { text: 'Tetap' + (suffix ? ' ' + suffix : ''), color: 'var(--text-2)' };
    var absFormatted = Number.isInteger(val) ? formatInt(Math.abs(val)) : formatFloat(Math.abs(val));
    var sign = val > 0 ? '+' : '-';
    var isGood = invertGood ? val < 0 : val > 0;
    return {
      text: sign + absFormatted + (suffix ? ' ' + suffix : ''),
      color: isGood ? 'var(--top)' : 'var(--miss)'
    };
  }

  function renderStats() {
    if (!state.currentRun) return;
    var stats = computeStats(state.currentRun.results || [], getCurrentBaselineRun());
    var c = stats.curr;

    dom.statAvgRank.textContent = formatFloat(c.avgRank);
    dom.statTop3.textContent = formatInt(c.top3);
    dom.statTop10.textContent = formatInt(c.top10);
    dom.statTop10Pct.textContent = '(' + formatFloat(c.top10Pct) + '%)';
    dom.statTop30.textContent = formatInt(c.top30);
    dom.statNotFound.textContent = formatInt(c.notFound);

    if (!stats.hasBaseline) {
      dom.statAvgDelta.textContent = 'Tanpa pembanding';
      dom.statAvgDelta.style.color = 'var(--text-2)';
      [dom.statTop3Delta, dom.statTop10Delta, dom.statTop30Delta, dom.statNotFoundDelta].forEach(function (el) {
        el.textContent = '—';
        el.style.color = 'var(--text-2)';
      });
      dom.statMovers.innerHTML = '—';
      dom.statMoversSub.textContent = 'Pilih pembanding';
      return;
    }

    var avgD = formatDeltaText(stats.avgDelta !== null ? Number(stats.avgDelta.toFixed(1)) : null, '', false);
    dom.statAvgDelta.textContent = avgD.text;
    dom.statAvgDelta.style.color = avgD.color;

    var dMap = [
      [dom.statTop3Delta, formatDeltaText(stats.top3Delta, '', false)],
      [dom.statTop10Delta, formatDeltaText(stats.top10Delta, '', false)],
      [dom.statTop30Delta, formatDeltaText(stats.top30Delta, '', false)],
      [dom.statNotFoundDelta, formatDeltaText(stats.notFoundDelta, '', true)]
    ];
    for (var i = 0; i < dMap.length; i++) {
      dMap[i][0].textContent = dMap[i][1].text;
      dMap[i][0].style.color = dMap[i][1].color;
    }

    dom.statMovers.innerHTML =
      '<span style="color:var(--top)">+' + formatInt(stats.upCount) + '</span>' +
      '<span class="mx-1 text-[var(--text-2)]">/</span>' +
      '<span style="color:var(--miss)">-' + formatInt(stats.downCount) + '</span>';

    var subParts = [];
    if (stats.newCount > 0) subParts.push(stats.newCount + ' baru');
    if (stats.lostCount > 0) subParts.push(stats.lostCount + ' hilang');
    dom.statMoversSub.textContent = subParts.length > 0 ? subParts.join(' · ') : 'naik / turun';
  }

  function showDistTooltip(text, centerX) {
    if (!dom.distributionTooltip || !dom.distributionSvgWrap) return;
    dom.distributionTooltip.textContent = text;
    dom.distributionTooltip.classList.remove('hidden');
    var wrapW = dom.distributionSvgWrap.clientWidth || 300;
    var tipW = dom.distributionTooltip.offsetWidth || 120;
    var left = Math.min(Math.max(0, centerX - tipW / 2), Math.max(0, wrapW - tipW));
    dom.distributionTooltip.style.left = left + 'px';
  }

  function hideDistTooltip() {
    if (dom.distributionTooltip) dom.distributionTooltip.classList.add('hidden');
  }

  function toggleRankFilterFromDist(segKey) {
    state.filters.rankRange = state.filters.rankRange === segKey ? 'all' : segKey;
    state.pagination.page = 1;
    dom.rankFilterSelect.value = state.filters.rankRange;
    renderDistribution();
    renderTable();
  }

  function renderDistribution() {
    if (!dom.distributionSvgWrap || !dom.distributionLabels || !state.currentRun) return;
    var dist = computeDistribution(state.currentRun.results || []);
    var total = dist.totalValid;
    var activeFilter = state.filters.rankRange;

    if (activeFilter !== 'all') {
      var activeSeg = DIST_SEGMENTS.find(function (s) { return s.key === activeFilter; });
      if (activeSeg) {
        dom.distActiveFilterLabel.textContent = 'Filter aktif: ' + activeSeg.label;
        dom.distActiveFilterLabel.classList.remove('hidden');
      } else {
        dom.distActiveFilterLabel.classList.add('hidden');
      }
    } else {
      dom.distActiveFilterLabel.classList.add('hidden');
    }

    var svgWidth = Math.max(260, dom.distributionSvgWrap.clientWidth || 640);
    var barHeight = 48;
    var svgHeight = 54;

    if (total === 0) {
      dom.distributionSvgWrap.innerHTML =
        '<svg width="100%" height="' + svgHeight + '" viewBox="0 0 ' + svgWidth + ' ' + svgHeight + '" role="img" aria-label="Sebaran peringkat kosong">' +
        '<rect x="0" y="0" width="' + svgWidth + '" height="' + barHeight + '" fill="var(--surface)" stroke="var(--rule)" />' +
        '<text x="' + svgWidth / 2 + '" y="29" text-anchor="middle" fill="var(--text-2)" font-size="14">Belum ada data peringkat</text>' +
        '</svg>';
      dom.distributionLabels.innerHTML = '';
      dom.distributionLabels.classList.add('hidden');
      return;
    }

    var nonZeroSegs = DIST_SEGMENTS.filter(function (s) { return dist[s.key] > 0; });
    var hasKnownFilter = DIST_SEGMENTS.some(function (s) { return s.key === activeFilter; });

    var cursorX = 0;
    var svgParts = [];
    var labelHtmlParts = [];

    for (var i = 0; i < nonZeroSegs.length; i++) {
      var seg = nonZeroSegs[i];
      var count = dist[seg.key];
      var pct = (count / total) * 100;
      var isLast = i === nonZeroSegs.length - 1;
      var segW = isLast ? Math.max(1, svgWidth - cursorX) : (count / total) * svgWidth;

      var x = +cursorX.toFixed(1);
      var w = +segW.toFixed(1);
      var centerX = x + w / 2;

      var isActive = activeFilter === seg.key;
      var isDimmed = activeFilter !== 'all' && hasKnownFilter && !isActive;
      var groupOpacity = isDimmed ? '0.4' : '1';
      var tooltipStr = seg.label + ': ' + formatInt(count) + ' keyword (' + formatFloat(pct) + '%)';

      svgParts.push(
        '<g role="button" tabindex="0" data-seg-key="' + seg.key + '" data-tip="' + esc(tooltipStr) + '" data-cx="' + centerX + '" aria-pressed="' + (isActive ? 'true' : 'false') + '" aria-label="Filter ' + esc(tooltipStr) + '" style="cursor:pointer;opacity:' + groupOpacity + '">' +
        '<title>' + esc(tooltipStr) + '</title>' +
        '<rect class="dist-seg-rect" x="' + x + '" y="0" width="' + w + '" height="' + barHeight + '" fill="' + seg.fill + '" fill-opacity="' + seg.opacity + '" stroke="var(--bg)" stroke-width="1" />' +
        (isActive ? '<rect x="' + x + '" y="' + (barHeight + 4) + '" width="' + w + '" height="2" fill="var(--rule-strong)" />' : '') +
        '</g>'
      );

      // Angka jumlah & label di bawah bilah, rata kiri terhadap segmennya; sembunyikan jika segmen terlalu sempit
      if (w >= seg.minLabelW && x + seg.minLabelW <= svgWidth) {
        labelHtmlParts.push(
          '<div data-seg-label="' + seg.key + '" aria-hidden="true" style="left:' + ((x / svgWidth) * 100).toFixed(3) + '%;opacity:' + groupOpacity + ';cursor:pointer" class="absolute top-0 text-left select-none">' +
          '<div class="text-[14px] font-semibold tabular-nums leading-[1.2] text-[var(--text)]">' + formatInt(count) + '</div>' +
          '<div class="text-[12px] font-medium text-[var(--text-2)] whitespace-nowrap">' + esc(seg.label) + '</div>' +
          '</div>'
        );
      }

      cursorX += segW;
    }

    dom.distributionSvgWrap.innerHTML =
      '<svg width="100%" height="' + svgHeight + '" viewBox="0 0 ' + svgWidth + ' ' + svgHeight + '" class="block overflow-visible" aria-label="Bilah sebaran peringkat">' +
      svgParts.join('') +
      '</svg>';

    if (labelHtmlParts.length > 0) {
      dom.distributionLabels.classList.remove('hidden');
      dom.distributionLabels.innerHTML = labelHtmlParts.join('');
    } else {
      dom.distributionLabels.classList.add('hidden');
      dom.distributionLabels.innerHTML = '';
    }

    dom.distributionSvgWrap.querySelectorAll('[data-seg-key]').forEach(function (el) {
      el.addEventListener('click', function () {
        toggleRankFilterFromDist(el.getAttribute('data-seg-key'));
      });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleRankFilterFromDist(el.getAttribute('data-seg-key'));
        }
      });
      el.addEventListener('mouseenter', function () {
        showDistTooltip(el.getAttribute('data-tip'), Number(el.getAttribute('data-cx')));
      });
      el.addEventListener('focus', function () {
        showDistTooltip(el.getAttribute('data-tip'), Number(el.getAttribute('data-cx')));
      });
      el.addEventListener('mouseleave', hideDistTooltip);
      el.addEventListener('blur', hideDistTooltip);
    });

    dom.distributionLabels.querySelectorAll('[data-seg-label]').forEach(function (el) {
      el.addEventListener('click', function () {
        toggleRankFilterFromDist(el.getAttribute('data-seg-label'));
      });
    });
  }

  function renderRankBadge(row) {
    if (row.pending) {
      return (
        '<span class="inline-flex items-center justify-end gap-2 text-[14px] text-[var(--text-2)]">' +
        '<span class="inline-block w-2 h-2 shrink-0 bg-[var(--rule)]" aria-hidden="true"></span>' +
        '<span>Menunggu...</span>' +
        '</span>'
      );
    }
    if (row.error) {
      return (
        '<span class="inline-flex items-center justify-end gap-2 text-[14px] font-medium text-[var(--miss)]" title="' + esc(row.error) + '">' +
        '<span class="inline-block w-2 h-2 shrink-0 bg-[var(--miss)]" aria-hidden="true"></span>' +
        '<span>Gagal</span>' +
        '</span>'
      );
    }
    if (row.rank === null) {
      var missingText = row.meta && row.meta.endedEarly ? 'Tidak ditemukan (dipindai sampai #' + row.meta.scanned + ')' : 'Tidak ditemukan di Top ' + row.depth;
      return (
        '<span class="inline-flex items-center justify-end gap-2 text-[14px] font-medium text-[var(--miss)] whitespace-nowrap" title="' + esc(rankMetaTitle(row)) + '">' +
        '<span class="inline-block w-2 h-2 shrink-0 bg-[var(--miss)]" aria-hidden="true"></span>' +
        '<span>' + esc(missingText) + '</span>' +
        (row.unstable ? '<span class="text-[12px] font-semibold text-[var(--text)]" title="' + esc(row.unstableTitle || '') + '">Tidak stabil</span>' : '') +
        '</span>'
      );
    }
    var colorVar = row.rank <= 10 ? 'var(--top)' : row.rank <= 30 ? 'var(--mid)' : 'var(--low)';
    return (
      '<span class="inline-flex items-center justify-end gap-2 tabular-nums" title="' + esc(rankMetaTitle(row)) + '">' +
      '<span class="inline-block w-2 h-2 shrink-0" style="background-color:' + colorVar + '" aria-hidden="true"></span>' +
      '<span class="font-semibold text-[var(--text)]">#' + row.rank + '</span>' +
      (row.unstable ? '<span class="text-[12px] font-semibold text-[var(--text)]" title="' + esc(row.unstableTitle || '') + '">Tidak stabil</span>' : '') +
      '</span>'
    );
  }

  function rankMetaTitle(row) {
    var meta = row.meta || {};
    var pages = (meta.pageSizes || []).length || row.foundOnPage || (row.rank ? Math.ceil(row.rank / 10) : 0);
    return 'Dipindai ' + (meta.scanned || 0) + ' hasil dalam ' + pages + ' halaman' + (meta.endedEarly ? ' | Berhenti lebih awal di #' + meta.scanned : '');
  }

  function renderChangeCell(ch) {
    if (!ch || ch.type === 'none' || ch.type === 'same') {
      return '<span class="text-[var(--text-2)] tabular-nums">-</span>';
    }
    if (ch.type === 'up') {
      return '<span class="font-semibold text-[var(--top)] tabular-nums">' + esc(ch.label) + '</span>';
    }
    if (ch.type === 'down') {
      return '<span class="font-semibold text-[var(--miss)] tabular-nums">' + esc(ch.label) + '</span>';
    }
    if (ch.type === 'new') {
      return '<span class="font-semibold text-[var(--top)]">Baru</span>';
    }
    if (ch.type === 'lost') {
      return '<span class="font-semibold text-[var(--miss)]">Hilang</span>';
    }
    return '<span class="text-[var(--text-2)]">-</span>';
  }

  function renderSingleRowHtml(row, changeMap, trendMap) {
    var kLower = row.keyword.toLowerCase();
    var ch = changeMap ? changeMap.get(kLower) : null;
    var points = trendMap ? trendMap.get(kLower) : [];
    var pageValue = row.foundOnPage || (row.rank ? Math.ceil(row.rank / 10) : row.page || null);
    var pageHtml = pageValue !== null ? String(pageValue) : '—';
    var sourceLabel = row.source === 'demo' ? 'Demo' : (PROVIDERS[row.source] ? PROVIDERS[row.source].label : row.source || '—');
    var sourceTitle = (row.sources || []).map(function (id) { return PROVIDERS[id] ? PROVIDERS[id].label : id; }).join(' / ');
    var failureTitle = (row.providerFailures || []).map(function (item) {
      return (PROVIDERS[item.provider] ? PROVIDERS[item.provider].label : item.provider) + ': ' + item.message;
    }).join(' | ');

    var safeUrl = safeWebUrl(row.url);
    var urlHtml = safeUrl
      ? '<a href="' + esc(safeUrl) + '" target="_blank" rel="noopener noreferrer" title="' + esc(row.url) + '" class="block max-w-[240px] truncate text-[var(--text)] underline">' +
        esc(row.url.replace(/^https?:\/\//i, '')) + '</a>'
      : row.url
      ? '<span class="block max-w-[240px] truncate" title="URL tidak aman">' + esc(row.url) + '</span>'
      : row.error
      ? '<span class="text-[12px] text-[var(--miss)] block max-w-[240px] truncate" title="' + esc(row.error) + '">' + esc(row.error) + '</span>'
      : '<span class="text-[var(--text-2)]">—</span>';

    var top1Html = row.top1
      ? '<span class="block max-w-[160px] truncate" title="' + esc(row.top1) + '">' + esc(row.top1) + '</span>'
      : '<span class="text-[var(--text-2)]">—</span>';

    return (
      '<tr data-kw="' + esc(kLower) + '" class="h-[40px] table-row-hover">' +
      '<td class="px-4 py-2 font-medium max-w-[240px] truncate" title="' + esc(row.keyword) + '">' + esc(row.keyword) + '</td>' +
      '<td class="px-4 py-2 text-right whitespace-nowrap">' + renderRankBadge(row) + '</td>' +
      '<td class="px-4 py-2 text-right whitespace-nowrap">' + renderChangeCell(ch) + '</td>' +
      '<td class="px-4 py-2 text-center">' + renderSparkline(points) + '</td>' +
      '<td class="px-4 py-2 text-right tabular-nums text-[var(--text-2)]">' + pageHtml + '</td>' +
      '<td class="px-2 py-2 text-[12px] text-[var(--text-2)] whitespace-nowrap" title="' + esc([sourceTitle, failureTitle].filter(Boolean).join(' | ')) + '">' + esc(sourceLabel) + (row.usedFallback ? ' *' : '') + '</td>' +
      '<td class="px-4 py-2 text-left">' + urlHtml + '</td>' +
      '<td class="px-4 py-2 text-left text-[var(--text-2)]">' + top1Html + '</td>' +
      '</tr>'
    );
  }

  function buildActiveMaps(rows) {
    var baseline = getCurrentBaselineRun();
    var changeMap = compareRuns(rows, baseline);
    var runsForTrend = getTrendRuns();
    var stabilityByKeyword = buildStabilityMap(state.currentRun, runsForTrend);
    var trendMap = new Map();
    for (var i = 0; i < rows.length; i++) {
      var kw = rows[i].keyword;
      trendMap.set(kw.toLowerCase(), buildTrend(kw, runsForTrend));
      var stability = stabilityByKeyword.get(kw.toLowerCase());
      rows[i].unstable = Boolean(stability && stability.unstable);
      rows[i].unstableTitle = stability ? stability.title : '';
    }
    return { changeMap: changeMap, trendMap: trendMap, stabilityMap: stabilityByKeyword };
  }

  function buildStabilityMap(currentRun, runs) {
    var map = new Map();
    if (!currentRun) return map;
    var selected = [currentRun].concat((runs || []).filter(function (run) { return run.id !== currentRun.id && run.domain === currentRun.domain && run.gl === currentRun.gl; })).slice(0, 5);
    var keywords = Object.create(null);
    selected.forEach(function (run) {
      (run.results || []).forEach(function (row) {
        if (!row.error && !row.pending) keywords[row.keyword.toLowerCase()] = true;
      });
    });
    Object.keys(keywords).forEach(function (keyword) {
      var sequence = [];
      var found = [];
      selected.forEach(function (run) {
        var row = (run.results || []).find(function (item) { return item.keyword.toLowerCase() === keyword; });
        if (!row) { sequence.push('-'); return; }
        if (row.error || row.pending) return;
        sequence.push(row.rank === null ? '-' : String(row.rank));
        if (row.rank !== null) found.push(row.rank);
      });
      var unstable = sequence.indexOf('-') !== -1 && found.length > 0 || found.length > 1 && Math.max.apply(Math, found) - Math.min.apply(Math, found) >= 10;
      map.set(keyword, { unstable: unstable, title: 'Peringkat 5 run terakhir: ' + sequence.join(', ') });
    });
    return map;
  }

  function updateUnstableRows(run, runs) {
    var map = buildStabilityMap(run, runs);
    (run.results || []).forEach(function (row) {
      var item = map.get(row.keyword.toLowerCase());
      row.unstable = Boolean(item && item.unstable);
      row.unstableTitle = item ? item.title : '';
    });
  }

  function getTrendRuns() {
    if (!state.currentRun) return state.runs;
    var currentIndex = state.runs.findIndex(function (run) { return run.id === state.currentRun.id; });
    if (currentIndex !== -1) {
      return state.runs.slice(currentIndex);
    }
    return [state.currentRun].concat(state.runs);
  }

  function syncSortHeadersUi() {
    document.querySelectorAll('th[aria-sort]').forEach(function (th) {
      var btn = th.querySelector('[data-sort]');
      var ind = th.querySelector('.sort-ind');
      if (!btn || !ind) return;
      var col = btn.getAttribute('data-sort');
      if (state.sort.col === col && state.sort.dir !== 'none') {
        th.setAttribute('aria-sort', state.sort.dir === 'asc' ? 'ascending' : 'descending');
        ind.textContent = state.sort.dir === 'asc' ? '▲' : '▼';
      } else {
        th.setAttribute('aria-sort', 'none');
        ind.textContent = '';
      }
    });
  }

  function syncResetFilterBtn() {
    if (!dom.resetFilterBtn) return;
    var active =
      state.filters.search.trim() !== '' ||
      state.filters.rankRange !== 'all' ||
      state.filters.changeType !== 'all' ||
      (state.sort.col !== null && state.sort.dir !== 'none');
    if (active) dom.resetFilterBtn.classList.remove('hidden');
    else dom.resetFilterBtn.classList.add('hidden');
  }

  function renderTable() {
    if (!dom.resultsTableBody || !state.currentRun) return;
    var allRows = getActiveRows();
    var maps = buildActiveMaps(allRows);
    var filtered = applyFilters(allRows, state.filters, maps.changeMap);
    var sorted = applySort(filtered, state.sort, maps.changeMap, maps.trendMap);
    var paged = paginate(sorted, state.pagination.page, state.pagination.pageSize);
    state.pagination.page = paged.page;

    syncSortHeadersUi();
    syncResetFilterBtn();

    dom.tableSummaryText.textContent =
      'Menampilkan ' + formatInt(filtered.length) + ' dari ' + formatInt(allRows.length) + ' keyword';
    dom.paginationInfo.textContent = 'Halaman ' + paged.page + ' dari ' + paged.totalPages;
    dom.prevPageBtn.disabled = paged.page <= 1;
    dom.nextPageBtn.disabled = paged.page >= paged.totalPages;
    dom.exportCsvBtn.disabled = filtered.length === 0;

    if (paged.items.length === 0) {
      dom.resultsTableBody.innerHTML =
        '<tr><td colspan="8" class="px-4 py-8 text-left text-[var(--text-2)]">Tidak ada keyword yang sesuai dengan filter aktif.</td></tr>';
      return;
    }

    dom.resultsTableBody.innerHTML = paged.items
      .map(function (row) { return renderSingleRowHtml(row, maps.changeMap, maps.trendMap); })
      .join('');
  }

  function cssEscapeIdent(val) {
    if (typeof CSS !== 'undefined' && CSS.escape) return CSS.escape(val);
    return String(val).replace(/["\\]/g, '\\$&');
  }

  function updateTableRowIncremental(updatedRow) {
    if (!dom.resultsTableBody || !state.currentRun) return;
    var keyLower = updatedRow.keyword.toLowerCase();
    var existingTr = dom.resultsTableBody.querySelector('tr[data-kw="' + cssEscapeIdent(keyLower) + '"]');
    if (!existingTr) {
      if (state.filters.rankRange !== 'all' || state.filters.changeType !== 'all' || state.sort.col !== null) {
        renderTable();
      }
      return;
    }

    var baseline = getCurrentBaselineRun();
    var changeMap = compareRuns([updatedRow], baseline);
    var runsForTrend = getTrendRuns();
    var trendMap = new Map();
    trendMap.set(keyLower, buildTrend(updatedRow.keyword, runsForTrend));
    var stability = buildStabilityMap(state.currentRun, runsForTrend).get(keyLower);
    updatedRow.unstable = Boolean(stability && stability.unstable);
    updatedRow.unstableTitle = stability ? stability.title : '';

    var temp = document.createElement('tbody');
    temp.innerHTML = renderSingleRowHtml(updatedRow, changeMap, trendMap);
    if (temp.firstElementChild) existingTr.replaceWith(temp.firstElementChild);
  }

  function renderCompareSelect() {
    if (!dom.compareSelect) return;
    var currentId = state.currentRun ? state.currentRun.id : '';
    var options = ['<option value="">Tanpa pembanding</option>'];
    for (var i = 0; i < state.runs.length; i++) {
      var r = state.runs[i];
      if (r.id === currentId) continue;
      var label = formatDateShort(r.at) + ' (' + r.results.length + ' kw' + (r.status === 'sebagian' ? ', sebagian' : '') + ')';
      options.push('<option value="' + esc(r.id) + '">' + esc(label) + '</option>');
    }
    dom.compareSelect.innerHTML = options.join('');
    dom.compareSelect.value = state.compareRunId || '';
  }

  function renderHistory() {
    if (!dom.historyList || !dom.historyScopeLabel || !dom.clearHistoryBtn) return;
    var norm = normalizeDomain(state.domain);
    var reg = getRegionParts();
    dom.historyScopeLabel.textContent = norm
      ? norm + ' · ' + reg.gl.toUpperCase() + ' (maks 30 run)'
      : 'Isi domain untuk melihat riwayat';

    if (!norm || state.runs.length === 0) {
      dom.clearHistoryBtn.classList.add('hidden');
      dom.historyList.innerHTML = '<p class="text-[14px] text-[var(--text-2)]">Belum ada riwayat untuk domain dan region ini.</p>';
      return;
    }

    dom.clearHistoryBtn.classList.remove('hidden');
    var activeId = state.currentRun ? state.currentRun.id : '';

    dom.historyList.innerHTML = state.runs.map(function (r) {
      var isCurrent = r.id === activeId;
      var dotColor = r.status === 'sebagian' ? 'var(--mid)' : 'var(--top)';
      var statusLabel = r.status === 'sebagian' ? 'Sebagian' : 'Selesai';
      var provLabel = r.provider === 'demo' ? 'Demo' : PROVIDERS[r.provider] ? PROVIDERS[r.provider].label : r.provider;

      return (
        '<div class="p-2 border border-[var(--rule)] ' +
        (isCurrent ? 'border-l-2 border-l-[var(--rule-strong)] bg-[var(--bg)]' : 'bg-[var(--bg)]') +
        ' space-y-2">' +
        '<div class="flex items-center justify-between gap-2">' +
        '<span class="text-[12px] font-medium tabular-nums">' + esc(formatDateShort(r.at)) + '</span>' +
        '<span class="inline-flex items-center gap-1 text-[12px] font-medium">' +
        '<span class="inline-block w-2 h-2 shrink-0" style="background-color:' + dotColor + '" aria-hidden="true"></span>' +
        '<span>' + statusLabel + '</span>' +
        '</span>' +
        '</div>' +
        '<div class="flex items-center justify-between gap-2 text-[12px] text-[var(--text-2)] tabular-nums">' +
        '<span>' + r.results.length + ' kw · Top ' + r.depth + ' · ' + esc(provLabel) + (r.fallbackUsed ? ' · fallback' : '') + '</span>' +
        '<div class="flex items-center gap-2">' +
        '<button type="button" data-history-view="' + esc(r.id) + '" class="min-h-[40px] px-2 text-[12px] font-medium text-[var(--text)] underline">Lihat</button>' +
        '<button type="button" data-history-del="' + esc(r.id) + '" class="min-h-[40px] px-2 text-[12px] font-medium text-[var(--miss)] underline">Hapus</button>' +
        '</div>' +
        '</div>' +
        '</div>'
      );
    }).join('');

    dom.historyList.querySelectorAll('[data-history-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (state.isRunning) return;
        var found = state.runs.find(function (r) { return r.id === btn.getAttribute('data-history-view'); });
        if (found) selectRun(found);
      });
    });

    dom.historyList.querySelectorAll('[data-history-del]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        if (state.isRunning) return;
        var id = btn.getAttribute('data-history-del');
        var ok = await showConfirm({
          title: 'Hapus run ini?',
          message: 'Run terpilih akan dihapus permanen dari riwayat domain ini.',
          confirmLabel: 'Hapus',
          danger: true
        });
        if (!ok) return;
        state.runs = deleteRun(norm, reg.gl, id);
        if (state.currentRun && state.currentRun.id === id) {
          state.currentRun = state.runs[0] || null;
          state.compareRunId = pickDefaultBaselineId(state.currentRun, state.runs);
        } else if (state.compareRunId === id) {
          state.compareRunId = pickDefaultBaselineId(state.currentRun, state.runs);
        }
        showToast('Run dihapus');
        render();
      });
    });
  }

  function renderRunHeader() {
    if (!state.currentRun) return;
    var r = state.currentRun;
    dom.runDomainLabel.textContent = r.domain;
    dom.runRegionBadge.textContent = (r.gl || 'id').toUpperCase() + ' / Top ' + r.depth;
    dom.runTimestampLabel.textContent = formatDateShort(r.at);
    dom.runSourceLabel.textContent = 'Provider: ' + (r.provider === 'demo' ? 'Demo' : PROVIDERS[r.provider] ? PROVIDERS[r.provider].label : r.provider) + (r.fallbackUsed ? ' · fallback' : '');
    dom.runProviderStatusLabel.textContent = Object.keys(r.providerStatus || {}).map(function (id) {
      return (PROVIDERS[id] ? PROVIDERS[id].label : id) + ': ' + r.providerStatus[id].status;
    }).join(' · ');

    var dotColor = r.status === 'sebagian' ? 'var(--mid)' : 'var(--top)';
    var statusLabel = r.status === 'sebagian' ? 'Sebagian' : 'Selesai';
    dom.runStatusBadge.innerHTML =
      '<span class="inline-block w-2 h-2 shrink-0" style="background-color:' + dotColor + '" aria-hidden="true"></span>' +
      '<span>' + statusLabel + '</span>';

    var pendingCount = Array.isArray(r.pendingKeywords) ? r.pendingKeywords.length : 0;
    var failedCount = (r.results || []).filter(function (item) { return Boolean(item.error); }).length;

    dom.runRefreshBtn.classList.toggle('hidden', state.isRunning || !(r.results || []).length);
    dom.runRefreshBtn.disabled = state.isRunning;

    if (!state.isRunning && pendingCount > 0) {
      dom.resumeRunBtn.classList.remove('hidden');
      dom.resumeRunBtn.textContent = 'Lanjutkan keyword yang belum dicek (' + pendingCount + ')';
    } else {
      dom.resumeRunBtn.classList.add('hidden');
    }

    if (!state.isRunning && failedCount > 0) {
      dom.retryFailedBtn.classList.remove('hidden');
      dom.retryFailedBtn.textContent = 'Ulangi yang gagal (' + failedCount + ')';
    } else {
      dom.retryFailedBtn.classList.add('hidden');
    }
  }

  function selectRun(run) {
    state.currentRun = run;
    state.pendingTableRows = [];
    state.compareRunId = pickDefaultBaselineId(run, state.runs);
    state.pagination.page = 1;
    render();
  }

  function render() {
    syncSidebarUi();
    syncFormUi();
    renderGlobalAlerts();
    renderHistory();

    if (!state.currentRun) {
      dom.emptyState.classList.remove('hidden');
      dom.dashboardContent.classList.add('hidden');
      return;
    }

    dom.emptyState.classList.add('hidden');
    dom.dashboardContent.classList.remove('hidden');

    renderRunHeader();
    renderCompareSelect();
    renderStats();
    renderDistribution();
    renderTable();
  }

  // =========================================================================
  // 10. EKSEKUSI BATCH (BARU / LANJUTKAN / ULANGI YANG GAGAL)
  // =========================================================================
  async function runBatch(mode, keywordsToRun) {
    clearFieldErrors();
    if (proxyCheckPromise) {
      try { await proxyCheckPromise; } catch (e) { /* abaikan */ }
    }

    var domain = normalizeDomain(state.domain);
    var reg = getRegionParts();
    var depth = Number(state.depth) || 100;
    var provider = state.provider;
    var providerKeys = Object.assign({}, state.providerKeys);
    providerKeys[provider] = state.apiKey;
    var apiKey = (providerKeys[provider] || '').trim();
    state.providerKeys[provider] = state.apiKey;
    saveFormToStorage();
    var useProxy = provider !== 'demo' && state.proxyAvailable && (provider === 'serpapi' || state.useProxy);
    var baselineRun = state.currentRun && (mode === 'new' || mode === 'resume') ? getCurrentBaselineRun() : null;
    var priorByKeyword = Object.create(null);
    (baselineRun && baselineRun.results || []).forEach(function (row) { priorByKeyword[row.keyword.toLowerCase()] = row; });

    if (!isValidDomain(domain)) {
      dom.domainErrorMsg.classList.remove('hidden');
      dom.domainErrorMsg.textContent = 'Masukkan domain yang valid (contoh: contoh.com).';
      dom.domainInput.style.borderColor = 'var(--miss)';
      dom.domainInput.focus();
      return;
    }

    if (provider !== 'demo' && !apiKey && !(state.fallbackEnabled && PROVIDER_ORDER.some(function (id) { return typeof providerKeys[id] === 'string' && providerKeys[id].trim(); }))) {
      dom.apiKeyErrorMsg.classList.remove('hidden');
      dom.apiKeyErrorMsg.textContent = 'API key wajib diisi untuk ' + (PROVIDERS[provider] ? PROVIDERS[provider].label : provider) + '.';
      dom.apiKeyInput.style.borderColor = 'var(--miss)';
      dom.apiKeyInput.focus();
      return;
    }

    dom.formErrorMsg.classList.add('hidden');
    dom.formErrorMsg.textContent = '';

    var list = keywordsToRun ? keywordsToRun.slice() : [];
    if (list.length === 0) {
      dom.formErrorMsg.classList.remove('hidden');
      dom.formErrorMsg.textContent = 'Masukkan minimal 1 keyword untuk dicek.';
      dom.keywordsInput.focus();
      return;
    }

    if (mode === 'new' && list.length > MAX_KEYWORDS) {
      dom.formErrorMsg.classList.remove('hidden');
      dom.formErrorMsg.textContent = 'Maksimal 300 keyword per pengecekan.';
      return;
    }

    var creditEst = estimateCredits(list.length, depth);
    if (creditEst > HIGH_CREDIT_THRESHOLD) {
      var confirmed = await showConfirm({
        title: 'Estimasi kredit tinggi',
        message:
          'Pengecekan ' + formatInt(list.length) + ' keyword pada Top ' + depth +
          ' memerlukan maksimal ' + formatInt(creditEst) + ' kredit' +
          (provider === 'demo' ? ' (simulasi).' : '. Fallback dapat memakai kredit dari beberapa provider; periksa kuota tiap akun.'),
        confirmLabel: 'Mulai cek'
      });
      if (!confirmed) return;
    }

    activeFatalAlert = '';
    state.runs = loadRuns(domain, reg.gl);
    baselineRun = mode === 'new' ? (state.runs.filter(function (run) { return run.depth === depth; })[0] || null) : getCurrentBaselineRun();
    priorByKeyword = Object.create(null);
    (baselineRun && baselineRun.results || []).forEach(function (row) { priorByKeyword[row.keyword.toLowerCase()] = row; });

    var runObj;
    if (mode === 'new') {
      var latestGen = state.runs.length > 0 && typeof state.runs[0].demoGen === 'number' ? state.runs[0].demoGen + 1 : 0;
      runObj = {
        id: new Date().toISOString(),
        at: Date.now(),
        domain: domain,
        gl: reg.gl,
        hl: reg.hl,
        depth: depth,
        provider: provider,
        sources: [],
        fallbackEnabled: state.fallbackEnabled,
        confirmMissing: state.confirmMissing,
        fallbackUsed: false,
        providerStatus: {},
        status: 'sebagian',
        demoGen: latestGen,
        pendingKeywords: list.slice(),
        results: []
      };
      state.currentRun = runObj;
       state.compareRunId = baselineRun ? baselineRun.id : '';
    } else {
      runObj = state.currentRun;
      runObj.provider = provider;
      runObj.fallbackEnabled = state.fallbackEnabled;
      runObj.confirmMissing = state.confirmMissing;
      if (mode === 'resume') runObj.depth = depth;
      runObj.at = Date.now();
    }

    state.isRunning = true;
    state.abortController = new AbortController();
    state.pagination.page = 1;
    state.filters = { search: '', rankRange: 'all', changeType: 'all' };
    dom.searchInput.value = '';
    dom.rankFilterSelect.value = 'all';
    dom.changeFilterSelect.value = 'all';

    state.pendingTableRows =
      mode === 'new' || mode === 'resume'
        ? list.map(function (kw) {
            return { keyword: kw, rank: null, page: null, url: '', top1: '', depth: depth, error: null, pending: true };
          })
        : [];

    var startedAt = Date.now();
    var hasMadeRequest = false;
    runObj.totalRetries = Number(runObj.totalRetries) || 0;
    runObj.totalConfirmations = Number(runObj.totalConfirmations) || 0;
    var blockedProviders = Object.create(null);
    var fatalStopped = false;
    var aborted = false;

    render();
    setProgress({ active: true, current: 1, total: list.length, keyword: list[0], completedCount: 0, startedAt: startedAt });

    for (var i = 0; i < list.length; i++) {
      if (state.abortController.signal.aborted) {
        aborted = true;
        break;
      }

      var kw = list[i];
      setProgress({ active: true, current: i + 1, total: list.length, keyword: kw, completedCount: i, startedAt: startedAt });

      var resultRow = null;
      try {
        resultRow = await checkKeywordWithFallback({
          provider: provider,
          providerKeys: providerKeys,
          fallbackEnabled: state.fallbackEnabled,
          blockedProviders: blockedProviders,
          apiKey: apiKey,
          keyword: kw,
          domain: domain,
          gl: reg.gl,
          hl: reg.hl,
          depth: mode === 'retry' ? (runObj.depth || depth) : depth,
          demoGen: runObj.demoGen || 0,
          useProxy: useProxy,
          proxyAvailable: state.proxyAvailable,
          signal: state.abortController.signal,
          hasMadeRequest: hasMadeRequest,
          onRequestTick: function () { hasMadeRequest = true; }
        });
      } catch (err) {
        if (err && err.name === 'AbortError') {
          aborted = true;
          break;
        }
        resultRow = {
          keyword: kw,
          rank: null,
          page: null,
          url: '',
          top1: '',
          depth: depth,
          source: provider,
          sources: [provider],
          errorType: err && err.errorType || 'request',
          error: (err && err.message) || 'Terjadi kesalahan saat mengecek keyword.'
        };
        if (resultRow.errorType === 'fatal') {
          activeFatalAlert = resultRow.error || err.message;
          fatalStopped = true;
        }
      }

      var retryCountForRow = Number(resultRow.meta && resultRow.meta.retries) || 0;
      if (!resultRow.error && resultRow.rank === null && state.confirmMissing) {
        var previous = priorByKeyword[kw.toLowerCase()];
        var previousDepth = previous && (previous.depth || baselineRun && baselineRun.depth);
        if (previous && !previous.error && previous.rank !== null && Number(previousDepth) === depth) {
          runObj.totalConfirmations++;
          try {
          var confirmedRow = await checkKeywordWithFallback({
              provider: provider, providerKeys: providerKeys, fallbackEnabled: state.fallbackEnabled,
              blockedProviders: blockedProviders, apiKey: apiKey, keyword: kw, domain: domain,
              gl: reg.gl, hl: reg.hl, depth: depth, demoGen: runObj.demoGen || 0,
              useProxy: useProxy, proxyAvailable: state.proxyAvailable,
              signal: state.abortController.signal, hasMadeRequest: hasMadeRequest,
              onRequestTick: function () { hasMadeRequest = true; }
            });
            confirmedRow.meta = confirmedRow.meta || { scanned: 0, pageSizes: [], retries: 0, endedEarly: false };
            confirmedRow.meta.confirmed = true;
            retryCountForRow += Number(confirmedRow.meta.retries) || 0;
            resultRow = confirmedRow;
          } catch (confirmError) {
            if (confirmError && confirmError.name === 'AbortError') { aborted = true; break; }
          }
        }
      }
      if (resultRow.meta) resultRow.meta.retries = retryCountForRow;
      runObj.totalRetries += retryCountForRow;

      if (resultRow.errorType === 'fatal') {
        activeFatalAlert = resultRow.error;
        fatalStopped = true;
      }

      if (resultRow.sources) {
        runObj.sources = (runObj.sources || []).concat(resultRow.sources).filter(function (id, index, all) { return all.indexOf(id) === index; });
      }
      if (resultRow.usedFallback) runObj.fallbackUsed = true;
      if (!runObj.providerStatus) runObj.providerStatus = {};
      (resultRow.providerFailures || []).forEach(function (failure) {
        runObj.providerStatus[failure.provider] = { status: failure.errorType, message: failure.message };
        if (failure.errorType === 'fatal') blockedProviders[failure.provider] = true;
      });

      if (mode === 'retry') {
        var rIdx = runObj.results.findIndex(function (r) { return r.keyword.toLowerCase() === kw.toLowerCase(); });
        if (rIdx !== -1) runObj.results[rIdx] = resultRow;
      } else {
        runObj.results.push(resultRow);
        state.pendingTableRows.shift();
        runObj.pendingKeywords = list.slice(i + 1);
      }
      if ((i + 1) % 5 === 0 || i === list.length - 1) {
        renderStats();
        renderDistribution();
      }
      updateTableRowIncremental(resultRow);

      if (fatalStopped) {
        if (mode !== 'retry') runObj.pendingKeywords = list.slice(i + 1);
        break;
      }

      if ((i + 1) % 5 === 0) state.runs = saveRun(runObj);
    }

    state.isRunning = false;
    state.abortController = null;
    state.pendingTableRows = [];
    updateUnstableRows(runObj, [runObj].concat(state.runs.filter(function (run) { return run.id !== runObj.id; })));

    var hasPending = Array.isArray(runObj.pendingKeywords) && runObj.pendingKeywords.length > 0;
    runObj.status = aborted || fatalStopped || hasPending ? 'sebagian' : 'selesai';
    state.runs = saveRun(runObj);
    state.currentRun = runObj;

    setProgress({ active: false });
    render();

    if (fatalStopped) showToast('Pengecekan dihentikan karena error fatal');
    else if (aborted) showToast('Run sebagian disimpan');
    else showToast('Run disimpan · Percobaan ulang: ' + runObj.totalRetries + ', konfirmasi: ' + runObj.totalConfirmations);
  }

  // =========================================================================
  // 11. EVENT LISTENERS & INISIALISASI
  // =========================================================================
  function bindEvents() {
    dom.themeToggleBtn.addEventListener('click', function () {
      var order = ['system', 'light', 'dark'];
      setTheme(order[(order.indexOf(state.theme) + 1) % order.length]);
    });

    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) {
        mq.addEventListener('change', function () {
          if (state.theme === 'system') setTheme('system');
        });
      }
    }

    dom.openSidebarBtn.addEventListener('click', function () {
      state.sidebarOpen = true;
      syncSidebarUi();
      if (state.currentRun) renderDistribution();
      dom.formHeading.focus();
    });

    dom.collapseSidebarBtn.addEventListener('click', function () {
      state.sidebarOpen = false;
      syncSidebarUi();
      if (state.currentRun) renderDistribution();
      dom.openSidebarBtn.focus();
    });

    dom.aboutBtn.addEventListener('click', openAboutDialog);
    dom.aboutCloseBtn.addEventListener('click', closeAboutDialog);
    dom.aboutModal.addEventListener('click', function (e) {
      if (e.target === dom.aboutModal) closeAboutDialog();
    });
    dom.aboutLinks.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'copyEmailBtn') copyEmail();
    });
    document.addEventListener('keydown', function (e) {
      if (dom.aboutModal.classList.contains('hidden')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAboutDialog();
        return;
      }
      if (e.key !== 'Tab') return;
      var focusable = dom.aboutModal.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) { e.preventDefault(); return; }
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (!dom.aboutModal.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });

    dom.providerSelect.addEventListener('change', function () {
      state.providerKeys[state.provider] = state.apiKey;
      state.provider = dom.providerSelect.value;
      state.apiKey = state.providerKeys[state.provider] || '';
      clearFieldErrors();
      saveFormToStorage();
      syncFormUi();
    });
    if (dom.debugFaultSelect) dom.debugFaultSelect.addEventListener('change', function () {
      if (!DEBUG_MODE) return;
      var url = new URL(window.location.href);
      if (dom.debugFaultSelect.value) url.searchParams.set('fault', dom.debugFaultSelect.value);
      else url.searchParams.delete('fault');
      window.history.replaceState(null, '', url.toString());
    });

    dom.apiKeyInput.addEventListener('input', function () {
      state.apiKey = dom.apiKeyInput.value;
      state.providerKeys[state.provider] = state.apiKey;
      dom.apiKeyErrorMsg.classList.add('hidden');
      dom.apiKeyInput.style.borderColor = '';
      saveFormToStorage();
    });

    dom.toggleApiKeyVisBtn.addEventListener('click', function () {
      var isPass = dom.apiKeyInput.type === 'password';
      dom.apiKeyInput.type = isPass ? 'text' : 'password';
      dom.toggleApiKeyVisBtn.textContent = isPass ? 'Sembunyikan' : 'Tampilkan';
    });

    dom.useProxyToggle.addEventListener('change', function () {
      state.useProxy = dom.useProxyToggle.checked;
      saveFormToStorage();
      syncFormUi();
    });

    function onScopeChanged() {
      var norm = normalizeDomain(state.domain);
      var reg = getRegionParts();
      state.runs = norm ? loadRuns(norm, reg.gl) : [];
      var scopeChanged = !state.currentRun || state.currentRun.domain !== norm || state.currentRun.gl !== reg.gl;
      if (!state.isRunning && state.runs.length > 0 && scopeChanged) {
        state.currentRun = state.runs[0];
        state.compareRunId = pickDefaultBaselineId(state.currentRun, state.runs);
        state.pagination.page = 1;
        render();
      } else if (!state.isRunning && state.runs.length === 0 && scopeChanged) {
        state.currentRun = null;
        state.compareRunId = '';
        render();
      } else {
        syncFormUi();
        renderHistory();
      }
    }

    dom.regionSelect.addEventListener('change', function () {
      state.region = dom.regionSelect.value;
      saveFormToStorage();
      onScopeChanged();
    });

    dom.domainInput.addEventListener('input', function () {
      state.domain = dom.domainInput.value;
      dom.domainErrorMsg.classList.add('hidden');
      dom.domainInput.style.borderColor = '';
      saveFormToStorage();
      onScopeChanged();
    });

    dom.depthSelect.addEventListener('change', function () {
      state.depth = Number(dom.depthSelect.value) || 100;
      saveFormToStorage();
      syncFormUi();
    });

    dom.keywordsInput.addEventListener('input', function () {
      state.keywordsText = dom.keywordsInput.value;
      saveFormToStorage();
      syncFormUi();
    });

    dom.checkForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.isRunning) return;
      runBatch('new', parseKeywords(state.keywordsText).keywords);
    });

    dom.fallbackToggle.addEventListener('change', function () {
      state.fallbackEnabled = dom.fallbackToggle.checked;
      saveFormToStorage();
    });
    dom.confirmMissingToggle.addEventListener('change', function () {
      state.confirmMissing = dom.confirmMissingToggle.checked;
      saveFormToStorage();
    });

    dom.runRefreshBtn.addEventListener('click', function () {
      if (state.isRunning || !state.currentRun) return;
      runBatch('new', state.currentRun.results.map(function (row) { return row.keyword; }).concat(state.currentRun.pendingKeywords || []));
    });

    dom.cancelCheckBtn.addEventListener('click', function () {
      if (state.isRunning && state.abortController) state.abortController.abort();
    });

    dom.resumeRunBtn.addEventListener('click', function () {
      if (state.isRunning || !state.currentRun || !state.currentRun.pendingKeywords.length) return;
      runBatch('resume', state.currentRun.pendingKeywords);
    });

    dom.retryFailedBtn.addEventListener('click', function () {
      if (state.isRunning || !state.currentRun) return;
      var failedKws = state.currentRun.results.filter(function (r) { return Boolean(r.error); }).map(function (r) { return r.keyword; });
      if (failedKws.length > 0) runBatch('retry', failedKws);
    });

    dom.tryDemoBtn.addEventListener('click', function () {
      state.provider = 'demo';
      if (!normalizeDomain(state.domain)) {
        state.domain = 'tokosepatu.id';
        dom.domainInput.value = state.domain;
      }
      if (!parseKeywords(state.keywordsText).keywords.length) {
        state.keywordsText = [
          'sepatu lari pria', 'toko sepatu jakarta', 'sepatu olahraga murah',
          'sepatu futsal original', 'rekomendasi sepatu marathon', 'jual sepatu basket',
          'sepatu sekolah hitam', 'sepatu casual kulit', 'harga sepatu sneakers lokal',
          'sepatu gunung anti air', 'sandal gunung pria', 'kaos kaki olahraga'
        ].join('\n');
        dom.keywordsInput.value = state.keywordsText;
      }
      saveFormToStorage();
      syncFormUi();
      runBatch('new', parseKeywords(state.keywordsText).keywords);
    });

    dom.clearHistoryBtn.addEventListener('click', async function () {
      if (state.isRunning) return;
      var norm = normalizeDomain(state.domain);
      var reg = getRegionParts();
      if (!norm) return;
      var ok = await showConfirm({
        title: 'Hapus semua riwayat?',
        message: 'Semua riwayat run untuk ' + norm + ' (' + reg.gl.toUpperCase() + ') akan dihapus permanen.',
        confirmLabel: 'Hapus semua',
        danger: true
      });
      if (!ok) return;
      state.runs = clearAllRuns(norm, reg.gl);
      state.currentRun = null;
      state.compareRunId = '';
      showToast('Semua riwayat dihapus');
      render();
    });

    dom.searchInput.addEventListener('input', function () {
      state.filters.search = dom.searchInput.value;
      state.pagination.page = 1;
      renderTable();
    });

    dom.rankFilterSelect.addEventListener('change', function () {
      state.filters.rankRange = dom.rankFilterSelect.value;
      state.pagination.page = 1;
      renderDistribution();
      renderTable();
    });

    dom.changeFilterSelect.addEventListener('change', function () {
      state.filters.changeType = dom.changeFilterSelect.value;
      state.pagination.page = 1;
      renderTable();
    });

    dom.compareSelect.addEventListener('change', function () {
      state.compareRunId = dom.compareSelect.value;
      renderStats();
      renderTable();
    });

    dom.resetFilterBtn.addEventListener('click', function () {
      state.filters = { search: '', rankRange: 'all', changeType: 'all' };
      state.sort = { col: null, dir: 'none' };
      state.pagination.page = 1;
      dom.searchInput.value = '';
      dom.rankFilterSelect.value = 'all';
      dom.changeFilterSelect.value = 'all';
      renderDistribution();
      renderTable();
    });

    dom.exportCsvBtn.addEventListener('click', function () {
      if (!state.currentRun) return;
      var allRows = getActiveRows();
      var maps = buildActiveMaps(allRows);
      var filtered = applyFilters(allRows, state.filters, maps.changeMap);
      var sorted = applySort(filtered, state.sort, maps.changeMap, maps.trendMap);
      exportCsv(sorted, state.currentRun, maps.changeMap);
    });

    document.querySelectorAll('.sort-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var col = btn.getAttribute('data-sort');
        if (state.sort.col !== col) state.sort = { col: col, dir: 'asc' };
        else if (state.sort.dir === 'asc') state.sort.dir = 'desc';
        else if (state.sort.dir === 'desc') state.sort = { col: null, dir: 'none' };
        else state.sort.dir = 'asc';
        state.pagination.page = 1;
        renderTable();
      });
    });

    dom.pageSizeSelect.addEventListener('change', function () {
      state.pagination.pageSize = Number(dom.pageSizeSelect.value) || 50;
      state.pagination.page = 1;
      renderTable();
    });

    dom.prevPageBtn.addEventListener('click', function () {
      if (state.pagination.page > 1) {
        state.pagination.page--;
        renderTable();
      }
    });

    dom.nextPageBtn.addEventListener('click', function () {
      state.pagination.page++;
      renderTable();
    });

    dom.confirmCancelBtn.addEventListener('click', function () { if (confirmCallback) confirmCallback(false); });
    dom.confirmAcceptBtn.addEventListener('click', function () { if (confirmCallback) confirmCallback(true); });
    dom.confirmModal.addEventListener('click', function (e) { if (e.target === dom.confirmModal && confirmCallback) confirmCallback(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && confirmCallback) confirmCallback(false); });

    if (typeof ResizeObserver !== 'undefined' && dom.distributionSvgWrap) {
      var ro = new ResizeObserver(function () {
        if (state.currentRun) renderDistribution();
      });
      ro.observe(dom.distributionSvgWrap);
    }
  }

  function init() {
    if (typeof document === 'undefined') return;
    probeStorage();
    cacheDom();
    loadFormFromStorage();

    // Tablet & mobile: panel kontrol dilipat secara default (DESIGN.md)
    state.sidebarOpen = typeof window === 'undefined' ? true : window.innerWidth > 1024;
    dom.domainInput.value = state.domain;
    dom.keywordsInput.value = state.keywordsText;
    setTheme(state.theme);

    var norm = normalizeDomain(state.domain);
    var reg = getRegionParts();
    if (norm) {
      state.runs = loadRuns(norm, reg.gl);
      if (state.runs.length > 0) {
        state.currentRun = state.runs[0];
        state.compareRunId = pickDefaultBaselineId(state.currentRun, state.runs);
      }
    }

    bindEvents();
    render();

    proxyCheckPromise = detectProxy().then(function (ok) {
      state.proxyAvailable = Boolean(ok);
      state.proxyChecked = true;
      syncFormUi();
      return state.proxyAvailable;
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      normalizeDomain: normalizeDomain,
      canonicalUrl: canonicalUrl,
      isValidDomain: isValidDomain,
      hostOf: hostOf,
      displayHostOf: displayHostOf,
      matchesDomain: matchesDomain,
      parseKeywords: parseKeywords,
      esc: esc,
      sleep: sleep,
      estimateCredits: estimateCredits,
      fetchPage: fetchPage,
      serperPage: serperPage,
      serpapiPage: serpapiPage,
      searchapiPage: searchapiPage,
      scrapingdogPage: scrapingdogPage,
      demoPage: demoPage,
      viaProxy: viaProxy,
      detectProxy: detectProxy,
      checkKeyword: checkKeyword,
      checkKeywordWithFallback: checkKeywordWithFallback,
      computeStats: computeStats,
      computeDistribution: computeDistribution,
      saveRun: saveRun,
      loadRuns: loadRuns,
      applyRankStability: applyRankStability,
      storageSet: storageSet,
      deleteRun: deleteRun,
      clearAllRuns: clearAllRuns,
      compareRuns: compareRuns,
      buildTrend: buildTrend,
      applyFilters: applyFilters,
      applySort: applySort,
      paginate: paginate,
      buildCsvString: buildCsvString,
      renderSparkline: renderSparkline,
      storageGet: storageGet,
      storageSet: storageSet
    };
  }
  if (typeof globalScope !== 'undefined' && globalScope) {
    globalScope.serPALL = {
      checkKeywordWithFallback: checkKeywordWithFallback,
      estimateCredits: estimateCredits,
      canonicalUrl: canonicalUrl
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
