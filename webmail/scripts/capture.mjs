import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const defaultBaseUrl = 'http://localhost:5173/';
const defaultOutput = 'ui/v2.7-build/captures';
const defaultEdgePath = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const viewports = [
  { label: 'desktop', width: 1280, height: 1024 },
  { label: 'mobile', width: 390, height: 884 },
];
const sections = [
  { label: 'e2-mail', query: 'mock=1&view=mail' },
  { label: 'e3-compose', query: 'mockComposer=1' },
  { label: 'e4-calendar', query: 'e4-preview&e4-view=month' },
  { label: 'e5-contacts', query: 'e5-preview' },
  { label: 'e6-settings', query: 'mock=1&view=settings' },
];
const help = `Usage: node webmail/scripts/capture.mjs [options]

Options:
  --base URL          Development server base URL (default ${defaultBaseUrl})
  --out DIR           Output folder (default ${defaultOutput})
  --list JSON_FILE    Explicit capture list; array of { name, query, width, height, language, theme, expectText? }
  --edge PATH         Edge executable (default EDGE_PATH or ${defaultEdgePath})
  --timeout-ms N      Per-step browser timeout, 1000–60000 (default 15000)
  --help, -h          Show this help

Without --list, captures five sections (E2 mail, E3 compose, E4 calendar, E5 contacts,
E6 settings) across ES/EN, light/dark, desktop 1280x1024 and mobile 390x884.
Mobile is captured at a real 390x884 browser viewport, never inside an iframe.
`;

function parseArgs(args) {
  const options = { baseUrl: defaultBaseUrl, outputDir: defaultOutput, edgePath: defaultEdgePath, timeoutMs: 15000 };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--base') options.baseUrl = args[++i];
    else if (arg === '--out') options.outputDir = args[++i];
    else if (arg === '--list') options.listPath = args[++i];
    else if (arg === '--edge') options.edgePath = args[++i];
    else if (arg === '--timeout-ms') options.timeoutMs = Number(args[++i]);
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!options.help && (!Number.isInteger(options.timeoutMs) || options.timeoutMs < 1000 || options.timeoutMs > 60000))
    throw new Error('--timeout-ms must be an integer from 1000 to 60000.');
  return options;
}

function makeDefaultCaptures() {
  return sections.flatMap(({ label, query }) =>
    ['es', 'en'].flatMap((language) => ['light', 'dark'].flatMap((theme) =>
      viewports.map(({ label: viewport, width, height }) => ({
        name: `${label}-${viewport}-${language}-${theme}`,
        query,
        width,
        height,
        language,
        theme,
        expectText: label === 'e2-mail' ? (language === 'es' ? 'Correo' : 'Inbox')
          : label === 'e3-compose' ? (language === 'es' ? 'Enviar' : 'Send')
            : label === 'e4-calendar' ? (language === 'es' ? 'Calendario' : 'Calendar')
              : label === 'e5-contacts' ? (language === 'es' ? 'Contactos' : 'Contacts')
                : (language === 'es' ? 'Ajustes' : 'Settings'),
      })),
    )),
  );
}

function readCaptureList(options) {
  const rawCaptures = options.listPath
    ? JSON.parse(readFileSync(path.resolve(options.listPath), 'utf8'))
    : makeDefaultCaptures();
  if (!Array.isArray(rawCaptures) || rawCaptures.length === 0) throw new Error('Capture list must be a non-empty JSON array.');
  const captures = rawCaptures.map((capture) => {
    const query = typeof capture?.query === 'string' ? capture.query.replace(/^\?/, '')
      : capture?.query && typeof capture.query === 'object' ? new URLSearchParams(capture.query).toString()
        : '';
    const params = new URLSearchParams(query);
    return {
      ...capture,
      query,
      language: capture.language ?? capture.lang ?? params.get('lang') ?? params.get('e1-lang') ?? 'es',
      theme: capture.theme ?? params.get('theme') ?? params.get('e1-theme') ?? 'light',
    };
  });
  for (const capture of captures) {
    if (!capture || typeof capture.name !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(capture.name))
      throw new Error('Each capture name must contain only letters, digits, underscores, or hyphens.');
    if (typeof capture.query !== 'string' || !capture.query.trim()) throw new Error(`Capture ${capture.name} requires a query string.`);
    if (!Number.isInteger(capture.width) || !Number.isInteger(capture.height) || capture.width < 1 || capture.height < 1)
      throw new Error(`Capture ${capture.name} requires positive integer width and height.`);
    if (!['es', 'en'].includes(capture.language)) throw new Error(`Capture ${capture.name} requires language "es" or "en".`);
    if (!['light', 'dark'].includes(capture.theme)) throw new Error(`Capture ${capture.name} requires theme "light" or "dark".`);
    if (capture.readySelector !== undefined && (typeof capture.readySelector !== 'string' || !capture.readySelector.trim()))
      throw new Error(`Capture ${capture.name} has an invalid readySelector.`);
  }
  return captures;
}

