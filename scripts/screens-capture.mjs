#!/usr/bin/env node
/**
 * Screen capture: writes a print-screen of each of the shop's screens to `<repo>/.skuld/screens/<slug>.png`, the
 * files Skuld's Stories lens shows in place of its schematic of a screen.
 *
 *   npm run screens:capture              (from the repo root; needs `npm run build` first)
 *   npm run screens:capture -- --check   (no capture: exit 1 when a screen has no print-screen or a file has no screen)
 *
 * The convention: a page or a UI flow names its screens with `@screen <Name> (<route>)` (client/src/pages and
 * client/src/flows); the file of a screen is the scanner's slug of that name (`Sign In` -> `sign-in.png`), a PNG of
 * the visible page at 1440x900 and 1x.
 *
 * The approach: no new dependency. It starts the seeded shop (scripts/screens/shop-harness.ts: the real server flows
 * and the real client build on a loopback port, with in-memory shop models in place of MongoDB) and drives headless
 * Chrome over the DevTools protocol (Node 22+ has WebSocket and fetch built in). Nothing leaves the machine. The
 * data is fixed (the catalogue and discount codes of `npm run seed`, a demo customer, three paid orders, three lines
 * in the cart), so the pictures only change when a screen does.
 *
 * One state per screen lives in STATES below. This script fails when a `@screen` tag has no state (add one there)
 * or a state leaves a spinner or an error on the page, and removes nothing: a PNG without a screen is only reported.
 * `optipng` (when installed) shrinks the files without changing a pixel. Env: CHROME_BIN.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SERVER = path.join(ROOT, 'server');
const CLIENT_SRC = path.join(ROOT, 'client', 'src');
const OUT = path.join(ROOT, '.skuld', 'screens');
const [W, H] = [1440, 900];
const args = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The scanner's slug of a screen name (lowercase, dashes): `Sign In` -> `sign-in`. */
export const slugOf = (name) => name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled';

/** The screens the pages and the UI flows name: slug -> { name, route }. */
export function taggedScreens(dirs = [path.join(CLIENT_SRC, 'pages'), path.join(CLIENT_SRC, 'flows')]) {
  const out = new Map();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name)) for (const m of fs.readFileSync(p, 'utf8').matchAll(/^\s*\*\s*@screen\s+(.+?)\s*\(([^)]*)\)\s*$/gm)) out.set(slugOf(m[1]), { name: m[1], route: m[2] });
    }
  };
  for (const dir of dirs) if (fs.existsSync(dir)) walk(dir);
  return new Map([...out].sort(([a], [b]) => a.localeCompare(b)));
}

/* ------------------------------------------------------------------ states */

/** In-page: the page has this text somewhere. */
const hasText = (text) => `document.body.innerText.includes(${JSON.stringify(text)})`;

/** Types the discount code into the cart and waits for the server to accept it. */
async function applyDiscount(page) {
  await page.goto('/cart');
  await page.until('!!document.querySelector("#discount-code-cart")', 'the discount field of the cart');
  await page.fill('#discount-code-cart', 'WELCOME10');
  await page.clickButton('Apply');
  await page.until(`!document.querySelector("#discount-code-cart") && ${hasText('WELCOME10')}`, 'the applied discount code');
}

/**
 * One state per screen: slug -> how to bring the app to it. `signedIn: false` opens the page as a visitor; every
 * other state is the demo customer. `shop` is what the harness seeded ({ productId, orderId }).
 */
const STATES = {
  'sign-in': {
    signedIn: false,
    async open(page) {
      await page.goto('/login');
      await page.until('!!document.querySelector("#sign-in-email")', 'the sign-in form');
      await page.fill('#sign-in-email', 'demo@example.com');
      await page.fill('#sign-in-password', 'correct horse battery');
    },
  },
  'sign-up': {
    signedIn: false,
    async open(page) {
      await page.goto('/signup');
      await page.until('!!document.querySelector("#sign-up-email")', 'the sign-up form');
      await page.fill('#sign-up-name', 'Sam Rivera');
      await page.fill('#sign-up-email', 'sam@example.com');
      await page.fill('#sign-up-password', 'correct horse battery');
    },
  },
  catalogue: {
    async open(page) {
      await page.goto('/');
      await page.until(`${hasText('Canvas tote bag')} && ${hasText('Brass bookmark')}`, 'the products');
    },
  },
  product: {
    async open(page, shop) {
      await page.goto(`/products/${shop.productId}`);
      await page.until('!!document.querySelector("#product-quantity")', 'the product');
    },
  },
  cart: { open: applyDiscount },
  checkout: {
    async open(page) {
      await applyDiscount(page);
      await page.clickButton('Checkout');
      await page.until(`location.pathname === "/checkout" && ${hasText('Place order')} && ${hasText('WELCOME10')}`, 'the checkout summary');
    },
  },
  orders: {
    async open(page) {
      await page.goto('/orders');
      await page.until('[...document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "View").length === 3', 'the three orders');
    },
  },
  order: {
    async open(page, shop) {
      await page.goto(`/orders/${shop.orderId}`);
      await page.until(`${hasText('Ceramic mug')} && ${hasText('WELCOME10')}`, 'the order with its discount');
    },
  },
};

