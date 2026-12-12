const { validPublicHttps } = require('./proxy-allowlist');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { return res.status(400).json({ error: 'Format JSON tidak valid.' }); } }
  const { endpoint, token, text, fields } = body || {};
  const hostAllowlist = process.env.ARTICLE_PLAGIARISM_HOSTS || '';
  if (!endpoint || !validPublicHttps(endpoint, hostAllowlist) || typeof text !== 'string' || !text.trim() || text.length > 200000 || !fields || typeof fields !== 'object' || typeof fields.text !== 'string' || !fields.text.trim()) return res.status(400).json({ error: 'Profil tidak valid. Endpoint harus HTTPS dengan host yang diizinkan; field teks wajib; teks maksimal 200.000 karakter.' });
  const hosts = hostAllowlist.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  let host; try { host = new URL(endpoint).hostname.toLowerCase(); } catch (_) { host = ''; }
  if (!hosts.some((allowed) => host === allowed || host.endsWith('.' + allowed))) return res.status(403).json({ error: 'Host checker belum diizinkan. Konfigurasikan ARTICLE_PLAGIARISM_HOSTS dari dokumentasi resmi.' });
  const payload = {};
  if (typeof fields.text === 'string') payload[fields.text] = text;
  if (typeof fields.excludeUrls === 'string' && Array.isArray(body.excludeUrls)) payload[fields.excludeUrls] = body.excludeUrls;
  if (typeof fields.token === 'string' && token) payload[fields.token] = token;
  try {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
    let response;
    try { response = await fetch(endpoint, { method: 'POST', redirect: 'error', signal: controller.signal, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(payload) }); }
    finally { clearTimeout(timer); }
    const raw = await response.text();
    if (raw.length > 1024 * 1024) return res.status(502).json({ error: 'Respons checker melewati batas 1 MB.' });
    let data; try { data = JSON.parse(raw); } catch (_) { return res.status(502).json({ error: 'Respons checker bukan JSON.' }); }
    return res.status(response.status).json(data);
  } catch (error) { return res.status(error.name === 'AbortError' ? 504 : 502).json({ error: error.name === 'AbortError' ? 'Checker timeout.' : 'Gagal menghubungi checker.' }); }
};
