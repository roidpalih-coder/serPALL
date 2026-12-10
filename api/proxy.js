const ALLOWED = {
  serper: 'https://google.serper.dev/search',
  serpapi: 'https://serpapi.com/search.json'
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
  if (!base || typeof apiKey !== 'string' || !apiKey.trim() || !params || typeof params !== 'object') {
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
        body: JSON.stringify(params)
      });
    } else {
      const qs = new URLSearchParams({
        engine: 'google',
        ...params,
        api_key: apiKey.trim()
      });
      upstream = await fetch(`${base}?${qs.toString()}`);
    }

    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  } catch {
    return res.status(502).json({ error: 'Gagal menghubungi penyedia API' });
  }
}