/** In-page: what must not be on a print-screen. Returns a reason, or ''. */
const UNCLEAN = `(() => {
  if (document.querySelector('[role="status"], .animate-spin, .animate-pulse')) return 'a spinner or a skeleton is still showing';
  if (document.querySelector('[role="alert"], [data-sonner-toast]')) return 'an error message or a toast is showing';
  if (document.querySelector('vite-error-overlay')) return 'a dev overlay is showing';
  if (!document.querySelector('#root')?.innerText.trim()) return 'the page is empty';
  return '';
})()`;

/* ----------------------------------------------------------------- harness */

const children = [];
const stopAll = () => { for (const cp of children.splice(0)) { try { cp.kill(); } catch { /* already gone */ } } };

/** Starts the seeded shop inside the server's module context and resolves with its ready line. */
function startShop() {
  if (!fs.existsSync(path.join(ROOT, 'client', 'dist', 'index.html'))) throw new Error('client/dist is missing: run `npm run build` first');
  const tsNode = path.join(SERVER, 'node_modules', 'ts-node', 'dist', 'bin.js');
  if (!fs.existsSync(tsNode)) throw new Error('server dependencies are not installed: run `npm run setup` first');
  // The shop runs on in-memory models: no database variable may reach it, and no .env file is loaded.
  const { MONGODB_URI: _uri, MONGODB_DB: _db, ...env } = process.env;
  const cp = spawn(process.execPath, [tsNode, '-r', 'tsconfig-paths/register', path.join(HERE, 'screens', 'shop-harness.ts')], {
    cwd: SERVER,
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...env, NODE_PATH: path.join(SERVER, 'node_modules'), TS_NODE_PROJECT: path.join(SERVER, 'tsconfig.json'), TS_NODE_TRANSPILE_ONLY: 'true', NODE_NO_WARNINGS: '1' },
  });
  children.push(cp);
  return new Promise((resolve, reject) => {
    let out = '';
    cp.stdout.on('data', (chunk) => {
      out += chunk;
      const line = out.split('\n').find((l) => l.startsWith('{"ready"'));
      if (line) resolve(JSON.parse(line));
    });
    cp.on('exit', (code) => reject(new Error(`the seeded shop exited (${code}) before it was ready`)));
    setTimeout(() => reject(new Error('the seeded shop did not become ready in 60 s')), 60_000).unref();
  });
}

/* ---------------------------------------------------------------- DevTools */

const CHROME = process.env.CHROME_BIN
  || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));

async function launchChrome() {
  if (!CHROME) throw new Error('no Chrome or Chromium found: set CHROME_BIN');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopfront-screens-'));
  const cp = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--hide-scrollbars', '--disable-partial-raster', '--force-device-scale-factor=1', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--lang=en-US', 'about:blank'], { stdio: 'ignore' });
  children.push(cp);
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  if (!fs.existsSync(portFile)) throw new Error('Chrome did not start');
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    if (!target) await sleep(100);
  }
  if (!target) throw new Error('Chrome opened no page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }).then((d) => d.result ?? d);
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'evaluate failed');
    return r.result?.value;
  };
  await send('Page.enable');
  return { send, ev, close: () => { ws.close(); cp.kill(); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temp folder */ } } };
}

