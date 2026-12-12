function allowedHosts(source = process.env.ARTICLE_PROXY_ALLOWED_HOSTS) {
  return (source || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
}
function validPublicHttps(urlString, hostSource) {
  try {
    const u = new URL(urlString), h = u.hostname.toLowerCase();
    if (u.protocol !== 'https:' || !h || u.username || u.password || h === 'localhost' || h.endsWith('.local') || h.endsWith('.localhost')) return false;
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(h)) { const p = h.split('.').map(Number); if (p[0] === 10 || p[0] === 127 || p[0] === 0 || p[0] >= 224 || p[0] === 192 && p[1] === 168 || p[0] === 172 && p[1] >= 16 && p[1] <= 31 || p[0] === 169 && p[1] === 254) return false; }
    return allowedHosts(hostSource).some((host) => h === host || h.endsWith('.' + host));
  } catch (_) { return false; }
}
module.exports = { validPublicHttps };
