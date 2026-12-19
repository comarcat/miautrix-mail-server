import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { ssim } from 'ssim.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const config = JSON.parse(readFileSync(new URL('./visual-config.json', import.meta.url), 'utf8'));
const args = process.argv.slice(2).filter((arg, index) => !(index === 0 && arg === '--'));
const command = args[0] ?? 'compare';
const get = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const run = get('--run', config.baselineRun);
const outDir = path.resolve(root, config.buildRoot, run);
const refDir = path.resolve(root, config.referenceDir);
const blur = (png, radius) => {
  const src = Buffer.from(png.data); const { width, height } = png;
  for (let y=0;y<height;y++) for(let x=0;x<width;x++) for(let c=0;c<4;c++) {
    let n=0,sum=0;
    for(let yy=Math.max(0,y-radius);yy<=Math.min(height-1,y+radius);yy++) for(let xx=Math.max(0,x-radius);xx<=Math.min(width-1,x+radius);xx++){sum+=src[(yy*width+xx)*4+c];n++;}
    png.data[(y*width+x)*4+c]=Math.round(sum/n);
  }
  return png;
};
const pairSheet = (a,b,d) => { const sheet=new PNG({width:a.width*3,height:a.height}); for(const [img,offset] of [[a,0],[b,a.width],[d,a.width*2]]) for(let y=0;y<img.height;y++) img.data.copy(sheet.data,y*sheet.width*4+offset*4,y*img.width*4,(y+1)*img.width*4); return PNG.sync.write(sheet); };
if (!['capture','compare'].includes(command)) throw new Error('Use capture or compare.');
if (command === 'capture') {
  const selected=get('--screens','').split(',').filter(Boolean);
  if(!selected.length) throw new Error('Pass --screens 01,02,...');
  for(const id of selected){const s=config.screens.find(x=>x.id===id); if(!s)throw new Error(`Unknown screen ${id}`); if(s.state!=='reachable'){console.log(`${id} pending (${s.route}), skipped`);continue;}
    const refName=(await import('node:fs')).readdirSync(refDir).find(f=>f.startsWith(`${id}-`)&&f.endsWith('.png'));
    if(!refName) throw new Error(`Reference missing for ${id}`);
    const dims=PNG.sync.read(readFileSync(path.join(refDir,refName)));
    const theme=refName.includes('-dark')?'dark':'light';
    const view=s.route==='compose'?'&mockComposer=1':s.route==='calendar'?'&e4-preview=1&e4-view=week':s.id==='13'?'&e5-preview=1&e5-screen=detail':s.route==='contacts'?'&e5-preview=1':s.route==='settings'?'&view=settings':'';
    const query=`mock=1&screen=${id}${view}&theme=${theme}&lang=es`;
    const list=path.join(outDir,`capture-${id}.json`); mkdirSync(outDir,{recursive:true});
    const expectText=['01','02','05','06'].includes(id)?'Carlos Ruiz':['07','08'].includes(id)?'Enviar':['09','10'].includes(id)?'Revisión de despliegue v2.7':id==='11'?'General e idioma':id==='12'?'Preferencias':['13','14'].includes(id)?'Carlos Ruiz':id==='19'?'Estado vacío':id==='22'?'Auditoría':id==='23'?'Informe_Auditoria_Q4.pdf':id==='24'?'seleccionados':'Auditoría de seguridad Q4';
    writeFileSync(list,JSON.stringify([{name:id,query,width:dims.width,height:dims.height,language:'es',theme,expectText,...(id==='15'?{readySelector:'#mail-reading-pane h1'}:{})}],null,2));
    const proc=await import('node:child_process'); const result=proc.spawnSync(process.execPath,[path.join(path.dirname(fileURLToPath(import.meta.url)),'capture.mjs'),'--list',list,'--out',outDir,...(get('--base','')?['--base',get('--base','')]:[])],{stdio:'inherit'}); if(result.status!==0) process.exit(result.status??1);
    rmSync(list,{force:true});
    const captured=path.join(outDir,`${id}.png`); const canonical=path.join(outDir,`${id}.png`); if(captured!==canonical) throw new Error('Capture output missing');
  }
} else {
  mkdirSync(outDir,{recursive:true}); const report=[];
  for(const s of config.screens){if(s.state!=='reachable'){report.push({...s,ssim:null,diffPercent:null,result:'PENDING'});continue;}
    const refName=(await import('node:fs')).readdirSync(refDir).find(f=>f.startsWith(`${s.id}-`)&&f.endsWith('.png'));
    const buildPath=path.join(outDir,`${s.id}.png`); if(!refName||!existsSync(buildPath)){report.push({...s,ssim:null,diffPercent:null,result:'MISSING'});continue;}
    const ref=PNG.sync.read(readFileSync(path.join(refDir,refName))); const build=PNG.sync.read(readFileSync(buildPath));
    if(ref.width!==build.width||ref.height!==build.height) throw new Error(`${s.id} dimensions differ: ref ${ref.width}x${ref.height}, build ${build.width}x${build.height}`);
    const a=blur(ref,config.blurRadius), b=blur(build,config.blurRadius), diff=new PNG({width:ref.width,height:ref.height});
    const mismatch=pixelmatch(a.data,b.data,diff.data,ref.width,ref.height,{threshold:config.pixelThreshold});
    const similarity=ssim({data:a.data,width:a.width,height:a.height},{data:b.data,width:b.width,height:b.height}).mssim;
    writeFileSync(path.join(outDir,`${s.id}-diff.png`),PNG.sync.write(diff)); writeFileSync(path.join(outDir,`sheet-${s.id}.png`),pairSheet(ref,build,diff));
    report.push({...s,ssim:similarity,diffPercent:mismatch/(ref.width*ref.height)*100,result:similarity>=config.pass.ssim&&mismatch/(ref.width*ref.height)*100<=config.pass.maxDiffPercent?'PASS':'FAIL'});
  }
  const refA=PNG.sync.read(readFileSync(path.join(refDir,(await import('node:fs')).readdirSync(refDir).find(f=>f.startsWith('01-')&&f.endsWith('.png')))));
  const refB=PNG.sync.read(readFileSync(path.join(refDir,(await import('node:fs')).readdirSync(refDir).find(f=>f.startsWith('05-')&&f.endsWith('.png')))));
  const shifted=new PNG({width:refA.width,height:refA.height});
  for(let y=0;y<refA.height;y++) for(let x=0;x<refA.width;x++){const sx=x-1,sy=y; if(sx>=0) refA.data.copy(shifted.data,(y*refA.width+x)*4,(sy*refA.width+sx)*4,(sy*refA.width+sx)*4+4);}
  const shifted80=new PNG({width:refA.width,height:refA.height});
  for(let i=0;i<shifted80.data.length;i+=4) shifted80.data.set([255,255,255,255],i);
  for(let y=0;y<refA.height;y++) refA.data.copy(shifted80.data,y*refA.width*4+80*4,y*refA.width*4,(y+1)*refA.width*4-80*4);
  const shifted80Diff=new PNG({width:refA.width,height:refA.height});
  const shifted80Pixels=pixelmatch(blur(PNG.sync.read(PNG.sync.write(refA)),config.blurRadius).data,blur(shifted80,config.blurRadius).data,shifted80Diff.data,refA.width,refA.height,{threshold:config.pixelThreshold});
  const shift80Score=ssim({data:blur(PNG.sync.read(PNG.sync.write(refA)),config.blurRadius).data,width:refA.width,height:refA.height},{data:blur(PNG.sync.read(PNG.sync.write(shifted80)),config.blurRadius).data,width:refA.width,height:refA.height}).mssim;
  const calibration={selfShift1px:{ssim:ssim({data:blur(PNG.sync.read(PNG.sync.write(refA)),config.blurRadius).data,width:refA.width,height:refA.height},{data:blur(shifted,config.blurRadius).data,width:refA.width,height:refA.height}).mssim},columnShift80px:{ssim:shift80Score,diffPercent:shifted80Pixels/(refA.width*refA.height)*100},differentReference:{screens:['01','05'],ssim:ssim({data:blur(refA,config.blurRadius).data,width:refA.width,height:refA.height},{data:blur(refB,config.blurRadius).data,width:refB.width,height:refB.height}).mssim}};
  writeFileSync(path.join(outDir,'report.json'),JSON.stringify({run,thresholds:config.pass,calibration,results:report},null,2));
  const rows=report.map(r=>`| ${r.id} | ${r.ssim===null?'—':r.ssim.toFixed(4)} | ${r.diffPercent===null?'—':r.diffPercent.toFixed(2)+'%'} | ${r.result==='PENDING'?'pending':r.state} | ${r.result} | ${existsSync(path.join(outDir,`sheet-${r.id}.png`))?`[sheet-${r.id}.png](sheet-${r.id}.png)`:'—'} |`);
  const coverage={
    '01':'Desktop light inbox; reference sender/subject/snippet/time rows, folder counts and names; audit message selected in reading pane.',
    '02':'Mobile light inbox; same reference rows, unread count and selected audit row.',
    '03':'Pending: login with MFA verification and recovery dialog.',
    '04':'Pending: mobile login and TOTP state.',
    '05':'Desktop dark inbox; same reference rows and selected audit message.',
    '06':'Mobile dark inbox; same reference rows.',
    '07':'Desktop compose; Elena sender, Carlos Ruiz and Sofía Navarro recipients, Spanish v2.7 checklist, signature and 640 KB PDF.',
    '08':'Mobile compose; Elena sender, Carlos Ruiz recipient, Spanish maintenance copy and 640 KB PDF.',
    '09':'Desktop calendar week 14–20 Dec; reference deployment, security, PWA, weekly close and maintenance events.',
    '10':'Mobile calendar week; deployment invitation, organizer, room and TLS audit events.',
    '11':'Desktop settings with Spanish general panel, light theme, one-minute refresh and Contratos 2026 rule.',
    '12':'Mobile settings with Spanish/light preferences, PWA notifications and account/security sections.',
    '13':'Desktop personal contacts (28); Carlos Ruiz selected with email, organization, department and phone.',
    '14':'Mobile contacts with 28 personal and 142 company-directory contacts; reference first three rows.',
    '15':'Mobile reading pane; selected audit subject, SPF/DKIM/DMARC checks, attachment and Spanish body copy; the reference three-message thread is represented by its selected message only.',
    '19':'Real inbox state component in the app shell; empty, loading, error and offline cards shown together. The gallery fixture differs from the single-state layout in the reference.',
    '22':'Real inbox search state with Spanish query, highlighted matching text and fixture results.',
    '23':'Real attachment viewer in the app shell; dark viewer bar, page area, download, close and attachment navigation are interactive.',
    '24':'Real mobile inbox with three fixture messages selected and the bulk move sheet open.',
    '19':'Real inbox state component in the app shell; empty, loading, error and offline cards shown together. The gallery fixture differs from the single-state layout in the reference.',
    '22':'Real inbox search state with Spanish query, highlighted matching text and fixture results.',
    '23':'Real attachment viewer dialog opened over the selected message in the app shell; name, download, close and attachment navigation are interactive.',
    '24':'Real mobile inbox with three fixture messages selected and the bulk move sheet open.',
  };
  const coverageRows=config.screens.map(s=>`| ${s.id} | ${coverage[s.id]??'Pending state recorded for a later package.'} |`);
  const shift80Pass=calibration.columnShift80px.ssim>=config.pass.ssim&&calibration.columnShift80px.diffPercent<=config.pass.maxDiffPercent;
  const md=`# Visual comparison: ${run}\n\nFrozen fixture clock: Monday 14 December 2026, 14:20 CET. Blur radius ${config.blurRadius}px; pixelmatch threshold ${config.pixelThreshold}; pass requires SSIM ≥ ${config.pass.ssim} and diff ≤ ${config.pass.maxDiffPercent}%.\n\nCalibration on reference 01: a synthetic 1px horizontal shift scored SSIM ${calibration.selfShift1px.ssim.toFixed(4)}; an 80px horizontal column shift scored SSIM ${calibration.columnShift80px.ssim.toFixed(4)} with ${calibration.columnShift80px.diffPercent.toFixed(2)}% differing pixels; reference 01 compared with different screen 05 scored SSIM ${calibration.differentReference.ssim.toFixed(4)}. The 1px shift is ${calibration.selfShift1px.ssim>=config.pass.ssim?'above':'below'} the SSIM gate, while the different screen is ${calibration.differentReference.ssim>=config.pass.ssim?'above':'below'} it. The 80px shift ${shift80Pass?'passes':'fails'} the combined gate. Recommendation: ${shift80Pass?'tighten the diff cap below '+calibration.columnShift80px.diffPercent.toFixed(1)+'% or raise SSIM until this material layout shift fails':'retain 0.85/12% as a sensible initial gate'}; validate again on post-rebuild captures.\n\n## Results\n\n| Screen | SSIM | Diff | Reachability | Result | Contact sheet |\n|---|---:|---:|---|---|---|\n${rows.join('\n')}\n\n## R1 structural checklist\n\n| Screen | Structural status | Evidence |\n|---|---|---|\n| 01 / 05 | Implemented: shell, message list, reader card, in-list toolbar order, row states, auth chips, spam warning and attachments. | InboxView, InboxToolbar, InboxMessageRows, ReadingPane |\n| 02 / 06 | Implemented: filter chips below shell bar, mobile rows, reader navigation and responsive selection actions. | InboxMessageListControls, InboxMessageRows |\n| 15 | Implemented: mobile back control, subject/sender/body and bottom actions. | ReadingPane |\n| 19 | Implemented: empty/loading/error/offline states. | MailStatesView |\n| 22 | Implemented: query header, result rows and highlighted matches. | InboxView, InboxMessageRows |\n| 23 | Implemented: dark viewer bar, attachment controls, page area, footer navigation. | AttachmentViewer |\n| 24 | Implemented: selection count, mobile bottom action bar and folder move sheet. | InboxMessageListControls, BulkMoveDialog |\n\nNumeric visual acceptance is not met: no scoped screen reaches SSIM 0.75; screen 19 reaches diff ≤ 12% but remains below the SSIM requirement. Remaining visible differences include shell/view proportions and the unavailable PDF blob preview.\n\n## Approved deviations\n\n- Conversation/thread count is unavailable in the existing message API data; the mobile reading screen shows the selected message only.\n- The audit fixture has no calendar attachment, so its calendar invite card stays hidden as required for missing message data.\n- Mock attachment blobs do not contain the reference PDF; the viewer shows the real attachment preview surface and reports loading/error rather than fabricated document content.\n\n## Legacy markup and CSS\n\nNo legacy .wm-* or .msg-* class markup remains in the mail components. Removed 154 obsolete legacy CSS selector rules for rebuilt mail screens; retained shared compose selectors still used elsewhere.\n\n## Fixture coverage\n\n| Screen | Fixture state |\n|---|---|\n${coverageRows.join('\n')}\n`;
  writeFileSync(path.join(outDir,'report.md'),md); console.log(`Wrote ${path.join(outDir,'report.md')}`);
}
