import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const base = args[args.indexOf('--base') + 1] || 'http://localhost:5192/';
const output = path.resolve(args[args.indexOf('--out') + 1] || 'ui/v2.7-build/visual/r8b/contrast.md');
const edgePath = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const settingsCases = ["generalLanguage", "folders", "security", "devices", "rules", "signatures", "flagAlerts"]
  .flatMap(section => [
    [`Settings ${section} desktop`, `screen=11&mock=1&view=settings#settings-${section}`, [1280, 1080], section],
    [`Settings ${section} mobile`, `screen=11&mock=1&view=settings#settings-${section}`, [390, 884], section],
  ]);
const cases = [
  ['Inbox 01', 'screen=01&mock=1', [1280, 1080], 'Inbox'], ['Inbox 01 mobile', 'screen=01&mock=1', [390, 884], 'Inbox'],
  ['Inbox 05', 'screen=05&mock=1', [1280, 1080], 'Inbox'], ['Inbox 05 mobile', 'screen=05&mock=1', [390, 884], 'Inbox'],
  ['Reader 15', 'screen=15&mock=1', [1280, 1080], 'Quarterly'], ['Reader 15 mobile', 'screen=15&mock=1', [390, 884], 'Quarterly'],
  ['Contacts 13', 'screen=13&mock=1', [1280, 1080], 'Contacts'], ['Contacts 14', 'screen=14&mock=1', [390, 884], 'Contacts'],
  ...settingsCases,
  ['Calendar 09', 'screen=09&mock=1', [1280, 1080], 'Calendar'], ['Calendar 10', 'screen=10&mock=1', [390, 884], 'Calendar'],
  ['Login 03', 'screen=03&mock=1', [1280, 1080], 'Sign in'], ['Login 04', 'screen=04&mock=1', [390, 884], 'Sign in'],
  ['Install 27', 'screen=27&mock=1', [1280, 1080], 'Install'], ['Install 27 mobile', 'screen=27&mock=1', [390, 884], 'Install'],
];

