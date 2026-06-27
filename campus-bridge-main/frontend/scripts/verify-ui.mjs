import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve('..');
const OUT_DIR = path.join(ROOT, 'docs', 'verification', 'screenshots');
const BASE_URL = process.env.CAMPUS_BRIDGE_BASE_URL || 'http://localhost:4200';

const checks = [
  { name: 'forum-desktop', path: '/forum', viewport: { width: 1366, height: 768 }, title: /校园论坛|论坛/ },
  { name: 'forum-mobile', path: '/forum', viewport: { width: 390, height: 844 }, title: /校园论坛|论坛/ },
  { name: 'search-desktop', path: '/search?q=数据库', viewport: { width: 1366, height: 768 }, title: /搜索|校园内容/ },
  { name: 'search-mobile', path: '/search?q=数据库', viewport: { width: 390, height: 844 }, title: /搜索|校园内容/ },
  { name: 'courses-desktop', path: '/courses', viewport: { width: 1366, height: 768 }, title: /课程评价/ },
  { name: 'courses-mobile', path: '/courses', viewport: { width: 390, height: 844 }, title: /课程评价/ },
  { name: 'chat-desktop', path: '/chat', viewport: { width: 1366, height: 768 }, title: /好友聊天/ },
  { name: 'chat-mobile', path: '/chat', viewport: { width: 390, height: 844 }, title: /好友聊天/ },
  { name: 'notifications-desktop', path: '/notifications', viewport: { width: 1366, height: 768 }, title: /互动通知/ },
  { name: 'notifications-mobile', path: '/notifications', viewport: { width: 390, height: 844 }, title: /互动通知/ },
  { name: 'profile-desktop', path: '/profiles/me', viewport: { width: 1366, height: 768 }, title: /\S+/ },
  { name: 'profile-mobile', path: '/profiles/me', viewport: { width: 390, height: 844 }, title: /\S+/ },
  { name: 'admin-desktop', path: '/admin', viewport: { width: 1366, height: 768 }, title: /管理后台|数据总览/ },
  { name: 'admin-mobile', path: '/admin', viewport: { width: 390, height: 844 }, title: /管理后台|数据总览/ },
];

await mkdir(OUT_DIR, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await context.newPage();
const consoleErrors = [];

page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(message.text());
});

await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
await page.fill('#loginUsername', 'admin');
await page.fill('#loginPassword', 'admin123456');
await page.click('.bridge-auth-submit');
await page.waitForURL(/\/forum/, { timeout: 15000 });

const token = await page.evaluate(() => localStorage.getItem('campusBridgeAccessToken'));
if (!token) throw new Error('JWT access token was not stored after login.');

for (const item of checks) {
  await page.setViewportSize(item.viewport);
  await page.goto(`${BASE_URL}${item.path}`, { waitUntil: 'networkidle' });
  await page.waitForLoadState('domcontentloaded');
  const titleText = await page.locator('h1').first().textContent({ timeout: 10000 });
  if (!item.title.test(titleText || '')) {
    throw new Error(`${item.name}: expected title ${item.title}, got "${titleText}"`);
  }
  const overflow = await page.evaluate(() => {
    const documentWidth = document.documentElement.scrollWidth;
    const viewportWidth = window.innerWidth;
    return Math.max(0, documentWidth - viewportWidth);
  });
  if (overflow > 2) {
    throw new Error(`${item.name}: page has ${overflow}px horizontal overflow.`);
  }
  await page.screenshot({ path: path.join(OUT_DIR, `${item.name}.png`), fullPage: true });
  console.log(`verified ${item.name}`);
}

await browser.close();

if (consoleErrors.length) {
  throw new Error(`Browser console errors:\n${consoleErrors.join('\n')}`);
}

console.log(`UI verification complete. Screenshots: ${OUT_DIR}`);
