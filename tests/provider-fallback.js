const assert = require('node:assert/strict');
const app = require('../app');

async function main() {
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (input) => {
    const url = new URL(input);
    calls.push(url);
    if (url.hostname === 'www.searchapi.io') {
      return { ok: false, status: 402, json: async () => ({ error: 'Insufficient credits' }) };
    }
    assert.equal(url.hostname, 'api.scrapingdog.com');
    assert.equal(url.searchParams.get('api_key'), 'dog-test-key');
    assert.equal(url.searchParams.get('page'), '0');
    return {
      ok: true,
      status: 200,
      json: async () => ({ organic_results: [{ link: 'https://www.example.com/' }] })
    };
  };

  try {
    const result = await app.checkKeywordWithFallback({
      provider: 'searchapi',
      providerKeys: { searchapi: 'search-test-key', scrapingdog: 'dog-test-key' },
      fallbackEnabled: true,
      keyword: 'test query',
      domain: 'example.com',
      gl: 'id',
      hl: 'id',
      depth: 10,
      delayMs: 0
    });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].searchParams.get('api_key'), 'search-test-key');
    assert.equal(result.rank, 1);
    assert.equal(result.source, 'scrapingdog');
    assert.equal(result.usedFallback, true);
    assert.deepEqual(result.sources, ['searchapi', 'scrapingdog']);
    assert.deepEqual(result.providerFailures.map(({ provider, errorType }) => [provider, errorType]), [['searchapi', 'fatal']]);
  } finally {
    global.fetch = originalFetch;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
