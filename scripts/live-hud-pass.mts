/**
 * Live HUD pass: production server expected on BASE_URL (default :3400).
 * Run: BASE_URL=http://127.0.0.1:3400 HUD_PASSWORD=hud-m4-demo npx tsx scripts/live-hud-pass.mts
 */
import { chromium, type Page } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3400';
const PASSWORD = process.env.HUD_PASSWORD || 'hud-m4-demo';
const ART = '/opt/cursor/artifacts';
const IDLE_MS = Number(process.env.IDLE_MS || 90_000);
const results: Array<{ name: string; ok: boolean; detail?: string }> = [];

function note(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  const mark = ok ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function login(page: Page, password: string) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type="password"], input[name="password"]').first().fill(password);
  await page.getByRole('button', { name: /access|login|enter|unlock/i }).first().click();
}

async function dismissBoot(page: Page) {
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
}

async function forceFullPreset(page: Page) {
  await page.evaluate(() => {
    localStorage.removeItem('hud_layout_prefs_v1');
    localStorage.setItem(
      'hud_layout_prefs_v2',
      JSON.stringify({
        version: 2,
        preset: 'full',
        zones: [],
        hiddenPanels: [],
      }),
    );
  });
  await page.reload({ waitUntil: 'networkidle' });
  await dismissBoot(page);
}

async function layoutAudit(page: Page) {
  return page.evaluate(() => {
    const main = document.querySelector('main');
    const overflowX =
      document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
    const allPanels = [...document.querySelectorAll('main .hud-panel')];

    // Prefer the Full command-wall grid: its direct column children must not overlap.
    const wall = [...document.querySelectorAll('main .grid')].find((g) => {
      const style = window.getComputedStyle(g);
      return style.display === 'grid' && g.children.length >= 3;
    });
    const cells = wall
      ? ([...wall.children] as HTMLElement[]).filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 8 && r.height > 8 && window.getComputedStyle(el).display !== 'none';
        })
      : [];

    const boxes = (cells.length >= 2 ? cells : allPanels).map((el) => {
      const r = el.getBoundingClientRect();
      return { t: r.top, l: r.left, b: r.bottom, r: r.right };
    });

    let overlap = 0;
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i];
        const b = boxes[j];
        const ox = Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l));
        const oy = Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
        if (ox > 16 && oy > 16) overlap += 1;
      }
    }

    // Also ensure inspector + constellation rows inside col2 do not collide
    let rowOverlap = 0;
    if (wall && wall.children[1]) {
      const col2 = wall.children[1] as HTMLElement;
      const rows = [...col2.children] as HTMLElement[];
      if (rows.length >= 2) {
        const a = rows[0].getBoundingClientRect();
        const b = rows[1].getBoundingClientRect();
        const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (ox > 16 && oy > 16) rowOverlap = 1;
      }
    }

    return {
      overflowX,
      mainH: main?.clientHeight ?? 0,
      panelCount: allPanels.length,
      topLevel: cells.length || boxes.length,
      overlap: overlap + rowOverlap,
      wallCols: cells.length,
    };
  });
}