function makeCaptureUrl(baseUrl, capture) {
  const url = new URL(baseUrl);
  const params = new URLSearchParams(capture.query.replace(/^\?/, ''));
  params.set('lang', capture.language);
  params.set('theme', capture.theme);
  params.set('e1-lang', capture.language);
  params.set('e1-theme', capture.theme);
  url.search = params.toString();
  return url.toString();
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDevToolsPort(profileDir, child, timeoutMs) {
  const portFile = path.join(profileDir, 'DevToolsActivePort');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Edge exited before opening DevTools (status ${child.exitCode}).`);
    if (existsSync(portFile)) {
      const port = Number(readFileSync(portFile, 'utf8').split(/\r?\n/, 1)[0]);
      if (Number.isInteger(port) && port > 0) return port;
    }
    await delay(100);
  }
  throw new Error(`Timed out after ${timeoutMs} ms waiting for Edge DevTools.`);
}

class CdpClient {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Map();
    socket.addEventListener('message', (event) => {
      let message;
      try { message = JSON.parse(String(event.data)); } catch { return; }
      if (message.id !== undefined) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(message.error.message ?? JSON.stringify(message.error)));
        else pending.resolve(message.result ?? {});
        return;
      }
      for (const listener of this.listeners.get(message.method) ?? []) listener(message.params ?? {});
    });
    socket.addEventListener('close', () => {
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('Edge DevTools connection closed.'));
      }
      this.pending.clear();
    });
  }

  static async connect(url, timeoutMs) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out connecting to Edge DevTools.')), timeoutMs);
      socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Could not connect to Edge DevTools.')); }, { once: true });
    });
    return new CdpClient(socket);
  }

  send(method, params = {}, timeoutMs = 15000) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timed out in CDP command ${method}.`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  waitFor(method, timeoutMs) {
    let timer;
    let listener;
    const promise = new Promise((resolve, reject) => {
      const listeners = this.listeners.get(method) ?? new Set();
      listener = (params) => { clearTimeout(timer); listeners.delete(listener); resolve(params); };
      timer = setTimeout(() => { listeners.delete(listener); reject(new Error(`Timed out waiting for ${method}.`)); }, timeoutMs);
      listeners.add(listener);
      this.listeners.set(method, listeners);
    });
    return {
      promise,
      cancel: () => {
        clearTimeout(timer);
        this.listeners.get(method)?.delete(listener);
      },
    };
  }

  close() {
    try { this.socket.close(); } catch { /* already closed */ }
  }
}

async function evaluate(client, expression, timeoutMs) {
  const result = await client.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, timeoutMs);
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text ?? 'Page evaluation failed.');
  return result.result?.value;
}

function pngDimensions(buffer) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(signature)) throw new Error('Edge returned an empty or invalid PNG.');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function safeTempRoot(tempRoot) {
  const osTemp = path.resolve(tmpdir());
  const resolved = path.resolve(tempRoot);
  return resolved.startsWith(`${osTemp}${path.sep}`) && /^miautrix-capture-[a-zA-Z0-9]+$/.test(path.basename(resolved));
}

async function stopEdge(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    const taskkillPath = path.join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'taskkill.exe');
    const result = spawnSync(taskkillPath, ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    if (result.error && child.exitCode === null) child.kill();
  } else if (child.exitCode === null) {
    child.kill();
  }
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = async (timeoutMs) => {
    if (child.exitCode !== null || child.signalCode !== null) return true;
    return Promise.race([once(child, 'exit').then(() => true), delay(timeoutMs).then(() => false)]);
  };
  if (await exited(3000)) return;
  child.kill();
  child.kill('SIGKILL');
  if (!(await exited(2000))) throw new Error('Edge did not exit; refusing to clean its profile while the process may still be using it.');
}