const temp = mkdtempSync(path.join(tmpdir(), 'miautrix-contrast-'));
const edge = spawn(edgePath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--remote-allow-origins=*', `--user-data-dir=${path.join(temp, 'profile')}`, 'about:blank'], { stdio: 'ignore', windowsHide: true });
let socket;
try {
  let port;
  const deadline = Date.now() + 15000;
  while (!port && Date.now() < deadline) {
    try { port = Number(readFileSync(path.join(temp, 'profile', 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  if (!port) throw new Error('Edge DevTools did not start.');
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x => x.type === 'page');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = event => { const msg = JSON.parse(event.data); if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); socket.send(JSON.stringify({ id: n, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.setItem('miautrix.lang','en');localStorage.setItem('miautrix.theme','dark');" });
  const results = [];
  for (const [name, query, [width, height], expected] of cases) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
    await send('Page.navigate', { url: new URL(`?${query}&lang=en&theme=dark`, base).href });
    await new Promise(r => setTimeout(r, 1300));
    const expression = `(()=>{
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      const rgba=s=>{const m=s.match(/^rgba?\\(([^)]+)\\)$/);if(m){const v=m[1].split(/[ ,/]+/).filter(Boolean).map(Number);return [v[0],v[1],v[2],(v[3]??1)*255]}ctx.clearRect(0,0,1,1);ctx.fillStyle=s;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data]};
      const rgb=s=>rgba(s).slice(0,3),lum=c=>{const x=c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*x[0]+.7152*x[1]+.0722*x[2]},mix=(fg,bg,a)=>fg.map((v,i)=>v*a+bg[i]*(1-a));
      const nodes=[],largeLightPanels=[];
      const scan=(doc,allowLightCanvas=false)=>{for(const el of doc.querySelectorAll('body *')){
        const r=el.getBoundingClientRect(),s=getComputedStyle(el);
        if(!r.width||!r.height||s.display==='none'||s.visibility==='hidden'||Number(s.opacity)===0)continue;
        let bg=[255,255,255];const chain=[];for(let p=el;p&&p.nodeType===1;p=p.parentElement)chain.unshift(p);for(const p of chain){const parsed=rgba(getComputedStyle(p).backgroundColor),a=parsed[3]/255;if(a)bg=mix(parsed.slice(0,3),bg,a)}
        if(!allowLightCanvas&&!el.closest('[data-contrast-allow-light-canvas]')&&r.width>=200&&r.height>=100&&lum(bg)>.8)largeLightPanels.push({tag:el.tagName,classes:String(el.className||'').slice(0,100),width:Math.round(r.width),height:Math.round(r.height),background:'rgb('+bg.map(Math.round).join(',')+')'});
        if(!el.children.length&&!el.matches('script,style,svg,path')){const text=(el.textContent||'').trim();if(!text)continue;const fg=rgb(s.color),ratio=(Math.max(lum(fg),lum(bg))+.05)/(Math.min(lum(fg),lum(bg))+.05),size=parseFloat(s.fontSize),weight=parseInt(s.fontWeight)||400,limit=(size>=24||size>=18.66&&weight>=700)?3:4.5;nodes.push({text:text.slice(0,100),ratio:+ratio.toFixed(2),limit,color:s.color,background:'rgb('+bg.map(Math.round).join(',')+')',ownBackground:getComputedStyle(el).backgroundColor,size,weight});}
      }for(const f of doc.querySelectorAll('iframe'))try{if(f.contentDocument)scan(f.contentDocument,true)}catch{} };
      scan(document);return {title:document.title,text:(document.body.innerText||'').slice(0,80),nodes,offenders:nodes.filter(n=>n.ratio<n.limit),largeLightPanels};
    })()`;
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    const data = res.result.value;
    results.push({ name, viewport: `${width}×${height}`, expected, ...data });
  }
  const lines = ['# Dark theme contrast audit', '', 'Computed text and nearest effective ancestor background were checked at both desktop and mobile viewports. Threshold: 4.5:1, or 3:1 for large/bold text.', '', 'This is the current (after) audit output. The before run was not retained as a structured per-node audit; the original token defects are recorded in the bug notes below.', '', '## Results', ''];
  for (const item of results) {
    lines.push(`### ${item.name} (${item.viewport})`, '', `Visible text nodes: ${item.nodes.length}; contrast offenders: ${item.offenders.length}; large light panels: ${item.largeLightPanels.length}.`, '');
    if (item.offenders.length) {
      lines.push('| Text | Ratio | Required | Foreground | Effective background | Element background |', '|---|---:|---:|---|---|');
      for (const n of item.offenders) lines.push(`| ${n.text.replaceAll('|', '\\|')} | ${n.ratio}:1 | ${n.limit}:1 | ${n.color} | ${n.background} | ${n.ownBackground} |`);
    } else lines.push('No below-threshold text nodes found.');
    if (item.largeLightPanels.length) {
      lines.push('', '| Large light panel | Size | Background |', '|---|---:|---|');
      for (const panel of item.largeLightPanels) lines.push(`| ${panel.tag} ${panel.classes.replaceAll('|', '\\|')} | ${panel.width}×${panel.height} | ${panel.background} |`);
    }
    lines.push('');
  }
  lines.push('## Known before fixes', '', '- Install sheet domain, feature copy, and icon accents inherited dark-on-dark/low contrast classes.', '- HTML email canvas inherited dark navy and light blue defaults, reducing readability for light-background email markup.', '- Reader subject used the pale `dark-primary` token.');
  const { writeFileSync, mkdirSync } = await import('node:fs'); mkdirSync(path.dirname(output), { recursive: true }); writeFileSync(output, `${lines.join('\n')}\n`);
  console.log(`Wrote ${output}; ${results.reduce((n, r) => n + r.offenders.length + r.largeLightPanels.length, 0)} total contrast/panel offenders.`);
} finally { socket?.close(); if (edge.exitCode === null) { edge.kill(); await new Promise(resolve => edge.once('exit', resolve)); } rmSync(temp, { recursive: true, force: true }); }
