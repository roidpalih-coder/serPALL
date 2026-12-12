const assert = require('node:assert/strict');
const core = require('../article-core');
const { validPublicHttps } = require('../api/proxy-allowlist');
const handler = require('../api/plagiarism');

async function main() {
  const adapter = core.adapterFromMock({ name: 'mock', fields: { unique: 'u', plagiarism: 'p', exact: 'matches', quota: 'remaining' } });
  assert.deepEqual(adapter.parse({ u: '91', p: 9, matches: ['one'], remaining: 12 }), { uniquePercent: 91, plagiarismPercent: 9, exactMatches: ['one'], paraphrased: [], sentences: [], similarUrls: [], quota: 12 });
  assert.equal(validPublicHttps('http://example.com'), false);
  delete process.env.ARTICLE_PROXY_ALLOWED_HOSTS;
  assert.equal(validPublicHttps('https://example.com'), false);
  process.env.ARTICLE_PROXY_ALLOWED_HOSTS = 'checker.example';
  assert.equal(validPublicHttps('https://api.checker.example/scan'), true);
  assert.equal(validPublicHttps('https://evil.test/'), false);
  const response = { statusCode: 0, body: null, status(n) { this.statusCode = n; return this; }, json(x) { this.body = x; return this; } };
  await handler({ method: 'POST', body: { endpoint: 'https://evil.test/check', text: 'private text', fields: { text: 'content' } } }, response);
  assert.equal(response.statusCode, 400, 'unknown hosts rejected before outbound request');
  assert.match(response.body.error, /host yang diizinkan/);
  delete process.env.ARTICLE_PROXY_ALLOWED_HOSTS;
  console.log('PLAGIARISM_ADAPTER_TESTS_PASSED');
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
