import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const dir = 'ui/v2.7-build/visual/final';
const report = JSON.parse(readFileSync(path.join(dir, 'report.json'), 'utf8'));
const refs = readdirSync('ui/v2.7-stitch/png');
const names = ['Desktop inbox (light)','Mobile inbox (light)','Desktop MFA login','Mobile MFA login','Desktop inbox (dark)','Mobile inbox (dark)','Desktop compose','Mobile compose','Desktop calendar','Mobile calendar','Desktop settings','Mobile settings','Desktop contacts','Mobile contacts','Mobile message reader','MFA enrollment','Calendar event creation','Device token','Empty inbox state','Out of office settings','Filtering rules','Search results','Attachment viewer','Bulk move','Folder settings','Production compose','PWA install sheet','System notices','Calendar event details','Security and sessions'];
const ids = [...Array(29)].map((_, i) => String(i + 1).padStart(2, '0')).filter(id => id !== '30').concat('31');
const deferred = new Set(['01','05','10','17','29','27','28','15','22','23','24','16','31']);
const reasons = {
  '01':'Desktop inbox is below the visual gate; deferred to owner review.', '05':'Dark desktop inbox is below the visual gate; deferred to owner review.',
  '10':'Calendar mobile layout remains for owner review.', '17':'Calendar event creation differs from the reference; production controls are live and the screen remains for owner review.',
  '29':'Calendar event details differ from the reference; production actions are live and the screen remains for owner review.',
  '27':'PWA install and notification presentation remains for owner review.', '28':'System notice layout remains for owner review.',
  '15':'Secondary mail reading layout remains for owner review; reference thread structure differs.',
  '22':'Secondary search screen remains for owner review.', '23':'Secondary attachment viewer remains for owner review.', '24':'Secondary bulk move screen remains for owner review.',
  '16':'Production security section renders unconditionally; the full shared layout lowers similarity. Active sessions are a v2.8 backend feature.',
  '31':'Production security section renders unconditionally; the full shared layout lowers similarity. Active sessions are a v2.8 backend feature.',
  '26':'Production compose is a full page while the reference is a popup; retain the real production layout as directed.'
};
const results = new Map(report.results.map(r => [r.id, r]));
const rows = ids.map((id, i) => {
  const r = results.get(id);
  const status = id === '26' ? 'APPROVED DEVIATION' : r?.result === 'PASS' ? 'PASS' : 'DEFERRED TO OWNER REVIEW';
  const reason = reasons[id] ?? (status === 'PASS' ? 'Meets both visual thresholds.' : 'Below the visual gate; deferred to owner review.');
  const fmt = (v, suffix = '') => v == null ? '—' : `${v.toFixed(4)}${suffix}`;
  const diff = r?.diffPercent == null ? '—' : `${r.diffPercent.toFixed(2)}%`;
  const ref = refs.find(n => n.startsWith(`${id}-`) && n.endsWith('.png'));
  return { id, name: names[i], status, reason, ssim: fmt(r?.ssim), diff,
    ref: `../../../v2.7-stitch/png/${ref}`, build: `${id}.png`, heat: `${id}-diff.png` };
});
const card = x => `<article><h2>${x.id} · ${x.name}</h2><p><b>${x.status}</b> · SSIM ${x.ssim} · Diff ${x.diff}</p><p>${x.reason}</p><div class="images"><figure><figcaption>Reference</figcaption><img loading="lazy" src="${x.ref}"></figure><figure><figcaption>Build</figcaption><img loading="lazy" src="${x.build}"></figure><figure><figcaption>Diff heatmap</figcaption><img loading="lazy" src="${x.heat}"></figure></div></article>`;
const extras = ['01-dark','07-dark','09-dark','11-dark','13-dark','01-en','11-en'];
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>v2.7 final visual gallery</title><style>body{margin:0;background:#f3f4f8;color:#18202b;font:16px/1.5 system-ui,sans-serif}main{max-width:1200px;margin:auto;padding:28px}h1{margin-bottom:4px}.grid{display:grid;gap:18px}article{background:white;border:1px solid #d9deea;border-radius:12px;padding:18px}h2{font-size:18px;margin:0 0 8px}.images{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}figure{margin:0}figcaption{font-size:13px;color:#556}img{display:block;width:100%;height:auto;border:1px solid #e0e3e9}p{margin:6px 0}@media(max-width:650px){main{padding:14px}.images{grid-template-columns:1fr}}</style><main><h1>v2.7 final visual gallery</h1><p>Run final · Gate: SSIM ≥ 0.75 and diff ≤ 12%.</p><section><h2>Compared screens (01–29, 31)</h2><div class="grid">${rows.map(card).join('')}</div></section><section><h2>Extra</h2><p>Capture only; no comparison.</p><div class="grid">${extras.map(x => `<article><h2>${x}</h2><img src="extra-${x}.png"></article>`).join('')}</div></section></main></html>`;
writeFileSync(path.join(dir, 'index.html'), html);
const table = rows.map(x => `| ${x.id} | ${x.name} | ${x.ssim} | ${x.diff} | ${x.status} | ${x.reason} |`).join('\n');
const readme = `# v2.7 final visual run\n\n## Reproduce\n\nFrom the repository root, start the server:\n\n\`\`\`powershell\npnpm --filter webmail exec vite --port 5190 --strictPort\n\`\`\`\n\nThen capture and compare:\n\n\`\`\`powershell\npnpm --filter webmail visual -- capture --screens 01,02,03,04,05,06,07,08,09,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,31 --run final --base http://localhost:5190/\npnpm --filter webmail visual -- compare --run final\n\`\`\`\n\nThe gate is SSIM ≥ 0.75 and diff ≤ 12%. Extra captures are 01, 07, 09, 11 and 13 in dark theme and 01 and 11 in English; these are not compared. Screen 26 is an approved deviation because production compose is a full page while its reference is a popup. Owner review is requested for below-gate screens. v2.8 backend scope includes sessions, groups, forgot password, and multi-calendar sharing. The security package records that the production security section is unconditional and sessions remain a backend feature.\n\n## Per-screen results\n\n| # | Screen | SSIM | Diff | Status | Reason |\n|---|---|---:|---:|---|---|\n${table}\n`;
writeFileSync(path.join(dir, 'README.md'), readme);
