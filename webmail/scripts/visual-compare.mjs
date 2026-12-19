import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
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
    const view=s.route==='compose'?'&mockComposer=1':s.route==='calendar'?'&e4-preview=1':s.route==='contacts'?'&e5-preview=1':s.route==='settings'?'&view=settings':'';
    const query=`mock=1&screen=${id}${view}&theme=${theme}&lang=es`;
    const list=path.join(outDir,`capture-${id}.json`); mkdirSync(outDir,{recursive:true});
    writeFileSync(list,JSON.stringify([{name:id,query,width:dims.width,height:dims.height,language:'es',theme}],null,2));
    const proc=await import('node:child_process'); const result=proc.spawnSync(process.execPath,[path.join(path.dirname(fileURLToPath(import.meta.url)),'capture.mjs'),'--list',list,'--out',outDir],{stdio:'inherit'}); if(result.status!==0) process.exit(result.status??1);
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
  const calibration={selfShift1px:{ssim:ssim({data:blur(PNG.sync.read(PNG.sync.write(refA)),config.blurRadius).data,width:refA.width,height:refA.height},{data:blur(shifted,config.blurRadius).data,width:refA.width,height:refA.height}).mssim},differentReference:{screens:['01','05'],ssim:ssim({data:blur(refA,config.blurRadius).data,width:refA.width,height:refA.height},{data:blur(refB,config.blurRadius).data,width:refB.width,height:refB.height}).mssim}};
  writeFileSync(path.join(outDir,'report.json'),JSON.stringify({run,thresholds:config.pass,calibration,results:report},null,2));
  const rows=report.map(r=>`| ${r.id} | ${r.ssim===null?'—':r.ssim.toFixed(4)} | ${r.diffPercent===null?'—':r.diffPercent.toFixed(2)+'%'} | ${r.result==='PENDING'?'pending':r.state} | ${r.result} |`);
  const md=`# Visual comparison: ${run}\n\nBlur radius ${config.blurRadius}px; pixelmatch threshold ${config.pixelThreshold}; pass requires SSIM ≥ ${config.pass.ssim} and diff ≤ ${config.pass.maxDiffPercent}%.\n\nCalibration on reference 01: a synthetic 1px horizontal shift scored SSIM ${calibration.selfShift1px.ssim.toFixed(4)}; reference 01 compared with different screen 05 scored SSIM ${calibration.differentReference.ssim.toFixed(4)}. The shift score is ${calibration.selfShift1px.ssim>=config.pass.ssim?'above':'below'} the SSIM gate, while the cross-screen score is ${calibration.differentReference.ssim>=config.pass.ssim?'above':'below'} it. These probes show the chosen threshold ${calibration.selfShift1px.ssim>=config.pass.ssim&&calibration.differentReference.ssim<config.pass.ssim?'separates capture noise from a different screen':'does not cleanly separate capture noise from a different screen'}; keep the 0.85/12% values provisional and recalibrate against the rebuilt shell.\n\n| Screen | SSIM | Diff | Reachability | Result |\n|---|---:|---:|---|---|\n${rows.join('\n')}\n`;
  writeFileSync(path.join(outDir,'report.md'),md); console.log(`Wrote ${path.join(outDir,'report.md')}`);
}
