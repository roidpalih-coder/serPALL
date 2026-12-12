const assert = require('node:assert/strict');
const app = require('../app');
const core = require('../article-core');

async function main() {
  const originalFetch = global.fetch;
  try {
    const calls = [];
    global.fetch = async (input) => {
      const page = Number(new URL(input).searchParams.get('page')); calls.push(page);
      return { ok: true, status: 200, json: async () => ({ organic_results: [
        { link: 'https://target.example/other-article/' },
        { link: 'https://target.example/published/?utm_source=test' }
      ] }) };
    };
    const found = await app.checkKeyword({ provider: 'searchapi', apiKey: 'mock', keyword: 'target query', domain: 'target.example', targetUrl: 'https://www.target.example/published/', gl: 'id', hl: 'id', depth: 10, delayMs: 0 });
    assert.equal(core.canonicalUrl(found.url), core.canonicalUrl('https://target.example/published/'));
    assert.equal(found.rank, 2);
    assert.deepEqual(calls, [1]);
    console.log('PUBLISH_TARGET_TESTS_PASSED');
  } finally { global.fetch = originalFetch; }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
