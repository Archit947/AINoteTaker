// ============================================
// Meeting Joiner — Puppeteer Browser Automation
// ============================================

// Use require to avoid CJS/ESM interop issues with tsx
const puppeteerModule = require('puppeteer');
const puppeteerExtraModule = require('puppeteer-extra');
const stealthPluginModule = require('puppeteer-extra-plugin-stealth');
import type { Browser, Page } from 'puppeteer';
import { MeetingPlatform } from '../types';
import { env } from '../config/env';
import { ZOOM_SELECTORS, convertToWebClientUrl, parseZoomUrl } from './platforms/zoom';
import { GOOGLE_MEET_SELECTORS } from './platforms/google-meet';

let stealthInitialized = false;

function getPuppeteerLauncher() {
  const pptr = puppeteerExtraModule?.default || puppeteerExtraModule;

  if (!stealthInitialized && pptr?.use) {
    try {
      const stealthFactory = stealthPluginModule?.default || stealthPluginModule;
      pptr.use(stealthFactory());
      stealthInitialized = true;
      console.log('   ✅ Stealth plugin enabled');
    } catch {
      // If stealth fails to initialize, continue with plain launcher.
    }
  }

  return pptr || (puppeteerModule.default || puppeteerModule);
}

export interface JoinResult {
  success: boolean;
  page?: Page;
  browser?: Browser;
  error?: string;
}

/** Helper: wait for a given number of milliseconds */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Check if Google account appears to be signed in on the current page.
 */
async function isGoogleSignedIn(page: Page): Promise<boolean> {
  try {
    const url = page.url();
    if (url.includes('myaccount.google.com')) {
      return true;
    }

    const hasAvatar = await page.$('[aria-label*="Google Account"], a[href*="SignOutOptions"]');
    return !!hasAvatar;
  } catch {
    return false;
  }
}

/**
 * On Google challenge pages, try to switch to password-based login.
 */