/** The few moves a state needs, on top of the DevTools connection. */
function pageOf(chrome, origin) {
  const until = async (expression, what) => {
    for (let i = 0; i < 80; i++) { if (await chrome.ev(expression).catch(() => false)) return; await sleep(125); }
    throw new Error(`${what} never appeared`);
  };
  return {
    until,
    goto: (route) => chrome.send('Page.navigate', { url: origin + route }),
    /** Sets a React input the way typing does: the native setter, then an `input` event. */
    fill: (selector, value) => chrome.ev(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`),
    clickButton: async (label) => {
      const find = `[...document.querySelectorAll('main button, main a')].find((b) => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled)`;
      await until(`!!${find}`, `the "${label}" button`);
      await chrome.ev(`${find}.click()`);
    },
  };
}

async function capture(screens) {
  const shop = await startShop();
  const chrome = await launchChrome();
  const page = pageOf(chrome, shop.origin);
  const failed = [];
  fs.mkdirSync(OUT, { recursive: true });
  await chrome.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await chrome.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'prefers-color-scheme', value: 'light' }] });
  // A session the browser keeps as the app does (localStorage `shopSession`), in English.
  const boot = (signedIn) => `try {
    localStorage.clear();
    localStorage.setItem('appLanguage', 'en');
    ${signedIn ? `localStorage.setItem('shopSession', ${JSON.stringify(JSON.stringify(shop.session))});` : ''}
  } catch { /* about:blank has no storage */ }
  // No transition or animation: a print-screen never catches a colour half way.
  addEventListener('DOMContentLoaded', () => {
    const still = document.createElement('style');
    still.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }';
    document.head.append(still);
  });`;

  for (const [slug, screen] of screens) {
    const state = STATES[slug];
    if (!state) continue;
    await chrome.send('Page.navigate', { url: 'about:blank' });
    const { identifier } = await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: boot(state.signedIn !== false) });
    try {
      await state.open(page, shop);
      await chrome.ev('document.fonts.ready.then(() => 1)').catch(() => 0);
      // Toasts leave by themselves; a spinner or an error that stays fails the screen.
      let unclean = '';
      for (let i = 0; i < 64; i++) { unclean = await chrome.ev(UNCLEAN); if (!unclean) break; await sleep(125); }
      if (unclean) throw new Error(unclean);
      await chrome.ev('document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0)');
      await sleep(400);
      await chrome.ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
      const shot = await chrome.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, `${slug}.png`), Buffer.from(shot.data, 'base64'));
    } catch (error) {
      failed.push(slug);
      console.error(`screens-capture: @screen ${screen.name} (${screen.route}) was not captured: ${error.message}`);
    }
    await chrome.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
  chrome.close();
  return failed;
}

/* -------------------------------------------------------------------- main */

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const pngs = () => (fs.existsSync(OUT) ? fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).sort() : []);
/** Width and height of a PNG, from its IHDR chunk. */
const sizeOf = (file) => { const b = fs.readFileSync(file); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

async function main() {
  const screens = taggedScreens();
  if (!screens.size) { console.error('screens-capture: no @screen tag found under client/src/pages or client/src/flows'); return 2; }
  const stateless = [...screens.keys()].filter((slug) => !STATES[slug]);
  for (const slug of stateless) console.error(`screens-capture: @screen ${screens.get(slug).name} (${screens.get(slug).route}) has no capture state: add '${slug}' to STATES in scripts/screens-capture.mjs`);

  let failed = [];
  if (!args.includes('--check')) {
    try { failed = await capture(screens); } catch (error) { console.error(`screens-capture: the capture failed: ${error.message}`); return 1; } finally { stopAll(); }
    const written = pngs().filter((f) => screens.has(f.slice(0, -4)) && !failed.includes(f.slice(0, -4))).map((f) => path.join(OUT, f));
    const optipng = written.length ? spawnSync('optipng', ['-quiet', '-o2', ...written], { stdio: 'inherit' }) : {};
    if (optipng.error) console.log('screens-capture: optipng is not installed, the files are left as Chrome wrote them');
  }

  const have = new Set(pngs().map((f) => f.slice(0, -4)));
  const missing = [...screens.keys()].filter((slug) => !have.has(slug));
  const extra = [...have].filter((slug) => !screens.has(slug));
  const wrongSize = [];
  for (const [slug, s] of screens) {
    if (!have.has(slug)) continue;
    const file = path.join(OUT, `${slug}.png`);
    const size = sizeOf(file);
    if (size !== `${W}x${H}`) wrongSize.push(slug);
    console.log(`.skuld/screens/${`${slug}.png`.padEnd(14)} ${kb(fs.statSync(file).size).padStart(9)}  ${size}  @screen ${s.name} (${s.route})`);
  }
  for (const slug of missing) console.error(`screens-capture: no print-screen of @screen ${screens.get(slug).name} (${screens.get(slug).route}): run \`npm run screens:capture\``);
  for (const slug of wrongSize) console.error(`screens-capture: .skuld/screens/${slug}.png is not ${W}x${H}`);
  for (const slug of extra) console.error(`screens-capture: .skuld/screens/${slug}.png matches no @screen tag`);
  return stateless.length || failed.length || missing.length || wrongSize.length || (args.includes('--check') && extra.length) ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((code) => process.exit(code), (error) => { stopAll(); console.error(error); process.exit(1); });
