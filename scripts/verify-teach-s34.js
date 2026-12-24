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
    { w: 1920, h: 1080 },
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
    // 一屏：渲染矩形不超出幻灯片边界
    const s3fit = await page.evaluate(() => {
      const sl = document.getElementById('s3');
      const r = sl.querySelector('.slide-body').getBoundingClientRect();
      const sr = sl.getBoundingClientRect();
      return { over: +(r.bottom - sr.bottom).toFixed(1), overR: +(r.right - sr.right).toFixed(1) };
    });
    check(`[${vp.w}x${vp.h}] s3 渲染不溢出`, s3fit.over <= 1 && s3fit.overR <= 1, `bottom+${s3fit.over} right+${s3fit.overR}`);
    await page.screenshot({ path: `/tmp/teach_s3_${vp.w}.png` });

    // 实际渲染字号（computed × scale）
    const effFont = (sel) => page.evaluate((s) => {
      const el = document.querySelector(s);
      const body = document.querySelector('#s3 .slide-body') || document.querySelector('#s4 .slide-body');
      const m = (body && body.style.transform || '').match(/scale\(([\d.]+)\)/);
      return (parseFloat(getComputedStyle(el).fontSize) * (m ? parseFloat(m[1]) : 1)).toFixed(1);
    }, sel);
    // s3
    await page.evaluate(() => { location.hash = '#s3'; window.dispatchEvent(new Event('scroll')); });
    await page.waitForTimeout(400);
    const fLi = await effFont('#s3 .rule-card li');
    const fStp = await effFont('#s3 .stp p');
    if (vp.w >= 1024) {
      check(`[${vp.w}x${vp.h}] s3 视觉字号`, parseFloat(fLi) >= 14 && parseFloat(fStp) >= 11.5, `li=${fLi}px stp=${fStp}px`);
    } else {
      console.log(`INFO  [${vp.w}x${vp.h}] 手机窄屏不按投影字号断言 | li=${fLi}px stp=${fStp}px`);
    }

    // s4
    await page.evaluate(() => { location.hash = '#s4'; window.dispatchEvent(new Event('scroll')); });
    await page.waitForTimeout(600);
    const fProb = await effFont('#s4 .prob p');
    if (vp.w >= 1024) {
      check(`[${vp.w}x${vp.h}] s4 视觉字号`, parseFloat(fProb) >= 12.5, `prob p=${fProb}px`);
    }
    const probs = await page.$$eval('#s4 .prob h4', els => els.map(e => e.textContent.trim()));
    check(`[${vp.w}x${vp.h}] s4 六种指令问题`, probs.length === 6, probs.join('、'));
    const hows = await page.$$eval('#s4 .hp b', els => els.map(e => e.textContent.trim()));
    check(`[${vp.w}x${vp.h}] s4 推进四步`, hows.length === 4, hows.join('→'));
    const link = await page.$eval('#s4 .q-link a', a => a.href);
    check(`[${vp.w}x${vp.h}] s4 文章链接`, link.includes('0NjP7igZN2Mds48PrTbPjw'), link.slice(0, 60));
    const s4fit = await page.evaluate(() => {
      const sl = document.getElementById('s4');
      const r = sl.querySelector('.slide-body').getBoundingClientRect();
      const sr = sl.getBoundingClientRect();
      return { over: +(r.bottom - sr.bottom).toFixed(1), overR: +(r.right - sr.right).toFixed(1) };
    });
    check(`[${vp.w}x${vp.h}] s4 渲染不溢出`, s4fit.over <= 1 && s4fit.overR <= 1, `bottom+${s4fit.over} right+${s4fit.overR}`);
    await page.screenshot({ path: `/tmp/teach_s4_${vp.w}.png` });
    await page.close();
  }
  await browser.close();
  const fails = results.filter(r => !r.ok);
  console.log('\n== ' + (fails.length ? fails.length + ' FAIL' : 'ALL PASS') + ' ==');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
