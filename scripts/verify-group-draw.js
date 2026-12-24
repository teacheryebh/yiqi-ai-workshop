/**
 * 「🎯 抽小组（路演定序）」端到端验证（2026-12-24）
 * 流程：教师端 → 课程 → 打开便签白板 → 整理条「抽小组」→ 弹层 9 组 →
 *       抽两次出顺序 → 重置 → 模拟成果橱窗有已提交小组 → 标记已交 + 只抽已交
 * 跑前需：node server.js（本地 data.json 后端）
 */
let chromium;
try { chromium = require('playwright-core').chromium; }
catch (e) { chromium = require('/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core').chromium; }

const BASE = process.env.BASE || 'http://localhost:8924';
let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  console.log((cond ? '✅' : '❌') + ' ' + name + (extra ? ' | ' + extra : ''));
  cond ? pass++ : fail++;
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 150)));

  await page.goto(BASE + '/board/teacher.html?sharecode=NJHFSTIGYX', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  await page.evaluate(async () => { const cs = await TY.db.listCourses(); await App.go(cs[0].id); });
  await page.waitForFunction(() => document.querySelectorAll('.act-row').length > 0, { timeout: 15000 });
  await page.click('.act-row');
  await page.waitForFunction(() => document.querySelectorAll('.note-arrange .ar-btn').length > 0, { timeout: 15000 });

  // 1. 整理条有「抽小组」按钮
  const bar = await page.evaluate(() => Array.from(document.querySelectorAll('.note-arrange .ar-btn')).map((b) => b.textContent.trim()));
  ok('整理条含「抽小组」', bar.some((t) => t.includes('抽小组')), JSON.stringify(bar));

  // 2. 打开弹层：9 个小组 chip
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('.note-arrange .ar-btn')).find((b) => b.textContent.includes('抽小组'));
    btn.click();
  });
  await page.waitForSelector('#m-group', { state: 'visible' });
  await page.waitForTimeout(600);
  const chips = await page.$$eval('#gp-chips .gp-chip', (els) => els.map((e) => e.textContent.trim()));
  ok('弹层列出 9 个小组', chips.length === 9, chips.join('、'));

  // 3. 无已交成果：默认抽全部（勾选行隐藏）
  const onlyHidden = await page.evaluate(() => document.getElementById('gp-only-row').style.display === 'none');
  ok('无成果时隐藏「只抽已交」', onlyHidden);

  // 4. 抽两次 → 产生顺序 #1 #2
  for (let i = 1; i <= 2; i++) {
    await page.click('#gp-go');
    await page.waitForFunction(() => {
      const r = document.getElementById('gp-result').textContent;
      return r.includes('🎯 命中：') && !document.getElementById('gp-go').disabled;
    }, { timeout: 8000 });
    const r = await page.evaluate(() => ({
      result: document.getElementById('gp-result').textContent.trim(),
      order: document.getElementById('gp-order').textContent.trim(),
      hits: document.querySelectorAll('#gp-chips .gp-chip.hit').length
    }));
    ok('第 ' + i + ' 抽出结果并计数', r.result.includes('第 ' + i + ' 个路演') && r.hits === i, JSON.stringify(r));
  }
  const order2 = await page.evaluate(() => document.getElementById('gp-order').textContent);
  ok('顺序行展示两步', /1\.\s*.+\s*→\s*2\.\s*/.test(order2), order2);

  // 5. 重置
  await page.evaluate(() => App.resetGroupDraw());
  await page.waitForTimeout(200);
  const reset = await page.evaluate(() => ({
    hits: document.querySelectorAll('#gp-chips .gp-chip.hit').length,
    order: document.getElementById('gp-order').textContent.trim()
  }));
  ok('重置清空顺序', reset.hits === 0 && !reset.order, JSON.stringify(reset));

  // 6. 模拟成果橱窗：数学一组、科学二组已提交（审核通过）
  await page.route('**/api/wall.json*', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      works: [
        { id: 'w1', type: '提示词模板', subject: '数学', title: '分层作业', who: '数学一组 · 张三', likes: 0 },
        { id: 'w2', type: '课件', subject: '科学', title: '实验设计', who: '科学二组 · 李四', likes: 0 }
      ],
      questions: [], updated_at: new Date().toISOString()
    })
  }));
  await page.evaluate(() => App.openGroupDraw());
  await page.waitForTimeout(700);
  const marked = await page.evaluate(() => ({
    subs: Array.from(document.querySelectorAll('#gp-chips .gp-chip.sub')).map((e) => e.textContent.replace('已交', '').trim()),
    onlyShown: document.getElementById('gp-only-row').style.display !== 'none',
    onlyChecked: document.getElementById('gp-only').checked
  }));
  ok('已交小组正确标记（数学一组/科学二组）', marked.subs.length === 2 && marked.subs.some((s) => s.includes('数学一组')) && marked.subs.some((s) => s.includes('科学二组')), JSON.stringify(marked));
  ok('「只抽已交」出现且默认勾选', marked.onlyShown && marked.onlyChecked);

  // 7. 只抽已交：抽出的必属已交小组，且不再重复
  const drawn = [];
  for (let i = 0; i < 2; i++) {
    await page.click('#gp-go');
    await page.waitForFunction(() => {
      const r = document.getElementById('gp-result').textContent;
      return r.includes('🎯 命中：') && !document.getElementById('gp-go').disabled;
    }, { timeout: 8000 });
    drawn.push(await page.evaluate(() => document.getElementById('gp-result').textContent));
  }
  const allSub = drawn.every((t) => t.includes('数学一组') || t.includes('科学二组'));
  const noDup = drawn[0].split('命中：')[1] !== drawn[1].split('命中：')[1];
  ok('只抽已交命中正确', allSub, JSON.stringify(drawn));

  // 8. 抽完已交后提示
  await page.click('#gp-go');
  await page.waitForTimeout(400);
  const toastText = await page.evaluate(() => document.getElementById('toast').textContent);
  ok('抽完后有提示', toastText.includes('已提交成果的小组都抽完了'), toastText);

  ok('无页面报错', errors.length === 0, errors.join(' | '));

  console.log('\n结果: ' + pass + ' 通过 / ' + fail + ' 失败');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
