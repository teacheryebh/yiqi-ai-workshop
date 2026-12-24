/* 验证：①重开留言弹层内容可见 ②同tick连点两次只+1 ③UI后600ms内重复点击被防抖 ④间隔点击正常翻转 ⑤服务端持久化 */
let chromium;
try { chromium = require('playwright-core').chromium; }
catch (e) { chromium = require('/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core').chromium; }
const NOTE = process.argv[2];
const BOARD = '38d369eb-3388-435f-a7a2-a84690791435';
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  page.on('response', r => {
    if (r.url().includes('/like')) r.text().then(t => console.log('   [net] POST like →', r.status(), t)).catch(() => {});
  });
  await page.goto('http://localhost:3000/board/teacher.html?sharecode=NJHFSTIGYX', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  await page.click('#course-grid > *');
  await page.waitForFunction(() => document.querySelectorAll('.act-row').length > 0, { timeout: 15000 });
  await page.click('.act-row');
  await page.waitForFunction(() => document.querySelectorAll('.note-mini.note-free').length > 0, { timeout: 20000 });
  await page.waitForTimeout(600);
  const likeSel = '.note-like[data-id="' + NOTE + '"]';
  const cmtSel = '.note-cmt[data-id="' + NOTE + '"]';
  const st = () => page.$eval(likeSel, el => ({ cnt: parseInt(el.querySelector('b').textContent), on: el.classList.contains('on') }));

  // ① 重开留言弹层：库里的留言文字必须可见
  await page.click(cmtSel);
  await page.waitForSelector('#ty-cmt', { state: 'visible' });
  await page.waitForTimeout(300);
  const c1 = await page.evaluate(() => Array.from(document.querySelectorAll('#ty-cmt .ci-text')).map(x => x.textContent.trim()));
  console.log('①重开弹层留言文字:', JSON.stringify(c1), '→', (c1.length === 2 && c1.every(t => t.length > 0)) ? 'PASS' : 'FAIL');
  await page.click('#ty-cmt-x');
  await page.waitForTimeout(250);

  // ② 同 tick 连点两次（真双触发）→ 去重只发一次 → +1
  const b2 = await st();
  await page.evaluate((sel) => { const el = document.querySelector(sel); el.click(); el.click(); }, likeSel);
  await page.waitForTimeout(1000);
  const a2 = await st();
  console.log('②同tick连点两次:', b2.cnt, '→', a2.cnt, '高亮:', a2.on, '→', (a2.cnt === b2.cnt + 1 && a2.on) ? 'PASS' : 'FAIL');

  // ③ 取消赞（>600ms，正常翻转），随后 200ms 连点两次 → 600ms 防抖窗口内，均被忽略
  await page.waitForTimeout(700);
  await page.evaluate((sel) => { document.querySelector(sel).click(); }, likeSel);
  await page.waitForTimeout(400);
  const a3 = await st();
  await page.evaluate((sel) => { document.querySelector(sel).click(); document.querySelector(sel).click(); }, likeSel);
  await page.waitForTimeout(600);
  const a3b = await st();
  console.log('③正常取消:', a3.cnt, '/', a3.on, '→ 600ms内连点两次后仍:', a3b.cnt, '/', a3b.on, '→',
    (a3.cnt === 0 && !a3.on && a3b.cnt === 0 && !a3b.on) ? 'PASS(防抖生效)' : 'FAIL');

  // ④ 等 800ms 再点 → 正常赞回
  await page.waitForTimeout(800);
  await page.evaluate((sel) => { document.querySelector(sel).click(); }, likeSel);
  await page.waitForTimeout(1000);
  const a4 = await st();
  console.log('④间隔后再点翻转:', a4.cnt, '高亮:', a4.on, '→', (a4.cnt === 1 && a4.on) ? 'PASS' : 'FAIL');

  // ⑤ 服务端持久化回读（likes=1，留言 2 条在库且文字齐全）
  const rows = await (await fetch('http://localhost:3000/submissions?board_id=' + BOARD)).json();
  const list = Array.isArray(rows) ? rows : (rows.submissions || []);
  const n = list.find(r => r.id === NOTE);
  const cmts = list.filter(r => r.type === 'comment' && r.data && r.data.ref === NOTE);
  console.log('⑤服务端回读 likes:', n.likes, '| 库内留言:', cmts.length, '条, 文字齐全:', cmts.every(c => c.data.text), '→', (n.likes === 1 && cmts.length === 2) ? 'PASS' : 'FAIL');

  console.log('JS错误:', errors.length ? errors.join('|') : '无');
  await page.screenshot({ path: 'shots/verify-cmt-like.png' });
  await browser.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
