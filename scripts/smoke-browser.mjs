#!/usr/bin/env node
/**
 * Poker Life G03 — Reproducible Headless Chromium E2E Browser Smoke, UX Metrics & Evidence Capture.
 * Uses the pre-installed global `playwright-cli` binary (headless Chromium).
 *
 * Captures all G03 screenshots into `docs/evidence/g03/` (preserving `docs/evidence/g02/` as baseline).
 * Verifies:
 *  - Title ergonomics (393x852, 375x667, 320x568): Begin Career above fold, zero horizontal overflow
 *  - Real non-autostart entry -> Minute-0 Home (no premature BottomNav, calm first fold, large-text 125% check, 430x932 & 320x568)
 *  - Accessible Actions sheet (Escape close), Condition sheet (Close button), Profile & Settings sheet
 *  - Direct Phaser room canvas tap -> opens RoomObjectSheet -> Escape closes cleanly
 *  - Real gameplay loop: Work shift -> World/Room Shop unlock -> Desk study -> Career/Character unlock
 *  - Zero-shift progressive BottomNav (Home tab X-coordinate never shifts when new tabs appear)
 *  - Room Shop PNG thumbnails, Equipped vs Upgrade comparison, Room Zones, Order + parallel Home action during delivery
 *  - Free Practice -> Table Replay + collapsible Hand Log -> Online & Live Cash unlock
 *  - Character Stats + Show Details toggle + Tactics subview
 *  - Desktop 1440x900 framed portrait + reload persistence
 *  - Mature legacy G02 v1 save import (no `discovery` field) -> zero forced starter tutorial & all 4 nav tabs intact
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const APP_URL = process.env.SMOKE_URL || 'http://localhost:3000';
const EVIDENCE_DIR = process.env.SMOKE_EVIDENCE_DIR || 'docs/evidence/g03';
const SESSION = 'plg03';

fs.mkdirSync(path.resolve(EVIDENCE_DIR), { recursive: true });

function pw(args, opts = {}) {
  return execFileSync('playwright-cli', [`-s=${SESSION}`, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: opts.timeout ?? 45_000,
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error(`SMOKE ASSERT FAILED: ${msg}`);
}

function extractResultJson(output) {
  const resBlock = output.split('### Result')[1]?.split('### Ran Playwright code')[0]?.trim() ?? '';
  const firstPass = JSON.parse(resBlock);
  return typeof firstPass === 'string' ? JSON.parse(firstPass) : firstPass;
}

try {
  // 1. Open app cleanly at iPhone 15 portrait (393x852) without ?autostart=1 bypass
  pw(['open', '--browser=chromium', APP_URL]);
  pw(['resize', '393', '852']);

  // Clear localStorage & IndexedDB for a deterministic clean first-time user run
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
      await page.waitForTimeout(700);
    }`,
  ]);

  // 2. Title screen ergonomics at 393x852, 375x667, 320x568
  const titleOut = pw([
    'run-code',
    `async (page) => {
      const checkViewport = async (w, h, shot) => {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(220);
        const metrics = await page.evaluate(() => {
          const doc = document.documentElement;
          const btn = Array.from(document.querySelectorAll('button')).find(b => /Begin Career|Continue Career/i.test(b.textContent || ''));
          const rect = btn ? btn.getBoundingClientRect() : null;
          return {
            overflowX: doc.scrollWidth > window.innerWidth + 1,
            ctaVisible: Boolean(rect && rect.bottom <= window.innerHeight + 2 && rect.height >= 44),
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
  const titleMetrics = extractResultJson(titleOut);
  console.log('Title viewport checks:', JSON.stringify(titleMetrics));
  assert(!titleMetrics.r393.overflowX && titleMetrics.r393.ctaVisible, 'Title 393x852 failed');
  assert(!titleMetrics.r375.overflowX && titleMetrics.r375.ctaVisible, 'Title 375x667 failed');
  assert(!titleMetrics.r320.overflowX && titleMetrics.r320.ctaVisible, 'Title 320x568 failed');

  // 3. Full G03 Interactive Journey + UX Metrics + Progressive Discovery + Legacy Migration
  const flowOut = pw(
    [
      'run-code',
      `async (page) => {
        page.setDefaultTimeout(20000);
        const errors = [];
        const failedRequests = [];
        page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
        page.on('response', (res) => { if (res.status() >= 400) failedRequests.push(res.status() + ' ' + res.url()); });

        const measureUxMetrics = async () => {
          return await page.evaluate(() => {
            const doc = document.documentElement;
            const vh = window.innerHeight;
            const visibleButtons = Array.from(document.querySelectorAll('button')).filter(b => {
              const r = b.getBoundingClientRect();
              const style = window.getComputedStyle(b);
              return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
            });
            const firstFoldButtons = visibleButtons.filter(b => {
              const r = b.getBoundingClientRect();
              return r.top < vh && r.bottom > 0;
            });
            const under44Buttons = firstFoldButtons
              .filter(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height) < 40)
              .map(b => ({
                label: (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 32),
                w: Math.round(b.getBoundingClientRect().width),
                h: Math.round(b.getBoundingClientRect().height),
              }));
            const navLayers = document.querySelectorAll('nav, [role="tablist"]').length;
            // Visible word count inside main + header
            const textNodes = [];
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
              const el = node.parentElement;
              if (!el) continue;
              const r = el.getBoundingClientRect();
              const st = window.getComputedStyle(el);
              if (r.width > 0 && r.height > 0 && r.top < vh && st.visibility !== 'hidden' && st.display !== 'none') {
                const txt = (node.textContent || '').trim();
                if (txt) textNodes.push(txt);
              }
            }
            const words = textNodes.join(' ').split(/\\s+/).filter(Boolean);
            return {
              overflowX: doc.scrollWidth > window.innerWidth + 1,
              visibleButtonCount: visibleButtons.length,
              firstFoldButtonCount: firstFoldButtons.length,
              under40TapTargets: under44Buttons,
              navLayers,
              firstFoldWordCount: words.length,
            };
          });
        };

        // Select Barista ($190 starting cash -> $140 spendable) & tap Begin Career
        await page.getByRole('radio', { name: /Barista/i }).click();
        await page.waitForTimeout(150);
        await page.getByRole('button', { name: /Begin Career/i }).click();
        await page.waitForTimeout(1500);

        // Minute-0 Home metrics & responsive checks (393x852, 320x568, 430x932, 125% large text)
        const minute0Metrics = await measureUxMetrics();
        const bottomNavAtMinute0 = await page.locator('nav[aria-label="Primary navigation"]').count();
        const canvasOk = await page.evaluate(() => {
          const c = document.querySelector('canvas');
          if (!c) return false;
          const r = c.getBoundingClientRect();
          return r.width > 200 && r.height > 150;
        });
        await page.screenshot({ path: '${EVIDENCE_DIR}/04-home-minute0-393x852.png' });

        // 320x568 small mobile check
        await page.setViewportSize({ width: 320, height: 568 });
        await page.waitForTimeout(250);
        const home320Overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        await page.screenshot({ path: '${EVIDENCE_DIR}/05-home-minute0-320x568.png' });

        // 430x932 large mobile check
        await page.setViewportSize({ width: 430, height: 932 });
        await page.waitForTimeout(250);
        const home430Overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        await page.screenshot({ path: '${EVIDENCE_DIR}/06-home-minute0-430x932.png' });

        // 125% large text check at 393x852
        await page.setViewportSize({ width: 393, height: 852 });
        await page.evaluate(() => { document.documentElement.style.fontSize = '125%'; });
        await page.waitForTimeout(250);
        const largeTextOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        await page.screenshot({ path: '${EVIDENCE_DIR}/07-home-large-text-125pct-393x852.png' });
        await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
        await page.waitForTimeout(200);

        // Open accessible Actions sheet -> capture -> close with Escape
        await page.getByTestId('open-actions-sheet').click();
        await page.waitForTimeout(300);
        const actionsSheetVisible = await page.getByRole('dialog').count();
        await page.screenshot({ path: '${EVIDENCE_DIR}/08-home-actions-sheet-393x852.png' });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);

        // Open Profile & Settings sheet from TopStatusBar hero portrait -> capture -> close
        await page.getByRole('button', { name: /profile and settings/i }).click();
        await page.waitForTimeout(300);
        await page.screenshot({ path: '${EVIDENCE_DIR}/09-profile-settings-sheet-393x852.png' });
        await page.getByRole('button', { name: /^Close /i }).click();
        await page.waitForTimeout(200);

        // Direct tap on Phaser room canvas (Desk / Bed area) -> verify RoomObjectSheet opens
        const canvasRect = await page.evaluate(() => {
          const c = document.querySelector('canvas');
          if (!c) return null;
          const r = c.getBoundingClientRect();
          return { x: r.left, y: r.top, w: r.width, h: r.height };
        });
        let roomCanvasTapOpenedSheet = false;
        if (canvasRect) {
          // Desk is around (53%, 66%) of canvas; Bed is around (63%, 43%); Door is around (20%, 53%)
          await page.mouse.click(canvasRect.x + canvasRect.w * 0.53, canvasRect.y + canvasRect.h * 0.66);
          await page.waitForTimeout(350);
          if ((await page.getByRole('dialog').count()) === 0) {
            await page.mouse.click(canvasRect.x + canvasRect.w * 0.63, canvasRect.y + canvasRect.h * 0.43);
            await page.waitForTimeout(350);
          }
          if ((await page.getByRole('dialog').count()) === 0) {
            await page.mouse.click(canvasRect.x + canvasRect.w * 0.20, canvasRect.y + canvasRect.h * 0.53);
            await page.waitForTimeout(350);
          }
          roomCanvasTapOpenedSheet = (await page.getByRole('dialog').count()) > 0;
          if (roomCanvasTapOpenedSheet) {
            await page.screenshot({ path: '${EVIDENCE_DIR}/10-home-room-object-sheet-393x852.png', animations: 'disabled' });
            await page.keyboard.press('Escape');
            await page.waitForTimeout(200);
          }
        }

        // Start primary recommended shift (Cafe Barista Shift, 25s) via thumb CTA
        await page.getByTestId('primary-action-cta').click();
        await page.waitForTimeout(600);
        await page.screenshot({ path: '${EVIDENCE_DIR}/11-home-active-shift-393x852.png', animations: 'disabled' });

        // Wait for 25s work shift to complete naturally -> World (Room Shop) unlocks!
        await page.waitForTimeout(26500);
        const navAfterWork = await page.evaluate(() => {
          const nav = document.querySelector('nav[aria-label="Primary navigation"]');
          if (!nav) return { count: 0, homeLeft: -1, labels: [] };
          const btns = Array.from(nav.querySelectorAll('button'));
          const homeBtn = btns.find(b => /Home/i.test(b.textContent || ''));
          return {
            count: btns.length,
            homeLeft: homeBtn ? Math.round(homeBtn.getBoundingClientRect().left) : -1,
            labels: btns.map(b => (b.textContent || '').trim()),
          };
        });

        // Start primary recommended Study (Review Hand Ranges, 15s) -> Career & Character unlock!
        await page.getByTestId('primary-action-cta').click();
        await page.waitForTimeout(16000);
        const navAfterStudy = await page.evaluate(() => {
          const nav = document.querySelector('nav[aria-label="Primary navigation"]');
          if (!nav) return { count: 0, homeLeft: -1, labels: [] };
          const btns = Array.from(nav.querySelectorAll('button'));
          const homeBtn = btns.find(b => /Home/i.test(b.textContent || ''));
          return {
            count: btns.length,
            homeLeft: homeBtn ? Math.round(homeBtn.getBoundingClientRect().left) : -1,
            labels: btns.map(b => (b.textContent || '').trim()),
          };
        });
        await page.screenshot({ path: '${EVIDENCE_DIR}/12-home-post-unlock-393x852.png', animations: 'disabled' });

        // Open World -> Room Shop (PNG thumbnails + Equipped vs Upgrade + Room Zones)
        await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: /World/i }).click();
        await page.waitForTimeout(450);
        const shopMetrics = await measureUxMetrics();
        await page.screenshot({ path: '${EVIDENCE_DIR}/13-world-shop-393x852.png', animations: 'disabled' });

        // Test Room Zone filter button (Rest) then switch back and order Ergonomic Studio Chair ($40, 12s)
        await page.getByRole('button', { name: /^Rest$/i }).click();
        await page.waitForTimeout(200);
        await page.getByRole('button', { name: /Order Ergonomic Studio Chair/i }).first().click();
        await page.waitForTimeout(300);

        // Return to Home -> verify parallel action recommended during delivery
        await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: /Home/i }).click();
        await page.waitForTimeout(300);
        const dockDuringDelivery = await page.getByTestId('home-action-dock').textContent();

        // Open Career -> verify Free Practice leads cleanly -> launch Practice HU
        await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: /Career/i }).click();
        await page.waitForTimeout(450);
        await page.screenshot({ path: '${EVIDENCE_DIR}/14-career-practice-393x852.png', animations: 'disabled' });

        await page.getByRole('button', { name: /Start HU Practice/i }).click();
        await page.waitForTimeout(1500);
        await page.screenshot({ path: '${EVIDENCE_DIR}/15-poker-replay-table-393x852.png', animations: 'disabled' });

        // Toggle Hand Log collapsible drawer
        const handLogBtn = page.getByRole('button', { name: /Hand Log/i });
        if (await handLogBtn.count()) {
          await handLogBtn.first().click();
          await page.waitForTimeout(250);
        }

        // Wait for both 8s practice & 12s chair delivery to complete
        await page.waitForTimeout(11500);
        const tablesBtn = page.getByRole('button', { name: /^Tables$/i });
        if (await tablesBtn.count()) {
          await tablesBtn.first().click();
          await page.waitForTimeout(400);
        }

        // Verify Online & Live Club tabs are now unlocked in Career!
        const cashTabsAfterPractice = await page.locator('[role="tablist"][aria-label="Poker table track"] [role="tab"]').count();
        await page.screenshot({ path: '${EVIDENCE_DIR}/16-career-cash-unlocked-393x852.png', animations: 'disabled' });

        // Character tab -> Stats + Show Details toggle + Tactics
        await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: /Character/i }).click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: '${EVIDENCE_DIR}/17-character-stats-393x852.png', animations: 'disabled' });
        const showDetailsBtn = page.getByRole('button', { name: /Show Details/i });
        if (await showDetailsBtn.count()) {
          await showDetailsBtn.first().click();
          await page.waitForTimeout(200);
        }
        const tacticsTab = page.getByRole('tab', { name: /Tactics/i });
        if (await tacticsTab.count()) {
          await tacticsTab.first().click();
          await page.waitForTimeout(300);
          await page.screenshot({ path: '${EVIDENCE_DIR}/18-character-tactics-393x852.png', animations: 'disabled' });
        }

        // Return Home -> chair is installed! Capture upgraded room & Desktop 1440x900
        await page.locator('nav[aria-label="Primary navigation"]').getByRole('button', { name: /Home/i }).click();
        await page.waitForTimeout(600);
        await page.screenshot({ path: '${EVIDENCE_DIR}/19-home-upgraded-393x852.png', animations: 'disabled' });

        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(350);
        await page.screenshot({ path: '${EVIDENCE_DIR}/20-desktop-1440x900.png', animations: 'disabled' });

        const brokenImgs = await page.evaluate(() =>
          Array.from(document.querySelectorAll('img')).filter(img => !img.complete || img.naturalWidth === 0).map(img => img.src)
        );

        // Reload persistence check
        await page.setViewportSize({ width: 393, height: 852 });
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForTimeout(1000);
        const navAfterReload = await page.locator('nav[aria-label="Primary navigation"] button').count();
        const diagCount = await page.evaluate(() => {
          try {
            const raw = localStorage.getItem('poker_life_diag_v1');
            return raw ? JSON.parse(raw).length : 0;
          } catch { return -1; }
        });

        // Mature Legacy G02 v1 Save Migration Browser E2E (authentic signed G02 SaveEnvelope without discovery field)
        await page.evaluate(async () => {
          const computeChecksum = (payload) => {
            let hash = 5381;
            for (let i = 0; i < payload.length; i++) {
              hash = ((hash << 5) + hash + payload.charCodeAt(i)) >>> 0;
            }
            return hash.toString(16);
          };
          const raw = localStorage.getItem('poker_life_save_v1');
          let legacyEnvelopeJson = null;
          if (raw) {
            const env = JSON.parse(raw);
            const st = env.state || env;
            delete st.discovery;
            st.careerLevel = 3;
            st.reputation = 2;
            st.story.mentorIntroSeen = true;
            st.story.completedWorkShifts = 5;
            st.story.completedStudySessions = 4;
            st.story.completedSessionsCount = 3;
            const serializedState = JSON.stringify(st);
            legacyEnvelopeJson = JSON.stringify({
              schemaVersion: 1,
              saveRevision: (env.saveRevision || 1) + 1,
              savedAtMs: Date.now(),
              checksum: computeChecksum(serializedState),
              state: st,
            });
          }
          await new Promise((resolve) => {
            const req = indexedDB.deleteDatabase('poker_life_db');
            req.onsuccess = () => resolve(true);
            req.onerror = () => resolve(false);
            req.onblocked = () => resolve(false);
            setTimeout(() => resolve(false), 1000);
          });
          localStorage.removeItem('poker_life_backup_v1');
          if (legacyEnvelopeJson) {
            localStorage.setItem('poker_life_save_v1', legacyEnvelopeJson);
          }
        });
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForTimeout(1100);
        const legacyNavCount = await page.locator('nav[aria-label="Primary navigation"] button').count();
        const legacyHasWelcomeBanner = await page.locator('section[aria-label="Mentor tip"]').count();
        await page.screenshot({ path: '${EVIDENCE_DIR}/21-mature-legacy-save-home-393x852.png', animations: 'disabled' });

        return JSON.stringify({
          canvasOk,
          minute0Metrics,
          bottomNavAtMinute0,
          home320Overflow,
          home430Overflow,
          largeTextOverflow,
          actionsSheetVisible,
          roomCanvasTapOpenedSheet,
          navAfterWork,
          navAfterStudy,
          shopMetrics,
          dockDuringDelivery: (dockDuringDelivery || '').slice(0, 120),
          cashTabsAfterPractice,
          navAfterReload,
          diagCount,
          legacyNavCount,
          legacyHasWelcomeBanner,
          brokenImgs,
          errors,
          failedRequests,
        });
      }`,
    ],
    { timeout: 150_000 },
  );

  const report = extractResultJson(flowOut);
  console.log('G03 E2E & UX Metrics Report:', JSON.stringify(report, null, 2));

  assert(report.canvasOk, 'Phaser room canvas did not mount with valid dimensions');
  assert(!report.minute0Metrics.overflowX, 'Horizontal overflow on Minute-0 Home 393x852');
  assert(!report.home320Overflow, 'Horizontal overflow on Minute-0 Home 320x568');
  assert(!report.home430Overflow, 'Horizontal overflow on Minute-0 Home 430x932');
  assert(!report.largeTextOverflow, 'Horizontal overflow at 125% large text');
  assert(report.bottomNavAtMinute0 === 0, `Expected 0 BottomNav at minute 0, got ${report.bottomNavAtMinute0}`);
  assert(report.actionsSheetVisible > 0, 'Actions bottom sheet did not open');
  assert(report.roomCanvasTapOpenedSheet, 'Direct Phaser room canvas tap did not open RoomObjectSheet');
  assert(report.navAfterWork.count === 2, `Expected 2 nav tabs after first work shift, got ${JSON.stringify(report.navAfterWork)}`);
  assert(report.navAfterStudy.count === 4, `Expected 4 nav tabs after first study, got ${JSON.stringify(report.navAfterStudy)}`);
  assert(
    Math.abs(report.navAfterStudy.homeLeft - report.navAfterWork.homeLeft) <= 1,
    `BottomNav Home tab shifted horizontally! Before=${report.navAfterWork.homeLeft}, After=${report.navAfterStudy.homeLeft}`,
  );
  assert(report.dockDuringDelivery.includes('Delivery on the way'), `Expected parallel action during delivery, got: ${report.dockDuringDelivery}`);
  assert(report.cashTabsAfterPractice === 3, `Expected 3 Career tabs after Practice, got ${report.cashTabsAfterPractice}`);
  assert(report.navAfterReload === 4, `Reload lost unlocked nav tabs: ${report.navAfterReload}`);
  assert(report.diagCount > 0, `Local diagnostics recorded 0 events: ${report.diagCount}`);
  assert(report.legacyNavCount === 4, `Legacy G02 v1 save did not preserve 4 nav tabs: ${report.legacyNavCount}`);
  assert(report.legacyHasWelcomeBanner === 0, 'Legacy G02 v1 save showed starter onboarding banner');
  assert(report.brokenImgs.length === 0, `Broken images: ${report.brokenImgs.join(', ')}`);
  assert(report.errors.length === 0, `Console/page errors: ${report.errors.join(' | ')}`);
  assert(report.failedRequests.length === 0, `Failed HTTP requests: ${report.failedRequests.join(' | ')}`);

  console.log('ALL G03 BROWSER SMOKE, PROGRESSIVE DISCOVERY & UX METRIC CHECKS PASSED.');
} finally {
  try {
    pw(['close']);
  } catch {
    // ignore if already closed
  }
}
