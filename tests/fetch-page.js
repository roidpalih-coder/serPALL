const assert = require('node:assert/strict');
const { fetchPage, isPublicHost, extractText } = require('../api/fetch-page');

async function main() {
  assert.equal(isPublicHost('127.0.0.1'), false);
  assert.equal(isPublicHost('192.168.1.2'), false);
  assert.equal(isPublicHost('example.com'), true);
  assert.equal(extractText('<nav>menu</nav><p>Text &amp; body</p><script>secret</script>'), 'Text & body');
  const old = process.env.REFERENCE_ALLOWED_HOSTS, oldPublication = process.env.PUBLICATION_PREVIEW_HOSTS;
  process.env.REFERENCE_ALLOWED_HOSTS = 'example.com';
  process.env.PUBLICATION_PREVIEW_HOSTS = 'publisher.example';
  try {
    const result = await fetchPage('https://example.com/a', async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'text/html' }), body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('<p>ok</p>')); c.close(); } }) }));
    assert.equal(result.text, 'ok');
    await assert.rejects(fetchPage('https://publisher.example/post', async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'text/html' }), text: async () => '<p>published</p>' })), /Host referensi/);
    assert.equal((await fetchPage('https://publisher.example/post', async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'text/html' }), text: async () => '<p>published</p>' }), true)).text, 'published');
    await assert.rejects(fetchPage('https://127.0.0.1/', async () => { throw new Error('must not fetch'); }), /Host referensi/);
  } finally { if (old === undefined) delete process.env.REFERENCE_ALLOWED_HOSTS; else process.env.REFERENCE_ALLOWED_HOSTS = old; if (oldPublication === undefined) delete process.env.PUBLICATION_PREVIEW_HOSTS; else process.env.PUBLICATION_PREVIEW_HOSTS = oldPublication; }
  console.log('FETCH_PAGE_TESTS_PASSED');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
