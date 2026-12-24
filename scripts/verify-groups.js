/* 验证机房座位图：讲台+左右两列+每排5座，51人就座，无溢出 */
let chromium;
try { chromium = require('playwright-core').chromium; }
catch (e) {
  chromium = require('/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core').chromium;
}
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://localhost:3000/?sharecode=NJHFSTIGYX', { waitUntil: 'networkidle' });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log('首页横向溢出(px):', overflow);
  const sectionGone = await page.evaluate(() => !document.getElementById('groups'));
  console.log('首页无独立分组区块:', sectionGone);

  // 打开分组情况弹层（先展开第一期活动卡 accordion）
  await page.click('#events .ev-row');
  await page.waitForFunction(() => document.querySelector('#events .ev-row').getAttribute('aria-expanded') === 'true');
  await page.click('button[data-open="groups"]');
  await page.waitForSelector('#pane-groups', { state: 'visible' });
  await page.waitForFunction(() => document.querySelectorAll('#pane-groups .seat-row').length > 0);

  const m = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('#pane-groups .seat-row'));
    const filled = document.querySelectorAll('#pane-groups .seat:not(.empty)').length;
    const empty = document.querySelectorAll('#pane-groups .seat.empty').length;
    const tags = Array.from(new Set(Array.from(document.querySelectorAll('#pane-groups .row-tag')).map(t => t.textContent.trim())));
    const reserved = document.querySelectorAll('#pane-groups .row-tag.reserved').length;
    const perRowOk = rows.every(r => r.querySelectorAll('.row-seats .seat').length >= 5);
    const sixRows = Array.from(document.querySelectorAll('#pane-groups .row-seats')).filter(d => d.children.length === 6).length;
    return {
      podium: !!document.querySelector('#pane-groups .podium'),
      leftRows: document.querySelectorAll('#colLeft .seat-row').length,
      rightRows: document.querySelectorAll('#colRight .seat-row').length,
      totalRows: rows.length, filled, empty, tags, perRowOk, reserved, sixRows
    };
  });
  console.log('讲台:', m.podium, '左列排数:', m.leftRows, '右列排数:', m.rightRows, '总排数:', m.totalRows);
  console.log('教研员预留排:', m.reserved, '(应4)', '6人挤一排的行数:', m.sixRows);
  console.log('已就座:', m.filled, '(应51)', '空/预留位:', m.empty, '每排≥5座:', m.perRowOk);
  console.log('分组:', m.tags.join(' | '));
  console.log('就座数=51:', m.filled === 51, '左7右7:', m.leftRows === 7 && m.rightRows === 7, '预留4排:', m.reserved === 4);

  const modalOverflow = await page.evaluate(() => {
    const w = document.getElementById('previewModal');
    return w.scrollWidth - w.clientWidth;
  });
  console.log('弹层横向溢出(px):', modalOverflow);

  await page.screenshot({ path: 'shots/verify-room-map.png' });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  const mOver = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log('手机端首页溢出(px):', mOver);
  await browser.close();
  console.log('DONE');
})().catch(e => { console.error(e.message); process.exit(1); });
