const DEFAULT_HOSTS = ['grosirmesin.com'];
const MAX_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 3;

function allowedHosts(publication = false) {
  const source = publication ? process.env.PUBLICATION_PREVIEW_HOSTS : process.env.REFERENCE_ALLOWED_HOSTS;
  return (source || DEFAULT_HOSTS.join(','))
    .split(',').map((host) => host.trim().toLowerCase()).filter(Boolean);
}
function isPublicHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === '::1' || host === '::') return false;
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) {
    const octets = host.split('.').map(Number);
    if (octets.some((n) => n > 255) || octets[0] === 10 || octets[0] === 127 || octets[0] === 0 || octets[0] >= 224) return false;
    if (octets[0] === 169 && octets[1] === 254 || octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31 || octets[0] === 192 && octets[1] === 168) return false;
  }
  return true;
}
function hostAllowed(hostname, list) {
  return list.some((host) => hostname === host || hostname.endsWith('.' + host));
}
function extractText(html) {
  return String(html).replace(/<(script|style|nav|footer|header|aside|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(br|\/p|\/h[1-6]|\/div|\/li)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
async function readLimited(response) {
  const len = Number(response.headers.get('content-length'));
  if (len > MAX_BYTES) throw new Error('Halaman melebihi batas 1 MB.');
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  let size = 0, chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel(); throw new Error('Halaman melebihi batas 1 MB.'); }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}
async function fetchPage(inputUrl, fetchImpl = fetch, publication = false) {
  const allow = allowedHosts(publication);
  let url;
  try { url = new URL(inputUrl); } catch (_) { throw new Error('URL referensi tidak valid.'); }
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    if (url.username || url.password || !['http:', 'https:'].includes(url.protocol) || !isPublicHost(url.hostname) || !hostAllowed(url.hostname.toLowerCase(), allow)) throw new Error('Host referensi tidak diizinkan.');
    const response = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { Accept: 'text/html' } });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (redirects === MAX_REDIRECTS) throw new Error('Terlalu banyak pengalihan.');
      const location = response.headers.get('location');
      if (!location) throw new Error('Pengalihan tanpa alamat tujuan.');
      url = new URL(location, url); continue;
    }
    if (!response.ok) throw new Error('Halaman referensi membalas HTTP ' + response.status + '.');
    const contentType = response.headers.get('content-type') || '';
    if (!/text\/html/i.test(contentType)) throw new Error('Halaman bukan HTML.');
    return { url: url.href, text: extractText(await readLimited(response)) };
  }
  throw new Error('Pengambilan halaman gagal.');
}
async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (_) { return res.status(400).json({ error: 'Format JSON tidak valid.' }); } }
  if (!body || typeof body.url !== 'string') return res.status(400).json({ error: 'URL wajib diisi.' });
  try { return res.status(200).json(await fetchPage(body.url, fetch, body.publication === true)); }
  catch (error) { return res.status(400).json({ error: error.name === 'TimeoutError' ? 'Pengambilan halaman timeout.' : error.message }); }
}
module.exports = handler;
module.exports.fetchPage = fetchPage;
module.exports.extractText = extractText;
module.exports.isPublicHost = isPublicHost;
module.exports.hostAllowed = hostAllowed;
