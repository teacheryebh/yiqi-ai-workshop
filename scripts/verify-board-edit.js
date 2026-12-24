/**
 * 互动卡片「修改」功能端到端验证（2026-12-24 新增 ✏️ 按钮）
 * 流程：教师端 → 课程 → 卡片 ✏️ → 弹层回填 → 改标题+加中心词 → 保存 → 卡片刷新 → 再开弹层确认持久化
 * 跑前需：node server.js（本地 data.json 后端，测试后可 git checkout -- data.json 还原种子）
 */
let chromium;
try { chromium = require('playwright-core').chromium; }
catch (e) { chromium = require('/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core').chromium; }

const BASE = 'http://localhost:3000';
(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 150)));

  await page.goto(BASE + '/board/teacher.html?sharecode=NJHFSTIGYX', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  await page.click('#course-grid > *');
  await page.waitForFunction(() => document.querySelectorAll('.act-row').length > 0, { timeout: 15000 });

  // 1. 修改按钮存在
  const btns = await page.evaluate(() => {
    const row = document.querySelector('.act-row');
    return { edit: !!row.querySelector('.ar-actions .edit'), del: !!row.querySelector('.ar-actions .del'), drag: !!row.querySelector('.drag-handle') };
  });
  console.log('1. 卡片按钮齐全(✏️/🗑/⠿):', btns.edit && btns.del && btns.drag, JSON.stringify(btns));

  // 2. 点 ✏️ → 弹层回填
  await page.click('.act-row .ar-actions .edit');
  await page.waitForSelector('#m-board', { state: 'visible' });
  await page.waitForTimeout(400);
  const filled = await page.evaluate(() => ({
    heading: (document.getElementById('mb-heading') || {}).textContent || '',
    saveText: (document.getElementById('mb-save') || {}).textContent || '',
    crumbsHidden: document.getElementById('mb-crumbs').style.display === 'none',
    title: (document.getElementById('b-title') || {}).value || '',
    anchors: (document.getElementById('cfg-qs') || {}).value || '',
    typeOn: (document.querySelector('.type-card.on b') || {}).textContent || ''
  }));
  console.log('2. 弹层进入修改模式:', filled.heading.includes('修改'), '| 标题回填:', filled.title === '问题墙 · 入场收集',
    '| 中心词回填:', filled.anchors === '我的需求', '| 选型步骤已跳过:', filled.crumbsHidden, JSON.stringify(filled));

  // 3. 改标题 + 追加中心词，保存
  await page.fill('#b-title', '问题墙 · 入场收集（改）');
  await page.fill('#cfg-qs', '我的需求\nAI 期待');
  await page.click('#mb-save');
  await page.waitForFunction(() => {
    const h = document.querySelector('.act-row h4');
    return h && h.textContent.includes('（改）');
  }, { timeout: 15000 });
  const after = await page.evaluate(() => ({
    title: document.querySelector('.act-row h4').textContent,
    summary: (document.querySelector('.act-row .ar-sum') || {}).textContent || ''
  }));
  console.log('3. 保存后卡片刷新:', JSON.stringify(after), '| 标题含（改）:', after.title.includes('（改）'),
    '| 摘要含新中心词:', after.summary.includes('AI 期待'));

  // 4. 再开弹层确认持久化（读后端）
  await page.click('.act-row .ar-actions .edit');
  await page.waitForSelector('#m-board', { state: 'visible' });
  await page.waitForTimeout(500);
  const again = await page.evaluate(() => ({
    title: (document.getElementById('b-title') || {}).value || '',
    anchors: (document.getElementById('cfg-qs') || {}).value || ''
  }));
  console.log('4. 重开弹层持久化:', again.title === '问题墙 · 入场收集（改）' && again.anchors.includes('AI 期待'), JSON.stringify(again));
  await page.keyboard.press('Escape');
  await page.screenshot({ path: 'shots/verify-board-edit.png' });

  // 5. 无横向溢出 + 无 JS 错误
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log('5. 横向溢出:', ov + 'px', '| JS错误:', errors.length === 0 ? '无' : errors.join(' | '));

  await browser.close();
  const allOk = btns.edit && filled.title === '问题墙 · 入场收集' && after.title.includes('（改）') && after.summary.includes('AI 期待')
    && again.title === '问题墙 · 入场收集（改）' && ov === 0 && errors.length === 0;
  console.log(allOk ? 'ALL PASS ✅' : 'HAS FAIL ❌');
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
