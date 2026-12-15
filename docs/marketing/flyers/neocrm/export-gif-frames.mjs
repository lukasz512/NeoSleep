import { chromium } from '/Users/lukasz512/Documents/Private/NeoSleep/node_modules/.pnpm/playwright-core@1.63.0/node_modules/playwright-core/index.mjs';
import { mkdirSync } from 'node:fs';
const S = '/private/tmp/claude-501/s/402531783147/scratchpad/';
mkdirSync(S + 'frames', { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 560, height: 791 }, deviceScaleFactor: 1 });
await p.goto('file://' + S + 'flyer2-test.html');
await p.waitForTimeout(500);
await p.screenshot({ path: S + 'flyer-neocrm-final@2x.png' });
const fps = 15, total = 9;
for (let i = 0; i < fps * total; i++) {
  await p.evaluate((t) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = 9000 + t;
    }
  }, (i / fps) * 1000);
  await p.screenshot({ path: S + 'frames/f' + String(i).padStart(3, '0') + '.png' });
}
await b.close();
