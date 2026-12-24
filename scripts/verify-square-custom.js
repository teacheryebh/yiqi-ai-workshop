/* 验证：①形状统一方形（旧 round/pill 数据也渲染成方） ②自定义颜色入口存在且可选 ③自定义色渲染亮度配字 */
let chromium;
try { chromium = require('playwright-core').chromium; }
catch (e) { chromium = require('/Users/bing/.npm-global/lib/node_modules/@playwright/cli/node_modules/playwright-core').chromium; }
const BOARD = '38d369eb-3388-435f-a7a2-a84690791435';
const BASE = 'http://localhost:3000';
(async () => {
  // 先造一条旧圆形 + 一条自定义色便签
  await fetch(BASE + '/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ boardId: BOARD, type: 'note', author: '旧数据', data: { text: '我是旧圆形便签', color: 'green', shape: 'round', px: 0.2, py: 0.7 } }) });
  await fetch(BASE + '/submissions', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ boardId: BOARD, type: 'note', author: '自定义', data: { text: '我是自定义色便签', color: '#2f6b3c', shape: 'square', px: 0.5, py: 0.8 } }) });

  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 200)));
  await page.goto(BASE + '/board/teacher.html?sharecode=NJHFSTIGYX', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  await page.click('#course-grid > *');
  await page.waitForFunction(() => document.querySelectorAll('.act-row').length > 0, { timeout: 15000 });
  await page.click('.act-row');
  await page.waitForFunction(() => document.querySelectorAll('.note-mini.note-free').length > 0, { timeout: 20000 });
  await page.waitForTimeout(600);

  // ① 所有便签（含旧 round 数据）类名都是 ns-square，没有圆形 CSS 生效
  const s1 = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('.note-mini.note-free'));
    return {
      total: els.length,
      notSquare: els.filter(el => !el.classList.contains('ns-square')).length,
      borderRadius: getComputedStyle(els[0]).borderRadius
    };
  });
  console.log('①形状统一方形: 共', s1.total, '张, 非方形', s1.notSquare, '张 →', (s1.total >= 3 && s1.notSquare === 0) ? 'PASS' : 'FAIL');

  // ② 教师端 Dock：自定义色块存在，取色器可触发；形状行已删除
  const hasFab = await page.$('.dk-fab');
  await hasFab.click();
  await page.waitForTimeout(300);
  const s2 = await page.evaluate(() => ({
    customBtn: !!document.querySelector('.dk-sw-custom'),
    colorInput: !!document.querySelector('.dk-custom-input'),
    shapeRow: !!document.querySelector('.dk-shapes'),
    presetBtns: document.querySelectorAll('.dk-sw[data-c]').length
  }));
  console.log('②教师Dock: 自定义色块', s2.customBtn, '| 取色器', s2.colorInput, '| 形状行已删', !s2.shapeRow, '| 预设色', s2.presetBtns, '→',
    (s2.customBtn && s2.colorInput && !s2.shapeRow && s2.presetBtns === 7) ? 'PASS' : 'FAIL');
  // 模拟选自定义色（直接驱动 change，headless 无法操作系统取色对话框）
  await page.evaluate(() => {
    const inp = document.querySelector('.dk-custom-input');
    inp.value = '#2f6b3c';
    inp.dispatchEvent(new Event('change'));
  });
  await page.fill('.dk-text', '教师自定义色测试');
  await page.click('.dk-send');
  await page.waitForTimeout(1200);
  const s2b = await page.evaluate(() => {
    const el = Array.from(document.querySelectorAll('.note-mini')).find(n => (n.querySelector('.note-body') || {}).textContent === '教师自定义色测试' || n.textContent.includes('教师自定义色测试'));
    return el ? { bg: el.style.background, color: el.style.color, square: el.classList.contains('ns-square') } : null;
  });
  console.log('②b教师自定义色上墙:', JSON.stringify(s2b), '→', (s2b && s2b.bg.includes('47, 107, 60') && s2b.square) ? 'PASS' : 'FAIL');

  // ③ 学生端表单：先过昵称门禁，再查自定义入口存在、形状选择器已删
  const page2 = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page2.on('pageerror', e => errors.push('STU:' + e.message.slice(0, 150)));
  await page2.goto(BASE + '/board/student.html?b=' + BOARD, { waitUntil: 'domcontentloaded' });
  await page2.waitForTimeout(3500);
  const nameInp = await page2.$('#my-name');
  if (nameInp) {
    await page2.fill('#my-name', '测试生');
    await page2.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('进入'));
      if (btn) btn.click();
    });
    await page2.waitForTimeout(2500);
  }
  await page2.waitForSelector('#stu-input-area .legend-sel', { timeout: 15000 });
  const s3 = await page2.evaluate(() => ({
    customLabel: !!document.getElementById('slc-custom'),
    colorInput: !!document.getElementById('stu-custom-color'),
    shapePicker: !!document.getElementById('stu-ss')
  }));
  console.log('③学生端: 自定义入口', s3.customLabel, '| 取色器', s3.colorInput, '| 形状选择器已删', !s3.shapePicker, '→',
    (s3.customLabel && s3.colorInput && !s3.shapePicker) ? 'PASS' : 'FAIL');
  // 学生自定义色上墙：直接驱动 change 事件，验证 selColor 被写入
  const ok = await page2.evaluate(() => {
    const cc = document.getElementById('stu-custom-color');
    if (!cc) return 'no-input';
    cc.value = '#8a5a24';
    cc.dispatchEvent(new Event('change'));
    return window.S && S.selColor;
  });
  console.log('③b学生选自定义色 → selColor =', JSON.stringify(ok), '→', ok === '#8a5a24' ? 'PASS' : 'FAIL');

  console.log('JS错误:', errors.length ? errors.join('|') : '无');
  await page.screenshot({ path: 'shots/verify-square-custom.png' });
  await browser.close();
  console.log('DONE');
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
