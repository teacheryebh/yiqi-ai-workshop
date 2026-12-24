/* 验证 teach.html s3 八个环节 + s4 新内容：一屏适配、无溢出 */
const { chromium } = (() => { try { return require('playwright-core'); } catch (e) { return require('/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core'); } })();
(async () => {
  const browser = await chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });
  const results = [];
  const check = (name, ok, extra) => {
    results.push({ name, ok, extra });
    console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  | ' + extra : ''));
  };
  for (const vp of [
    { w: 1440, h: 900 },
    { w: 1280, h: 720 },
    { w: 390, h: 844 },
  ]) {
    const page = await browser.newPage({ viewport: { width: vp.w, height: vp.h } });
    await page.goto('http://localhost:8924/teach.html#s3', { waitUntil: 'networkidle' });
    await page.fill('#gate-code', 'ybh1126');
    await page.click('#gate-go');
    await page.waitForTimeout(400);
    await page.evaluate(() => { location.hash = '#s3'; });
    await page.waitForTimeout(600);

    // s3: 八个环节存在且完整
    const stps = await page.$$eval('#s3 .stp', els => els.map(e => e.querySelector('h4').textContent.trim()));
    check(`[${vp.w}x${vp.h}] s3 八环节共8项`, stps.length === 8, stps.join('、'));
    // 一屏：s3 内容无纵向溢出（transform scale 后）
    const s3fit = await page.evaluate(() => {
      const sl = document.getElementById('s3');
      const body = sl.querySelector('.slide-body');
      const s = body.style.transform.match(/scale\(([\d.]+)\)/);
      const scale = s ? parseFloat(s[1]) : 1;
      return { natH: body.scrollHeight, scaled: Math.round(body.scrollHeight * scale), avail: sl.clientHeight - 112 };
    });
    check(`[${vp.w}x${vp.h}] s3 缩放后 ≤ 一屏`, s3fit.scaled <= s3fit.avail + 2, `nat=${s3fit.natH} scaled=${s3fit.scaled} avail=${s3fit.avail}`);
    await page.screenshot({ path: `/tmp/teach_s3_${vp.w}.png` });

    // s4
    await page.evaluate(() => { location.hash = '#s4'; window.dispatchEvent(new Event('scroll')); });
    await page.waitForTimeout(600);
    const probs = await page.$$eval('#s4 .prob h4', els => els.map(e => e.textContent.trim()));
    check(`[${vp.w}x${vp.h}] s4 六种指令问题`, probs.length === 6, probs.join('、'));
    const hows = await page.$$eval('#s4 .hp b', els => els.map(e => e.textContent.trim()));
    check(`[${vp.w}x${vp.h}] s4 推进四步`, hows.length === 4, hows.join('→'));
    const link = await page.$eval('#s4 .q-link a', a => a.href);
    check(`[${vp.w}x${vp.h}] s4 文章链接`, link.includes('0NjP7igZN2Mds48PrTbPjw'), link.slice(0, 60));
    const s4fit = await page.evaluate(() => {
      const sl = document.getElementById('s4');
      const body = sl.querySelector('.slide-body');
      const s = body.style.transform.match(/scale\(([\d.]+)\)/);
      const scale = s ? parseFloat(s[1]) : 1;
      return { scaled: Math.round(body.scrollHeight * scale), avail: sl.clientHeight - 112 };
    });
    check(`[${vp.w}x${vp.h}] s4 缩放后 ≤ 一屏`, s4fit.scaled <= s4fit.avail + 2, `scaled=${s4fit.scaled} avail=${s4fit.avail}`);
    await page.screenshot({ path: `/tmp/teach_s4_${vp.w}.png` });
    await page.close();
  }
  await browser.close();
  const fails = results.filter(r => !r.ok);
  console.log('\n== ' + (fails.length ? fails.length + ' FAIL' : 'ALL PASS') + ' ==');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
