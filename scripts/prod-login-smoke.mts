import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.PROD_URL || 'https://hud-krypto-thug-solutions.vercel.app';

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));

  const loginRes = await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/opt/cursor/artifacts/hud-prod-login-1920.png', fullPage: false });

  const api = await page.evaluate(async (base) => {
    const r = await fetch(`${base}/api/github/repos`, { credentials: 'omit' });
    return { status: r.status };
  }, BASE);

  const real = errors.filter(
    (e) => !/favicon|Download the React DevTools|401 \(Unauthorized\)|Failed to load resource/i.test(e),
  );

  const report = {
    loginStatus: loginRes?.status() ?? 0,
    apiReposStatus: api.status,
    consoleErrors: real,
    hasPasswordField: (await page.locator('input[type="password"]').count()) > 0,
  };
  fs.writeFileSync('/opt/cursor/artifacts/hud-prod-smoke.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  process.exit(report.loginStatus === 200 && report.apiReposStatus === 401 && real.length === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
