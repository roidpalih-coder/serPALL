const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const port = 18767 + process.pid % 1000;
const cdpPort = 19231 + process.pid % 1000;
const profile = path.join(process.env.TEMP, 'serpall-about-' + Date.now());
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const server = http.createServer((req, res) => {
    const requested = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = path.resolve(root, requested === '/' ? 'index.html' : requested.slice(1));
    if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403); res.end(); return; }
    try {
      const content = fs.readFileSync(file);
      res.writeHead(200, { 'Content-Type': file.endsWith('.js') ? 'application/javascript' : 'text/html' });
      res.end(content);
    } catch (_) { if (!res.headersSent) res.writeHead(404); res.end(); }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  fs.mkdirSync(profile, { recursive: true });
  const chrome = spawn(chromePath, ['--headless=new', '--disable-gpu', '--no-sandbox', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let version;
    for (let i = 0; i < 80; i++) {
      try { version = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); break; } catch (_) { await sleep(100); }
    }
    assert.ok(version, 'Chrome CDP starts');
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    ws = new WebSocket(targets[0].webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
    let id = 0;
    const pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (!msg.id || !pending.has(msg.id)) return;
      const callback = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? callback.reject(new Error(msg.error.message)) : callback.resolve(msg.result);
    });
    const send = (method, params = {}) => {
      const n = ++id;
      ws.send(JSON.stringify({ id: n, method, params }));
      return new Promise((resolve, reject) => pending.set(n, { resolve, reject }));
    };
    const evaluate = async (expression) => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
    for (let i = 0; i < 80 && !await evaluate(`Boolean(document.querySelectorAll('#apiKeyLinksList a').length === 2)`); i++) await sleep(100);

    assert.equal(await evaluate(`!document.getElementById('toggleSidebarBtn')`), true);
    const keyLinks = await evaluate(`Array.from(document.querySelectorAll('#apiKeyLinksList a')).map(a => [a.textContent.trim().replace(' (membuka tab baru)', ''), a.href, a.target, a.rel, a.querySelector('.sr-only') && a.querySelector('.sr-only').textContent])`);
    assert.deepEqual(keyLinks, [
      ['Serper.dev', 'https://serper.dev/api-keys', '_blank', 'noopener noreferrer', ' (membuka tab baru)'],
      ['SerpApi', 'https://serpapi.com/manage-api-key', '_blank', 'noopener noreferrer', ' (membuka tab baru)']
    ]);
    assert.equal(await evaluate(`document.querySelectorAll('#apiKeyLinksList > div').length === 2 && document.querySelectorAll('#apiKeyLinksList a').length === 2`), true);
    assert.equal(await evaluate(`document.querySelector('#apiKeyLinksList').textContent.includes('Dipilih') && document.querySelector('#apiKeyLinksList').textContent.includes('2.500 query gratis saat daftar')`), true);
    const colors = await evaluate(`(() => { const link=document.querySelector('#apiKeyLinksList a'); const label=document.querySelector('#apiKeyLinksList span:not(.sr-only)'); const old=document.documentElement.dataset.theme; document.documentElement.dataset.theme='light'; const light=getComputedStyle(link).color; const lightLabel=getComputedStyle(label).color; document.documentElement.dataset.theme='dark'; const dark=getComputedStyle(link).color; document.documentElement.dataset.theme=old; return {light,lightLabel,dark}; })()`);
    assert.equal(colors.light, 'rgb(0, 0, 0)');
    assert.equal(colors.lightLabel, 'rgb(107, 107, 107)');
    assert.equal(colors.dark, 'rgb(255, 255, 255)');
    await evaluate(`document.getElementById('providerSelect').value='demo'; document.getElementById('providerSelect').dispatchEvent(new Event('change',{bubbles:true}))`);
    assert.equal(await evaluate(`!document.getElementById('apiKeyGroup').classList.contains('hidden') === false && !document.querySelector('#apiKeyLinksList').textContent.includes('Dipilih')`), true);
    await evaluate(`document.getElementById('providerSelect').value='serpapi'; document.getElementById('providerSelect').dispatchEvent(new Event('change',{bubbles:true}))`);
    assert.equal(await evaluate(`document.querySelector('#apiKeyLinksList').innerText.includes('Dipilih') && document.querySelector('#apiKeyLinksList').innerText.indexOf('Dipilih') > document.querySelector('#apiKeyLinksList').innerText.indexOf('SerpApi')`), true);
    const sidebar = await evaluate(`(() => {
      const open = document.getElementById('openSidebarBtn');
      document.getElementById('collapseSidebarBtn').click();
      const collapsed = document.getElementById('controlSidebar').classList.contains('hidden') && !open.classList.contains('hidden') && document.activeElement === open;
      open.click();
      return { collapsed, opened: !document.getElementById('controlSidebar').classList.contains('hidden') && open.classList.contains('hidden'), focus: document.activeElement.id };
    })()`);
    assert.deepEqual(sidebar, { collapsed: true, opened: true, focus: 'formHeading' });

    await evaluate(`document.getElementById('aboutBtn').click()`);
    const details = await evaluate(`(() => {
      const modal = document.getElementById('aboutModal');
      return { visible: !modal.classList.contains('hidden'), overflow: document.body.style.overflow,
        links: Array.from(modal.querySelectorAll('#aboutLinks a')).map(a => [a.textContent, a.href, a.target, a.rel]),
        focusInside: modal.contains(document.activeElement) };
    })()`);
    assert.equal(details.visible, true);
    assert.equal(details.overflow, 'hidden');
    assert.equal(details.focusInside, true);
    assert.deepEqual(details.links, [
      ['roidpalih-coder', 'https://github.com/roidpalih-coder/', '_blank', 'noopener noreferrer'],
      ['@rdfllh__', 'https://instagram.com/rdfllh__/', '_blank', 'noopener noreferrer'],
      ['@pallnggolekmochaaa', 'https://www.tiktok.com/@pallnggolekmochaaa', '_blank', 'noopener noreferrer'],
      ['roidpalih@gmail.com', 'mailto:roidpalih@gmail.com', '', '']
    ]);
    assert.equal(await evaluate(`document.querySelector('#aboutModal > div').getBoundingClientRect().width <= 480`), true);
    assert.deepEqual(await evaluate(`(() => { const html=document.documentElement; const panel=document.querySelector('#aboutModal > div'); html.dataset.theme='light'; const light=getComputedStyle(panel); const l=[light.backgroundColor,light.borderTopColor]; html.dataset.theme='dark'; const dark=getComputedStyle(panel); const d=[dark.backgroundColor,dark.borderTopColor]; html.dataset.theme='light'; return {l,d}; })()`), { l: ['rgb(255, 255, 255)', 'rgb(0, 0, 0)'], d: ['rgb(0, 0, 0)', 'rgb(255, 255, 255)'] });

    await evaluate(`document.getElementById('aboutCreatorName').focus(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))`);
    assert.equal(await evaluate(`document.activeElement.id === 'aboutCloseBtn'`), true, 'Shift+Tab wraps to last dialog control');
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))`);
    assert.equal(await evaluate(`document.activeElement.textContent.trim() === 'roidpalih-coder'`), true, 'Tab wraps to first dialog control');

    await evaluate(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: text => { window.copiedEmail = text; return Promise.resolve(); } } }); document.getElementById('copyEmailBtn').click()`);
    await sleep(50);
    assert.equal(await evaluate(`window.copiedEmail === 'roidpalih@gmail.com' && document.getElementById('toastContainer').textContent.includes('Email disalin')`), true);
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    assert.equal(await evaluate(`document.getElementById('aboutModal').classList.contains('hidden') && document.activeElement.id === 'aboutBtn' && document.body.style.overflow === ''`), true);

    await evaluate(`document.getElementById('aboutBtn').click(); document.getElementById('aboutModal').click()`);
    assert.equal(await evaluate(`document.getElementById('aboutModal').classList.contains('hidden') && document.activeElement.id === 'aboutBtn'`), true, 'Backdrop closes dialog');
    await evaluate(`document.getElementById('aboutBtn').click(); document.getElementById('aboutCloseBtn').click()`);
    assert.equal(await evaluate(`document.getElementById('aboutModal').classList.contains('hidden') && document.activeElement.id === 'aboutBtn'`), true, 'Close button restores focus');

    await evaluate(`(() => { document.getElementById('providerSelect').value='demo'; document.getElementById('providerSelect').dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('domainInput').value='example.com'; document.getElementById('domainInput').dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('depthSelect').value='100'; document.getElementById('depthSelect').dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('keywordsInput').value=Array.from({length:101},(_,i)=>'kw '+i).join('\\n'); document.getElementById('keywordsInput').dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('startCheckBtn').click(); })()`);
    await sleep(300);
    assert.equal(await evaluate(`!document.getElementById('confirmModal').classList.contains('hidden')`), true, 'Existing confirmation opens');
    await evaluate(`document.getElementById('aboutBtn').click()`);
    assert.equal(await evaluate(`document.getElementById('aboutModal').classList.contains('hidden')`), true, 'About does not overlap confirmation');
    await evaluate(`document.getElementById('confirmCancelBtn').click()`);
    assert.equal(await evaluate(`document.getElementById('confirmModal').classList.contains('hidden')`), true, 'Existing confirmation still closes');

    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
    await sleep(500);
    assert.equal(await evaluate(`document.getElementById('controlSidebar').classList.contains('hidden') && !document.getElementById('openSidebarBtn').classList.contains('hidden') && document.getElementById('openSidebarBtn').getAttribute('aria-expanded') === 'false' && document.documentElement.scrollWidth <= innerWidth`), true, 'Mobile starts collapsed without horizontal page overflow');
    await evaluate(`document.getElementById('openSidebarBtn').click(); document.getElementById('providerSelect').value='demo'; document.getElementById('providerSelect').dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('domainInput').value='example.com'; document.getElementById('domainInput').dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('keywordsInput').value='test keyword'; document.getElementById('keywordsInput').dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('depthSelect').value='10'; document.getElementById('depthSelect').dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('startCheckBtn').click()`);
    await sleep(1100);
    assert.equal(await evaluate(`document.getElementById('runStatusBadge').textContent.trim() === 'Selesai'`), true, 'Opened mobile form runs in Demo');
    await evaluate(`document.getElementById('aboutBtn').click()`);
    assert.equal(await evaluate(`document.querySelector('#aboutModal > div').getBoundingClientRect().width <= innerWidth - 32 && document.documentElement.scrollWidth <= innerWidth`), true, 'Dialog and demo header fit 375px viewport');
    await evaluate(`document.getElementById('aboutModal').click()`);
    console.log('ABOUT_DIALOG_TESTS_PASSED');
  } finally {
    if (ws) ws.close();
    chrome.kill();
    server.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
