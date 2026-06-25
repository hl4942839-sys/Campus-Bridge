// Iteration screenshot harness — logs in, captures many pages (light + dark),
// reports horizontal overflow per page but does NOT throw (so a full sweep always completes).
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const OUT = path.resolve('shots');
const BASE = process.env.CB_BASE || 'http://localhost:4200';
const ONLY = process.env.CB_ONLY ? process.env.CB_ONLY.split(',') : null; // filter by name substring

// name, path, width, height, optional theme override
const PAGES = [
  ['forum-d',        '/forum',            1366, 900],
  ['forum-m',        '/forum',            390,  844],
  ['forum-dark-d',   '/forum',            1366, 900, 'dark'],
  ['postdetail-d',   '/forum/posts/1',    1366, 1000],
  ['postdetail-m',   '/forum/posts/1',    390,  900],
  ['courses-d',      '/courses',          1366, 900],
  ['courses-m',      '/courses',          390,  844],
  ['coursedetail-d', '/courses/1',        1366, 1000],
  ['coursedetail-dark-d', '/courses/1',   1366, 1000, 'dark'],
  ['profile-d',      '/profiles/1',       1366, 1000],
  ['profile-m',      '/profiles/1',       390,  900],
  ['chat-d',         '/chat',             1366, 860],
  ['chat-m',         '/chat',             390,  844],
  ['notif-d',        '/notifications',    1366, 860],
  ['notif-dark-d',   '/notifications',    1366, 860, 'dark'],
  ['admin-d',        '/admin',            1440, 950],
  ['admin-m',        '/admin',            390,  900],
  ['admin-users-d',  '/admin/users',      1440, 950],
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

// login
await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.fill('#loginUsername', 'admin');
await page.fill('#loginPassword', 'admin123456');
await page.click('.bridge-auth-submit');
await page.waitForURL(/\/forum/, { timeout: 20000 });
console.log('logged in OK');

// also grab the login page itself (logged-out look) in a fresh context at the end
for (const [name, p, w, h, theme] of PAGES) {
  if (ONLY && !ONLY.some((s) => name.includes(s))) continue;
  try {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' });
    await page.evaluate((t) => {
      document.documentElement.setAttribute('data-theme', t || 'light');
    }, theme);
    await page.waitForTimeout(700); // settle fonts + entrance anim
    const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    console.log(`${name.padEnd(18)} ${overflow > 2 ? '⚠ overflow ' + overflow + 'px' : 'ok'}`);
  } catch (e) {
    console.log(`${name.padEnd(18)} ✗ ${e.message.split('\n')[0]}`);
  }
}

// login page (logged out)
if (!ONLY || ONLY.some((s) => 'login'.includes(s))) {
  const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const p2 = await ctx2.newPage();
  try {
    await p2.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(900);
    await p2.screenshot({ path: path.join(OUT, 'login-d.png'), fullPage: true });
    await p2.setViewportSize({ width: 390, height: 844 });
    await p2.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await p2.waitForTimeout(900);
    await p2.screenshot({ path: path.join(OUT, 'login-m.png'), fullPage: true });
    console.log('login captured');
  } catch (e) { console.log('login ✗ ' + e.message.split('\n')[0]); }
  await ctx2.close();
}

await browser.close();
if (errors.length) console.log(`\n--- console errors (${errors.length}) ---\n` + [...new Set(errors)].slice(0, 12).join('\n'));
else console.log('\nno console errors');