async function switchGoogleChallengeToPassword(page: Page): Promise<boolean> {
  try {
    // Step 1: click "Try another way" if present.
    const openedOptions = await page.evaluate(() => {
      const candidates = Array.from(document.querySelectorAll('button, [role="button"], a'));
      const trigger = candidates.find((el) => {
        const label = (
          (el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')
        ).toLowerCase();
        return (
          label.includes('try another way') ||
          label.includes('choose another option') ||
          label.includes('more options')
        );
      });

      if (!trigger) return false;
      (trigger as HTMLElement).click();
      return true;
    });

    if (openedOptions) {
      await delay(1000);
    }

    // Step 2: click an option that leads to password entry.
    const switched = await page.evaluate(() => {
      const candidates = Array.from(document.querySelectorAll('button, [role="button"], a, li'));
      const passwordOption = candidates.find((el) => {
        const label = (
          (el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')
        ).toLowerCase();
        return (
          label.includes('enter your password') ||
          label.includes('use your password') ||
          label.includes('password')
        );
      });

      if (!passwordOption) return false;
      (passwordOption as HTMLElement).click();
      return true;
    });

    if (switched) {
      await delay(1200);
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Sign in to a Google account so Meet joins as an authenticated user.
 */
async function signInToGoogle(page: Page, email: string, password: string): Promise<{ ok: boolean; reason?: string }> {
  console.log(`🔐 Signing in to Google account: ${email}`);

  await page.goto('https://accounts.google.com/', {
    waitUntil: 'networkidle2',
    timeout: 45000,
  });

  await delay(1500);

  if (await isGoogleSignedIn(page)) {
    console.log('   ✅ Google account already signed in');
    return { ok: true };
  }

  // If account chooser is shown, try selecting the configured account first.
  const pickedExistingAccount = await page.evaluate((targetEmail) => {
    const accountRow = document.querySelector(`[data-identifier="${targetEmail}"]`) as HTMLElement | null;
    if (!accountRow) return false;
    accountRow.click();
    return true;
  }, email);

  if (!pickedExistingAccount) {
    const emailSelector = '#identifierId, input[type="email"]';
    await page.waitForSelector(emailSelector, { timeout: 25000 });
    const emailInput = await page.$(emailSelector);
    if (!emailInput) {
      return { ok: false, reason: 'Could not find Google email input field.' };
    }

    await emailInput.click({ clickCount: 3 });
    await emailInput.type(email, { delay: 40 });

    const nextBtn = await page.$('#identifierNext button, #identifierNext');
    if (!nextBtn) {
      return { ok: false, reason: 'Could not find Google "Next" button after email.' };
    }
    await nextBtn.click();
  }

  await delay(1500);

  // Wait for password screen / challenge / immediate failure.
  let passwordReady = false;
  const passwordDeadline = Date.now() + 60000;
  let switchedToPasswordMode = false;
  while (Date.now() < passwordDeadline) {
    const passwordInput = await page.$('input[type="password"], input[name="Passwd"]');
    if (passwordInput) {
      passwordReady = true;
      break;
    }

    const currentUrl = page.url();
    if (currentUrl.includes('/challenge/')) {
      if (!switchedToPasswordMode) {
        const switched = await switchGoogleChallengeToPassword(page);
        if (switched) {
          switchedToPasswordMode = true;
          await delay(1200);
          continue;
        }
      }

      const challengeType = await page.evaluate(() => {
        const text = (document.body?.innerText || '').toLowerCase();
        if (text.includes('2-step verification') || text.includes('verify it\'s you')) return '2fa';
        if (text.includes('passkey')) return 'passkey';
        if (text.includes('confirm it\'s you')) return 'confirm';
        return 'challenge';
      });

      if (challengeType === 'passkey') {
        return {
          ok: false,
          reason: 'Google requested a passkey and no password fallback was available for this account.',
        };
      }

      return { ok: false, reason: 'Google requires verification challenge/2FA for this account.' };
    }

    const invalidEmail = await page.evaluate(() => {
      const text = (document.body?.innerText || '').toLowerCase();
      return text.includes('couldn\'t find your google account') || text.includes('enter a valid email');
    });
    if (invalidEmail) {
      return { ok: false, reason: 'Google rejected BOT_EMAIL. Check the configured email address.' };
    }

    await delay(800);
  }

  if (!passwordReady) {
    const signInUrl = page.url();
    return {
      ok: false,
      reason: `Timed out waiting for Google password input. Current sign-in URL: ${signInUrl}`,
    };
  }

  const passInput = await page.$('input[type="password"], input[name="Passwd"]');
  if (!passInput) {
    return { ok: false, reason: 'Could not access Google password input.' };
  }

  await passInput.click({ clickCount: 3 });
  await passInput.type(password, { delay: 40 });

  const passNextBtn = await page.$('#passwordNext button, #passwordNext');
  if (!passNextBtn) {
    return { ok: false, reason: 'Could not find Google "Next" button after password.' };
  }
  await passNextBtn.click();

  await delay(3000);

  const finalUrl = page.url();
  if (finalUrl.includes('/challenge/')) {
    return { ok: false, reason: 'Google requires verification challenge/2FA for this account.' };
  }

  const wrongPassword = await page.evaluate(() => {
    const text = (document.body?.innerText || '').toLowerCase();
    return text.includes('wrong password') || text.includes('incorrect password');
  });
  if (wrongPassword) {
    return { ok: false, reason: 'Google rejected BOT_PASSWORD. Check the configured password.' };
  }

  if (!(await isGoogleSignedIn(page))) {
    // Google sign-in can redirect to intermediate pages; if we aren't clearly signed in,
    // continue but warn so join flow can still attempt entry.
    console.warn('   ⚠️ Google sign-in could not be fully verified; continuing to Meet page');
  } else {
    console.log('   ✅ Google sign-in successful');
  }

  return { ok: true };
}

/**
 * Find a working Chrome executable — checks system Chrome first, then Puppeteer cache
 */
function findChromeExecutable(): string {
  const fs = require('fs');
  const path = require('path');

  // Priority list of Chrome locations to try
  const candidates: string[] = [
    // System Chrome (most reliable)
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ];

  // Also check Puppeteer cache for full Chrome (not headless shell)
  const homeDir = process.env.USERPROFILE || process.env.HOME || '';
  const cacheDir = path.join(homeDir, '.cache', 'puppeteer', 'chrome');
  if (fs.existsSync(cacheDir)) {
    try {
      const versions = fs.readdirSync(cacheDir).sort().reverse();
      for (const ver of versions) {
        const chromeExe = path.join(cacheDir, ver, 'chrome-win64', 'chrome.exe');
        if (fs.existsSync(chromeExe) && !chromeExe.includes('headless')) {
          candidates.push(chromeExe);
        }
      }
    } catch { /* ignore */ }
  }

  // Return first candidate that exists
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // Fallback to Puppeteer default
  try {
    const pptr = puppeteerModule.default || puppeteerModule;
    return pptr.executablePath();
  } catch {
    throw new Error('Chrome not found! Install Google Chrome or run: npx puppeteer browsers install chrome@stable');
  }
}

/**
 * Launch a Puppeteer browser with required flags for meeting bots
 */
export async function launchBrowser(): Promise<Browser> {
  const pptr = getPuppeteerLauncher();
  const chromePath = findChromeExecutable();

  console.log('🚀 Launching browser...');
  console.log(`   Using Chrome: ${chromePath}`);

  try {
    // Use a dedicated profile dir so the bot doesn't conflict with the user's Chrome
    const path = require('path');
    const botProfileDir = path.join(process.cwd(), '.chrome-bot-profile');

    // NOTE: '--use-fake-ui-for-media-stream' conflicts with
    // '--auto-accept-camera-and-microphone-capture' on some Windows Chrome builds.
    // We keep fake-ui and remove the conflicting flag.
    const primaryLaunchOptions = {
      headless: false,
      executablePath: chromePath,
      pipe: true, // Required for newer Node/Puppeteer combinations
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--disable-gpu',
        '--disable-blink-features=AutomationControlled',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--disable-notifications',
        '--disable-background-networking',
        '--disable-sync',
        `--user-data-dir=${botProfileDir}`,
        '--window-size=1920,1080',
      ],
      defaultViewport: { width: 1920, height: 1080 },
      ignoreDefaultArgs: ['--mute-audio', '--enable-automation'],
    };

    let browser: Browser;
    try {
      browser = await pptr.launch(primaryLaunchOptions);
    } catch (primaryError: any) {
      console.warn(
        `   ⚠️ Primary launch failed, retrying with fallback flags: ${primaryError?.message?.substring(0, 200)}`
      );
      browser = await pptr.launch({
        headless: false,
        executablePath: chromePath,
        pipe: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--disable-blink-features=AutomationControlled',
          '--use-fake-ui-for-media-stream',
          '--disable-notifications',
          `--user-data-dir=${botProfileDir}`,
          '--window-size=1920,1080',
        ],
        defaultViewport: { width: 1920, height: 1080 },
        ignoreDefaultArgs: ['--mute-audio', '--enable-automation'],
      });
    }

    console.log('   ✅ Browser launched successfully!');
    return browser;
  } catch (err: any) {
    console.error('   ❌ Browser launch failed:', err?.message?.substring(0, 300));
    throw err;
  }
}

/**
 * Join a meeting based on platform
 */
export async function joinMeeting(
  url: string,
  platform: MeetingPlatform,
  botName: string = env.botName
): Promise<JoinResult> {
  let browser: Browser | undefined;
  try {
    browser = await launchBrowser();
    const page = await browser.newPage();

    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
      });
    });

    // Set permissions
    const context = browser.defaultBrowserContext();
    await context.overridePermissions(url, [
      'microphone',
      'camera',
      'notifications',
    ]);

    // Set user agent to look like a normal Chrome browser
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );

    if (platform === 'zoom') {
      return await joinZoomMeeting(browser, page, url, botName);
    } else if (platform === 'google-meet') {
      return await joinGoogleMeet(browser, page, url, botName);
    } else {
      // Try to detect from URL and attempt
      if (url.includes('zoom')) {
        return await joinZoomMeeting(browser, page, url, botName);
      } else if (url.includes('meet.google')) {
        return await joinGoogleMeet(browser, page, url, botName);
      }

      return { success: false, error: 'Unsupported meeting platform' };
    }
  } catch (error: any) {
    console.error('Failed to join meeting:', error.message);
    try {
      if (browser) await browser.close();
    } catch {
      // ignore cleanup errors
    }
    return { success: false, error: error.message };
  }
}

