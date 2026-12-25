// node tools/shot.mjs "<query>" out.jpg [waitMs] [w] [h] [js-to-run-before-shot]
import { createRequire } from 'node:module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const [, , q = '', out = '/tmp/shot.jpg', wait = '2500', w = '1280', h = '720', js = ''] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', m => logs.push(m.type() + ': ' + m.text()));
page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
await page.goto('http://localhost:5199/' + q);
await page.waitForTimeout(+wait);
if (js) { await page.evaluate(js); await page.waitForTimeout(800); }
await page.screenshot({ path: out, type: 'jpeg', quality: 85 });
console.log(logs.slice(-15).join('\n'));
await browser.close();
