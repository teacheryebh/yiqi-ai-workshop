/* ============================================================
 * TeacherYO · 云数据访问层入口
 * ============================================================
 * 两种模式（同签名，见 js/store.api.js / js/store.local.js）：
 *   - config.js 的 api 留空 → 本地模式（localStorage，js/store.local.js）
 *   - api 填了数据 API Worker 地址 → 云端模式（D1，js/store.api.js）
 *
 * 依赖：config.js / config.local.js + js/store.local.js + js/store.api.js
 * 实时：MVP 用轮询刷新（大屏 ~2.5s，访客端 ~8s，均在页面切后台时暂停）。
 *       频率按 Cloudflare 免费档 10 万次请求/天 设计：49 人 3 小时约 7 万次。
 * ============================================================ */
(function () {
  const CFG = window.TY_CONFIG || {};

  /* ============================================================
   * 工具函数：本地 / 云端两种模式共用
   * ============================================================ */
  function baseUrl() {
    if (CFG.baseUrl) return CFG.baseUrl;
    // 统一取「当前 HTML 文件所在目录」——板子部署在子路径（/board/）时，
    // 用 location.origin 会生成错误的访客链接（/student.html 落在根上 404）
    return location.href.split('#')[0].split('?')[0].replace(/\/[^/]*$/, '');
  }
  /* WorkBuddy 发布站首次进入需 ?sharecode=…（拿 cookie 后 30 天免码）；
   * file:// 本地模式无此要求。拼进所有对外链接，保证手机扫码一次进。 */
  /* ⚠️ 必须自带「?」：调用方是 baseUrl() + '/student.html' + withShare('b=…') 直接拼接，
   * 早期版本非空 q 时返回「b=…&sharecode=…」少问号，扫码会得到 student.htmlb=… 这种
   * 畸形链接 —— 微信提示「链接不完整」（2026-12-22 用户实测踩坑）。 */
  function withShare(q) {
    const sc = CFG.shareCode;
    if (!sc) return q ? '?' + q : '';
    return '?' + (q ? q + '&' : '') + 'sharecode=' + encodeURIComponent(sc);
  }
  function studentEntryUrl() { return baseUrl() + '/student.html' + withShare(''); }
  function studentUrl(boardId) { return baseUrl() + '/student.html' + withShare('b=' + boardId); }
  function studentCodeUrl(code) { return baseUrl() + '/student.html' + withShare('c=' + String(code || '').trim()); }
  function teacherUrl(courseId, boardId) {
    let u = baseUrl() + '/teacher.html' + withShare('');
    const p = [];
    if (courseId) p.push('c=' + courseId);
    if (boardId) p.push('b=' + boardId);
    if (p.length) u += '#' + p.join('&');
    return u;
  }
  const now = () => Date.now();
  const shortId = (id) => String(id || '').replace(/-/g, '').slice(0, 8).toUpperCase();
  const cfg = () => CFG;
  const COMMON = { cfg, now, baseUrl, studentUrl, studentEntryUrl, studentCodeUrl, teacherUrl, shortId };

  /* ============================================================
   * 环境探测
   *   api 留空  → 零配置本地模式：数据存浏览器，双击即可使用
   *   api 有值  → 云端模式：TeacherYO Worker API（D1），多人协作
   * ============================================================ */
  const apiBase = String(CFG.api || '').trim();
  const isPlaceholder = !apiBase
    || /^(your|xxx|none|null|填写|待填|<)/i.test(apiBase)
    || apiBase === 'YOUR_API_URL';

  if (isPlaceholder) {
    let local = window.TY_LOCAL;
    if (!local) {
      console.error('[TY-db] 找不到 js/store.local.js，本地模式无法启用，请确认该文件已引入。');
      local = new Proxy({}, {
        get() {
          return async () => { throw new Error('本地数据层缺失：js/store.local.js 未加载'); };
        }
      });
    }
    window.TY = Object.assign(window.TY || {}, COMMON, { isLocal: true, db: local });
    console.info('[TeacherYO] 当前为「本地模式」：数据只保存在这台设备的浏览器里。'
      + '需要访客扫码协作时，请在 config.js 填入 api 数据服务地址（见 README）。');
    return;
  }

  /* ============================================================
   * 云端模式（TeacherYO Worker API + D1）
   * ============================================================ */
  const api = window.TY_API;
  if (!api) {
    const msg = '找不到 js/store.api.js，云端模式无法启用，请确认该文件已引入。';
    console.error('[TY-db]', msg);
    throw new Error(msg);
  }

  window.TY = Object.assign(window.TY || {}, COMMON, {
    isLocal: false,
    db: api
  });
})();