/**
 * Wait until Google Meet either admits us, blocks us, or times out.
 */
async function waitForGoogleMeetJoinOutcome(
  page: Page,
  timeoutMs: number = 90000
): Promise<{ joined: boolean; reason?: string }> {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    const leaveBtn = await page.$(GOOGLE_MEET_SELECTORS.leaveButton);
    if (leaveBtn) {
      return { joined: true };
    }

    const pageState = await page.evaluate(() => {
      const text = (document.body?.innerText || '').toLowerCase();

      if (
        text.includes("you can't join this video call") ||
        text.includes('no one can join a meeting unless invited or admitted by the host') ||
        text.includes('you are not allowed to join this meeting')
      ) {
        return 'blocked';
      }

      if (
        text.includes('someone in the call should let you in soon') ||
        text.includes('asking to join') ||
        text.includes("you'll join the call when someone lets you in")
      ) {
        return 'waiting';
      }

      return 'unknown';
    });

    if (pageState === 'blocked') {
      return {
        joined: false,
        reason: 'Google Meet blocked join. This meeting only allows invited users or host-admitted guests.',
      };
    }

    if (pageState === 'waiting') {
      await delay(3000);
      continue;
    }

    await delay(2000);
  }

  return {
    joined: false,
    reason: 'Timed out waiting for Google Meet admission.',
  };
}

