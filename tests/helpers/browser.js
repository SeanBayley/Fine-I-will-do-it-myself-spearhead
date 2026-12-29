'use strict';
// Drives an installed Chrome or Edge over the DevTools protocol, so the tests need no npm packages.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp'
};

function findBrowser() {
    const candidates = [
        process.env.CHROME_PATH,
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser'
    ].filter(Boolean);
    const found = candidates.find((file) => fs.existsSync(file));
    if (!found) throw new Error('No Chrome or Edge found. Set CHROME_PATH to a Chromium-based browser.');
    return found;
}

/**
 * Serves the project. `delays` maps a path to milliseconds, for testing slow responses.
 * `overrides` maps a path to a function that changes the JSON served from it.
 */
function startServer(delays, overrides) {
    const server = http.createServer((req, res) => {
        const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        const file = path.join(ROOT, urlPath);
        const send = () => {
            if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
                res.writeHead(404).end();
                return;
            }
            res.writeHead(200, {
                'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
                'Cache-Control': 'no-store'
            });
            const override = overrides.get(urlPath);
            if (override) res.end(JSON.stringify(override(JSON.parse(fs.readFileSync(file, 'utf8')))));
            else fs.createReadStream(file).pipe(res);
        };
        setTimeout(send, delays.get(urlPath) || 0);
    });
    return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Generous, because a busy computer can take several seconds over one page
async function until(check, message, timeout = 30000) {
    const end = Date.now() + timeout;
    for (;;) {
        const value = await check();
        if (value) return value;
        if (Date.now() > end) throw new Error(`Timed out waiting for ${message}`);
        await new Promise((r) => setTimeout(r, 25));
    }
}

async function launch() {
    const delays = new Map();
    const overrides = new Map();
    const server = await startServer(delays, overrides);
    const origin = `http://127.0.0.1:${server.address().port}`;
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'spearhead-tests-'));
    const child = spawn(
        findBrowser(),
        [
            '--headless=new',
            '--remote-debugging-pipe',
            `--user-data-dir=${profile}`,
            '--no-first-run',
            '--no-default-browser-check',
            '--disable-extensions',
            '--disable-background-networking',
            'about:blank'
        ],
        // The browser quits by itself when this pipe closes, even if the test run is killed
        { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] }
    );
    const exited = new Promise((resolve) => child.once('exit', resolve));

    let nextId = 0;
    const waiting = new Map();
    let onPageEvent = () => {};
    const onMessage = (text) => {
        const msg = JSON.parse(text);
        if (msg.id) {
            const { resolve, reject } = waiting.get(msg.id);
            waiting.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message));
            else resolve(msg.result);
            return;
        }
        if (msg.sessionId) onPageEvent(msg.method, msg.params);
    };
    // Messages both ways are JSON, each ending in a zero byte
    const [, , , toBrowser, fromBrowser] = child.stdio;
    let received = '';
    fromBrowser.setEncoding('utf8').on('data', (chunk) => {
        const messages = (received + chunk).split('\0');
        received = messages.pop();
        messages.forEach(onMessage);
    });
    toBrowser.on('error', () => {}); // Closing the browser breaks the pipe

    const send = (method, params = {}, sessionId) =>
        new Promise((resolve, reject) => {
            nextId += 1;
            waiting.set(nextId, { resolve, reject });
            toBrowser.write(`${JSON.stringify({ id: nextId, method, params, sessionId })}\0`);
        });

    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page((method, params) => send(method, params, sessionId), origin);
    onPageEvent = (method, params) => page.onEvent(method, params);
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Emulation.setDeviceMetricsOverride', {
        width: 1600,
        height: 1000,
        deviceScaleFactor: 1,
        mobile: false
    });

    /** Clears everything a previous test left behind. Opening a new window per test is far slower. */
    async function reset() {
        delays.clear();
        overrides.clear();
        await page.goto('package.json');
        await page.run(() => sessionStorage.clear());
        page.errors.length = 0;
        page.dialogs.length = 0;
    }

    async function close() {
        send('Browser.close').catch(() => {});
        await exited;
        server.closeAllConnections();
        server.close();
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }

    return { page, reset, close, delays, overrides };
}

class Page {
    constructor(send, origin) {
        this.send = send;
        this.origin = origin;
        /** Uncaught errors in the page. */
        this.errors = [];
        /** Text of every alert/confirm; each one is accepted. */
        this.dialogs = [];
    }

    onEvent(method, params) {
        if (method === 'Runtime.exceptionThrown') {
            const detail = params.exceptionDetails;
            this.errors.push(detail.exception?.description || detail.text);
        }
        if (method === 'Page.javascriptDialogOpening') {
            this.dialogs.push(params.message);
            this.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
        }
    }

    /** Runs a function in the page. Arguments and result must be JSON-safe. */
    async run(fn, ...args) {
        const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
            expression: `(${fn})(...${JSON.stringify(args)})`,
            returnByValue: true,
            awaitPromise: true
        });
        if (exceptionDetails) {
            throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
        }
        return result.value;
    }

    async goto(file) {
        await this.send('Page.navigate', { url: `${this.origin}/${file}` });
        await this.waitFor((url) => location.href === url && document.readyState === 'complete', [
            new URL(file, `${this.origin}/`).href
        ]);
    }

    /** Skips artwork, for tests that load many pages and only check their content. */
    async skipImages() {
        await this.send('Network.enable');
        await this.send('Network.setBlockedURLs', { urls: ['*.png', '*.jpg', '*.webp', '*.svg'] });
    }

    waitFor(fn, args = [], timeout) {
        return until(
            // The page can be between documents while it navigates
            () => this.run(fn, ...args).catch(() => false),
            `${fn} ${JSON.stringify(args)}`,
            timeout
        );
    }

    visible(selector) {
        return this.run((s) => Boolean(document.querySelector(s)?.getClientRects().length), selector);
    }

    waitVisible(selector) {
        return this.waitFor((s) => Boolean(document.querySelector(s)?.getClientRects().length), [selector]);
    }

    text(selector) {
        return this.run((s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null, selector);
    }

    /** Text of every match, in page order. */
    texts(selector) {
        return this.run(
            (s) => [...document.querySelectorAll(s)].map((el) => el.textContent.replace(/\s+/g, ' ').trim()),
            selector
        );
    }

    /** Clicks like a user could: fails when the element is missing, hidden or disabled. */
    async click(selector) {
        const problem = await this.run((s) => {
            const el = document.querySelector(s);
            if (!el) return 'is not on the page';
            if (!el.getClientRects().length) return 'is hidden';
            if (el.disabled) return 'is disabled';
            el.click();
            return null;
        }, selector);
        if (problem) throw new Error(`Cannot click ${selector}: it ${problem}`);
    }
}

module.exports = { launch, ROOT };
