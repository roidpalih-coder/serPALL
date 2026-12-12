(function () {
  'use strict';
  if (!window.ArticleCore || !document.getElementById('articleWorkspace')) return;
  var core = window.ArticleCore, articles = [], publications = [], editingPublicationId = '', db = null, running = false, queueRunning = false, queueCancel = false, cancelWebp = false, publishHistory = [], webpFiles = [];
  var $ = function (id) { return document.getElementById(id); };
  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('IndexedDB tidak tersedia.'));
      var req = indexedDB.open('serpall-articles', 2);
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('projects')) req.result.createObjectStore('projects', { keyPath: 'id' }); if (!req.result.objectStoreNames.contains('images')) req.result.createObjectStore('images', { keyPath: 'id' }); };
      req.onsuccess = function () { db = req.result; db.onversionchange = function () { db.close(); }; resolve(db); };
      req.onerror = function () { reject(req.error || new Error('Penyimpanan ditolak browser.')); };
    });
  }
  function persist() {
    try {
      if (!db) return;
      var tx = db.transaction('projects', 'readwrite');
       tx.objectStore('projects').put({ id: 'default', articles: articles.map(function (a) { var copy = Object.assign({}, a); delete copy.error; delete copy.generationController; return copy; }), publications: publications, publishHistory: publishHistory });
      tx.onerror = function () { $('articleStorageNotice').textContent = 'Penyimpanan gagal. Ekspor data sebelum menutup halaman.'; };
    } catch (_) { $('articleStorageNotice').textContent = 'Penyimpanan gagal. Ekspor data sebelum menutup halaman.'; }
  }
  function render() {
    $('articleList').replaceChildren();
    articles.forEach(function (a, i) {
      var card = document.createElement('article'); card.className = 'p-3 border border-[var(--rule)] space-y-2';
      var title = document.createElement('h3'); title.className = 'font-semibold'; title.textContent = (a.headline || a.keyword || 'Artikel tanpa judul') + ' · ' + a.mode;
      var meta = document.createElement('p'); meta.className = 'text-sm text-[var(--text-2)]'; meta.textContent = (a.permalink || 'Permalink belum ada') + (a.permalinkAuto ? ' · permalink otomatis' : '') + (a.model ? ' · model ' + a.model : '') + (a.needsHeadlineReview ? ' · headline perlu dicek' : '');
      var actions = document.createElement('div'); actions.className = 'flex flex-wrap gap-2';
      [['generate','Buat artikel'],['validate','Cek kode'],['remove','Hapus']].forEach(function (pair) { var b = document.createElement('button'); b.type = 'button'; b.className = 'min-h-[40px] px-3 btn-secondary'; b.textContent = pair[1]; b.addEventListener('click', function () { if (pair[0] === 'generate') generate(i); else if (pair[0] === 'validate') validate(i); else { articles.splice(i, 1); persist(); render(); } }); actions.appendChild(b); });
      if (a.result) { var copy = document.createElement('button'); copy.type = 'button'; copy.className = 'min-h-[40px] px-3 btn-secondary'; copy.textContent = 'Salin'; copy.addEventListener('click', function () { navigator.clipboard.writeText(a.result).then(function () { $('aiProfileMessage').textContent = 'HTML artikel disalin.'; }, function () { $('aiProfileMessage').textContent = 'Clipboard tidak tersedia. Salin hasil dari kolom HTML.'; }); }); actions.appendChild(copy); }
      var pubLabel = document.createElement('label'); pubLabel.className = 'block text-sm'; pubLabel.textContent = 'URL terbit'; var pubInput = document.createElement('input'); pubInput.className = 'ctrl block w-full min-h-[40px] px-2'; pubInput.type = 'url'; pubInput.value = a.publishedUrl || ''; pubInput.placeholder = 'https://contoh.id/artikel/'; pubInput.addEventListener('change', function () { try { var u = new URL(pubInput.value); if (!/^https?:$/.test(u.protocol)) throw Error(); a.publishedUrl = u.href; a.publishStatus = 'Terbit'; persist(); render(); } catch (_) { $('publishMessage').textContent = 'URL terbit tidak valid. Masukkan URL http/https lengkap.'; } }); pubLabel.appendChild(pubInput); actions.appendChild(pubLabel);
      var status = document.createElement('p'); status.className = 'text-sm'; status.textContent = a.publishStatus || (a.result ? (a.validation && a.validation.pass ? 'Lolos' : 'Perlu perbaikan') + ' · ' + (a.validation ? a.validation.wordCount : 0) + ' kata' : 'Draft');
      var result = document.createElement('textarea'); result.className = 'ctrl w-full min-h-[180px] p-2'; result.setAttribute('aria-label', 'Hasil HTML artikel'); result.value = a.result || ''; result.addEventListener('change', function () { a.result = result.value; persist(); });
      var error = document.createElement('p'); error.className = 'text-sm text-[var(--miss)]'; error.textContent = a.error || (a.validation && a.validation.errors.length ? a.validation.errors.join(' ') : '');
      var fields = [['headline','Headline',a.headline],['audience','Target pembaca',a.audience],['category','Kategori',a.category],['seoTitle','SEO title',a.seoTitle],['metaDescription','Meta description',a.metaDescription],['tags','Tags',Array.isArray(a.tags) ? a.tags.join(', ') : a.tags]];
      fields.forEach(function (field) { var label = document.createElement('label'); label.className = 'block text-sm'; label.textContent = field[1]; var input = document.createElement(field[0] === 'metaDescription' ? 'textarea' : 'input'); input.className = 'ctrl block w-full min-h-[40px] p-2'; input.value = field[2] || ''; input.addEventListener('change', function () { a[field[0]] = field[0] === 'tags' ? input.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : input.value; persist(); }); label.appendChild(input); card.appendChild(label); });
      var prev = document.createElement('p'); prev.className = 'text-sm text-[var(--text-2)]'; prev.textContent = a.referenceTexts && a.referenceTexts.some(Boolean) ? 'Referensi manual tersedia; kesetiaan konten perlu ditinjau.' : 'Teks referensi belum tersedia. Tempel referensi sebelum membuat artikel.';
      var referenceInput = document.createElement('label'); referenceInput.className = 'block text-sm'; referenceInput.textContent = 'Teks referensi manual'; var referenceArea = document.createElement('textarea'); referenceArea.className = 'ctrl block w-full min-h-[80px] p-2'; referenceArea.value = (a.referenceTexts || []).join('\n\n'); referenceArea.addEventListener('change', function () { a.referenceTexts = [referenceArea.value].filter(Boolean); persist(); }); referenceInput.appendChild(referenceArea);
      var focusLabel = document.createElement('label'); focusLabel.className = 'block text-sm'; focusLabel.textContent = 'Fokus pembahasan'; var focusInput = document.createElement('input'); focusInput.className = 'ctrl block w-full min-h-[40px] px-2'; focusInput.value = a.focus || ''; focusInput.addEventListener('change', function () { a.focus = focusInput.value; persist(); }); focusLabel.appendChild(focusInput);
      card.append(title, meta, actions, status, focusLabel, prev, referenceInput, result, error); $('articleList').appendChild(card);
    });
    if (!articles.length) $('articleList').textContent = 'Belum ada artikel.';
    if ($('webpArticleSelect')) refreshImageArticles();
    renderPublications();
  }
  function refreshPublishedKeywordOptions() {
    var select = $('publishedKeywordSelect'), previous = select.value; select.replaceChildren();
    publications.forEach(function (record) { var option = document.createElement('option'); option.value = record.id; option.textContent = record.title + ' · ' + record.keyword; select.appendChild(option); });
    if (!publications.length) { var empty = document.createElement('option'); empty.value = ''; empty.textContent = 'Belum ada artikel terbit tersimpan'; select.appendChild(empty); }
    else if (publications.some(function (record) { return record.id === previous; })) select.value = previous;
  }
  function renderPublications() {
    var list = $('publishedRecords'); if (!list) return; list.replaceChildren(); refreshPublishedKeywordOptions();
    if (!publications.length) { var empty = document.createElement('p'); empty.className = 'p-3 border border-dashed border-[var(--rule-strong)] text-sm text-[var(--text-2)]'; empty.textContent = 'Belum ada data publikasi. Isi Judul, URL artikel, Keyword, lalu tekan “Simpan data publikasi”. Pratinjau opsional dan hanya dimuat saat diminta. Data tidak diimpor otomatis dari situs web.'; list.appendChild(empty); return; }
    publications.forEach(function (record) {
      var card = document.createElement('article'); card.className = 'p-3 border border-[var(--rule)] space-y-2';
      var heading = document.createElement('h4'); heading.className = 'font-semibold'; heading.textContent = record.title;
      var details = document.createElement('p'); details.className = 'text-sm'; details.textContent = record.keyword + ' · ' + (record.wordCount || 0) + ' kata · ' + record.url;
      var serp = document.createElement('p'); serp.className = 'text-sm'; serp.textContent = record.serp ? (record.serp.indexed ? 'Ditemukan posisi ' + record.serp.rank : 'Belum ditemukan') + ' · dicek ' + new Date(record.serp.checkedAt).toLocaleString() : 'Data SERP belum diperiksa.';
      var preview = document.createElement('details'), previewSummary = document.createElement('summary'), previewText = document.createElement('div'); preview.className = 'text-sm'; previewSummary.className = 'min-h-[40px] cursor-pointer py-2'; previewSummary.textContent = 'Pratinjau isi artikel'; previewText.className = 'max-h-96 overflow-auto whitespace-pre-wrap border border-[var(--rule)] p-3'; previewText.textContent = record.content || 'Isi artikel belum disimpan.'; preview.append(previewSummary, previewText);
      var actions = document.createElement('div'); actions.className = 'flex flex-wrap gap-2';
      [['Pilih keyword', function () { $('publishedKeywordSelect').value = record.id; }], ['Edit', function () { editingPublicationId = record.id; $('publishedTitle').value = record.title; $('publishedUrl').value = record.url; $('publishedKeyword').value = record.keyword; $('publishedWordCount').value = record.wordCount || ''; $('publishedContent').value = record.content || ''; $('publishMessage').textContent = 'Mengedit data publikasi.'; $('publishedTitle').focus(); }], ['Hapus', function () { publications = publications.filter(function (item) { return item.id !== record.id; }); persist(); renderPublications(); }]].forEach(function (action) { var button = document.createElement('button'); button.type = 'button'; button.className = 'min-h-[40px] px-3 btn-secondary'; button.textContent = action[0]; button.addEventListener('click', action[1]); actions.appendChild(button); });
      card.append(heading, details, serp, preview, actions); list.appendChild(card);
    });
  }
  function profile() {
    return { name: $('aiProfileName').value.trim(), baseUrl: $('aiBaseUrl').value.trim().replace(/\/$/, ''), key: $('aiApiKey').value, model: $('aiModel').value.trim(), mode: 'direct' };
  }
  function loadProfile() {
    try { var p = JSON.parse(localStorage.getItem('article_ai_profile') || '{}'); if (p.name) $('aiProfileName').value = p.name; if (p.baseUrl) $('aiBaseUrl').value = p.baseUrl; $('aiApiKey').value = p.key || ''; $('aiModel').value = p.model || ''; } catch (_) {}
  }
  function saveProfile() {
    var p = profile();
    try { new URL(p.baseUrl); } catch (_) { $('aiProfileMessage').textContent = 'Base URL tidak valid. Masukkan URL lengkap dengan http:// atau https://.'; return; }
    try { localStorage.setItem('article_ai_profile', JSON.stringify(p)); $('aiProfileMessage').textContent = !p.key ? 'Profil tersimpan. Key kosong; provider mungkin memerlukannya.' : 'Profil tersimpan di browser ini.'; }
    catch (_) { $('aiProfileMessage').textContent = 'Profil gagal disimpan. Browser menolak localStorage; salin pengaturan dan coba browser lain.'; }
  }
  async function api(path, payload, method, signal) {
    var p = profile(), controller = new AbortController(), abort = function () { controller.abort(); }, timer = setTimeout(abort, 30000), headers = { 'Content-Type': 'application/json' };
    if (!p.baseUrl || (path !== '/models' && !p.model)) throw new Error('Isi Base URL dan model terlebih dahulu.');
    try { var base = new URL(p.baseUrl); if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) throw new Error(); }
    catch (_) { throw new Error('Base URL harus berupa http/https yang valid, tanpa kredensial di URL.'); }
    if (p.key) headers.Authorization = 'Bearer ' + p.key;
    try {
      if (signal) { if (signal.aborted) controller.abort(); else signal.addEventListener('abort', abort, { once: true }); }
      var response = await fetch(p.baseUrl + path, { method: method || 'POST', headers: headers, body: payload ? JSON.stringify(payload) : undefined, signal: controller.signal });
      if (!response.ok) throw new Error(response.status === 401 ? '401: API key salah atau wajib diisi.' : response.status === 404 ? '404: Base URL atau model salah.' : 'HTTP ' + response.status + ': ' + (await response.text()).slice(0, 240));
      return response.json();
    } catch (e) {
      if (e.name === 'AbortError') throw new Error(signal && signal.aborted ? 'Generasi dibatalkan pengguna.' : 'Permintaan timeout setelah 30 detik.');
      if (e instanceof TypeError) throw new Error('Endpoint tidak terjangkau atau CORS memblokir browser. Aktifkan CORS di 9router, gunakan alamat publik, atau provider lain.');
      throw e;
    } finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', abort); }
  }
  function validationOptions(a) { return { headline: a.headline, seoTitle: a.seoTitle, metaDescription: a.metaDescription, tags: a.tags, imageCount: a.images ? Object.keys(a.images).length : undefined, hasFeaturedImage: Boolean(a.images && a.images.featured), keyImageCount: a.images ? Object.keys(a.images).filter(function (key) { return (a.images[key].alt || '').toLowerCase().includes((a.keyword || '').toLowerCase()); }).length : undefined, outboundLinks: a.outboundLinks || [] }; }
  async function generateOne(index) {
    var a = articles[index], p = profile(), template = (a.mode === 'backlink' ? $('backlinkTemplate').value : $('onPageTemplate').value).trim();
    delete a.error;
    try {
      if (a.mode === 'backlink' && a.siblingKeywords && a.siblingKeywords.length) a.forbiddenSiblingTopics = a.siblingKeywords.slice();
      if ((!a.referenceTexts || !a.referenceTexts.some(Boolean)) && a.referenceUrls && a.referenceUrls.length) {
        try {
          var fetchedTexts = [];
          for (var refIndex = 0; refIndex < Math.min(a.referenceUrls.length, 3); refIndex++) {
            var fetched = await fetch('/api/fetch-page', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: a.referenceUrls[refIndex] }) });
            var page = await fetched.json(); if (!fetched.ok) throw new Error(page.error || 'Referensi gagal diambil.');
            fetchedTexts.push(page.text); a.referenceFetchedUrls = (a.referenceFetchedUrls || []).concat(page.url);
          }
          a.referenceTexts = fetchedTexts;
        } catch (fetchError) { throw new Error('Referensi gagal diambil: ' + fetchError.message + ' Tempel Teks Referensi manual sebelum mencoba lagi.'); }
      }
      if (!a.referenceTexts || !a.referenceTexts.some(Boolean)) throw new Error('Teks referensi belum tersedia. Tempel Teks Referensi manual; sistem tidak menebak isi URL.');
        var prompt = core.buildPrompt(a, template);
        if (a.mode === 'on-page' && (!a.internalLinks || a.internalLinks.length < 2)) throw new Error('Template On-Page mewajibkan minimal dua internal link. Lengkapi sebelum membuat artikel.');
      var controller = new AbortController(); a.generationController = controller;
      for (var attempt = 0; attempt < 3; attempt++) {
        var repairNote = attempt ? '\n\nPerbaiki pelanggaran berikut saja: ' + a.validation.errors.join('; ') : '';
        var data = await api('/chat/completions', { model: p.model, messages: [{ role: 'user', content: prompt + repairNote }] }, 'POST', controller.signal);
        var rawOutput = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '', extracted = core.extractGeneratedOutput(rawOutput);
        if (!extracted.valid) throw new Error('Jawaban AI tidak memuat blok HTML. Hasil mentah tidak disimpan; periksa format output prompt/provider.');
        a.result = extracted.html;
        var meta = extracted.metadata;
        a.headline = meta['Judul artikel'] || meta.Headline || a.headline;
        a.focusKeyphrase = meta['Focus keyphrase'] || a.keyword;
        a.permalink = meta['Slug/permalink'] || a.permalink;
        a.category = meta.Kategori || a.category;
        a.seoTitle = meta['SEO title'] || a.seoTitle;
        a.metaDescription = meta['Meta description'] || a.metaDescription;
        a.tags = meta.Tags ? meta.Tags.split(/[,;\n]/).map(function (x) { return x.trim(); }).filter(Boolean) : a.tags;
        a.model = p.model; a.validation = core.validateArticle(a.result, a, validationOptions(a));
        if (a.validation.pass || attempt === 2) break;
      }
    } catch (e) { a.error = e.message; $('aiProfileMessage').textContent = e.message; }
    finally { delete a.generationController; }
    persist(); render();
  }
  function generate(index) { if (running || queueRunning) return; running = true; generateOne(index).finally(function () { running = false; }); }
  function validate(index) { var a = articles[index]; a.validation = core.validateArticle(a.result || '', a, validationOptions(a)); persist(); render(); }
  async function runQueue(retryOnly) {
    if (queueRunning || running) return; queueRunning = true; queueCancel = false;
    var pending = articles.map(function (a, i) { return { a: a, i: i }; }).filter(function (x) { return retryOnly ? x.a.error || x.a.validation && !x.a.validation.pass : !x.a.result; });
    var cursor = 0, concurrency = Math.max(1, Math.min(4, Number($('articleConcurrency').value) || 2));
    async function worker() { while (!queueCancel) { var item = pending[cursor++]; if (!item) break; await generateOne(item.i); } }
    await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, worker));
    queueRunning = false; $('articleImportMessage').textContent = queueCancel ? 'Antrean dibatalkan; hasil tersimpan.' : 'Antrean selesai.';
  }
  $('generateQueue').addEventListener('click', function () { runQueue(false); });
  $('retryFailed').addEventListener('click', function () { runQueue(true); });
  $('cancelQueue').addEventListener('click', function () { queueCancel = true; articles.forEach(function (a) { if (a.generationController) a.generationController.abort(); }); });
  function refreshPlagiarismOptions() { var select = $('plagiarismArticle'), prior = select.value; select.replaceChildren(); articles.forEach(function (a, i) { var o = document.createElement('option'); o.value = String(i); o.textContent = (a.headline || a.keyword || 'Artikel') + ' · ' + a.mode; select.appendChild(o); }); if (!articles.length) { var empty = document.createElement('option'); empty.textContent = 'Impor artikel terlebih dahulu'; empty.value = ''; select.appendChild(empty); } else if (articles[Number(prior)]) select.value = prior; }
  function refreshImageArticles() { var select = $('webpArticleSelect'), prior = select.value; select.replaceChildren(); var standalone = document.createElement('option'); standalone.value = ''; standalone.textContent = 'Mandiri'; select.appendChild(standalone); articles.forEach(function (a, i) { var o = document.createElement('option'); o.value = String(i); o.textContent = a.keyword || a.headline || 'Artikel ' + (i + 1); select.appendChild(o); }); select.value = prior; }
  document.querySelectorAll('.workspace-tab').forEach(function (tab) { tab.addEventListener('click', function () { var chosen = tab.dataset.workspace; $('serpWorkspace').classList.toggle('hidden', chosen !== 'serp'); $('articleWorkspace').classList.toggle('hidden', chosen !== 'articles'); $('nextWorkspace').classList.toggle('hidden', chosen === 'serp' || chosen === 'articles'); $('plagiarismPanel').classList.toggle('hidden', chosen !== 'plagiarism'); $('publishPanel').classList.toggle('hidden', chosen !== 'publish'); $('nextWorkspaceHeading').textContent = chosen === 'plagiarism' ? 'UnikPALL' : 'Terbit & SERP'; document.querySelectorAll('.workspace-tab').forEach(function (t) { t.setAttribute('aria-pressed', String(t === tab)); }); if (chosen === 'plagiarism') refreshPlagiarismOptions(); }); });
  $('runLocalPlagiarism').addEventListener('click', function () {
    var i = Number($('plagiarismArticle').value), article = articles[i];
    if (!article || !article.result) { $('plagiarismResult').textContent = 'Pilih artikel dengan hasil HTML terlebih dahulu.'; return; }
    var text = core.countParagraphWords(article.result).paragraphs.join(' '), refs = (article.referenceTexts || []).join(' '), comparisons = [], exact = [];
    if (refs) comparisons.push({ label: 'Referensi', result: core.ngramSimilarity(text, refs, 5) });
    articles.forEach(function (other, j) { if (i !== j && other.result) comparisons.push({ label: other.keyword || 'Artikel ' + (j + 1), result: core.ngramSimilarity(text, core.countParagraphWords(other.result).paragraphs.join(' '), 5) }); });
    var max = comparisons.reduce(function (best, item) { if (item.result.percent > best.percent) { exact = item.result.matches; return { percent: item.result.percent, label: item.label, matches: item.result.matches }; } return best; }, { percent: 0, label: '', matches: [] });
    var sentences = core.extractSerpPhrases(text, 8);
    var serp = window.serPALL, sources = Array.from(new Set([].concat(article.referenceUrls || []).map(function (u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } }).filter(Boolean)));
    var profile = {}; try { var form = JSON.parse(localStorage.getItem('serp_form') || '{}'); profile = { provider: localStorage.getItem('serp_provider') || 'serper', providerKeys: JSON.parse(localStorage.getItem('serp_api_keys') || '{}'), fallbackEnabled: localStorage.getItem('serp_fallback') !== 'false', domain: article.web || form.domain, gl: (form.region || 'id|id').split('|')[0], hl: (form.region || 'id|id').split('|')[1] || 'id', depth: 10, delayMs: 0 }; } catch (_) {}
    var threshold = Math.max(0, Math.min(100, Number($('plagiarismThreshold').value) || 0));
    $('plagiarismResult').textContent = (max.percent < threshold ? 'Aman menurut ambang lokal' : 'Perlu ditinjau') + ' · kemiripan n-gram maksimum ' + max.percent.toFixed(1) + '% · ' + (max.label || 'tidak ada pembanding') + (max.matches.length ? ' · irisan: ' + max.matches.slice(0, 5).join(' | ') : '') + (sentences.length ? ' · frasa SERP: ' + sentences.length + ' kueri, estimasi maksimal ' + (serp ? serp.estimateCredits(sentences.length, 10) : '?') + ' kredit; jalankan manual setelah konfirmasi.' : '');
    if (exact.length) article.localPlagiarismMatches = exact;
    var runPhrases = document.createElement('button'); runPhrases.type = 'button'; runPhrases.className = 'min-h-[40px] px-4 btn-secondary'; runPhrases.textContent = 'Cari frasa lewat SERP'; runPhrases.disabled = !sentences.length || !serp; runPhrases.addEventListener('click', async function () {
      var estimate = serp.estimateCredits(sentences.length, 10);
      $('plagiarismResult').textContent = 'Pencarian dimulai. Estimasi maksimal ' + estimate + ' kredit.';
      runPhrases.disabled = true; var reports = [];
      try {
        for (var s = 0; s < sentences.length; s++) {
          var cfg = Object.assign({}, profile, { keyword: '"' + sentences[s] + '"', depth: 10, delayMs: 500 });
          var result = await serp.checkKeywordWithFallback(cfg);
          var own = article.publishedUrl ? new URL(article.publishedUrl).hostname.replace(/^www\./, '') : (article.web || '').replace(/^www\./, ''), host = result.url ? new URL(result.url).hostname.replace(/^www\./, '') : '';
          if (host && host !== own && sources.indexOf(host) < 0) reports.push(host + ': ' + sentences[s]);
        }
        $('plagiarismResult').textContent += reports.length ? ' · SERP menemukan domain lain: ' + reports.join(' / ') : ' · SERP tidak menemukan domain lain yang cocok pada Top 10.';
      } catch (e) { $('plagiarismResult').textContent += ' · SERP gagal: ' + e.message; }
      finally { runPhrases.disabled = false; }
    }); $('plagiarismResult').after(runPhrases);
  });
  $('aiRewriteSelected').addEventListener('click', async function () {
    var article = articles[Number($('plagiarismArticle').value)];
    if (!article || !article.result) { $('aiRewriteNotice').textContent = 'Pilih artikel yang memiliki hasil.'; return; }
    var high = article.localPlagiarismMatches || [];
    if (!high.length) { $('aiRewriteNotice').textContent = 'Jalankan pemeriksaan lokal terlebih dahulu; hasil lokal bukan bukti plagiarisme internet.'; return; }
    if (!article.referenceTexts || !article.referenceTexts.some(Boolean)) { $('aiRewriteNotice').textContent = 'Teks referensi wajib tersedia agar rewrite tetap bersumber.'; return; }
    if (!article.rewriteArmed) { article.rewriteArmed = true; $('aiRewriteSelected').textContent = 'Konfirmasi rewrite artikel'; $('aiRewriteNotice').textContent = 'Klik tombol sekali lagi untuk lanjut. AI merevisi; hasil wajib diverifikasi faktanya sebelum publikasi.'; return; }
    delete article.rewriteArmed; $('aiRewriteSelected').textContent = 'Tinjau & tulis ulang dengan AI';
    try {
      var p = profile(), prior = article.result, signal = new AbortController().signal;
      var prompt = 'Tulis ulang bagian artikel berikut dengan susunan dan kalimat berbeda, hanya memakai fakta dari teks referensi terlampir. Jangan mengubah fakta, angka, tautan, heading, atau format HTML. Kembalikan HTML saja di satu blok ```html. Jika referensi tidak mendukung informasi, jangan menambahkannya.\n\nBagian yang memiliki frasa serupa pada pemeriksaan lokal (indikasi, bukan bukti):\n' + high.slice(0, 20).join('\n') + '\n\nREFERENSI:\n' + article.referenceTexts.join('\n\n') + '\n\nARTIKEL SAAT INI:\n' + prior;
      $('aiRewriteNotice').textContent = 'Permintaan rewrite berjalan; artikel asli disimpan sampai hasil lolos pemeriksaan struktur.';
      var data = await api('/chat/completions', { model: p.model, messages: [{ role: 'user', content: prompt }] }, 'POST', signal);
      var output = core.extractGeneratedOutput(data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '');
      if (!output.valid) throw new Error('Jawaban AI tidak memuat blok HTML. Artikel asli tetap utuh.');
      var candidate = core.validateArticle(output.html, article, validationOptions(article));
      if (!candidate.pass) throw new Error('Hasil rewrite gagal validasi: ' + candidate.errors.join(' '));
      article.result = output.html; article.validation = candidate; article.model = p.model; persist(); render(); $('aiRewriteNotice').textContent = 'Rewrite lolos validator deterministik. Cocokkan fakta dan lakukan cek kemiripan ulang sebelum publikasi.';
    } catch (error) { $('aiRewriteNotice').textContent = 'Rewrite dibatalkan: ' + error.message + ' Artikel asli tidak berubah.'; }
  });
  function plagiarismProfile() { var mapping = {}; try { mapping = JSON.parse($('plagiarismResponseMap').value || '{}'); } catch (_) { throw new Error('Pemetaan hasil harus berupa JSON valid.'); } return { name: $('plagiarismProfileName').value.trim(), baseUrl: $('plagiarismBaseUrl').value.trim(), token: $('plagiarismToken').value, tokenField: $('plagiarismTokenField').value.trim(), excludeField: $('plagiarismExcludeField').value.trim(), textField: $('plagiarismTextField').value.trim(), fields: mapping }; }
  $('savePlagiarismProfile').addEventListener('click', function () { try { var p = plagiarismProfile(); if (p.baseUrl) new URL(p.baseUrl); localStorage.setItem('article_plagiarism_profile', JSON.stringify(p)); $('plagiarismProfileMessage').textContent = 'Konfigurasi tersimpan lokal. Key tidak masuk backup; host server harus di-allowlist.'; } catch (e) { $('plagiarismProfileMessage').textContent = e.message || 'Base URL tidak valid.'; } });
  try { var savedPlagiarism = JSON.parse(localStorage.getItem('article_plagiarism_profile') || '{}'); $('plagiarismProfileName').value = savedPlagiarism.name || ''; $('plagiarismBaseUrl').value = savedPlagiarism.baseUrl || ''; $('plagiarismToken').value = savedPlagiarism.token || ''; $('plagiarismTextField').value = savedPlagiarism.textField || ''; $('plagiarismTokenField').value = savedPlagiarism.tokenField || ''; $('plagiarismExcludeField').value = savedPlagiarism.excludeField || ''; $('plagiarismResponseMap').value = JSON.stringify(savedPlagiarism.fields || {}); } catch (_) {}
  $('runExternalPlagiarism').addEventListener('click', async function () { var article = articles[Number($('plagiarismArticle').value)]; if (!article || !article.result) { $('externalPlagiarismResult').textContent = 'Pilih artikel yang memiliki hasil.'; return; } try { var p = plagiarismProfile(), text = core.countParagraphWords(article.result).paragraphs.join('\n'); if (!p.baseUrl || !p.textField) throw new Error('Isi Base URL dan nama field teks sesuai dokumentasi.'); var wordCount = core.words(text).length; $('externalPlagiarismResult').textContent = 'Estimasi kirim ' + wordCount + ' kata; estimasi biaya/kuota wajib diperiksa pada dashboard penyedia.'; var response = await fetch('/api/plagiarism', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: p.baseUrl, token: p.token, text: text, fields: { text: p.textField, token: p.tokenField, excludeUrls: p.excludeField }, excludeUrls: $('plagiarismExcludeUrls').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean) }) }); var data = await response.json(); if (!response.ok) throw new Error(data.error || 'Checker membalas HTTP ' + response.status); var normalized = core.adapterFromMock({ name: p.name, fields: p.fields }).parse(data); $('externalPlagiarismResult').textContent = 'Checker menjawab. Unik ' + normalized.uniquePercent + '% · plagiat ' + normalized.plagiarismPercent + '% · exact ' + (Array.isArray(normalized.exactMatches) ? normalized.exactMatches.length : 'tersedia') + ' · kuota ' + (normalized.quota == null ? 'tidak dilaporkan' : normalized.quota); } catch (e) { $('externalPlagiarismResult').textContent = 'Gagal: ' + e.message; } });
  $('previewPublishedUrl').addEventListener('click', async function () {
    var url = $('publishedUrl').value.trim();
    try { var parsed = new URL(url); if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) throw Error(); }
    catch (_) { $('publishedPreviewStatus').textContent = 'Masukkan URL HTTP/HTTPS valid tanpa kredensial.'; return; }
    $('publishedPreviewStatus').textContent = 'Mengambil teks halaman…';
    try { var response = await fetch('/api/fetch-page', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url, publication: true }) }); var page = await response.json(); if (!response.ok) throw new Error(page.error || 'Pratinjau gagal.'); $('publishedContent').value = page.text; if (!Number($('publishedWordCount').value)) $('publishedWordCount').value = core.words(page.text).length; $('publishedPreviewStatus').textContent = 'Teks halaman dimuat dari ' + page.url + '. Periksa hasil ekstraksi sebelum menyimpan.'; }
    catch (error) { $('publishedPreviewStatus').textContent = 'Pratinjau otomatis gagal: ' + error.message + ' Tempel isi artikel manual.'; }
  });
  $('publishedEntryForm').addEventListener('submit', function (event) {
    event.preventDefault();
    var title = $('publishedTitle').value.trim(), keyword = $('publishedKeyword').value.trim(), content = $('publishedContent').value.trim(), wordCount = Number($('publishedWordCount').value) || core.words(content).length;
    try { var url = new URL($('publishedUrl').value.trim()); if (!/^https?:$/.test(url.protocol) || url.username || url.password || !title || !keyword) throw Error();
      var existing = publications.find(function (record) { return record.id === editingPublicationId; });
      if (!existing && publications.some(function (record) { return core.canonicalUrl(record.url) === core.canonicalUrl(url.href); })) throw new Error('URL artikel sudah tersimpan. Edit data yang ada.');
      var record = existing || { id: 'pub-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8), serp: null };
      if (existing && (existing.url !== url.href || existing.keyword !== keyword)) record.serp = null;
      Object.assign(record, { title: title, url: url.href, keyword: keyword, wordCount: wordCount, content: content, updatedAt: new Date().toISOString() });
      if (!existing) publications.push(record); editingPublicationId = ''; persist(); renderPublications(); $('publishedEntryForm').reset(); $('publishMessage').textContent = 'Data publikasi tersimpan lokal. SERP tidak dipanggil.';
    } catch (error) { $('publishMessage').textContent = error.message === 'URL artikel sudah tersimpan. Edit data yang ada.' ? error.message : 'Judul, URL HTTP/HTTPS, dan keyword valid wajib diisi.'; }
  });
  $('cancelPublishedEdit').addEventListener('click', function () { editingPublicationId = ''; $('publishedEntryForm').reset(); $('publishedPreviewStatus').textContent = ''; });
  $('checkPublishedArticles').addEventListener('click', async function () {
    var selected = publications.find(function (record) { return record.id === $('publishedKeywordSelect').value; });
    var eligible = selected ? [selected] : [];
    if (!eligible.length) { $('publishMessage').textContent = 'Simpan dan pilih data publikasi terlebih dahulu.'; return; }
    var serp = window.serPALL;
    if (!serp || typeof serp.checkKeywordWithFallback !== 'function') { $('publishMessage').textContent = 'Mesin serPALL belum tersedia. Muat ulang halaman lalu coba lagi.'; return; }
    var globalConfig = {};
    try {
      var form = JSON.parse(localStorage.getItem('serp_form') || '{}'), provider = localStorage.getItem('serp_provider') || 'serper', keys = JSON.parse(localStorage.getItem('serp_api_keys') || '{}');
      var useProxy = localStorage.getItem('serp_use_proxy') === 'true';
      globalConfig = { provider: provider, providerKeys: keys, fallbackEnabled: localStorage.getItem('serp_fallback') !== 'false', useProxy: useProxy, proxyAvailable: useProxy, domain: form.domain || eligible[0].web || 'grosirmesin.com', gl: (form.region || 'id|id').split('|')[0], hl: (form.region || 'id|id').split('|')[1] || 'id', depth: Number($('publishDepth').value), delayMs: provider === 'demo' ? 0 : 500 };
    } catch (_) {}
    if (globalConfig.provider !== 'demo' && !Object.values(globalConfig.providerKeys || {}).some(Boolean)) { $('publishMessage').textContent = 'API key provider SERP belum ditemukan di browser ini. Atur key di serPALL.'; return; }
    var estimate = eligible.reduce(function (total, article) { return total + serp.estimateCredits(1, globalConfig.depth); }, 0);
    $('publishMessage').textContent = 'Cek ' + eligible.length + ' artikel memakai provider SERP tersimpan. Estimasi maksimal ' + estimate + ' kredit.';
    $('publishList').replaceChildren();
    for (var i = 0; i < eligible.length; i++) {
      var article = eligible[i];
      try {
        var targetHost = new URL(article.url).hostname;
        var result = await serp.checkKeywordWithFallback(Object.assign({}, globalConfig, { keyword: article.keyword, domain: targetHost, targetUrl: article.url, signal: undefined }));
        var matched = result && result.url && core.canonicalUrl(result.url) === core.canonicalUrl(article.url);
        var record = { articleId: article.id, keyword: article.keyword, domain: targetHost, targetUrl: article.url, checkedAt: new Date().toISOString(), indexed: Boolean(matched), rank: matched ? result.rank : null, page: matched ? result.page : null, foundUrl: result.url || '' };
        article.serp = record; publishHistory.push(record);
        var line = document.createElement('p'); line.className = 'p-3 border border-[var(--rule)] text-sm'; line.textContent = record.keyword + ' · ' + (record.indexed ? 'Terindeks posisi ' + record.rank + ', halaman ' + record.page : 'URL kanonis tidak ditemukan di Top ' + globalConfig.depth) + ' · ' + new Date(record.checkedAt).toLocaleString(); $('publishList').appendChild(line);
      } catch (error) { var err = document.createElement('p'); err.className = 'p-3 border border-[var(--rule)] text-sm'; err.textContent = article.keyword + ' · gagal cek: ' + error.message; $('publishList').appendChild(err); }
    }
    persist(); renderPublications(); $('publishMessage').textContent = 'Refresh selesai: ' + eligible.length + ' target. Hasil tersimpan; tidak ada refresh otomatis.';
  });
  $('exportPublishCsv').addEventListener('click', function () { var rows = [['judul','url_artikel','keyword','jumlah_kata','isi_artikel','tanggal_cek_serp','terindeks','posisi','halaman','url_ditemukan']].concat(publications.map(function (r) { var s = r.serp || {}; return [r.title,r.url,r.keyword,r.wordCount,r.content,s.checkedAt,s.indexed ? 'ya' : s.indexed === false ? 'tidak' : '',s.rank || '',s.page || '',s.foundUrl || '']; })); var csv = rows.map(function (row) { return row.map(function (cell) { return '"' + String(cell == null ? '' : cell).replace(/"/g, '""'); }).join(','); }).join('\r\n'); var url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })), link = document.createElement('a'); link.href = url; link.download = 'pall-suite-publikasi-serp.csv'; link.click(); URL.revokeObjectURL(url); });
  $('articleCsv').addEventListener('change', async function (e) { var file = e.target.files[0]; if (!file) return; try { var result = core.parseSheetCsv(await file.text()); articles = articles.concat(result.articles); persist(); render(); $('articleImportMessage').textContent = result.articles.length + ' baris artikel diimpor.' + (result.warnings.length ? ' ' + result.warnings.join(' ') : ' Tier 2 dilewati.'); } catch (err) { $('articleImportMessage').textContent = 'CSV gagal dibaca: ' + err.message; } });
  $('addManualArticle').addEventListener('click', function () { var a = { keyword: $('manualKeyword').value.trim(), web: core.normalizeWeb($('manualWeb').value), mode: $('manualMode').value, headline: $('manualHeadline').value, audience: '', category: '', seoTitle: $('manualSeoTitle').value, metaDescription: $('manualMetaDescription').value, tags: $('manualTags').value.split(',').map(function (x) { return x.trim(); }).filter(Boolean), referenceTexts: [$('manualReference').value].filter(Boolean), referenceUrls: [], internalLinks: [$('manualInternal1').value.trim(), $('manualInternal2').value.trim()].filter(Boolean), outboundLinks: [$('manualOutbound1').value.trim(), $('manualOutbound2').value.trim()].filter(Boolean) }; if (!a.keyword || !a.web) { $('articleImportMessage').textContent = 'Keyword dan domain valid wajib diisi.'; return; } a.permalink = 'https://' + a.web + '/' + core.slugify(a.keyword) + '/'; a.permalinkAuto = true; a.needsHeadlineReview = !a.headline; articles.push(a); persist(); render(); });
  $('aiProfilePreset').addEventListener('change', function () { if ($('aiProfilePreset').value === '9router') { $('aiBaseUrl').value = 'http://localhost:20128/v1'; $('aiProfileName').value = '9router lokal'; } else if ($('aiProfilePreset').value === 'custom') { $('aiBaseUrl').value = ''; $('aiProfileName').value = 'OpenAI-compatible'; } });
  $('aiProfilePreset').addEventListener('change', function () { $('aiBaseUrl').dispatchEvent(new Event('input')); });
  $('saveAiProfile').addEventListener('click', saveProfile);
  $('aiBaseUrl').addEventListener('input', function () { var disabled = false; try { var u = new URL($('aiBaseUrl').value); disabled = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(u.hostname); } catch (_) {} $('aiProxyMode').disabled = disabled; $('aiProxyMode').title = disabled ? 'Proxy hanya untuk host publik yang diizinkan.' : ''; });
  $('loadAiModels').addEventListener('click', async function () { try { var data = await api('/models', null, 'GET'); var models = data.data; if (!Array.isArray(models) || !models.every(function (m) { return m && typeof m.id === 'string'; })) throw new Error('Respons model tidak memiliki data[].id; isi model secara manual.'); var select = document.createElement('select'); select.className = 'ctrl min-h-[40px] px-2'; select.setAttribute('aria-label', 'Pilih model'); models.forEach(function (m) { var o = document.createElement('option'); o.value = o.textContent = m.id; select.appendChild(o); }); select.addEventListener('change', function () { $('aiModel').value = select.value; }); $('aiModel').replaceWith(select); select.id = 'aiModel'; $('aiModel').value = models[0] ? models[0].id : ''; $('aiProfileMessage').textContent = models.length + ' model dimuat.'; } catch (e) { $('aiProfileMessage').textContent = e.message + ' Isi model secara manual.'; } });
  $('testAiConnection').addEventListener('click', async function () { try { await api('/chat/completions', { model: profile().model, messages: [{ role: 'user', content: 'Balas: OK' }], max_tokens: 2 }); $('aiProfileMessage').textContent = 'Koneksi berhasil.'; } catch (e) { $('aiProfileMessage').textContent = e.message; } });
  $('exportArticles').addEventListener('click', function () { var safeArticles = articles.map(function (item) { var copy = Object.assign({}, item); delete copy.error; delete copy.generationController; return copy; }), blob = new Blob([JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), articles: safeArticles, publications: publications, publishHistory: publishHistory }, null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'pall-suite-backup.json'; a.click(); URL.revokeObjectURL(url); });
  $('importArticles').addEventListener('change', async function (e) { var file = e.target.files[0]; if (!file) return; try { var backup = JSON.parse(await file.text()); if (!backup || !Array.isArray(backup.articles)) throw new Error('Format tidak memiliki daftar articles.'); if (backup.articles.some(function (a) { return !a || typeof a !== 'object' || typeof a.keyword !== 'string'; })) throw new Error('Ada baris artikel dengan format tidak valid.'); if (backup.publications != null && (!Array.isArray(backup.publications) || backup.publications.some(function (p) { return !p || typeof p.title !== 'string' || typeof p.url !== 'string' || typeof p.keyword !== 'string'; }))) throw new Error('Data publikasi memiliki format tidak valid.'); articles = backup.articles; publications = Array.isArray(backup.publications) ? backup.publications : backup.articles.filter(function (article) { return article.publishedUrl && article.keyword; }).map(function (article) { return { id: 'legacy-' + (article.id || article.keyword), title: article.headline || article.keyword, url: article.publishedUrl, keyword: article.keyword, wordCount: article.validation && article.validation.wordCount || 0, content: core.countParagraphWords(article.result || '').paragraphs.join('\n\n'), serp: null }; }); publishHistory = Array.isArray(backup.publishHistory) ? backup.publishHistory : []; persist(); render(); refreshPlagiarismOptions(); $('articleImportMessage').textContent = articles.length + ' artikel dan ' + publications.length + ' data publikasi dipulihkan. API key tidak termasuk backup.'; } catch (err) { $('articleImportMessage').textContent = 'Backup gagal diimpor: ' + err.message; } finally { e.target.value = ''; } });
  function downloadFile(filename, content, type) { var url = URL.createObjectURL(new Blob([content], { type: type })), a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url); }
  $('exportArticleCsv').addEventListener('click', function () { var rows = [['keyword','mode','headline','permalink','model','status','kata','pelanggaran','html']].concat(articles.map(function (a) { return [a.keyword,a.mode,a.headline,a.permalink,a.model,a.validation && a.validation.pass ? 'Lolos' : a.result ? 'Perlu perbaikan' : 'Draft',a.validation && a.validation.wordCount || '',a.validation && a.validation.errors.join('; ') || '',a.result || '']; })); var csv = rows.map(function (row) { return row.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""'); }).join(','); }).join('\r\n'); downloadFile('tulispall-hasil.csv', '\ufeff' + csv, 'text/csv;charset=utf-8'); });
  $('downloadArticleHtml').addEventListener('click', function () { var ready = articles.filter(function (a) { return a.result; }); if (!ready.length) { $('articleImportMessage').textContent = 'Belum ada hasil HTML untuk diunduh.'; return; } ready.forEach(function (a, i) { downloadFile(core.slugify(a.keyword || 'artikel') + (i ? '-' + (i + 1) : '') + '.html', '<!doctype html><html lang="id"><meta charset="utf-8"><title>' + (a.headline || a.keyword) + '</title><body>' + a.result + '</body></html>', 'text/html;charset=utf-8'); }); });
  $('convertWebp').addEventListener('click', async function () {
    var files = webpFiles.slice(), width = Number($('webpWidth').value), height = Number($('webpHeight').value), quality = Number($('webpQuality').value), mode = $('webpMode').value;
    $('webpResults').replaceChildren();
    if (!files.length) { $('webpMessage').textContent = 'Pilih setidaknya satu gambar.'; return; }
    if (files.length > 10 || files.some(function (f) { return !core.validateImageFile(f, 10 * 1024 * 1024, 10, 0).valid; })) { $('webpMessage').textContent = 'Antrean menerima maksimal 10 berkas JPG/PNG/WebP, masing-masing maksimal 10 MB.'; return; }
    if (!(width > 0 && width <= 4096 && height > 0 && height <= 4096 && quality >= 0.5 && quality <= 1)) { $('webpMessage').textContent = 'Ukuran harus 1–4096 px dan kualitas 0,50–1,00.'; return; }
    cancelWebp = false; $('cancelWebp').disabled = false; $('webpMessage').textContent = 'Konversi berurutan: 0/' + files.length;
    for (var i = 0; i < files.length; i++) {
      if (cancelWebp) break;
      try {
        var file = files[i], bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }), canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        var ctx = canvas.getContext('2d'), plan = core.cropPlan(bitmap.width, bitmap.height, width, height, mode);
        ctx.fillStyle = mode === 'contain' ? $('webpBackground').value : '#ffffff'; ctx.fillRect(0, 0, width, height); ctx.drawImage(bitmap, plan.x, plan.y, plan.width, plan.height); bitmap.close();
        var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/webp', quality); });
        if (!blob || blob.type !== 'image/webp') throw new Error('Browser ini tidak bisa membuat WebP lewat canvas.');
        var used = new Set(Array.from($('webpResults').querySelectorAll('[data-filename]')).map(function (el) { return el.dataset.filename; })), name = core.uniqueFilename(file.name.replace(/\.[^.]+$/, ''), used), url = URL.createObjectURL(blob), card = document.createElement('article');
        card.className = 'p-3 border border-[var(--rule)] space-y-2'; card.dataset.filename = name;
        var img = document.createElement('img'); img.src = url; img.alt = 'Pratinjau WebP ' + name; img.className = 'max-w-full h-auto';
        var label = document.createElement('label'); label.className = 'text-sm block'; label.textContent = 'ALT text'; var alt = document.createElement('input'); alt.className = 'ctrl w-full min-h-[40px] px-2'; alt.value = file.name.replace(/\.[^.]+$/, ''); label.appendChild(alt);
        var renameLabel = document.createElement('label'); renameLabel.className = 'text-sm block'; renameLabel.textContent = 'Nama WebP'; var rename = document.createElement('input'); rename.className = 'ctrl w-full min-h-[40px] px-2'; rename.value = name; rename.addEventListener('change', function () { var slug = core.slugify(rename.value.replace(/\.webp$/i, '')) + '.webp'; rename.value = slug; card.dataset.filename = slug; link.download = slug; }); renameLabel.appendChild(rename);
        var info = document.createElement('p'); info.className = 'text-sm'; info.textContent = file.name + ' → ' + name + ' · ' + width + '×' + height + ' · ' + Math.round(file.size / 1024) + ' KB → ' + Math.round(blob.size / 1024) + ' KB';
        var link = document.createElement('a'); link.href = url; link.download = name; link.className = 'inline-flex items-center min-h-[40px] px-3 btn-secondary'; link.textContent = 'Unduh WebP'; card.append(img, label, renameLabel, info, link); $('webpResults').appendChild(card);
        alt.addEventListener('change', function () { img.alt = alt.value; });
        if (db) { var tx = db.transaction('images', 'readwrite'); tx.objectStore('images').put({ id: name + '|' + Date.now(), name: name, alt: alt.value, width: width, height: height, originalName: file.name, originalSize: file.size, blob: blob, articleIndex: $('webpArticleSelect').value, slot: $('webpSlot').value }); if (tx && tx.onerror) tx.onerror = function () { $('webpMessage').textContent = 'Gambar gagal disimpan. Unduh WebP sebelum menutup halaman.'; }; }
        if ($('webpArticleSelect').value !== '') { var target = articles[Number($('webpArticleSelect').value)]; if (target) { if (!target.images) target.images = {}; target.images[$('webpSlot').value] = { name: name, alt: alt.value }; if ($('webpSlot').value !== 'featured' && target.result) target.result = target.result.replace(new RegExp('\\[Gambar\\s+' + $('webpSlot').value + '\\]', 'gi'), '[Gambar ' + $('webpSlot').value + ': ' + name + ']'); persist(); } }
      } catch (e) { $('webpMessage').textContent = e.message; }
      $('webpMessage').textContent = 'Konversi: ' + (i + 1) + '/' + files.length;
    }
    $('cancelWebp').disabled = true;
    if (cancelWebp) $('webpMessage').textContent = 'Konversi dibatalkan.';
    if (width !== 800 || height !== 600) $('webpMessage').textContent += ' Peringatan: spesifikasi tugas 800×600 px.';
  });
  $('cancelWebp').addEventListener('click', function () { cancelWebp = true; $('webpMessage').textContent = 'Pembatalan setelah berkas saat ini selesai.'; });
  $('webpFiles').addEventListener('change', function () { webpFiles = Array.from($('webpFiles').files || []); });
  $('webpDropZone').addEventListener('dragover', function (e) { e.preventDefault(); });
  $('webpDropZone').addEventListener('drop', function (e) { e.preventDefault(); webpFiles = Array.from(e.dataTransfer.files || []); $('webpMessage').textContent = webpFiles.length + ' berkas disiapkan.'; });
  $('webpDropZone').addEventListener('paste', function (e) { var images = Array.from(e.clipboardData.items || []).filter(function (x) { return x.type.indexOf('image/') === 0; }).map(function (x, i) { return x.getAsFile(); }).filter(Boolean); if (images.length) { webpFiles = webpFiles.concat(images); $('webpMessage').textContent = images.length + ' gambar ditempel.'; } });
  $('downloadAllWebp').addEventListener('click', async function () { var cards = Array.from($('webpResults').querySelectorAll('article')); if (!cards.length) { $('webpMessage').textContent = 'Belum ada hasil untuk diunduh.'; return; } try { if (!window.JSZip) await new Promise(function (resolve, reject) { var script = document.createElement('script'); script.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; script.onload = resolve; script.onerror = function () { reject(new Error('JSZip CDN tidak dapat dimuat. Unduh hasil satu per satu.')); }; document.head.appendChild(script); }); var zip = new JSZip(); for (var i = 0; i < cards.length; i++) { var link = cards[i].querySelector('a[download]'); if (link) { var response = await fetch(link.href); if (!response.ok) throw new Error('Hasil WebP tidak dapat dibaca untuk ZIP.'); zip.file(link.download, await response.blob()); } } var blob = await zip.generateAsync({ type: 'blob' }); var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'pall-suite-webp.zip'; a.click(); URL.revokeObjectURL(url); $('webpMessage').textContent = 'ZIP diunduh.'; } catch (e) { $('webpMessage').textContent = e.message; } });
  function loadImageProfile() { try { var p = JSON.parse(localStorage.getItem('article_image_profile') || '{}'); $('imageBaseUrl').value = p.baseUrl || ''; $('imageApiKey').value = p.key || ''; $('imageModel').value = p.model || ''; } catch (_) {} }
  $('saveImageProfile').addEventListener('click', function () { var p = { baseUrl: $('imageBaseUrl').value.trim().replace(/\/$/, ''), key: $('imageApiKey').value, model: $('imageModel').value.trim() }; try { var url = new URL(p.baseUrl); if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw Error(); localStorage.setItem('article_image_profile', JSON.stringify(p)); $('imageMessage').textContent = 'Profil gambar tersimpan lokal. Key hanya dikirim ke Base URL ini.'; } catch (_) { $('imageMessage').textContent = 'Base URL tidak valid. Gunakan URL lengkap http/https tanpa kredensial.'; } });
  $('generateImage').addEventListener('click', async function () {
    var p; try { p = JSON.parse(localStorage.getItem('article_image_profile') || '{}'); if (!p.baseUrl || !p.model) throw Error('Simpan Base URL dan model dahulu.'); } catch (e) { $('imageMessage').textContent = e.message; return; }
    var headers = { 'Content-Type': 'application/json' }; if (p.key) headers.Authorization = 'Bearer ' + p.key;
    $('imageMessage').textContent = 'Permintaan gambar berjalan…';
    try {
      var response = await fetch(p.baseUrl + '/images/generations', { method: 'POST', headers: headers, body: JSON.stringify({ model: p.model, prompt: $('imagePrompt').value, size: '1024x1024', response_format: 'b64_json' }) });
      if (!response.ok) throw new Error('HTTP ' + response.status + '. Periksa Base URL, model, key, dan CORS.');
      var data = await response.json(), item = data.data && data.data[0];
      if (!item) throw new Error('Respons tidak berisi data[0].');
      var blob;
      if (item.b64_json) { var raw = atob(item.b64_json), bytes = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i); blob = new Blob([bytes], { type: 'image/png' }); }
      else if (item.url) { var imageResponse = await fetch(item.url); if (!imageResponse.ok) throw new Error('URL hasil gambar tidak dapat diunduh.'); blob = await imageResponse.blob(); }
      else throw new Error('Respons tidak berisi b64_json atau URL gambar.');
      var generated = new File([blob], core.slugify($('imagePrompt').value || 'gambar-hasil') + (blob.type === 'image/jpeg' ? '.jpg' : '.png'), { type: blob.type }); webpFiles.push(generated); var picker = $('webpFiles'); var dt = new DataTransfer(); webpFiles.forEach(function (f) { dt.items.add(f); }); picker.files = dt.files; $('webpMessage').textContent = 'Hasil generator masuk antrean WebP. Tekan Konversi.'; $('imageMessage').textContent = 'Gambar berhasil diterima di browser; belum diunggah ke server.';
    } catch (e) { $('imageMessage').textContent = e.message; }
  });
  loadProfile(); loadImageProfile();
  try { var templates = JSON.parse(localStorage.getItem('pall_templates') || '{}'); $('onPageTemplate').value = templates.onPage || ''; $('backlinkTemplate').value = templates.backlink || ''; } catch (_) {}
  Promise.all([['onPageTemplate', 'PROMPT-ONPAGE.md'], ['backlinkTemplate', 'PROMPT-BACKLINK.md']].map(function (item) { return fetch('prompts/' + item[1]).then(function (r) { return r.ok ? r.text() : ''; }).then(function (text) { if (text.trim() && !$(item[0]).value) { $(item[0]).value = text; try { localStorage.setItem('pall_templates', JSON.stringify({ onPage: $('onPageTemplate').value, backlink: $('backlinkTemplate').value })); } catch (_) {} } }).catch(function () {}); }));
  ['onPageTemplate', 'backlinkTemplate'].forEach(function (id) { $(id).addEventListener('change', function () { try { localStorage.setItem('pall_templates', JSON.stringify({ onPage: $('onPageTemplate').value, backlink: $('backlinkTemplate').value })); } catch (_) { $('articleImportMessage').textContent = 'Template gagal disimpan di browser.'; } }); });
  openDb().then(function () { return new Promise(function (resolve) { var req = db.transaction('projects').objectStore('projects').get('default'); req.onsuccess = function () { articles = req.result && req.result.articles || []; publications = req.result && req.result.publications || articles.filter(function (article) { return article.publishedUrl && article.keyword; }).map(function (article) { return { id: 'legacy-' + (article.id || article.keyword), title: article.headline || article.keyword, url: article.publishedUrl, keyword: article.keyword, wordCount: article.validation && article.validation.wordCount || 0, content: core.countParagraphWords(article.result || '').paragraphs.join('\n\n'), serp: null }; }); publishHistory = req.result && req.result.publishHistory || []; render(); refreshPlagiarismOptions(); refreshImageArticles(); renderPublications(); resolve(); }; req.onerror = resolve; }); }).catch(function () { $('articleStorageNotice').textContent = 'IndexedDB gagal. Ekspor data secara berkala; penyimpanan artikel tidak dijamin.'; });
})();