/**
 * Read current Google Meet access state from visible page text.
 */
async function getGoogleMeetAccessState(page: Page): Promise<'blocked' | 'waiting' | 'unknown'> {
  const state = await page.evaluate(() => {
    const text = (document.body?.innerText || '').toLowerCase();

    if (
      text.includes("you can't join this video call") ||
      text.includes('no one can join a meeting unless invited or admitted by the host') ||
      text.includes('you are not allowed to join this meeting')
    ) {
      return 'blocked';
    }

    if (
      text.includes('someone in the call should let you in soon') ||
      text.includes('asking to join') ||
      text.includes("you'll join the call when someone lets you in")
    ) {
      return 'waiting';
    }

    return 'unknown';
  });

  return state as 'blocked' | 'waiting' | 'unknown';
}

/**
 * Try to click any visible Google Meet join action.
 */
async function clickGoogleMeetJoinButton(page: Page): Promise<string | null> {
  // Try semantic selectors first
  const selectorCandidates = [
    GOOGLE_MEET_SELECTORS.askToJoinButton,
    GOOGLE_MEET_SELECTORS.joinNowButton,
    '[aria-label*="Ask to join"]',
    '[aria-label*="Join now"]',
    '[role="button"][aria-label*="Join"]',
    'button[type="button"]',
    '[role="button"]',
  ];

  for (const selector of selectorCandidates) {
    const handle = await page.$(selector);
    if (!handle) continue;

    const label = await handle.evaluate((el) => {
      const txt = (el.textContent || '').trim();
      const aria = (el.getAttribute('aria-label') || '').trim();
      return txt || aria || 'Join';
    });

    const normalized = label.toLowerCase();
    if (
      normalized.includes('ask to join') ||
      normalized.includes('join now') ||
      normalized === 'join' ||
      normalized.startsWith('join')
    ) {
      await handle.click();
      return label;
    }
  }

  // Text-based fallback over buttons and role=button elements
  const clickedLabel = await page.evaluate(() => {
    const candidates = Array.from(document.querySelectorAll('button, [role="button"]'));
    const target = candidates.find((el) => {
      const label = (
        (el.textContent || '') + ' ' + (el.getAttribute('aria-label') || '')
      )
        .trim()
        .toLowerCase();

      return (
        label.includes('ask to join') ||
        label.includes('join now') ||
        label === 'join' ||
        label.startsWith('join ')
      );
    });

    if (!target) return '';

    (target as HTMLElement).click();
    const text = (target.textContent || '').trim();
    const aria = (target.getAttribute('aria-label') || '').trim();
    return text || aria || 'Join';
  });

  return clickedLabel || null;
}

