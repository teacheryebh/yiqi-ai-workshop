/* ============================================================
 * TeacherYO · 配置
 * ============================================================
 * 【默认状态】api 留空 = 本地模式。
 *   数据保存在浏览器里，不用注册任何账号，双击 board/teacher.html 就能用（主站入口是根目录 index.html）。
 *   适合：试用、备课、单机演示。
 *
 * 【多人协作】想让「学生手机扫码提交 → 大屏实时汇聚」，才需要填下面
 *   的 api 数据服务地址（Cloudflare Worker + D1）。
 *   示例：api: 'https://teacheryo-api.<你的子域>.workers.dev'
 *
 * 【安全提醒 · 重要】
 *   这个文件会随网页一起被任何人下载到，所以这里只放公开信息
 *   （Worker 地址是公开的），任何密钥都不放进此文件。
 *
 *   想本地覆盖配置（不进 Git）：写到 config.local.js 即可
 *   （该文件已被 .gitignore 忽略）。
 * ============================================================ */
window.TY_CONFIG = {
  /* http(s) 打开（含线上部署）→ 自动用**同源**数据 API（server.js，多人协作）；
   * file:// 双击 → 本地 localStorage 演示模式。无需手填。 */
  api: (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) ? location.origin : '',
  /* ⚠️ 访客链接/二维码一律指向**线上正式地址**（2026-12-23 定版）。
   * 以前留空 = 跟随当前页面地址：教师端一旦从本地副本（file://）打开，
   * 二维码就会编入 file:// 链接，手机扫出来白屏。写死后无论在哪打开教师端，
   * 二维码/访问链接/互动码链接都指向线上，手机永远扫得开。
   * 注意：若本地新建的互动还没随 data.json 发布上线，线上端会提示「互动不存在」——
   * 请在**线上教师端**创建互动再下发。 */
  baseUrl: 'https://yiqi-ai-workshop.app.workbuddy.host/board',
  /* WorkBuddy 发布站的分享码：首次进入必须带 ?sharecode=…，拿 cookie 后 30 天免码。
   * 访客链接/二维码自动拼上它，否则手机首次扫码会 403。 */
  shareCode: 'NJHFSTIGYX'
};
