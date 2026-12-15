import { chromium } from '/Users/lukasz512/Documents/Private/NeoSleep/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { mkdirSync, rmSync } from 'node:fs';
const S = '/private/tmp/claude-501/s/402531783147/scratchpad/';
rmSync(S + 'frames3', { recursive: true, force: true });
mkdirSync(S + 'frames3', { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 560, height: 791 }, deviceScaleFactor: 1 });
await p.goto('file://' + S + 'flyer3-test.html');
await p.waitForTimeout(500);
const fps = 15, total = 8;
for (let i = 0; i < fps * total; i++) {
  await p.evaluate((t) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = 8000 + t;
    }
  }, (i / fps) * 1000);
  await p.screenshot({ path: S + 'frames3/f' + String(i).padStart(3, '0') + '.png' });
}
// stills: main view complete, end card
const p2 = await b.newPage({ viewport: { width: 560, height: 791 }, deviceScaleFactor: 2 });
await p2.goto('file://' + S + 'flyer3-test.html');
await p2.waitForTimeout(500);
for (const [name, t] of [['main', 4900], ['end', 6900]]) {
  await p2.evaluate((tt) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = 8000 + tt; } }, t);
  await p2.screenshot({ path: S + 'still-' + name + '@2x.png' });
}
await b.close();
