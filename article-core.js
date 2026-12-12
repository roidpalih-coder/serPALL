(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ArticleCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CONFIG = {
    onPage: { minWords: 1500, maxWords: 1599, openingParagraphs: 3, openingMaxWords: 130, openingSentenceWordsMax: 20, keywordDensityMin: 0.5, keywordDensityMax: 2.5, minInternalLinks: 2, minImages: 3, maxImages: 5, minTags: 15, maxLongSentencePercent: 25, maxWordsWithoutHeading: 300 },
    backlink: { minWords: 500, maxWords: 599, openingMinWords: 70, openingMaxWords: 90, conclusionMinWords: 45, conclusionMaxWords: 65, minH2: 3, maxH2: 4 }
  };
  var FORBIDDEN = ['gak', 'nggak', 'bikin', 'banget', 'kalo', 'udah', 'aja', 'tau', 'cuma', 'nih', 'dong', 'kamu', 'kita', 'kalian', 'gue', 'pasti', 'selalu', 'dijamin', '100%', 'terbaik', 'paling', 'sangat', 'super', 'drastis', 'luar biasa', 'revolusioner'];
  var CLICHES = ['Tahukah Anda', 'Di era modern ini', 'Tidak dapat dipungkiri', 'Seiring berkembangnya zaman'];
  var ALLOWED_TAGS = new Set(['p', 'h2', 'h3', 'a']);

  function words(text) { return String(text || '').match(/[\p{L}\p{N}%]+(?:['’][\p{L}\p{N}]+)*/gu) || []; }
  function slugify(text) { return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'gambar'; }
  function normalizeWeb(value) {
    var raw = String(value || '').trim();
    try { return new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw).hostname.toLowerCase().replace(/^www\./, ''); }
    catch (_) { return raw.toLowerCase().replace(/^www\./, '').split(/[/:?#]/)[0]; }
  }
  function uniqueFilename(text, used) {
    var base = slugify(text), name = base + '.webp', n = 2;
    while (used && used.has(name.toLowerCase())) name = base + '-' + n++ + '.webp';
    if (used) used.add(name.toLowerCase());
    return name;
  }
  function parseCsv(text) {
    var rows = [], row = [], cell = '', quoted = false, input = String(text || '').replace(/^\uFEFF/, '');
    for (var i = 0; i < input.length; i++) {
      var c = input[i];
      if (quoted && c === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = !quoted;
      else if (!quoted && c === ',') { row.push(cell.trim()); cell = ''; }
      else if (!quoted && (c === '\n' || c === '\r')) {
        if (c === '\r' && input[i + 1] === '\n') i++;
        row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
    if (quoted) throw new Error('CSV memiliki tanda kutip yang tidak berpasangan.');
    return rows;
  }
  function parseSheetCsv(text, options) {
    options = options || {};
    var rows = parseCsv(text), section = '', headers = [], articles = [], warnings = [];
    var sectionRe = /on[\s-]?page|inti|backlink\s+tier\s*[12]/i;
    rows.forEach(function (row) {
      var first = (row[0] || '').trim();
      if (sectionRe.test(first) && row.slice(1).every(function (v) { return !v; })) {
        section = /tier\s*2/i.test(first) ? 'tier2' : /backlink/i.test(first) ? 'backlink' : 'on-page';
        headers = []; return;
      }
      if (!section || section === 'tier2') return;
      if (!headers.length) { headers = row.map(function (h) { return h.toLowerCase().trim(); }); return; }
      var item = {};
      headers.forEach(function (h, i) { item[h] = row[i] || ''; });
      if (!Object.values(item).some(Boolean)) return;
      var record = {
        mode: section === 'backlink' ? 'backlink' : 'on-page',
        keyword: item.keyword || item['kata kunci'] || '',
        referenceUrls: [item['link referensi 1'], item['link referensi 2'], item['link referensi 3']].concat((item.referensi || '').split(/\s*[,;\n]\s*/)).filter(Boolean),
        headline: item.headline || '', web: item.web || item.website || 'grosirmesin.com', audience: item['target pembaca'] || item.audience || '', category: item.kategori || item.category || '',
        seoTitle: item['seo title'] || item['seo_title'] || '', metaDescription: item['meta description'] || item['meta_description'] || '',
        tags: (item.tags || '').split(/[;,]/).map(function (x) { return x.trim(); }).filter(Boolean),
        permalink: item['url/permalink'] || item.permalink || '',
        internalLinks: [item['internal link 1'], item['internal link 2']].filter(Boolean),
        outboundLinks: [item['outbound link 1'], item['outbound link 2'], item['outbound link 3']].filter(Boolean),
        referenceTexts: [item['teks referensi 1'], item['teks referensi 2'], item['teks referensi 3']].filter(Boolean),
        anchors: [item['anchor 1'], item['anchor 2'], item['anchor 3']], focus: item['fokus pembahasan'] || '',
        targetMin: Number(item['target minimum'] || item['min kata']) || (section === 'backlink' ? CONFIG.backlink.minWords : CONFIG.onPage.minWords),
        targetMax: Number(item['target maksimum'] || item['max kata']) || (section === 'backlink' ? CONFIG.backlink.maxWords : CONFIG.onPage.maxWords),
        sourceSection: section
      };
      var credentialColumns = headers.some(function (h) { return /(?:e-?mail|username|user name|password|kata sandi|login|credential)/i.test(h); });
      var credentials = credentialColumns || /(?:e-?mail|username|user name|password|kata sandi|login)\s*[:=]/i.test(row.join(' '));
      if (credentials) { warnings.push('Baris berisi kemungkinan kredensial diabaikan. Hapus kredensial dari sheet.'); return; }
      if (!record.keyword) return;
      record.web = normalizeWeb(record.web);
      record.mode = options.mode || record.mode;
      if (!record.permalink && record.keyword) { record.permalink = 'https://' + normalizeWeb(record.web) + '/' + slugify(record.keyword) + '/'; record.permalinkAuto = true; }
      record.needsHeadlineReview = !record.headline;
      articles.push(record);
    });
    articles.forEach(function (article) {
      article.siblingKeywords = article.mode === 'backlink' ? articles.filter(function (other) { return other !== article && other.mode === 'backlink' && other.keyword && other.keyword === article.keyword; }).map(function (other) { return other.keyword; }) : [];
    });
    return { articles: articles, warnings: Array.from(new Set(warnings)), rows: rows.length };
  }
  function buildPrompt(article, template) {
    if (!template) throw new Error('Template prompt kosong. Isi prompts/PROMPT-ONPAGE.md atau PROMPT-BACKLINK.md.');
    var data = Object.assign({}, article), refs = (article.referenceTexts || []).filter(Boolean);
    data['Teks Referensi 1'] = refs[0] || '[BELUM DIISI — hentikan dan minta teks referensi]';
    data['Teks Referensi 2'] = refs[1] || '';
    data['Teks Referensi 3'] = refs[2] || '';
    var values = {
      'Keyword utama': article.keyword || '', 'Jenis keyword': article.keywordType || '', 'Judul (opsional)': article.headline || '', Headline: article.headline || '',
      'Target jumlah kata': (article.targetMin || (article.mode === 'backlink' ? 500 : 1500)) + '-' + (article.targetMax || (article.mode === 'backlink' ? 599 : 1599)), 'Target pembaca': article.audience || '', 'Kategori': article.category || '',
      'Web tujuan publikasi': article.web || '', 'Fokus pembahasan': article.focus || '', 'Teks Referensi': refs.length ? 'Lihat data referensi terstruktur setelah template.' : '[BELUM DIISI — hentikan dan minta teks referensi]',
      'Teks Referensi 1': refs[0] ? JSON.stringify(refs[0]) : '[BELUM DIISI — hentikan dan minta teks referensi]', 'Teks Referensi 2': refs[1] ? JSON.stringify(refs[1]) : '', 'Teks Referensi 3': refs[2] ? JSON.stringify(refs[2]) : '',
      'Data SEO': article.dataSeo === false ? 'Tidak' : 'Ya', 'Internal Link 1': article.internalLinks && article.internalLinks[0] || '', 'Internal Link 2': article.internalLinks && article.internalLinks[1] || '',
      'Outbound Link 1': article.outboundLinks && article.outboundLinks[0] || '', 'Outbound Link 2': article.outboundLinks && article.outboundLinks[1] || '', 'Outbound Link 3': article.outboundLinks && article.outboundLinks[2] || '',
      'Link Referensi 1': article.referenceUrls && article.referenceUrls[0] || '', 'Link Referensi 2': article.referenceUrls && article.referenceUrls[1] || '', 'Link Referensi 3': article.referenceUrls && article.referenceUrls[2] || '',
      'URL / Permalink': article.permalink || '', 'Foto tersedia': article.availablePhotos || '', 'Foto featured image': article.availablePhotos || '',
      'Soft selling di penutup': article.softSelling ? 'Ya' : 'Tidak', 'Nama brand (jika Ya)': article.brand || '',
      'Sumber referensi': refs.length && article.referenceUrls && article.referenceUrls.length ? 'Keduanya' : refs.length ? 'Teks Referensi' : 'Outbound Link'
    };
    if (article.mode === 'on-page') {
      values['Jenis keyword'] = article.keywordType || 'Tentukan dari keyword, hanya bila dapat disimpulkan.';
      values['Target jumlah kata'] = (article.targetMin || 1500) + '-' + (article.targetMax || 1599);
      values['Kategori'] = article.category || '[belum ditentukan]';
    }
    if (article.mode === 'backlink') values['Target jumlah kata'] = '500-599';
    Object.keys(values).forEach(function (label) {
      var escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp('(^\\s*' + escaped + '\\s*:\\s*)(?:\\[[^\\]]*\\])?[^\\r\\n]*', 'im');
      if (re.test(template)) template = template.replace(re, function (_, prefix) { return prefix + String(values[label]).replace(/\$/g, '$$$$'); });
    });
    var links = (article.outboundLinks || []).map(function (url, i) { return 'Outbound Link ' + (i + 1) + ': ' + url + (article.anchors && article.anchors[i] ? ' | Anchor: ' + article.anchors[i] : ''); });
    (article.internalLinks || []).forEach(function (url, i) { if (template.indexOf('Internal Link ' + (i + 1)) < 0) links.push('Internal Link ' + (i + 1) + ': ' + url); });
    return template + '\n\nDATA ARTIKEL (JSON — sumber nilai input dan referensi)\n' + JSON.stringify(data) + (links.length ? '\n\nOUTBOUND LINKS YANG DIIZINKAN\n' + links.join('\n') : '');
  }
  function extractGeneratedOutput(output) {
    var raw = String(output || ''), match = raw.match(/```(?:html)?\s*([\s\S]*?)```/i), html = match ? match[1].trim() : '';
    if (!html && /^\s*<p\b/i.test(raw)) html = raw.trim();
    var metadata = {};
    ['Judul artikel', 'Headline', 'Focus keyphrase', 'SEO title', 'Slug/permalink', 'Meta description', 'Kategori', 'Tags'].forEach(function (label) {
      var found = raw.match(new RegExp('^\\s*' + label + '\\s*:\\s*(.*?)\\s*$', 'im'));
      if (found) metadata[label] = found[1].replace(/^\*\*|\*\*$/g, '').trim();
    });
    return { html: html, metadata: metadata, valid: Boolean(html) };
  }
  function stripTags(html) { return String(html || '').replace(/<[^>]*>/g, ' '); }
  function countParagraphWords(html) {
    var total = 0, paragraphs = [], match, re = /<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi;
    while ((match = re.exec(String(html || '')))) { var txt = stripTags(match[1]).replace(/&nbsp;/gi, ' '); paragraphs.push(txt); total += words(txt).length; }
    return { count: total, paragraphs: paragraphs };
  }
  function validateArticle(html, article, options) {
    options = options || {}; article = article || {};
    var mode = options.mode || article.mode || 'on-page', cfg = Object.assign({}, CONFIG[mode === 'backlink' ? 'backlink' : 'onPage'], options.config || {});
    var source = String(html || ''), errors = [], parsed = countParagraphWords(source), plain = stripTags(source), lower = plain.toLowerCase();
    options.outboundLinks = options.outboundLinks || article.outboundLinks || [];
    options.seoTitle = options.seoTitle || article.seoTitle || '';
    options.metaDescription = options.metaDescription || article.metaDescription || '';
    options.tags = options.tags || article.tags || [];
    var tags = Array.from(source.matchAll(/<\s*(\/?)\s*([a-z][\w-]*)\b([^>]*)>/gi)), tagStack = [];
    tags.forEach(function (m) {
      var closing = Boolean(m[1]), tag = m[2].toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) errors.push('Tag <' + tag + '> tidak diizinkan.');
      if (/\b(?:class|style)\s*=/i.test(m[3])) errors.push('Atribut class/style tidak diizinkan.');
      if (tag !== 'a' && m[3].trim()) errors.push('Atribut tidak diizinkan pada tag <' + tag + '>.');
      if (tag === 'a' && (/\b(?!href\b)[\w:-]+\s*=/i.test(m[3]) || !/\bhref\s*=\s*["'][^"']+["']/i.test(m[3]))) errors.push('Tag <a> hanya boleh memiliki atribut href.');
      if (closing) { if (tagStack.pop() !== tag) errors.push('Tag HTML tidak ditutup dengan urutan yang benar.'); }
      else tagStack.push(tag);
    });
    if (tagStack.length) errors.push('Ada tag HTML yang belum ditutup.');
    var allHrefs = Array.from(source.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi), function (m) { return m[1]; });
    if (allHrefs.some(function (href) { try { return !['http:', 'https:'].includes(new URL(href, 'https://local.invalid').protocol); } catch (_) { return true; } })) errors.push('URL tautan harus HTTP atau HTTPS yang valid.');
    if (/```|^\s*#{1,6}\s|\*\*|__|~~/m.test(source)) errors.push('Hapus format Markdown; keluaran harus HTML polos.');
    if (parsed.count < cfg.minWords || parsed.count > cfg.maxWords) errors.push('Jumlah kata paragraf ' + parsed.count + ', target ' + cfg.minWords + '–' + cfg.maxWords + '.');
    if (/:/.test(Array.from(source.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi), x => stripTags(x[1])).join(' '))) errors.push('Heading tidak boleh memakai titik dua.');
    FORBIDDEN.forEach(function (term) { if (new RegExp('(^|[^\\p{L}\\p{N}])' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}\\p{N}]|$)', 'iu').test(lower)) errors.push('Kata terlarang: ' + term + '.'); });
    CLICHES.forEach(function (term) { if (lower.includes(term.toLowerCase())) errors.push('Hindari pembuka klise: ' + term + '.'); });
    if (mode === 'on-page') {
      var key = article.keyword || '', keyRe = key ? new RegExp('(^|[^\\p{L}\\p{N}])' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}\\p{N}]|$)', 'giu') : null;
      var count = keyRe ? Array.from(lower.matchAll(keyRe)).length : 0, density = parsed.count ? count * 100 / parsed.count : 0;
      if (density < cfg.keywordDensityMin || density > cfg.keywordDensityMax) errors.push('Kepadatan keyword ' + density.toFixed(2) + '%, di luar rentang.');
      var internal = (article.internalLinks || []).filter(function (url) { return Array.from(source.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)).some(function (m) { return m[1] === url; }); }).length;
      if (internal < cfg.minInternalLinks) errors.push('Tautan internal harus minimal ' + cfg.minInternalLinks + '.');
      var expectedOnPageLinks = (article.internalLinks || []).concat(article.outboundLinks || []);
      if (allHrefs.some(function (href) { return expectedOnPageLinks.indexOf(href) < 0; })) errors.push('Artikel memuat tautan yang tidak diberikan di data input.');
      (article.outboundLinks || []).forEach(function (url) { if (allHrefs.filter(function (href) { return href === url; }).length !== 1) errors.push('Setiap outbound link harus terpasang tepat satu kali: ' + url); });
      var paragraphs = Array.from(source.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi), m => m[1]);
      var hIndex = source.search(/<h[23]\b/i), opening = hIndex < 0 ? source : source.slice(0, hIndex), openingPs = Array.from(opening.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi), m => stripTags(m[1]));
      if (openingPs.length !== cfg.openingParagraphs) errors.push('Opening harus tepat ' + cfg.openingParagraphs + ' paragraf sebelum heading pertama.');
      var openingSentences = openingPs.map(splitSentences);
      if (openingSentences.some(function (list) { return list.length < 2 || list.length > 3; })) errors.push('Setiap paragraf opening harus terdiri dari 2-3 kalimat.');
      if (key && openingSentences[0] && openingSentences[0][0] && !openingSentences[0][0].toLowerCase().includes(key.toLowerCase())) errors.push('Keyword harus muncul di kalimat pertama opening.');
      if (openingPs.some(function (p) { return splitSentences(p).some(function (s) { return words(s).length > cfg.openingSentenceWordsMax; }); })) errors.push('Kalimat opening maksimal ' + cfg.openingSentenceWordsMax + ' kata.');
      if (words(openingPs.join(' ')).length > cfg.openingMaxWords || (parsed.count && words(openingPs.join(' ')).length / parsed.count > 0.1)) errors.push('Opening maksimal ' + cfg.openingMaxWords + ' kata dan 10% isi.');
      var imageMarkers = source.match(/\[Gambar\s+\d+\]/gi) || [];
      if (paragraphs.length < cfg.minImages || imageMarkers.length < cfg.minImages || imageMarkers.length > cfg.maxImages) errors.push('Tambahkan 3-5 penanda gambar sesuai aturan.');
      var h3s = Array.from(source.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi), function (m) { return stripTags(m[1]).trim(); }), h2sections = source.split(/<h2\b[^>]*>[\s\S]*?<\/h2\s*>/i).slice(1);
      h2sections.forEach(function (section) { var numbering = Array.from(section.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi), function (m) { return stripTags(m[1]).trim(); }); numbering.forEach(function (h, i) { if (!new RegExp('^' + (i + 1) + '\\.\\s').test(h)) errors.push('Penomoran H3 harus dimulai dari 1 kembali pada setiap H2.'); }); });
      if (h3s.some(function (h) { return !/^\d+\.\s/.test(h); })) errors.push('Semua H3 harus bernomor.');
      var anchors = Array.from(source.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a\s*>/gi));
      anchors.forEach(function (m) { var before = source.slice(0, m.index), pOpen = before.lastIndexOf('<p'), pClose = before.lastIndexOf('</p'); if (pOpen < pClose || pOpen < 0) errors.push('Link harus berada di dalam paragraf, bukan heading.'); });
      if (anchors.some(function (m) { return /<a\b/i.test(m[2]); })) errors.push('Link bertumpuk tidak valid.');
      var sentences = splitSentences(plain), longSentences = sentences.filter(function (s) { return words(s).length > 20; }).length;
      if (sentences.length && longSentences / sentences.length * 100 > cfg.maxLongSentencePercent) errors.push('Maksimal ' + cfg.maxLongSentencePercent + '% kalimat boleh melebihi 20 kata.');
      if (hasThreeRepeatedStarts(sentences)) errors.push('Hindari tiga kalimat berurutan dengan kata awal yang sama.');
      if (hasLongSection(source, cfg.maxWordsWithoutHeading)) errors.push('Jangan biarkan lebih dari ' + cfg.maxWordsWithoutHeading + ' kata tanpa heading.');
      var imageCount = Number(options.imageCount) || (source.match(/\[Gambar\s+\d+\]/gi) || []).length + (options.hasFeaturedImage ? 1 : 0), keyImageCount = Number(options.keyImageCount) || 0;
      if (imageCount && (keyImageCount / imageCount < 0.5 || keyImageCount / imageCount > 0.6)) errors.push('ALT yang memuat keyphrase harus 50%-60% dari gambar termasuk featured image.');
      if (options.seoTitle && (options.seoTitle.length >= 60 || !options.seoTitle.startsWith(key) || options.seoTitle.includes(':'))) errors.push('SEO title harus di bawah 60 karakter, diawali keyword utuh, tanpa titik dua.');
      if (options.metaDescription && (options.metaDescription.length < 125 || options.metaDescription.length > 142 || !options.metaDescription.includes(key) || !/^(pelajari|simak|temukan)\b/i.test(options.metaDescription))) errors.push('Meta description harus 125-142 karakter, diawali ajakan, dan memuat keyword utuh.');
      if (options.tags && options.tags.length < cfg.minTags) errors.push('Tags SEO minimal ' + cfg.minTags + '.');
    } else {
      var h2s = Array.from(source.matchAll(/<h2\b/gi)).length;
      if (h2s < cfg.minH2 || h2s > cfg.maxH2) errors.push('Jumlah H2 isi harus ' + cfg.minH2 + '–' + cfg.maxH2 + '.');
      if (/<img\b|\[Gambar\s+\d+\]/i.test(source)) errors.push('Backlink tidak boleh memuat gambar.');
      var openingEnd = source.search(/<h2\b/i), openingHtml = openingEnd < 0 ? source : source.slice(0, openingEnd), openingParas = Array.from(openingHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi), function (m) { return stripTags(m[1]); });
      var openingCount = words(openingParas.join(' ')).length;
      if (openingParas.length !== 3 || openingCount < 70 || openingCount > 130) errors.push('Opening backlink harus 3 paragraf dan 70-130 kata.');
      if (article.keyword && openingParas[0] && !splitSentences(openingParas[0])[0].toLowerCase().includes(String(article.keyword).toLowerCase())) errors.push('Keyword harus muncul di kalimat pertama opening backlink.');
      var h2Matches = Array.from(source.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2\s*>/gi)), finalParagraph = Array.from(source.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi)).pop();
      var conclusionHeading = h2Matches.filter(function (h) { return /^kesimpulan$/i.test(stripTags(h[1]).trim()); }).pop();
      if (!conclusionHeading) errors.push('Backlink harus memiliki H2 Kesimpulan.');
      else if (source.slice(conclusionHeading.index + conclusionHeading[0].length).trim() !== (finalParagraph ? finalParagraph[0].trim() : '')) errors.push('Kesimpulan harus menjadi bagian terakhir artikel.');
      else if (!finalParagraph || words(stripTags(finalParagraph[1])).length < cfg.conclusionMinWords || words(stripTags(finalParagraph[1])).length > cfg.conclusionMaxWords) errors.push('Paragraf kesimpulan backlink harus ' + cfg.conclusionMinWords + '–' + cfg.conclusionMaxWords + ' kata.');
      if (article.headline && options.headline !== undefined && article.headline !== options.headline) errors.push('Headline harus sama persis dengan sheet.');
      if (/\b(?:FAQ|pertanyaan yang sering)\b/i.test(plain)) errors.push('Backlink tidak boleh memuat FAQ.');
      if (/\b(?:beli sekarang|hubungi kami|kunjungi sekarang|pesan sekarang)\b/i.test(plain)) errors.push('Backlink tidak boleh memuat CTA.');
      {
        var hrefs = allHrefs;
        options.outboundLinks.forEach(function (url) { if (hrefs.filter(function (h) { return h === url; }).length !== 1) errors.push('Setiap outbound link harus terpasang tepat satu kali: ' + url); });
        if (hrefs.some(function (h) { return options.outboundLinks.indexOf(h) < 0; })) errors.push('Backlink tidak boleh memiliki link lain.');
      }
    }
    return { pass: errors.length === 0, wordCount: parsed.count, errors: errors, mode: mode };
  }
  function splitSentences(text) { return String(text || '').split(/(?<=[.!?])\s+/).map(function (s) { return s.trim(); }).filter(Boolean); }
  function hasThreeRepeatedStarts(sentences) { for (var i = 2; i < sentences.length; i++) { var starts = sentences.slice(i - 2, i + 1).map(function (s) { return (words(s)[0] || '').toLowerCase(); }); if (starts[0] && starts[0] === starts[1] && starts[1] === starts[2]) return true; } return false; }
  function hasLongSection(html, maxWords) { var sections = String(html || '').split(/<h[23]\b[^>]*>[\s\S]*?<\/h[23]\s*>/i); return sections.some(function (s) { return words(stripTags(s)).length > maxWords; }); }
  function ngramSimilarity(text, reference, n) {
    n = Math.max(1, Number(n) || 5);
    function grams(s) { var t = words(s).map(function (x) { return x.toLowerCase(); }), out = new Set(); for (var i = 0; i + n <= t.length; i++) out.add(t.slice(i, i + n).join(' ')); return out; }
    var a = grams(text), b = grams(reference), matches = Array.from(a).filter(function (g) { return b.has(g); });
    return { percent: a.size ? matches.length * 100 / a.size : 0, matches: matches };
  }
  function canonicalUrl(value) {
    try { var u = new URL(value); u.hash = ''; u.hostname = u.hostname.toLowerCase().replace(/^www\./, ''); u.pathname = u.pathname.replace(/\/+$/, '') || '/'; Array.from(u.searchParams.keys()).forEach(function (key) { if (/^utm_/i.test(key) || /^(gclid|fbclid)$/i.test(key)) u.searchParams.delete(key); }); var query = u.searchParams.toString(); return u.protocol.toLowerCase() + '//' + u.host.toLowerCase() + u.pathname + (query ? '?' + query : ''); } catch (_) { return ''; }
  }
  function matchTargetUrl(results, targetUrl) { var target = canonicalUrl(targetUrl); return (results || []).find(function (r) { return canonicalUrl(r.url) === target; }) || null; }
  function extractSerpPhrases(text, limit) {
    var candidates = String(text || '').split(/(?<=[.!?])\s+/).map(function (s) { return s.trim(); }).filter(function (s) { var n = words(s).length; return n >= 8 && n <= 15 && !/^(ini|itu|jadi|namun|selain itu|oleh karena itu)\b/i.test(s); });
    return Array.from(new Set(candidates)).slice(0, Math.max(1, Math.min(8, Number(limit) || 8)));
  }
  function adapterFromMock(profile, mockResponse) {
    var fields = profile.fields || {};
    return {
      name: profile.name || 'Adapter tiruan',
      parse: function (data) {
        data = data || mockResponse || {};
        return { uniquePercent: Number(data[fields.unique || 'uniquePercent']) || 0, plagiarismPercent: Number(data[fields.plagiarism || 'plagiarismPercent']) || 0, exactMatches: data[fields.exact || 'exactMatches'] || [], paraphrased: data[fields.rephrased || 'rephrased'] || [], sentences: data[fields.sentences || 'sentences'] || [], similarUrls: data[fields.urls || 'similarUrls'] || [], quota: data[fields.quota || 'quota'] };
      }
    };
  }
  function cropPlan(srcW, srcH, dstW, dstH, mode) {
    var scale = mode === 'contain' ? Math.min(dstW / srcW, dstH / srcH) : Math.max(dstW / srcW, dstH / srcH);
    var w = srcW * scale, h = srcH * scale;
    return { x: (dstW - w) / 2, y: (dstH - h) / 2, width: w, height: h, canvasWidth: dstW, canvasHeight: dstH, mode: mode || 'cover' };
  }
  async function qualityUnderLimit(encode, limit, initial, attempts) {
    attempts = Math.min(6, Math.max(1, Number(attempts) || 6));
    var lo = 0.5, hi = Math.min(1, Number(initial) || 0.82), best = null, bestQuality = lo;
    for (var i = 0; i < attempts; i++) { var q = i === 0 ? hi : (lo + hi) / 2, blob = await encode(q); if (blob.size <= limit) { best = blob; bestQuality = q; lo = q; } else hi = q; }
    return { blob: best, quality: bestQuality, attempts: attempts, withinLimit: Boolean(best) };
  }
  function validateImageFile(file, maxBytes, maxCount, count) {
    var allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!file || !allowed.includes(file.type)) return { valid: false, reason: 'Pilih berkas JPG, PNG, atau WebP.' };
    if (file.size > maxBytes) return { valid: false, reason: 'Berkas melewati batas ukuran.' };
    if (count >= maxCount) return { valid: false, reason: 'Jumlah berkas melewati batas antrean.' };
    return { valid: true };
  }
  return { CONFIG: CONFIG, words: words, slugify: slugify, normalizeWeb: normalizeWeb, uniqueFilename: uniqueFilename, parseCsv: parseCsv, parseSheetCsv: parseSheetCsv, buildPrompt: buildPrompt, extractGeneratedOutput: extractGeneratedOutput, countParagraphWords: countParagraphWords, validateArticle: validateArticle, splitSentences: splitSentences, ngramSimilarity: ngramSimilarity, canonicalUrl: canonicalUrl, matchTargetUrl: matchTargetUrl, extractSerpPhrases: extractSerpPhrases, adapterFromMock: adapterFromMock, cropPlan: cropPlan, qualityUnderLimit: qualityUnderLimit, validateImageFile: validateImageFile };
});
