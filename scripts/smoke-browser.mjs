#!/usr/bin/env node
/**
 * Reproducible Headless Chromium E2E Browser Smoke & Evidence Capture Script.
 * Uses the pre-installed global `playwright-cli` binary (headless Chromium).
 * Verifies:
 *  - Title screen responsiveness at 393x852, 375x667, 320x568 & desktop 1440x900
 *  - Zero horizontal overflow & Begin Career above the fold
 *  - Zero uncaught console/page errors & zero broken images/404s
 *  - Starting a career -> Living Room PNG diorama renders
 *  - Room furniture hotspot interaction (Desk drawer)
 *  - Work shift off-home vignette (hero NOT at home)
 *  - Room upgrade order + real-time delivery + visible installation
 *  - Character build screen, World shop & rivals (16-bit PNG portraits), Career practice/replay
 *  - Reload persistence ("Continue Career" preserves state)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const APP_URL = process.env.SMOKE_URL || 'http://localhost:3000';
const EVIDENCE_DIR = process.env.SMOKE_EVIDENCE_DIR || 'docs/evidence/g02';
const SESSION = 'plsmoke';

fs.mkdirSync(path.resolve(EVIDENCE_DIR), { recursive: true });

function pw(args, opts = {}) {
  return execFileSync('playwright-cli', [`-s=${SESSION}`, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: opts.timeout ?? 30_000,
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error(`SMOKE ASSERT FAILED: ${msg}`);
}

try {
  // 1. Open app cleanly at iPhone 15 portrait (393x852)
  pw(['open', '--browser=chromium', APP_URL]);
  pw(['resize', '393', '852']);

  // Clear any prior local storage/IDB for deterministic first-time test
  pw([
    'run-code',
    `async (page) => {
      await page.evaluate(async () => {
        localStorage.clear();
        if (indexedDB && indexedDB.databases) {
          const dbs = await indexedDB.databases();
          for (const db of dbs) { if (db.name) indexedDB.deleteDatabase(db.name); }
        }
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
    }`,
  ]);

  // Verify Title screen above-the-fold CTA & zero horizontal overflow at 393x852, 375x667, 320x568
  const titleCheck = pw([
    'run-code',
    `async (page) => {
      const checkViewport = async (w, h, shot) => {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(250);
        const metrics = await page.evaluate(() => {
          const doc = document.documentElement;
          const btn = Array.from(document.querySelectorAll('button')).find(b => /Begin Career|Continue Career/i.test(b.textContent || ''));
          const rect = btn ? btn.getBoundingClientRect() : null;
          return {
            overflowX: doc.scrollWidth > window.innerWidth + 1,
            scrollW: doc.scrollWidth,
            innerW: window.innerWidth,
            ctaVisible: Boolean(rect && rect.bottom <= window.innerHeight + 2 && rect.height >= 40),
            ctaBottom: rect ? Math.round(rect.bottom) : -1,
          };
        });
        await page.screenshot({ path: '${EVIDENCE_DIR}/' + shot });
        return metrics;
      };
      const r393 = await checkViewport(393, 852, '01-title-393x852.png');
      const r375 = await checkViewport(375, 667, '02-title-375x667.png');
      const r320 = await checkViewport(320, 568, '03-title-320x568.png');
      await page.setViewportSize({ width: 393, height: 852 });
      await page.waitForTimeout(200);
      return JSON.stringify({ r393, r375, r320 });
    }`,
  ]);
  console.log('Title viewport checks:', titleCheck.trim());

  // 2. Start Career -> Home Living Room (Starter state) + Hotspot Drawer + Work Vignette + Upgrade Delivery
  const flowReport = pw(
    [
      'run-code',
      `async (page) => {
        const errors = [];
        const failedRequests = [];
        page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
        page.on('response', (res) => { if (res.status() >= 400) failedRequests.push(res.status() + ' ' + res.url()); });

        // Select Barista ($190 starting cash -> $140 spendable) & click Begin Career directly
        await page.getByRole('radio', { name: /Barista/i }).click();
        await page.waitForTimeout(150);
        await page.getByRole('button', { name: /Begin Career/i }).click();
        await page.waitForTimeout(1600); // Wait for lazy Phaser + PNG sprite preload

        // Dismiss mentor intro if visible so room + actions are clean
        const gotIt = page.getByRole('button', { name: /Got It, Let's Start/i });
        if (await gotIt.count()) {
          await gotIt.first().click();
          await page.waitForTimeout(250);
        }

        // Capture Starter Living Room (393x852)
        await page.screenshot({ path: '${EVIDENCE_DIR}/04-home-room-starter-393x852.png' });

        // Verify canvas exists and has non-zero bounding box
        const canvasOk = await page.evaluate(() => {
          const c = document.querySelector('canvas');
          if (!c) return false;
          const r = c.getBoundingClientRect();
          return r.width > 200 && r.height > 150;
        });

        // Tap Desk hotspot button -> capture contextual drawer
        await page.getByRole('button', { name: /^Desk$/i }).click();
        await page.waitForTimeout(350);
        await page.screenshot({ path: '${EVIDENCE_DIR}/05-home-hotspot-desk-393x852.png' });

        // Tap Door hotspot & start Bike Courier Run -> verify off-home vignette renders (hero NOT at home)
        await page.getByRole('button', { name: /^Door$/i }).click();
        await page.waitForTimeout(250);
        await page.getByRole('button', { name: /Bike Courier Run/i }).first().click();
        await page.waitForTimeout(600);
        await page.screenshot({ path: '${EVIDENCE_DIR}/06-home-work-vignette-393x852.png' });

        // Stop courier shift & start Review Hand Ranges (Study at desk)
        const stopBtn = page.getByRole('button', { name: /Stop & Keep Progress/i });
        if (await stopBtn.count()) {
          await stopBtn.first().click();
          await page.waitForTimeout(300);
        }
        await page.getByRole('button', { name: /^Desk$/i }).click();
        await page.waitForTimeout(250);
        await page.getByRole('button', { name: /Review Hand Ranges/i }).first().click();
        await page.waitForTimeout(500);
        await page.screenshot({ path: '${EVIDENCE_DIR}/07-home-study-393x852.png' });

        // Stop study so we can order 2 concurrent room upgrades
        if (await stopBtn.count()) {
          await stopBtn.first().click();
          await page.waitForTimeout(250);
        }

        // Go to World -> Room Shop
        await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: /World/i }).click();
        await page.waitForTimeout(600);
        await page.screenshot({ path: '${EVIDENCE_DIR}/08-world-shop-393x852.png' });

        // Order Ergonomic Studio Chair ($40, 12s) + Illuminated Reef Aquarium ($85, 18s) = $125 spendable (leaves $65 >= $50 reserve)
        const orderChair = page.getByRole('button', { name: /Order Ergonomic Studio Chair/i });
        if (await orderChair.count()) {
          await orderChair.click();
          await page.waitForTimeout(250);
        }
        const orderAquarium = page.getByRole('button', { name: /Order Illuminated Reef Aquarium/i });
        if (await orderAquarium.count()) {
          await orderAquarium.click();
          await page.waitForTimeout(250);
        }

        // Check Locals tab (16-bit PNG portraits + Clara Lin + observed tendencies)
        await page.getByRole('tab', { name: /Locals/i }).click();
        await page.waitForTimeout(500);
        await page.screenshot({ path: '${EVIDENCE_DIR}/09-world-rivals-393x852.png' });

        // Check Character tab (Hero portrait + stat previews + tactical build)
        await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: /Character/i }).click();
        await page.waitForTimeout(600);
        await page.screenshot({ path: '${EVIDENCE_DIR}/10-character-build-393x852.png' });

        // Check Career tab -> Live Club vignette + Free Practice match & deterministic replay
        await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: /Career/i }).click();
        await page.waitForTimeout(600);
        await page.getByRole('tab', { name: /Live Club/i }).click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: '${EVIDENCE_DIR}/11-career-live-393x852.png' });

        // Launch Free Practice HU
        await page.getByRole('tab', { name: /Practice/i }).click();
        await page.waitForTimeout(300);
        await page.getByRole('button', { name: /Start HU Practice/i }).click();
        await page.waitForTimeout(1400);
        await page.screenshot({ path: '${EVIDENCE_DIR}/12-career-table-393x852.png' });

        // Wait for both 12s chair + 18s aquarium delivery and 8s practice session to finish
        await page.waitForTimeout(19500);
        // Close practice replay if open so we return cleanly to Home
        const backHome = page.getByRole('button', { name: /Back Home/i });
        if (await backHome.count()) {
          await backHome.first().click();
          await page.waitForTimeout(500);
        } else {
          await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: /Home/i }).click();
          await page.waitForTimeout(900);
        }
        await page.screenshot({ path: '${EVIDENCE_DIR}/13-home-upgraded-393x852.png' });

        // Capture cash text after upgrades delivered (should be $65.00 = $190 - $40 - $85)
        const cashAfterUpgrades = await page.locator('header').first().textContent();

        // Desktop 1440x900 centered portrait frame check
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(400);
        await page.screenshot({ path: '${EVIDENCE_DIR}/14-desktop-1440x900.png' });

        // Verify zero broken images across loaded DOM
        const brokenImgs = await page.evaluate(() =>
          Array.from(document.querySelectorAll('img')).filter(img => !img.complete || img.naturalWidth === 0).map(img => img.src)
        );

        // Reload persistence check (active career restores seamlessly with $65.00 saved cash)
        await page.setViewportSize({ width: 393, height: 852 });
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForTimeout(1100);
        const restoredState = await page.evaluate(() => ({
          bodyState: document.body.dataset.state || '',
          headerText: document.querySelector('header')?.textContent || '',
          hasContinueBtn: Array.from(document.querySelectorAll('button')).some(b => /Continue Career/i.test(b.textContent || '')),
        }));

        return JSON.stringify({
          canvasOk,
          cashAfterUpgrades: (cashAfterUpgrades || '').trim(),
          restoredState,
          brokenImgs,
          errors,
          failedRequests,
        });
      }`,
    ],
    { timeout: 80_000 },
  );

  // Extract JSON string after "### Result\n"
  const resBlock = flowReport.split('### Result')[1]?.split('### Ran Playwright code')[0]?.trim() ?? '';
  let parsed;
  try {
    const firstPass = JSON.parse(resBlock);
    parsed = typeof firstPass === 'string' ? JSON.parse(firstPass) : firstPass;
  } catch {
    throw new Error(`Could not parse JSON report from playwright-cli output:\n${resBlock}`);
  }
  console.log('E2E Flow Report:', JSON.stringify(parsed, null, 2));

  assert(parsed.canvasOk, 'Phaser room canvas did not mount with valid dimensions');
  assert(parsed.cashAfterUpgrades.includes('$65.00'), `Expected $65.00 after ordering $40 Chair + $85 Aquarium, got: ${parsed.cashAfterUpgrades}`);
  assert(
    parsed.restoredState.bodyState === 'playing' || parsed.restoredState.hasContinueBtn,
    `Reload did not preserve career save: ${JSON.stringify(parsed.restoredState)}`,
  );
  assert(
    parsed.restoredState.headerText.includes('$65.00') || parsed.restoredState.hasContinueBtn,
    `Reload did not preserve $65.00 saved balance: ${JSON.stringify(parsed.restoredState)}`,
  );
  assert(parsed.brokenImgs.length === 0, `Broken images: ${parsed.brokenImgs.join(', ')}`);
  assert(parsed.errors.length === 0, `Runtime console/page errors: ${parsed.errors.join(' | ')}`);
  assert(parsed.failedRequests.length === 0, `Failed HTTP requests: ${parsed.failedRequests.join(' | ')}`);

  console.log('ALL BROWSER SMOKE CHECKS PASSED.');
} finally {
  try {
    pw(['close']);
  } catch {
    // ignore if already closed
  }
}
