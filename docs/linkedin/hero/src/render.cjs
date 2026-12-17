// Renders one HTML page to a PNG at 2x: node render.cjs page.html out.png 1600 1200
// Needs Playwright with Chromium. Optional: CHROMIUM=/path/to/browser.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [src, out, w, h] = process.argv.slice(2);
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2, colorScheme: 'dark' });
  await p.goto('file://' + path.resolve(src), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(200);
  await p.screenshot({ path: out });
  await b.close();
  console.log('wrote', out, `(${w * 2} x ${h * 2})`);
})();