function makeTempTreeWritable(root) {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const entryPath = path.join(root, entry.name);
    if (entry.isDirectory()) makeTempTreeWritable(entryPath);
    try {
      const mode = lstatSync(entryPath).mode;
      chmodSync(entryPath, mode | 0o200);
    } catch {
      // The bounded rm retries below report persistent locks or permission failures.
    }
  }
}

function removeTempTree(tempRoot) {
  if (!safeTempRoot(tempRoot)) throw new Error(`Refusing unsafe Edge profile cleanup path: ${tempRoot}`);
  try {
    rmSync(tempRoot, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
  } catch (error) {
    if (error?.code !== 'EPERM' && error?.code !== 'EACCES') throw error;
    makeTempTreeWritable(tempRoot);
    rmSync(tempRoot, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
  }
}

async function captureOne({ capture, options }) {
  if (!existsSync(options.edgePath)) throw new Error(`Edge not found at ${options.edgePath}; set EDGE_PATH or pass --edge.`);
  const tempRoot = mkdtempSync(path.join(tmpdir(), 'miautrix-capture-'));
  const profileDir = path.join(tempRoot, 'edge-profile');
  mkdirSync(profileDir, { recursive: true });
  const edge = spawn(options.edgePath, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--remote-debugging-address=127.0.0.1',
    '--remote-debugging-port=0', '--remote-allow-origins=*', `--user-data-dir=${profileDir}`,
    `--window-size=${capture.width},${capture.height}`, 'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  let cdp;
  try {
    const port = await waitForDevToolsPort(profileDir, edge, options.timeoutMs);
    const targetsResponse = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(options.timeoutMs) });
    if (!targetsResponse.ok) throw new Error(`Edge DevTools returned HTTP ${targetsResponse.status} for target list.`);
    const targets = await targetsResponse.json();
    const target = targets.find((item) => item.type === 'page' && item.webSocketDebuggerUrl);
    if (!target) throw new Error('Edge did not expose a page target.');
    cdp = await CdpClient.connect(target.webSocketDebuggerUrl, options.timeoutMs);
    await cdp.send('Page.enable', {}, options.timeoutMs);
    await cdp.send('Runtime.enable', {}, options.timeoutMs);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: capture.width,
      height: capture.height,
      deviceScaleFactor: 1,
      mobile: capture.width < 500,
    }, options.timeoutMs);
    await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Madrid' }, options.timeoutMs);
    const touchSettings = { enabled: capture.width < 500 };
    if (capture.width < 500) touchSettings.maxTouchPoints = 1;
    await cdp.send('Emulation.setTouchEmulationEnabled', touchSettings, options.timeoutMs);
    const storageSetup = Object.entries(capture.localStorage ?? {}).map(([key, value]) => `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(String(value))});`).join(' ');
    const preferencesScript = `localStorage.setItem('miautrix.lang', ${JSON.stringify(capture.language)}); localStorage.setItem('miautrix.theme', ${JSON.stringify(capture.theme)}); ${storageSetup}`;
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: preferencesScript }, options.timeoutMs);
    const loadEvent = cdp.waitFor('Page.loadEventFired', options.timeoutMs);
    // Attach a rejection handler before the navigation command can time out, avoiding an
    // unhandled event-wait rejection if both waits expire in the same event-loop turn.
    loadEvent.promise.catch(() => {});
    const url = makeCaptureUrl(options.baseUrl, capture);
    const navigation = await cdp.send('Page.navigate', { url }, options.timeoutMs);
    if (navigation.errorText) {
      loadEvent.cancel();
      throw new Error(`Navigation failed for ${capture.name}: ${navigation.errorText}`);
    }
    await loadEvent.promise;
    if (capture.readySelector) {
      await evaluate(cdp, `new Promise((resolve,reject)=>{const selector=${JSON.stringify(capture.readySelector)};const deadline=performance.now()+${options.timeoutMs-500};const check=()=>{try{if(document.querySelector(selector)){observer.disconnect();clearInterval(timer);resolve(true);return}}catch(error){observer.disconnect();clearInterval(timer);reject(error);return}if(performance.now()>=deadline){observer.disconnect();clearInterval(timer);reject(new Error('Timed out waiting for selector '+selector))}};const observer=new MutationObserver(check);observer.observe(document.documentElement,{childList:true,subtree:true});const timer=setInterval(check,50);check()})`, options.timeoutMs);
    }
    await evaluate(cdp, `new Promise((resolve,reject)=>{const deadline=performance.now()+${options.timeoutMs-500};const check=()=>{if((document.body?.innerText||'').trim().length>=20){observer.disconnect();clearInterval(timer);resolve(true);return}if(performance.now()>=deadline){observer.disconnect();clearInterval(timer);reject(new Error('Timed out waiting for rendered page content'))}};const observer=new MutationObserver(check);observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true});const timer=setInterval(check,100);check()})`, options.timeoutMs);
    if (capture.dispatchInstallPrompt) await evaluate(cdp, `(()=>{const e=Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{prompt:async()=>{},userChoice:Promise.resolve({outcome:'accepted',platform:'web'})});window.dispatchEvent(e);return true})()`, options.timeoutMs);
    if (capture.installPromptSelector) await evaluate(cdp, `new Promise((resolve,reject)=>{const selector=${JSON.stringify(capture.installPromptSelector)};const deadline=performance.now()+${options.timeoutMs-500};const check=()=>{if(document.querySelector(selector)){observer.disconnect();clearInterval(timer);resolve(true);return}if(performance.now()>=deadline){observer.disconnect();clearInterval(timer);reject(new Error('Timed out waiting for selector '+selector))}};const observer=new MutationObserver(check);observer.observe(document.documentElement,{childList:true,subtree:true});const timer=setInterval(check,50);check()})`, options.timeoutMs);
    if (capture.expectText) await evaluate(cdp, `new Promise((resolve,reject)=>{const expected=${JSON.stringify(capture.expectText)}.toLocaleLowerCase();const deadline=performance.now()+${options.timeoutMs-500};const check=()=>{if((document.body?.innerText||'').toLocaleLowerCase().includes(expected)){observer.disconnect();clearInterval(timer);resolve(true);return}if(performance.now()>=deadline){observer.disconnect();clearInterval(timer);reject(new Error('Timed out waiting for expected text '+expected))}};const observer=new MutationObserver(check);observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true});const timer=setInterval(check,100);check()})`, options.timeoutMs);
    if (capture.clickLabel) await evaluate(cdp, `(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.getAttribute('aria-label')===${JSON.stringify(capture.clickLabel)});if(!b)throw new Error('Could not find button '+${JSON.stringify(capture.clickLabel)});b.click();return true})()`, options.timeoutMs);
    const ready = await evaluate(cdp, `(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {width:innerWidth,height:innerHeight,lang:document.documentElement.lang,theme:document.documentElement.classList.contains('dark')?'dark':'light',text:document.body.innerText||''}})()`, options.timeoutMs);
    if (ready.width !== capture.width || ready.height !== capture.height) throw new Error(`${capture.name}: viewport is ${ready.width}x${ready.height}, expected ${capture.width}x${capture.height}.`);
    if (ready.lang?.toLowerCase() !== capture.language) throw new Error(`${capture.name}: document language is "${ready.lang}", expected "${capture.language}".`);
    if (ready.theme !== capture.theme) throw new Error(`${capture.name}: rendered theme is "${ready.theme}", expected "${capture.theme}".`);
    if (capture.expectText && !ready.text.toLocaleLowerCase().includes(capture.expectText.toLocaleLowerCase()))
      throw new Error(`${capture.name}: page did not contain expected text "${capture.expectText}".`);
    if (ready.text.trim().length < 20) throw new Error(`${capture.name}: page content is empty or incomplete.`);
    const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false }, options.timeoutMs);
    const png = Buffer.from(screenshot.data ?? '', 'base64');
    if (png.length < 128) throw new Error(`${capture.name}: screenshot was empty (${png.length} bytes).`);
    const dimensions = pngDimensions(png);
    if (dimensions.width !== capture.width || dimensions.height !== capture.height)
      throw new Error(`${capture.name}: PNG is ${dimensions.width}x${dimensions.height}, expected ${capture.width}x${capture.height}.`);
    const outputPath = path.resolve(options.outputDir, `${capture.name}.png`);
    mkdirSync(path.dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, png);
    console.log(`${capture.name} ${dimensions.width}x${dimensions.height} ${png.length} bytes -> ${outputPath}`);
  } finally {
    cdp?.close();
    await stopEdge(edge);
    removeTempTree(tempRoot);
  }
}

try {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(help);
    process.exit(0);
  }
  const captures = readCaptureList(options);
  for (const capture of captures) await captureOne({ capture, options });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  console.error(help);
  process.exitCode = 1;
}
