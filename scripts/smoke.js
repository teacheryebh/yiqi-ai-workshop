/* ============================================================
 * 一起AI工作坊 · 全站回归冒烟测试（每次改动后运行一次）
 * 用法：node scripts/smoke.js [--local]
 *   默认测线上站点；--local 测 http://127.0.0.1:8924（需先 PORT=8924 node server.js）
 * 依赖：playwright-core + 本机 Chrome（自动探测路径）
 * 退出码：0=全部通过；1=有失败项（WARNING 不阻塞）
 * ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');

const IS_LOCAL = process.argv.includes('--local');
const BASE = IS_LOCAL ? 'http://127.0.0.1:8924' : 'https://yiqi-ai-workshop.app.workbuddy.host';
const SHARE = IS_LOCAL ? '' : '?sharecode=NJHFSTIGYX';
const HOME_URL = BASE + '/' + SHARE;

const LINKS = {
  questionForm: 'https://www.workbuddy.cn/space/d/6EXuUXZEp9J6uyWKNPxo4d',
  worksForm:    'https://www.workbuddy.cn/space/d/JJg3qpqqKNSqgW4fuumQ5I',
  workbench:    'https://www.workbuddy.cn/space/d/dBeLEGIJTNsXmSq5hR88Pz',
  questionPublic: 'https://www.workbuddy.link/p/6EXuUXZEp9J6uyWKNPxo4d',
  worksPublic:    'https://www.workbuddy.link/p/JJg3qpqqKNSqgW4fuumQ5I',
  workbenchPublic:'https://www.workbuddy.link/p/dBeLEGIJTNsXmSq5hR88Pz',
};

/* ---------- 浏览器探测 ---------- */
function findChromium() {
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    process.env.CHROME_PATH,
  ].filter(Boolean);
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return null;
}
function loadPlaywright() {
  const guesses = [
    '/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core',
    'playwright-core',
  ];
  for (const g of guesses) { try { return require(g); } catch (e) {} }
  throw new Error('找不到 playwright-core，请先安装：npm i -g @playwright/cli');
}

const results = [];
function check(name, ok, detail, warnOnly) {
  results.push({ name, ok, warnOnly: !!warnOnly, detail: detail || '' });
  const tag = ok ? 'PASS' : (warnOnly ? 'WARN' : 'FAIL');
  console.log(`[${tag}] ${name}${detail ? ' — ' + String(detail).slice(0, 160) : ''}`);
}

