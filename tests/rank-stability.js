const assert = require('node:assert/strict');
const app = require('../app');

async function main() {
  const originalFetch = global.fetch;
  try {
    assert.equal(app.canonicalUrl('https://WWW.Example.com/path///?utm_source=x&keep=1#frag'), 'https://example.com/path?keep=1');
    let pageCalls = [];
    global.fetch = async (input) => {
      const page = Number(new URL(input).searchParams.get('page'));
      pageCalls.push(page);
      const organic = page === 1
        ? Array.from({ length: 10 }, (_, i) => ({ link: 'https://other.example/p' + i }))
        : [{ link: 'https://www.other.example/p0?utm_campaign=dup' }, { link: 'https://target.example/item' }];
      return { ok: true, status: 200, json: async () => ({ organic_results: organic }) };
    };
    const ranked = await app.checkKeyword({ provider: 'searchapi', apiKey: 'test', keyword: 'query', domain: 'target.example', gl: 'id', hl: 'id', depth: 20, delayMs: 0 });
    assert.equal(ranked.rank, 11);
    assert.equal(ranked.page, 2);
    assert.equal(ranked.foundOnPage, 2);
    assert.equal(ranked.meta.scanned, 11);
    pageCalls = [];
    const exactTarget = await app.checkKeyword({ provider: 'searchapi', apiKey: 'test', keyword: 'query', domain: 'target.example', targetUrl: 'https://target.example/not-ranked', gl: 'id', hl: 'id', depth: 20, delayMs: 0 });
    assert.equal(exactTarget.rank, null, 'target URL mismatch must not count as indexed');
    assert.deepEqual(pageCalls, [1, 2]);

    global.fetch = async (input) => {
      const page = Number(new URL(input).searchParams.get('page'));
      const organic = page === 1
        ? Array.from({ length: 8 }, (_, i) => ({ link: 'https://short.example/p' + i }))
        : [{ link: 'https://target.example/item' }];
      return { ok: true, status: 200, json: async () => ({ organic_results: organic }) };
    };
    const shortPage = await app.checkKeyword({ provider: 'searchapi', apiKey: 'test', keyword: 'short', domain: 'target.example', gl: 'id', hl: 'id', depth: 20, delayMs: 0 });
    assert.equal(shortPage.rank, 9);
    assert.equal(shortPage.page, 2);

    let emptyCalls = 0;
    let ticks = 0;
    global.fetch = async () => {
      emptyCalls++;
      return { ok: true, status: 200, json: async () => ({ organic_results: [] }) };
    };
    await assert.rejects(app.checkKeyword({ provider: 'searchapi', apiKey: 'test', keyword: 'empty', domain: 'target.example', gl: 'id', hl: 'id', depth: 10, delayMs: 0, onRequestTick: () => ticks++ }), (error) => error.errorType === 'empty');
    assert.equal(emptyCalls, 3);
    assert.equal(ticks, 3);

    let transientCalls = 0;
    global.fetch = async () => {
      transientCalls++;
      return { ok: true, status: 200, json: async () => ({ organic_results: transientCalls === 1 ? [] : [{ link: 'https://target.example/recovered' }] }) };
    };
    const recovered = await app.checkKeyword({ provider: 'searchapi', apiKey: 'test', keyword: 'recover', domain: 'target.example', gl: 'id', hl: 'id', depth: 10, delayMs: 0 });
    assert.equal(recovered.rank, 1);
    assert.equal(recovered.meta.retries, 1);
    assert.equal(transientCalls, 2);

    global.fetch = async (input) => {
      const page = Number(new URL(input).searchParams.get('page'));
      return { ok: true, status: 200, json: async () => ({ organic_results: page === 1 ? Array.from({ length: 8 }, (_, i) => ({ link: 'https://other.example/p' + i })) : [] }) };
    };
    const ended = await app.checkKeyword({ provider: 'searchapi', apiKey: 'test', keyword: 'early', domain: 'target.example', gl: 'id', hl: 'id', depth: 30, delayMs: 0 });
    assert.equal(ended.rank, null);
    assert.equal(ended.meta.endedEarly, true);
    assert.equal(ended.meta.scanned, 8);
    assert.deepEqual(ended.meta.pageSizes, [8, 0]);

    global.fetch = async (input) => {
      const page = Number(new URL(input).searchParams.get('page'));
      const organic = page === 1 ? Array.from({ length: 10 }, (_, i) => ({ link: 'https://other.example/p' + i })) : [{ link: 'https://target.example/item' }];
      return { ok: true, status: 200, json: async () => ({ organic_results: organic }) };
    };
    const beyondDepth = await app.checkKeyword({ provider: 'searchapi', apiKey: 'test', keyword: 'deep', domain: 'target.example', gl: 'id', hl: 'id', depth: 10, delayMs: 0 });
    assert.equal(beyondDepth.rank, null);
    assert.equal(beyondDepth.meta.scanned, 10);

    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ organic_results: [{ title: 'tanpa link' }, { link: 'https://target.example/valid' }] }) });
    const missingLink = await app.checkKeyword({ provider: 'searchapi', apiKey: 'test', keyword: 'link', domain: 'target.example', gl: 'id', hl: 'id', depth: 10, delayMs: 0 });
    assert.equal(missingLink.rank, 1);

    const stability = app.applyRankStability([
      { results: [{ keyword: 'kw', rank: 7 }] },
      { results: [{ keyword: 'kw', rank: 12 }] },
      { results: [{ keyword: 'kw', rank: null }] },
      { results: [{ keyword: 'kw', rank: 8 }] },
      { results: [{ keyword: 'kw', rank: 31 }] }
    ]).get('kw');
    assert.equal(stability.unstable, true);
    assert.equal(stability.title, 'Peringkat 5 run terakhir: 31, 8, -, 12, 7');

    const metrics = app.computeStats([{ keyword: 'bad', rank: null, error: 'empty' }], null);
    assert.equal(metrics.curr.notFound, 0);
    assert.equal(app.computeDistribution([{ keyword: 'bad', rank: null, error: 'empty' }]).not_found, 0);
    const csv = app.buildCsvString([{ keyword: 'q', rank: 9, page: 2, foundOnPage: 2, meta: { scanned: 9 }, unstable: true }], { at: 0 }, new Map());
    assert.match(csv, /halaman_api,dipindai,tidak_stabil/);
    assert.match(csv, /,2,9,ya,/);

    const storageKey = 'serp_runs:old.example:id';
    app.storageSet(storageKey, JSON.stringify([{ id: 'old', domain: 'old.example', gl: 'id', depth: 10, results: [{ keyword: 'old', rank: 3, page: 1 }] }]));
    const oldRuns = app.loadRuns('old.example', 'id');
    assert.equal(oldRuns[0].results[0].rank, 3);
    assert.equal(oldRuns[0].results[0].foundOnPage, null);
    console.log('RANK_STABILITY_TESTS_PASSED');
  } finally { global.fetch = originalFetch; }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