/**
 * Join a Zoom meeting via web client
 */
async function joinZoomMeeting(
  browser: Browser,
  page: Page,
  url: string,
  botName: string
): Promise<JoinResult> {
  try {
    console.log('🔗 Joining Zoom meeting...');

    // Convert to web client URL
    const webUrl = convertToWebClientUrl(url);
    console.log(`   Navigating to: ${webUrl}`);

    await page.goto(webUrl, { waitUntil: 'networkidle2', timeout: 30000 });

    // Wait for the name input to appear
    await page.waitForSelector(ZOOM_SELECTORS.nameInput, { timeout: 15000 });

    // Clear and enter bot name
    await page.click(ZOOM_SELECTORS.nameInput, { clickCount: 3 });
    await page.type(ZOOM_SELECTORS.nameInput, botName, { delay: 50 });

    // Enter password if required
    const { password } = parseZoomUrl(url);
    try {
      const passwordField = await page.$(ZOOM_SELECTORS.passwordInput);
      if (passwordField && password) {
        await page.type(ZOOM_SELECTORS.passwordInput, password, { delay: 50 });
      }
    } catch { /* password not required */ }

    // Click Join
    await page.click(ZOOM_SELECTORS.joinButton);
    console.log('   ✅ Clicked Join button');

    // Wait for meeting to load
    await delay(5000);

    // Try to mute mic and turn off camera
    await safeMuteControls(page, 'zoom');

    console.log('   🎉 Successfully joined Zoom meeting!');
    return { success: true, page, browser };
  } catch (error: any) {
    console.error('   ❌ Failed to join Zoom:', error.message);
    return { success: false, browser, error: error.message };
  }
}

/**
 * Join a Google Meet meeting
 */
