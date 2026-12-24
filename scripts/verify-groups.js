/* 验证：①首页无横向溢出 ②无「参会分组」页签 ③分组情况弹层真数据渲染 */
let chromium;
try { chromium = require('playwright-core').chromium; }
catch (e) {
  chromium = require('/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core').chromium;
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://localhost:3000/?sharecode=NJHFSTIGYX', { waitUntil: 'networkidle' });

  // 1. 无横向溢出
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log('横向溢出(px):', overflow);

  // 2. 导航无参会分组
  const navHas = await page.evaluate(() => !!document.querySelector('.nav-links a[href="#groups"]'));
  console.log('导航含参会分组:', navHas);

  // 3. 首页无 #groups 区块
  const sectionGone = await page.evaluate(() => !document.getElementById('groups'));
  console.log('首页#groups区块已移除:', sectionGone);

  // 4. 打开分组情况弹层（先展开第一期活动卡 accordion）
  await page.click('#events .ev-row');
  await page.waitForFunction(() => document.querySelector('#events .ev-row').getAttribute('aria-expanded') === 'true');
  await page.click('button[data-open="groups"]');
  await page.waitForSelector('#pane-groups', { state: 'visible' });
  await page.waitForFunction(() => document.querySelectorAll('#groupGrid .g-card').length > 0);

  const groups = await page.evaluate(() => Array.from(document.querySelectorAll('#groupGrid .g-card')).map(c => ({
    name: c.querySelector('.chip').textContent.trim(),
    cnt: parseInt(c.querySelector('.g-cnt').textContent),
    seats: c.querySelectorAll('.g-rows .seat').length,
    empty: c.querySelectorAll('.g-rows .seat.empty').length
  })));
  const total = groups.reduce((s, g) => s + g.cnt, 0);
  groups.forEach(g => console.log(`  ${g.name}: ${g.cnt}人 / ${g.seats}座(${g.empty}空)`));
  console.log('组数:', groups.length, '总人数:', total, '=51:', total === 51);

  // 5. 弹层内也无溢出
  const modalOverflow = await page.evaluate(() => {
    const m = document.getElementById('previewModal');
    return m.scrollWidth - m.clientWidth;
  });
  console.log('弹层横向溢出(px):', modalOverflow);

  // 截图弹层
  await page.screenshot({ path: 'shots/verify-groups-modal.png' });
  // 手机宽度再验一次溢出
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  const mOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log('手机端横向溢出(px):', mOverflow);

  await browser.close();
  console.log('DONE');
})().catch(e => { console.error(e.message); process.exit(1); });
