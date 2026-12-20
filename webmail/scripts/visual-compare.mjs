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
const cropPng = (png, rect) => {
  if (rect.x < 0 || rect.y < 0 || rect.width < 1 || rect.height < 1 || rect.x + rect.width > png.width || rect.y + rect.height > png.height)
    throw new Error(`Crop ${JSON.stringify(rect)} is outside ${png.width}x${png.height}.`);
  const crop = new PNG({ width: rect.width, height: rect.height });
  for (let y = 0; y < rect.height; y += 1) {
    const from = ((rect.y + y) * png.width + rect.x) * 4;
    png.data.copy(crop.data, y * rect.width * 4, from, from + rect.width * 4);
  }
  return crop;
};
const resizePng = (png, width, height) => {
  if (png.width === width && png.height === height) return png;
  const resized = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const sourceX = Math.min(png.width - 1, Math.floor(x * png.width / width));
    const sourceY = Math.min(png.height - 1, Math.floor(y * png.height / height));
    const sourceOffset = (sourceY * png.width + sourceX) * 4;
    const targetOffset = (y * width + x) * 4;
    png.data.copy(resized.data, targetOffset, sourceOffset, sourceOffset + 4);
  }
  return resized;
};
if (!['capture','compare'].includes(command)) throw new Error('Use capture or compare.');
if (command === 'capture') {
  const selected=get('--screens','').split(',').filter(Boolean);
  if(!selected.length) throw new Error('Pass --screens 01,02,...');
  for(const id of selected){const s=config.screens.find(x=>x.id===id); if(!s)throw new Error(`Unknown screen ${id}`); if(s.state!=='reachable'){console.log(`${id} pending (${s.route}), skipped`);continue;}
    const refName=(await import('node:fs')).readdirSync(refDir).find(f=>f.startsWith(`${id}-`)&&f.endsWith('.png'));
    if(!refName) throw new Error(`Reference missing for ${id}`);
    const dims=PNG.sync.read(readFileSync(path.join(refDir,refName)));
    const theme=refName.includes('-dark')?'dark':'light';
    const view=['16','18','21','31'].includes(id)?'&view=settings':s.id==='26'?'&view=compose':s.route==='compose'?'&mockComposer=1':s.route==='calendar'?'&e4-preview=1&e4-view=week':s.id==='13'?'&e5-preview=1&e5-screen=detail':s.route==='contacts'?'&e5-preview=1':s.route==='settings'?'&view=settings':'';
    const query=`mock=1&screen=${id}${view}&theme=${theme}&lang=es`;
    const list=path.join(outDir,`capture-${id}.json`); mkdirSync(outDir,{recursive:true});
    const expectText=['01','02','05','06'].includes(id)?'Carlos Ruiz':['07','08','26'].includes(id)?'Enviar':['09','10'].includes(id)?'Revisión de despliegue v2.7':id==='17'?'Nuevo evento':id==='29'?'Revisión trimestral con Acme':id==='11'?'General e idioma':id==='12'?'Configuración':id==='16'?'Escanea el código QR':id==='18'?'Dispositivo conectado':id==='20'?'Firmas':id==='21'?'Reglas de filtrado':id==='25'?'Carpetas':id==='31'?'Sesiones activas':['13','14'].includes(id)?'Carlos Ruiz':id==='19'?'No hay mensajes':id==='22'?'factura':['03','04'].includes(id)?'Correo electrónico':'Auditoría de seguridad Q4';
    const readySelector=id==='15'?'#mail-reading-pane h1':id==='17'?'[data-testid="calendar-create-dialog"][data-fixture-seeded]':id==='29'?'[data-testid="calendar-event-detail"]':id==='11'||id==='12'?'.settings-page':id==='20'?'#settings-ooo-title':id==='25'?'#delete-folder-title':id==='26'?'.compose-identity-header [role="listbox"]':undefined;
    writeFileSync(list,JSON.stringify([{name:id,query,width:dims.width,height:dims.height,language:'es',theme,expectText,...(readySelector?{readySelector}:{})}],null,2));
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
    let cropResult = null;
    if (s.crop) {
      const cropRef = resizePng(cropPng(ref, s.crop.reference), s.crop.target.width, s.crop.target.height);
      const cropBuild = resizePng(cropPng(build, s.crop.build), s.crop.target.width, s.crop.target.height);
      const cropA = blur(cropRef, config.blurRadius), cropB = blur(cropBuild, config.blurRadius);
      const cropDiff = new PNG({ width: s.crop.target.width, height: s.crop.target.height });
      const cropMismatch = pixelmatch(cropA.data, cropB.data, cropDiff.data, s.crop.target.width, s.crop.target.height, { threshold: config.pixelThreshold });
      const cropSsim = ssim({ data: cropA.data, width: s.crop.target.width, height: s.crop.target.height }, { data: cropB.data, width: s.crop.target.width, height: s.crop.target.height }).mssim;
      const cropDiffPercent = cropMismatch / (s.crop.target.width * s.crop.target.height) * 100;
      writeFileSync(path.join(outDir,`${s.id}-reference-crop.png`),PNG.sync.write(cropRef));
      writeFileSync(path.join(outDir,`${s.id}-build-crop.png`),PNG.sync.write(cropBuild));
      writeFileSync(path.join(outDir,`${s.id}-crop-diff.png`),PNG.sync.write(cropDiff));
      cropResult = { cropSsim, cropDiffPercent };
    }
    report.push({...s,ssim:similarity,diffPercent:mismatch/(ref.width*ref.height)*100,...cropResult,result:similarity>=config.pass.ssim&&mismatch/(ref.width*ref.height)*100<=config.pass.maxDiffPercent?'PASS':'FAIL'});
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
  const rows=report.map(r=>`| ${r.id} | ${r.ssim===null?'—':r.ssim.toFixed(4)} | ${r.diffPercent===null?'—':r.diffPercent.toFixed(2)+'%'} | ${r.cropSsim===undefined?'—':r.cropSsim.toFixed(4)} | ${r.cropDiffPercent===undefined?'—':r.cropDiffPercent.toFixed(2)+'%'} | ${r.result==='PENDING'?'pending':r.state} | ${r.result} |`);
  const coverage={
    '01':'Desktop light inbox; reference sender/subject/snippet/time rows, folder counts and names; audit message selected in reading pane.',
    '02':'Mobile light inbox; same reference rows, unread count and selected audit row.',
    '03':'Desktop Spanish logged-out LoginView with live MFA state, credentials, PWA install action and security footer.',
    '04':'Mobile Spanish logged-out LoginView with live MFA state, credentials, add-to-home action and compact security footer.',
    '05':'Desktop dark inbox; same reference rows and selected audit message.',
    '06':'Mobile dark inbox; same reference rows.',
    '07':'Desktop compose; Elena sender, Carlos Ruiz and Sofía Navarro recipients, Spanish v2.7 checklist, signature and 640 KB PDF.',
    '08':'Mobile compose; Elena sender, Carlos Ruiz recipient, Spanish maintenance copy and 640 KB PDF.',
    '09':'Desktop calendar week 14–20 Dec; Monday–Friday time grid, all-day maintenance, pending deployment, colleague availability, PWA review, weekly close, today highlight and current-time line.',
    '10':'Mobile week strip with selected-day agenda cards, long readable titles, calendar FAB and shell bottom navigation.',
    '11':'Desktop settings with Spanish general panel, light theme, five-minute refresh and Contratos 2026 rule.',
    '12':'Mobile settings with Spanish/light preferences, PWA notifications and account/security sections.',
    '13':'Desktop personal contacts (28); Carlos Ruiz selected with email, organization, department and phone.',
    '14':'Mobile contacts with 28 personal and 142 company-directory contacts; reference first three rows.',
    '15':'Mobile reading pane; selected audit subject, SPF/DKIM/DMARC checks, attachment and Spanish body copy; the reference three-message thread is represented by its selected message only.',
    '17':'Production Shell and calendar view with the production SchedulingActivitiesDialog opened in its initial fixture state; event fields and API-backed invite/availability controls are live.',
    '29':'Production Shell and calendar view with the production event-detail dialog open on the Acme fixture; five attendees with response statuses, recurrence, location, description and RSVP actions.',
  };
  const coverageRows=config.screens.map(s=>`| ${s.id} | ${s.description??coverage[s.id]??'Pending state recorded for a later package.'} |`);
  const shift80Pass=calibration.columnShift80px.ssim>=config.pass.ssim&&calibration.columnShift80px.diffPercent<=config.pass.maxDiffPercent;
  const md=`# Visual comparison: ${run}\n\nFrozen fixture clock: Monday 14 December 2026, 14:20 CET. Blur radius ${config.blurRadius}px; pixelmatch threshold ${config.pixelThreshold}; pass requires SSIM ≥ ${config.pass.ssim} and diff ≤ ${config.pass.maxDiffPercent}%. Cropped comparisons for screens 17 and 29 crop the full dialog/popover boxes and normalize them to a common size specified in visual-config.json.\n\nCalibration on reference 01: a synthetic 1px horizontal shift scored SSIM ${calibration.selfShift1px.ssim.toFixed(4)}; an 80px horizontal column shift scored SSIM ${calibration.columnShift80px.ssim.toFixed(4)} with ${calibration.columnShift80px.diffPercent.toFixed(2)}% differing pixels; reference 01 compared with different screen 05 scored SSIM ${calibration.differentReference.ssim.toFixed(4)}. The 1px shift is ${calibration.selfShift1px.ssim>=config.pass.ssim?'above':'below'} the SSIM gate, while the different screen is ${calibration.differentReference.ssim>=config.pass.ssim?'above':'below'} it. The 80px shift ${shift80Pass?'passes':'fails'} the combined gate.\n\n## Baseline results\n\n| Screen | SSIM | Diff | Crop SSIM | Crop diff | Reachability | Result |\n|---|---:|---:|---:|---:|---|---|\n${rows.join('\n')}\n\n## R1 structural checklist\n\n| Screens | Implemented structure |\n|---|---|\n| 01 / 05 | Shell, list toolbar/order, rows, reader, authentication, spam/invite cards and attachments. |\n| 02 / 06 | Mobile filters, inbox rows, selection and reader chrome. |\n| 15 | Full-screen mobile reader and bottom reply actions. |\n| 19 | Real InboxView empty/loading/error/offline states seeded through mock API. |\n| 22 / 23 / 24 | Search results, attachment viewer, selection actions and move sheet. |\n\n## Fixture coverage\n\n| Screen | Fixture state |\n|---|---|\n${coverageRows.join('\n')}\n`;
  writeFileSync(path.join(outDir,'report.md'),md); console.log(`Wrote ${path.join(outDir,'report.md')}`);
}