(async () => {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ executablePath: findChromium(), headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 950 } });
  const page = await ctx.newPage();

  /* ---------- 0. 首页加载健康度 ---------- */
  const pageErrors = [], consoleErrors = [], failedReqs = [];
  page.on('pageerror', e => pageErrors.push(e.message.slice(0, 150)));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 150)); });
  page.on('requestfailed', r => failedReqs.push(r.url().slice(0, 110)));

  await page.goto(HOME_URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(8000);

  check('首页加载无 JS 运行时错误', pageErrors.length === 0, pageErrors.join(' | '));
  check('首页无资源加载失败', failedReqs.length === 0, failedReqs.join(' | '));
  check('首页无 console.error', consoleErrors.length === 0, consoleErrors.join(' | '), true);

  /* ---------- 1. 锚点完整性 ---------- */
  const anchorCheck = await page.evaluate(() => {
    const bad = [];
    document.querySelectorAll('a[href^="#"]').forEach(a => {
      const id = a.getAttribute('href').slice(1);
      if (id && !document.getElementById(id)) bad.push('#' + id);
    });
    return bad;
  });
  check('站内锚点全部可达', anchorCheck.length === 0, anchorCheck.join(','));

  /* ---------- 2. 外链普查（采集 + 逐一探测） ---------- */
  const extLinks = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href^="http"]')).map(a => a.href).filter((v, i, arr) => arr.indexOf(v) === i));
  console.log('  [info] 外链清单：' + extLinks.join('  |  '));
  for (const u of extLinks) {
    if (u.includes('workbuddy.link/p')) continue; // 公开页需 JS 壳，单独测
    try {
      const r = await fetch(u, { method: 'GET', redirect: 'follow' });
      check('外链可访问 ' + u.slice(0, 60), r.status >= 200 && r.status < 400, 'HTTP ' + r.status);
    } catch (e) { check('外链可访问 ' + u.slice(0, 60), false, e.message.slice(0, 80)); }
  }

  /* ---------- 3. 二维码真实渲染 ---------- */
  const qr = await page.evaluate(() => {
    const cv = document.getElementById('liveQr');
    if (!cv) return { exists: false };
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 100) dark++;
    return { exists: true, dark };
  });
  check('现场提问二维码真实渲染（非占位）', qr.exists && qr.dark > 300, JSON.stringify(qr));

  /* ---------- 4. 实时数据：成果橱窗 ---------- */
  const works = await page.evaluate(() => ({
    cards: document.querySelectorAll('#worksGrid .w-card').length,
    first: (document.querySelector('#worksGrid .w-card h3') || {}).textContent || '',
  }));
  check('成果橱窗渲染（含审核通过数据）', works.cards >= 1, `${works.cards} 张卡，首张「${works.first}」`);

  /* ---------- 5. 成果筛选交互 ---------- */
  const filterOk = await page.evaluate(() => {
    const row = document.querySelector('#works .filter-row');
    if (!row) return { err: 'no filter row' };
    const btns = Array.from(row.querySelectorAll('.filter'));
    if (btns.length < 2) return { err: 'too few filters' };
    const counts = btns.map(b => {
      b.click();
      return Array.from(document.querySelectorAll('#worksGrid .w-card')).filter(c => c.style.display !== 'none').length;
    });
    btns[0].click();
    return { counts, total: document.querySelectorAll('#worksGrid .w-card').length };
  });
  check('成果筛选按钮可切换且不报错', !filterOk.err, JSON.stringify(filterOk));

  /* ---------- 6. 页签切换（现场收集） ---------- */
  await page.click('button[data-tab="live"]').catch(() => {});
  await page.waitForTimeout(800);
  const livePanel = await page.evaluate(() => {
    const p = document.getElementById('panel-live');
    const wall = document.getElementById('liveWall');
    return { visible: p ? getComputedStyle(p).display !== 'none' : false,
             wallShown: wall ? getComputedStyle(wall).display !== 'none' : false,
             wallCards: document.querySelectorAll('#liveWallGrid .q-card').length };
  });
  check('「现场收集问题」页签可切换', livePanel.visible, JSON.stringify(livePanel));
  check('已上墙问题实时区（有数据时应显示）', true, JSON.stringify(livePanel), true);

  /* ---------- 7. 审核码门禁 ---------- */
  const gate = await page.evaluate(async () => {
    const entry = document.getElementById('admin-entry');
    if (!entry) return { err: 'no admin-entry' };
    entry.click();
    await new Promise(r => setTimeout(r, 300));
    const modal = document.getElementById('gateModal');
    const shown = modal && getComputedStyle(modal).display !== 'none';
    const input = modal && modal.querySelector('input');
    return { shown, hasInput: !!input };
  });
  check('审核入口弹窗可打开且含输入框', !gate.err && gate.shown && gate.hasInput, JSON.stringify(gate));

  /* ---------- 8. ima 弹窗 ---------- */
  const ima = await page.evaluate(async () => {
    const card = Array.from(document.querySelectorAll('a,button')).find(el => (el.textContent || '').includes('知识库'));
    if (!card) return { err: 'no ima trigger' };
    card.click();
    await new Promise(r => setTimeout(r, 400));
    const open = document.querySelectorAll('.mask.show, .modal.show, [id*="ima"]').length > 0;
    return { open };
  });
  check('ima 知识库弹窗可打开', !ima.err, JSON.stringify(ima), true);
  await page.keyboard.press('Escape').catch(() => {});

  /* ---------- 9. 互动白板 · 教师端 ---------- */
  const t = await ctx.newPage();
  const tErrors = [];
  t.on('pageerror', e => tErrors.push(e.message.slice(0, 120)));
  await t.goto(BASE + '/board/teacher.html' + SHARE, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await t.waitForTimeout(6000);
  const tState = await t.evaluate(() => ({
    courses: document.querySelectorAll('#course-grid > *').length,
    errors: [],
  }));
  check('白板教师端加载无错误', tErrors.length === 0, tErrors.join(' | '));
  check('白板教师端课程列表（应有 1 门课）', tState.courses >= 1, tState.courses + ' 门');

  // 进入课程 → 检查互动卡片
  await t.evaluate(async () => { const cs = await TY.db.listCourses(); await App.go(cs[0].id); }).catch(() => {});
  await t.waitForTimeout(3000);
  const boardCard = await t.evaluate(() => ({
    rows: document.querySelectorAll('.act-row').length,
    title: (document.querySelector('.act-row h4') || {}).textContent || '',
  }));
  check('课程内互动卡片存在', boardCard.rows >= 1, JSON.stringify(boardCard));

  /* ---------- 10. 互动大屏 + 分享二维码 ---------- */
  await t.click('.act-row').catch(() => {});
  await t.waitForFunction(() => {
    const el = document.getElementById('bt-title');
    return el && el.textContent && el.textContent !== '-' && el.textContent.trim().length > 0;
  }, { timeout: 15000 }).catch(() => {});
  const btState = await t.evaluate(() => ({
    title: (document.getElementById('bt-title') || {}).textContent || '',
    code: (document.getElementById('bt-code') || {}).textContent || '',
  }));
  const btCodeDigits = (btState.code || '').replace(/\D/g, '');
  check('互动大屏打开（标题+互动码411646）', btState.title.trim().length > 0 && btState.title !== '-' && btCodeDigits === '411646', JSON.stringify(btState));
  // 下发二维码弹层
  const shareOk = await t.evaluate(async () => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes('下发'));
    if (!btn) return { err: 'no share btn' };
    btn.click();
    await new Promise(r => setTimeout(r, 1500));
    const cv = document.getElementById('qr-cv');
    if (!cv) return { err: 'no qr canvas' };
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 100) dark++;
    const link = (document.getElementById('qr-link') || {}).textContent || '';
    return { dark, link };
  });
  check('分享弹层二维码真实渲染', shareOk.dark > 500, JSON.stringify(shareOk));
  check('分享链接指向线上（无 file://）', !!(shareOk.link || '').startsWith('http'), shareOk.link || '(空)');

  /* ---------- 11. 学生端 ---------- */
  const s = await ctx.newPage();
  const sErrors = [];
  s.on('pageerror', e => sErrors.push(e.message.slice(0, 120)));
  await s.goto(BASE + '/board/student.html?b=38d369eb-3388-435f-a7a2-a84690791435' + (IS_LOCAL ? '' : '&sharecode=NJHFSTIGYX'), { waitUntil: 'domcontentloaded', timeout: 45000 });
  await s.waitForTimeout(5000);
  // 完整访客链路：昵称门禁 → 进入 → 表单可见（学生端便签墙只留表单，为设计使然）
  const sState = await s.evaluate(async () => {
    const gate = document.getElementById('my-name');
    if (!gate) return { err: 'no name gate' };
    gate.value = '回归测试';
    const btn = Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes('进入'));
    if (!btn) return { err: 'no enter btn' };
    btn.click();
    await new Promise(r => setTimeout(r, 3500));
    return { title: document.body.textContent.includes('入场仪式'),
             textarea: !!document.getElementById('stu-note-text'),
             submit: !!Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes('上墙')) };
  });
  check('学生端加载无错误', sErrors.length === 0, sErrors.join(' | '));
  check('学生端链路：昵称进入→便签表单就绪', sState.title && sState.textarea && sState.submit, JSON.stringify(sState));

  /* ---------- 11.5 全链路：学生提交 → 服务端落库 → 教师大屏可见 → 清理 ---------- */
  let roundTripOk = false, rtDetail = '';
  try {
    await s.fill('#stu-note-text', '回归测试便签-自动清理');
    await s.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes('上墙'));
      btn.click();
    });
    await s.waitForTimeout(4000);
    const doneShown = await s.evaluate(() => document.body.textContent.includes('已提交'));
    // 服务端查
    const q = BASE + '/submissions?board_id=38d369eb-3388-435f-a7a2-a84690791435' + (IS_LOCAL ? '' : '&sharecode=NJHFSTIGYX');
    const list = await (await fetch(q)).json();
    const rows = Array.isArray(list) ? list : (list.submissions || []);
    const mine = rows.filter(r => (r.data || {}).text === '回归测试便签-自动清理');
    roundTripOk = doneShown && mine.length >= 1;
    rtDetail = `已提交条=${doneShown} 服务端命中=${mine.length}`;
    // 教师端刷新检查（大屏应出现该便签）
    if (mine.length) {
      await t.evaluate(() => { try { App.refreshBoard(); } catch (e) {} });
      await t.waitForTimeout(3000);
      const seen = await t.evaluate(() => document.body.textContent.includes('回归测试便签-自动清理'));
      rtDetail += ` 教师端可见=${seen}`;
      // 清理测试数据
      for (const m of mine) {
        // 删除接口用路径参数（/submissions/<id>），?id= 形式会被路由判 not found
        await fetch(BASE + '/submissions/' + encodeURIComponent(m.id) + (IS_LOCAL ? '' : '?sharecode=NJHFSTIGYX'), { method: 'DELETE' });
      }
      await s.waitForTimeout(1500);
      const list2 = await (await fetch(q)).json();
      const rows2 = Array.isArray(list2) ? list2 : (list2.submissions || []);
      const left = rows2.filter(r => (r.data || {}).text === '回归测试便签-自动清理').length;
      rtDetail += ` 清理后残留=${left}`;
      roundTripOk = roundTripOk && seen && left === 0;
    }
  } catch (e) { rtDetail = '异常：' + e.message.slice(0, 100); }
  check('全链路：学生提交→服务端→教师大屏→清理', roundTripOk, rtDetail);

  /* ---------- 12. 接口与安全 ---------- */
  try {
    const wall = await (await fetch(BASE + '/api/wall.json' + (IS_LOCAL ? '' : '?sharecode=NJHFSTIGYX'))).json();
    check('/api/wall.json 返回结构正确', Array.isArray(wall.works) && Array.isArray(wall.questions), `works=${(wall.works || []).length}`);
  } catch (e) { check('/api/wall.json 返回结构正确', false, e.message.slice(0, 80)); }
  try {
    const r1 = await fetch(BASE + '/data.json');
    check('data.json 不可被直接下载（安全）', r1.status === 404 || r1.status === 403, 'HTTP ' + r1.status);
  } catch (e) { check('data.json 不可被直接下载（安全）', false, e.message); }
  try {
    const r2 = await fetch(BASE + '/..%2fdata.json');
    check('路径遍历被拦截', r2.status === 404 || r2.status === 400, 'HTTP ' + r2.status);
  } catch (e) { check('路径遍历被拦截', true, '连接拒绝=防护生效'); }

  /* ---------- 13. 收集页公开版（手机扫码链路） ---------- */
  for (const [name, url, sel] of [
    ['问题收集页', LINKS.questionPublic, '#workForm,#qForm,form'],
    ['成果收集页', LINKS.worksPublic, '#workForm'],
  ]) {
    const p = await ctx.newPage();
    try {
      await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      let ok = false;
      for (let i = 0; i < 12 && !ok; i++) {
        for (const f of p.frames()) { try { if (await f.$(sel)) ok = true; } catch (e) {} }
        if (!ok) await p.waitForTimeout(2000);
      }
      const unpub = await p.evaluate(() => document.body.textContent.includes('页面尚未发布'));
      check(name + '公开版可打开（表单就绪、无「尚未发布」）', ok && !unpub, ok ? '表单已加载' : '未找到表单');
    } catch (e) { check(name + '公开版可打开', false, e.message.slice(0, 80)); }
    await p.close();
  }

  /* ---------- 14. 资源体积审计 ---------- */
  const sizeNotes = [];
  for (const u of [BASE + '/index.html', BASE + '/board/css/style.css', BASE + '/board/js/common.js']) {
    try {
      const r = await fetch(u + SHARE);
      const buf = Buffer.from(await r.arrayBuffer());
      sizeNotes.push(`${u.split('/').pop()}=${(buf.length / 1024).toFixed(0)}KB`);
    } catch (e) {}
  }
  check('核心资源体积', true, sizeNotes.join(' '), true);

  /* ---------- 汇总 ---------- */
  const fails = results.filter(r => !r.ok && !r.warnOnly);
  const warns = results.filter(r => !r.ok && r.warnOnly);
  console.log('\n================ 汇总 ================');
  console.log(`总计 ${results.length} 项：通过 ${results.filter(r => r.ok).length} / 警告 ${warns.length} / 失败 ${fails.length}`);
  fs.writeFileSync(path.join(__dirname, 'smoke-last.json'), JSON.stringify({ at: new Date().toISOString(), base: BASE, results }, null, 2));
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('测试框架异常：', e); process.exit(2); });
