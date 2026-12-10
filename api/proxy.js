const ALLOWED = {
  serper: 'https://google.serper.dev/search',
  serpapi: 'https://serpapi.com/search.json',
  searchapi: 'https://www.searchapi.io/api/v1/search',
  scrapingdog: 'https://api.scrapingdog.com/google/'
};

const PARAMS = {
  serper: ['q', 'gl', 'hl', 'num', 'page'],
  serpapi: ['engine', 'q', 'gl', 'hl', 'num', 'start'],
  searchapi: ['engine', 'q', 'gl', 'hl', 'page'],
  scrapingdog: ['query', 'country', 'language', 'page']
};

export default async function handler(req, res) {
  if (req.method === 'GET' || req.method === 'HEAD') {
    return res.status(200).json({ ok: true, proxy: true });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch {
      return res.status(400).json({ error: 'Format JSON tidak valid' });
    }
  }

  const { provider, apiKey, params } = body || {};
  const base = ALLOWED[provider];
  if (!base || typeof apiKey !== 'string' || !apiKey.trim() || !params || typeof params !== 'object' || Array.isArray(params)) {
    return res.status(400).json({ error: 'Permintaan tidak valid' });
  }
  const safeParams = Object.fromEntries(PARAMS[provider].filter((key) => params[key] !== undefined).map((key) => [key, params[key]]));
  if (provider === 'searchapi' || provider === 'serpapi') safeParams.engine = 'google';
  if ((provider === 'searchapi' || provider === 'serper') && typeof safeParams.q !== 'string' || provider === 'scrapingdog' && typeof safeParams.query !== 'string') {
    return res.status(400).json({ error: 'Permintaan tidak valid' });
  }

  try {
    let upstream;
    if (provider === 'serper') {
      upstream = await fetch(base, {
        method: 'POST',
        headers: {
          'X-API-KEY': apiKey.trim(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(safeParams)
      });
    } else if (provider === 'serpapi') {
      const qs = new URLSearchParams({
        ...safeParams,
        api_key: apiKey.trim()
      });
      upstream = await fetch(`${base}?${qs.toString()}`);
    } else {
      const qs = new URLSearchParams({ ...safeParams, api_key: apiKey.trim() });
      upstream = await fetch(`${base}?${qs.toString()}`);
    }

    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  } catch {
    return res.status(502).json({ error: 'Gagal menghubungi penyedia API' });
  }
}
