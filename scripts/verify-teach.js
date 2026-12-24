/* 验证活动讲解：首页门（错误/正确）→ teach.html 门 → 6 幻灯 → 计时器 → 二维码 */
let chromium;
try { chromium = require('playwright-core').chromium; }
catch (e) {
  chromium = require('/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core').chromium;
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto('http://localhost:3000/?sharecode=NJHFSTIGYX', { waitUntil: 'networkidle' });

  // 首页：往期活动 → 活动讲解卡出现
  await page.click('#events .ev-row');
  await page.waitForFunction(() => document.querySelector('#events .ev-row').getAttribute('aria-expanded') === 'true');
  const hasCard = await page.evaluate(() => !!document.querySelector('button[data-open="teach"]'));
  console.log('活动讲解卡存在:', hasCard);

  await page.click('button[data-open="teach"]');
  await page.waitForSelector('#pane-teach', { state: 'visible' });

  // 错误码
  await page.fill('#teach-code', 'wrong');
  await page.click('#teach-go');
  const errShown = await page.evaluate(() => document.getElementById('teach-err').style.display === 'block');
  console.log('错误访问码被拦:', errShown);

  // 正确码 → 新标签打开 teach.html
  const popupPromise = ctx.waitForEvent('page', { timeout: 8000 });
  await page.fill('#teach-code', 'ybh1126');
  await page.click('#teach-go');
  const teach = await popupPromise;
  console.log('新标签打开授课页:', teach.url().includes('teach.html'));

  // teach.html：未带令牌直接访问应有门
  const direct = await ctx.newPage();
  await direct.goto('http://localhost:3000/teach.html', { waitUntil: 'domcontentloaded' });
  const gateShown = await direct.evaluate(() => !document.getElementById('gate').classList.contains('hide'));
  console.log('直接访问 teach.html 有门:', gateShown);

  // 错误码 → 正确码
  await direct.fill('#gate-code', '111');
  await direct.click('#gate-go');
  console.log('teach门拦错误码:', await direct.evaluate(() => document.getElementById('gate-err').style.display === 'block'));
  await direct.fill('#gate-code', 'ybh1126');
  await direct.click('#gate-go');
  console.log('teach门放行:', await direct.evaluate(() => document.getElementById('gate').classList.contains('hide')));

  // 6 幻灯 + 页签 + 页码
  const st = await direct.evaluate(() => ({
    slides: document.querySelectorAll('.slide').length,
    pills: document.querySelectorAll('.pill').length,
    pgAll: document.getElementById('pgAll').textContent,
    cover: document.querySelector('#s1 .cover-slot') ? '占位' : '缺失'
  }));
  console.log('幻灯数:', st.slides, '页签数:', st.pills, '页码总数:', st.pgAll, '封面占位:', st.cover);

  // 计时器：小纸条 5:00 走秒 + 重置
  await direct.click('[data-cd="cd2"]');
  await direct.waitForTimeout(2200);
  const t1 = await direct.evaluate(() => document.getElementById('cd2').textContent);
  console.log('5:00 计时器走秒中(t=2s):', t1, '(应 04:58)');
  await direct.click('[data-cd-reset="cd2"]');
  console.log('重置后:', await direct.evaluate(() => document.getElementById('cd2').textContent), '(应 05:00)');

  // 二维码真实渲染
  const qr = await direct.evaluate(() => {
    const c = document.getElementById('wbQr');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 100) dark++;
    return dark;
  });
  console.log('白板二维码暗模块数:', qr, '>1000:', qr > 1000);

  // 键盘翻页
  await direct.keyboard.press('ArrowRight');
  await direct.waitForTimeout(900);
  const pg = await direct.evaluate(() => document.getElementById('pgCur').textContent);
  console.log('→ 翻页后页码:', pg, '(应 2)');

  await direct.screenshot({ path: 'shots/verify-teach.png', fullPage: false });
  const overflow = await direct.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log('授课页横向溢出(px):', overflow);

  await browser.close();
  console.log('DONE');
})().catch(e => { console.error(e.message); process.exit(1); });
