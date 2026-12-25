// Step through the story with the clock held, taking pictures at chosen moments.
// node tools/play.mjs <query> <outPrefix> <script-json>
// script: [["js", "code"], ["adv", seconds], ["shot", "name"], ["key", "KeyE"], ["hold", "KeyW", seconds]]
import { createRequire } from 'node:module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
const [, , q = '', prefix = '/tmp/p', scriptJson = '[]', w = '1280', h = '720'] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + '\n' + e.stack));
await page.goto('http://localhost:5199/' + q);
await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
await page.evaluate(() => { window.__game.hold = true; });
const steps = JSON.parse(scriptJson);
let n = 0;
for (const s of steps) {
  if (s[0] === 'js') console.log('js>', JSON.stringify(await page.evaluate(s[1])));
  else if (s[0] === 'adv') await page.evaluate(t => window.__game.advance(t), s[1]);
  else if (s[0] === 'shot') { await page.screenshot({ path: `${prefix}-${String(n++).padStart(2, '0')}-${s[1]}.jpg`, type: 'jpeg', quality: 80 }); }
  else if (s[0] === 'key') { await page.keyboard.press(s[1]); }
  else if (s[0] === 'down') { await page.keyboard.down(s[1]); }
  else if (s[0] === 'up') { await page.keyboard.up(s[1]); }
}
console.log(logs.filter(l => !/GPU stall|404/.test(l)).slice(-20).join('\n'));
await browser.close();
