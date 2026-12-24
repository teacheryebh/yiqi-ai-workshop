/* 验证问题墙分页：每页6张、右下角翻页、筛选联动 */
let chromium;
try { chromium = require('playwright-core').chromium; }
catch (e) {
  chromium = require('/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core').chromium;
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://localhost:3000/?sharecode=NJHFSTIGYX', { waitUntil: 'networkidle' });

  const snap = () => page.evaluate(() => ({
    cards: document.querySelectorAll('#qWall .q-card').length,
    visible: Array.from(document.querySelectorAll('#qWall .q-card')).every(c => c.offsetParent !== null),
    pager: document.getElementById('qPager').style.display !== 'none',
    info: (document.querySelector('#qPager .pager-info') || {}).textContent || '',
    prevDisabled: !!document.querySelector('#qPager [data-act="prev"][disabled]'),
    nextDisabled: !!document.querySelector('#qPager [data-act="next"][disabled]'),
    firstFoot: (document.querySelector('#qWall .q-card .q-foot span') || {}).textContent || ''
  }));

  let s = await snap();
  console.log('首页:', JSON.stringify(s));
  console.log('首页恰6张:', s.cards === 6, '翻页器显示:', s.pager, '页码:', s.info, 'prev禁用:', s.prevDisabled);

  await page.click('#qPager [data-act="next"]');
  s = await snap();
  console.log('第2页:', JSON.stringify(s));
  console.log('第2页换内容:', s.firstFoot);

  await page.click('#qFilter .filter:nth-child(3)'); // 过程性评价 12
  s = await snap();
  console.log('筛选[过程性评价]:', JSON.stringify(s), '→2页:', s.info === '1 / 2');

  await page.click('#qPager [data-act="next"]');
  s = await snap();
  console.log('筛选后翻到2/2:', s.info, 'next禁用:', s.nextDisabled, '张数:', s.cards);

  await page.click('#qFilter .filter'); // 全部
  s = await snap();
  console.log('回到全部:', s.info, '张数:', s.cards);

  // 单类目 ≤6 张时翻页器应隐藏：设备平台 3
  await page.click('#qFilter .filter:nth-child(6)');
  s = await snap();
  console.log('筛选[设备平台]3张:', s.cards, '翻页器隐藏:', !s.pager);

  await page.click('#qFilter .filter'); // 回全部
  // 手机视口溢出检查
  await page.setViewportSize({ width: 390, height: 844 });
  const mOver = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log('手机端横向溢出(px):', mOver);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.click('#qPager [data-act="next"]');
  await page.locator('#panel-hist').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'shots/verify-qwall-page2.png' });
  await browser.close();
  console.log('DONE');
})().catch(e => { console.error(e.message); process.exit(1); });