async function joinGoogleMeet(
  browser: Browser,
  page: Page,
  url: string,
  botName: string
): Promise<JoinResult> {
  try {
    console.log('🔗 Joining Google Meet...');

    if (env.botEmail && env.botPassword) {
      const signInResult = await signInToGoogle(page, env.botEmail, env.botPassword);
      if (!signInResult.ok) {
        await browser.close();
        return {
          success: false,
          error: signInResult.reason || 'Google sign-in failed before joining Meet.',
        };
      }
    } else {
      console.warn('   ⚠️ BOT_EMAIL/BOT_PASSWORD not configured; attempting guest join mode');
    }

    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });

    // Wait for either name input or join button
    await delay(3000);

    // Dismiss any "Got it" or info popups
    try {
      const gotIt = await page.$(GOOGLE_MEET_SELECTORS.gotItButton);
      if (gotIt) await gotIt.click();
    } catch { /* no popup */ }

    await delay(1000);

    // Try to enter name if there's a name input
    try {
      const nameInput = await page.$(GOOGLE_MEET_SELECTORS.nameInput);
      if (nameInput) {
        await nameInput.click({ clickCount: 3 });
        await nameInput.type(botName, { delay: 50 });
        console.log(`   Entered name: ${botName}`);
      }
    } catch { /* name input not available */ }

    // Mute mic and camera before joining
    await safeMuteControls(page, 'google-meet');
    await delay(1000);

    const stateBeforeClick = await getGoogleMeetAccessState(page);
    if (stateBeforeClick === 'blocked') {
      await browser.close();
      return {
        success: false,
        error: 'Google Meet blocked join. This meeting only allows invited users or host-admitted guests.',
      };
    }

    // Click "Ask to join" or "Join now"
    const clickedLabel = await clickGoogleMeetJoinButton(page);
    if (clickedLabel) {
      console.log(`   Clicked "${clickedLabel}"`);
    } else {
      const stateAfterSearch = await getGoogleMeetAccessState(page);
      await browser.close();
      if (stateAfterSearch === 'blocked') {
        return {
          success: false,
          error: 'Google Meet blocked join. This meeting only allows invited users or host-admitted guests.',
        };
      }

      return {
        success: false,
        error: 'Could not find Google Meet join button (Ask to join / Join now).',
      };
    }

    const outcome = await waitForGoogleMeetJoinOutcome(page);
    if (!outcome.joined) {
      await browser.close();
      return {
        success: false,
        error: outcome.reason || 'Failed to join Google Meet.',
      };
    }

    console.log('   🎉 Successfully joined Google Meet!');
    return { success: true, page, browser };
  } catch (error: any) {
    console.error('   ❌ Failed to join Google Meet:', error.message);
    try {
      await browser.close();
    } catch {
      // ignore cleanup errors
    }
    return { success: false, browser, error: error.message };
  }
}

/**
 * Safely mute mic and disable camera
 */
async function safeMuteControls(page: Page, platform: MeetingPlatform): Promise<void> {
  const selectors =
    platform === 'zoom' ? ZOOM_SELECTORS : GOOGLE_MEET_SELECTORS;

  try {
    const muteBtn = await page.$(selectors.muteButton);
    if (muteBtn) {
      await muteBtn.click();
      console.log('   🔇 Muted microphone');
    }
  } catch { /* mute button not found */ }

  try {
    const videoBtn = await page.$(selectors.videoOffButton);
    if (videoBtn) {
      await videoBtn.click();
      console.log('   📷 Disabled camera');
    }
  } catch { /* video button not found */ }
}

/**
 * Leave the current meeting
 */
export async function leaveMeeting(
  page: Page,
  browser: Browser,
  platform: MeetingPlatform
): Promise<void> {
  try {
    const selectors =
      platform === 'zoom' ? ZOOM_SELECTORS : GOOGLE_MEET_SELECTORS;

    const leaveBtn = await page.$(selectors.leaveButton);
    if (leaveBtn) {
      await leaveBtn.click();
      await delay(1000);

      // For Zoom, confirm leaving
      if (platform === 'zoom') {
        try {
          const confirmBtn = await page.$(ZOOM_SELECTORS.leaveConfirm);
          if (confirmBtn) await confirmBtn.click();
        } catch { /* no confirmation needed */ }
      }
    }
  } catch (error) {
    console.error('Error leaving meeting:', error);
  }

  // Close browser
  try {
    await browser.close();
  } catch { /* already closed */ }
}

/**
 * Check if the meeting has ended
 */
export async function isMeetingEnded(page: Page, platform: MeetingPlatform): Promise<boolean> {
  try {
    if (platform === 'zoom') {
      const endedText = await page.evaluate(() => {
        return document.body.innerText.includes('This meeting has been ended') ||
               document.body.innerText.includes('The host has ended this meeting');
      });
      return endedText;
    } else {
      const ended = await page.$(GOOGLE_MEET_SELECTORS.meetingEndedContainer);
      if (ended) return true;

      const returnBtn = await page.$(GOOGLE_MEET_SELECTORS.returnToHomeButton);
      if (returnBtn) return true;
    }
  } catch {
    // Page might be closed/crashed
    return true;
  }
  return false;
}