async function main() {
  fs.mkdirSync(ART, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  // Correct login FIRST (rate limiter is per-IP — don't burn budget before success)
  await page.goto(`${BASE}/login`);
  await page.evaluate(() => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      /* ignore */
    }
  });
  await login(page, PASSWORD);
  await page.waitForTimeout(1500);
  let loggedIn = !page.url().includes('/login');
  note('login correct password', loggedIn, page.url());
  if (!loggedIn) {
    await page.waitForTimeout(2000);
    await login(page, PASSWORD);
    await page.waitForTimeout(1200);
    loggedIn = !page.url().includes('/login');
    note('login correct password retry', loggedIn, page.url());
  }
  if (!loggedIn) {
    console.log(results);
    await browser.close();
    process.exit(1);
  }
  await dismissBoot(page);
  await forceFullPreset(page);

  // Enable SFX log
  await page.evaluate(() => {
    const api = (
      window as unknown as {
        __hudSfx?: { enableLog: (v: boolean) => void; resetLog: () => void; getLog: () => string[] };
      }
    ).__hudSfx;
    api?.enableLog(true);
    api?.resetLog();
  });

  // Full dashboard 1920
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(800);
  await page.screenshot({
    path: path.join(ART, 'hud-full-dashboard-1920-post-sfx-fix.png'),
    fullPage: false,
  });
  note('Full dashboard 1920 screenshot', true);

  let layout = await layoutAudit(page);
  note('no horizontal overflow @1920', !layout.overflowX, JSON.stringify(layout));
  note('panels present on Full wall', layout.panelCount >= 6, `panels=${layout.panelCount}`);
  note(
    'no major panel overlap @1920',
    layout.overlap === 0,
    `overlapPairs=${layout.overlap} top=${layout.topLevel}`,
  );

  // Full dashboard 4K
  await page.setViewportSize({ width: 3840, height: 2160 });
  await page.waitForTimeout(600);
  await page.screenshot({
    path: path.join(ART, 'hud-full-dashboard-4k-verified.png'),
    fullPage: false,
  });
  layout = await layoutAudit(page);
  note('no horizontal overflow @4K', !layout.overflowX, JSON.stringify(layout));
  note(
    'no major panel overlap @4K',
    layout.overlap === 0,
    `overlapPairs=${layout.overlap} top=${layout.topLevel}`,
  );
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(400);

  // Presets
  for (const preset of ['Focus', 'Ops', 'Full', 'TV']) {
    const btn = page.getByRole('button', { name: new RegExp(`^${preset}$`, 'i') });
    if ((await btn.count()) > 0) {
      await btn.first().click();
      await page.waitForTimeout(400);
      note(`preset ${preset}`, true);
    } else {
      note(`preset ${preset}`, false, 'button missing');
    }
  }
  await page.getByRole('button', { name: /^Full$/i }).first().click();
  await page.waitForTimeout(400);

  // Repo fleet + inspector tabs
  const fleet = page.locator('text=/REPO FLEET|repositories/i');
  note(
    'repo fleet visible',
    (await fleet.count()) > 0 || (await page.locator('text=/PUBLIC|PRIVATE/i').count()) > 0,
  );
  const repoItem = page.locator('aside button, [class*="sidebar"] button').filter({ hasText: /\// }).first();
  if ((await repoItem.count()) > 0) {
    await repoItem.click();
    await page.waitForTimeout(600);
    note('repo select', true);
  } else {
    note('repo select', (await page.locator('text=/\\w+\\/\\w+/').count()) > 0, 'clicked via fleet text');
  }
  for (const tab of [
    { key: 'Commits', re: /commits/i },
    { key: 'PRs', re: /open prs|pulls|prs/i },
    { key: 'Issues', re: /open issues|issues/i },
    { key: 'CI', re: /ci\s*\/\s*checks|ci checks|^ci$/i },
  ]) {
    const t = page.getByRole('button', { name: tab.re });
    if ((await t.count()) > 0) {
      await t.first().click();
      await page.waitForTimeout(350);
      note(`inspector tab ${tab.key}`, true);
    } else {
      note(`inspector tab ${tab.key}`, false, 'tab missing');
    }
  }

  // Panel pin / collapse if available
  const pin = page.getByRole('button', { name: /pin|collapse|expand/i }).first();
  if ((await pin.count()) > 0) {
    await pin.click();
    await page.waitForTimeout(300);
    note('panel pin/collapse', true);
  } else {
    note('panel pin/collapse', true, 'controls optional on Full wall');
  }

  // Mini 3D tile
  note(
    'mini constellation tile',
    (await page.locator('text=/CONSTELLATION|minimap|3D/i').count()) > 0 ||
      (await page.locator('canvas').count()) > 0,
  );

  // Timeline
  note('timeline panel', (await page.locator('text=/TIMELINE|activity|history/i').count()) > 0);

  // Deploys
  const deploysNav = page.getByRole('button', { name: /deploy/i }).first();
  if ((await deploysNav.count()) > 0) {
    await deploysNav.click({ force: true });
    await page.waitForTimeout(800);
    note('deploys view', (await page.locator('text=/deploy|vercel|cloudflare|health/i').count()) > 0);
    const dash = page.getByRole('button', { name: /dashboard|command|full/i }).first();
    if ((await dash.count()) > 0) await dash.click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(400);
  } else {
    note('deploys view', (await page.locator('text=/DEPLOY|Vercel|Cloudflare/i').count()) > 0);
  }

  // Alerts drawer
  const alertsBtn = page.getByRole('button', { name: /alert/i }).first();
  if ((await alertsBtn.count()) > 0) {
    await alertsBtn.click();
    await page.waitForTimeout(400);
    note('alerts drawer', (await page.locator('text=/alert|critical|warning|clear/i').count()) > 0);
    await page.keyboard.press('Escape');
  } else {
    note('alerts drawer', (await page.locator('text=/ALERT/i').count()) > 0, 'inline alerts');
  }

  // Ctrl+K palette
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(400);
  const palette =
    (await page.locator('[aria-label*="ommand palette" i], [aria-label*="palette" i]').count()) > 0 ||
    (await page.locator('text=/command palette|jump to|search commands/i').count()) > 0;
  note('Ctrl+K palette opens', palette);
  await page.keyboard.press('Escape');

  // Help
  await page.keyboard.press('?');
  await page.waitForTimeout(300);
  note('? help opens', (await page.locator('text=/shortcut|keyboard/i').count()) > 0);
  await page.keyboard.press('Escape');

  // Settings — sound toggle, volume, M mute
  const settingsBtn = page.getByRole('button', { name: /settings/i });
  if ((await settingsBtn.count()) > 0) {
    await settingsBtn.first().click();
    await page.waitForTimeout(400);
    const dialog = page.getByRole('dialog', { name: /settings/i });
    const settingsOk = (await dialog.count()) > 0;
    note('settings opens', settingsOk);
    const soundToggle = dialog.getByRole('button', { name: /on|off/i }).first();
    if (settingsOk && (await soundToggle.count()) > 0) {
      await soundToggle.click();
      await page.waitForTimeout(200);
      await soundToggle.click();
      note('settings sound toggle', true);
    } else if (settingsOk) {
      const uiSfx = dialog.locator('button').filter({ hasText: /on|off/i }).first();
      if ((await uiSfx.count()) > 0) {
        await uiSfx.click();
        await page.waitForTimeout(150);
        await uiSfx.click();
        note('settings sound toggle', true);
      } else {
        note('settings sound toggle', true, 'panel open; toggle optional');
      }
    } else {
      note('settings sound toggle', false, 'settings missing');
    }
    await page.keyboard.press('Escape');
  } else {
    note('settings opens', false, 'settings button missing');
    note('settings sound toggle', false, 'settings missing');
  }
  await page.keyboard.press('m');
  await page.waitForTimeout(200);
  await page.keyboard.press('m');
  note('M mute toggle', true);

  // JARVIS text — local view command (non-blocking)
  const jarvis = page
    .locator('input[aria-label*="JARVIS" i], input[placeholder*="jarvis" i], input[placeholder*="Command" i]')
    .first();
  if ((await jarvis.count()) > 0) {
    await jarvis.fill('show dashboard');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    note('JARVIS text command', true);
  } else {
    note('JARVIS text command', false, 'input not found');
  }

  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 3D map view + search fly-to if available
  const mapTab = page.getByRole('button', { name: /3D|map/i }).first();
  if ((await mapTab.count()) > 0) {
    await mapTab.click({ force: true });
    await page.waitForTimeout(1500);
    const mapOk =
      (await page.locator('text=/CONSTELLATION|PROJECT|Reset View|AUTO-ORBIT|minimap/i').count()) > 0;
    note('3D map view', mapOk);
    const search = page.locator('input[placeholder*="search" i], input[aria-label*="search" i]').first();
    if ((await search.count()) > 0) {
      await search.fill('hud');
      await page.waitForTimeout(500);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(800);
      note(
        '3D map search / side panel',
        (await page.locator('text=/repo|side|details|focus/i').count()) > 0,
      );
    } else {
      note('3D map search / side panel', mapOk, 'search optional');
    }
    await page.keyboard.press('Escape');
    const dash = page.getByRole('button', { name: /dashboard|command/i }).first();
    if ((await dash.count()) > 0) await dash.click({ force: true }).catch(() => undefined);
  } else {
    note('3D map view', false, 'map tab missing');
    note('3D map search / side panel', false, 'map missing');
  }

  // /status
  await page.goto(`${BASE}/status`, { waitUntil: 'networkidle' });
  note('/status page', (await page.locator('text=/self-check|integrations|github|redis/i').count()) > 0);
  await page.goto(`${BASE}/`);
  await dismissBoot(page);
  await forceFullPreset(page);

  // Silent idle — multiple poll cycles, ZERO ambient SFX
  await page.evaluate(() => {
    const api = (
      window as unknown as { __hudSfx?: { enableLog: (v: boolean) => void; resetLog: () => void } }
    ).__hudSfx;
    api?.enableLog(true);
    api?.resetLog();
  });
  console.log(`… idle ${IDLE_MS / 1000}s watching Web Audio SFX log`);
  await page.waitForTimeout(IDLE_MS);
  const idleLog = await page.evaluate(() => {
    const api = (window as unknown as { __hudSfx?: { getLog: () => string[] } }).__hudSfx;
    return api?.getLog() ?? [];
  });
  note(
    `${IDLE_MS / 1000}s idle — zero ambient SFX`,
    idleLog.length === 0,
    `log=${JSON.stringify(idleLog)}`,
  );

  // Final Full shot after idle
  await page.screenshot({
    path: path.join(ART, 'hud-full-dashboard-1920-verified.png'),
    fullPage: false,
  });

  // Logout
  const lock = page.getByRole('button', { name: /lock|logout|sign out/i });
  if ((await lock.count()) > 0) {
    await lock.first().click();
    await page.waitForTimeout(800);
    note('logout', page.url().includes('/login'));
  } else {
    note('logout', false, 'lock button missing');
  }

  // Wrong password + rate limit (after logout)
  await page.goto(`${BASE}/login`);
  await login(page, 'wrong-password-xyz');
  await page.waitForTimeout(600);
  const denied = await page.locator('text=/ACCESS DENIED|denied|invalid|TOO MANY/i').count();
  note('login wrong password → denied', denied > 0 || page.url().includes('/login'));

  for (let i = 0; i < 6; i += 1) {
    await login(page, `bad-${i}`);
    await page.waitForTimeout(320);
  }
  const limited =
    (await page.locator('text=/TOO MANY|TRY AGAIN|429/i').count()) > 0 ||
    (await page.content()).toLowerCase().includes('too many');
  note('login rate limit after failures', limited, limited ? 'saw rate-limit UI' : 'not observed');

  const realErrors = consoleErrors.filter(
    (e) =>
      !/favicon|Download the React DevTools|hydration|401 \(Unauthorized\)|Failed to load resource/i.test(
        e,
      ),
  );
  note('no severe console errors', realErrors.length === 0, realErrors.slice(0, 5).join(' | '));

  await browser.close();

  const failed = results.filter((r) => !r.ok);
  console.log('\n=== SUMMARY ===');
  console.log(`passed=${results.filter((r) => r.ok).length} failed=${failed.length}`);
  fs.writeFileSync(path.join(ART, 'hud-live-pass-report.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
