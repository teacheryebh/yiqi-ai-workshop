/* ============================================================
 * 一起AI工作坊 · 一体化服务器（零依赖 Node）
 * ------------------------------------------------------------
 * 单端口三件事：
 *   1. 静态站：主站 index.html + board/ 白板前端（扩展名白名单，挡 .md/源码）
 *   2. 数据 API：/courses /boards /submissions —— 与 board/js/store.api.js
 *      的 REST 契约完全一致（字段 snake_case，响应形状对齐原 Cloudflare Worker）
 *   3. 持久化：data.json 写穿落盘（原子替换 tmp+rename）；
 *      WorkBuddy 发布沙箱内单进程单端口，无外部数据库
 * 启动：PORT 环境变量（发布沙箱注入）或 3000；绑定 0.0.0.0
 * ============================================================ */
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, 'data.json');
const PORT = Number(process.env.PORT) || 3000;

/* ---------------- 持久化（JSON，写穿 + 原子替换） ---------------- */
let db = { courses: [], boards: [], submissions: [], likes: {} };
try {
  if (fs.existsSync(DATA_FILE)) {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    db = {
      courses: Array.isArray(raw.courses) ? raw.courses : [],
      boards: Array.isArray(raw.boards) ? raw.boards : [],
      submissions: Array.isArray(raw.submissions) ? raw.submissions : [],
      likes: (raw.likes && typeof raw.likes === 'object' && !Array.isArray(raw.likes)) ? raw.likes : {}
    };
    console.log('[ty-api] 已载入 data.json：课程 %d / 互动 %d / 提交 %d',
      db.courses.length, db.boards.length, db.submissions.length);
  }
} catch (e) {
  console.error('[ty-api] data.json 读取失败，从空库起：', e.message);
}
function saveDb() {
  try {
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (e) { console.error('[ty-api] 落盘失败：', e.message); }
}

/* ---------------- HTTP 工具 ---------------- */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Ty-Uid',
  'Access-Control-Max-Age': '86400'
};
function json(res, obj, status) {
  const body = JSON.stringify(obj);
  res.writeHead(status || 200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, CORS));
  res.end(body);
}
const fail = (res, msg, status) => json(res, { error: msg }, status || 400);
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 10 * 1024 * 1024) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(new Error('invalid json')); }
    });
    req.on('error', reject);
  });
}
const str = (v) => (v == null ? '' : String(v));
const pickPatch = (obj, keys) => {
  const out = {};
  keys.forEach((k) => { if (obj && Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k]; });
  return out;
};
const uidOf = (req) => str(req.headers['x-ty-uid']);

/* ---------------- 数据 API（与 store.api.js 契约一致） ---------------- */
async function api(req, res, seg, query) {
  const m = req.method;
  const [a, id, action] = seg;

  /* ---- courses ---- */
  if (a === 'courses') {
    if (m === 'GET' && !id) {
      return json(res, db.courses.slice().sort((x, y) => (y.created_at || 0) - (x.created_at || 0)));
    }
    if (m === 'GET' && id) {
      const row = db.courses.find((r) => r.id === id);
      if (!row) return fail(res, '课程不存在（可能已被删除）', 404);
      return json(res, row);
    }
    if (m === 'POST' && !id) {
      const body = await readBody(req);
      const name = str(body.name).trim();
      if (!name) return fail(res, '课程名不能为空');
      const row = {
        id: crypto.randomUUID(), name,
        emoji: str(body.emoji), cover: str(body.cover),
        created_at: Date.now(), created_by: uidOf(req)
      };
      db.courses.push(row); saveDb();
      return json(res, { id: row.id });
    }
    if (m === 'PUT' && id) {
      const row = db.courses.find((r) => r.id === id);
      if (!row) return fail(res, '课程不存在（可能已被删除）', 404);
      Object.assign(row, pickPatch(await readBody(req), ['name', 'emoji', 'cover']));
      saveDb();
      return json(res, { ok: true });
    }
    if (m === 'DELETE' && id) {
      /* 级联：submissions → boards → courses（与 Worker 一致） */
      const bids = db.boards.filter((b) => b.course_id === id).map((b) => b.id);
      db.submissions = db.submissions.filter((s) => bids.indexOf(s.board_id) < 0);
      db.boards = db.boards.filter((b) => b.course_id !== id);
      db.courses = db.courses.filter((c) => c.id !== id);
      saveDb();
      return json(res, { ok: true });
    }
    if (m === 'POST' && id && action === 'reorder') {
      const body = await readBody(req);
      const list = db.boards.filter((b) => b.course_id === id).sort((x, y) => (x.step || 0) - (y.step || 0));
      const mine = new Set(list.map((r) => r.id));
      const ids = (Array.isArray(body.orderedIds) ? body.orderedIds : []).filter((x) => mine.has(x));
      const seen = new Set(ids);
      list.forEach((r) => { if (!seen.has(r.id)) ids.push(r.id); });
      ids.forEach((bid, i) => {
        const row = db.boards.find((b) => b.id === bid);
        if (row) row.step = i + 1;
      });
      saveDb();
      return json(res, { ok: true });
    }
  }

  /* ---- boards ---- */
  if (a === 'boards') {
    if (m === 'GET' && id === 'by-code' && action) {
      const code = str(action).trim();
      if (!/^\d{6}$/.test(code)) return json(res, { board: null });
      return json(res, { board: db.boards.find((b) => b.code === code) || null });
    }
    if (m === 'GET' && !id) {
      const courseId = query.get('course_id') || '';
      if (!courseId) return fail(res, 'course_id 必填');
      const rows = db.boards.filter((b) => b.course_id === courseId).sort((x, y) => (x.step || 0) - (y.step || 0));
      return json(res, rows);
    }
    if (m === 'GET' && id) {
      const row = db.boards.find((b) => b.id === id);
      if (!row) return fail(res, '互动不存在（可能已被删除）', 404);
      return json(res, row);
    }
    if (m === 'POST' && !id) {
      const body = await readBody(req);
      const courseId = str(body.courseId);
      if (!courseId) return fail(res, 'courseId 必填');
      const step = db.boards.filter((b) => b.course_id === courseId).reduce((mx, r) => Math.max(mx, r.step || 0), 0) + 1;
      let code = '';
      for (let i = 0; i < 12; i++) {
        const cand = String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
        if (!db.boards.some((b) => b.code === cand)) { code = cand; break; }
      }
      if (!code) code = String(Date.now()).slice(-6);
      const row = {
        id: crypto.randomUUID(), course_id: courseId, step,
        type: str(body.type), title: str(body.title), status: 'active',
        config: (body.config && typeof body.config === 'object') ? body.config : {},
        created_at: Date.now(), created_by: uidOf(req), code
      };
      db.boards.push(row); saveDb();
      return json(res, { id: row.id, step, code });
    }
    if (m === 'PUT' && id && !action) {
      const row = db.boards.find((b) => b.id === id);
      if (!row) return fail(res, '互动不存在（可能已被删除）', 404);
      Object.assign(row, pickPatch(await readBody(req), ['step', 'title', 'status', 'config', 'type']));
      saveDb();
      return json(res, { ok: true });
    }
    if (m === 'DELETE' && id && !action) {
      db.submissions = db.submissions.filter((s) => s.board_id !== id);
      db.boards = db.boards.filter((b) => b.id !== id);
      saveDb();
      return json(res, { ok: true });
    }
    if (m === 'POST' && id && (action === 'archive' || action === 'reopen')) {
      const row = db.boards.find((b) => b.id === id);
      if (!row) return fail(res, '互动不存在（可能已被删除）', 404);
      row.status = (action === 'archive') ? 'archived' : 'active';
      saveDb();
      return json(res, { ok: true });
    }
    if (m === 'POST' && id && action === 'move') {
      const body = await readBody(req);
      const courseId = str(body.courseId);
      const dir = Number(body.dir) || 0;
      const list = db.boards.filter((b) => b.course_id === courseId).sort((x, y) => (x.step || 0) - (y.step || 0));
      const i = list.findIndex((r) => r.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return json(res, { moved: false });
      const t = list[i].step; list[i].step = list[j].step; list[j].step = t;
      saveDb();
      return json(res, { moved: true });
    }
  }

  /* ---- submissions ---- */
  if (a === 'submissions') {
    if (m === 'GET' && !id) {
      const boardId = query.get('board_id') || '';
      if (!boardId) return fail(res, 'board_id 必填');
      const rows = db.submissions
        .filter((s) => s.board_id === boardId)
        .sort((x, y) => (y.created_at || 0) - (x.created_at || 0))
        .slice(0, 5000);
      return json(res, rows);
    }
    if (m === 'POST' && !id) {
      const body = await readBody(req);
      const row = {
        id: crypto.randomUUID(),
        board_id: str(body.boardId), type: str(body.type),
        part_idx: Number(body.partIdx) || 0,
        author: str(body.author) || '匿名访客',
        data: (body.data && typeof body.data === 'object') ? body.data : {},
        likes: 0, liked_by: [],
        uid: uidOf(req), created_at: Date.now()
      };
      db.submissions.push(row); saveDb();
      return json(res, { id: row.id });
    }
    if (m === 'PUT' && id && !action) {
      const row = db.submissions.find((s) => s.id === id);
      if (!row) return fail(res, '不存在', 404);
      Object.assign(row, pickPatch(await readBody(req), ['author', 'data', 'part_idx', 'likes', 'liked_by']));
      saveDb();
      return json(res, { ok: true });
    }
    if (m === 'DELETE' && id && !action) {
      db.submissions = db.submissions.filter((s) => s.id !== id);
      saveDb();
      return json(res, { ok: true });
    }
    if (m === 'POST' && id && action === 'like') {
      /* 按 uid 翻转点赞（与 Worker 语义一致） */
      const uid = uidOf(req);
      if (!uid) return fail(res, '缺少 x-ty-uid');
      const row = db.submissions.find((s) => s.id === id);
      if (!row) return fail(res, '不存在', 404);
      const arr = Array.isArray(row.liked_by) ? row.liked_by : [];
      const i = arr.indexOf(uid);
      if (i >= 0) {
        arr.splice(i, 1);
        row.liked_by = arr;
        row.likes = Math.max(0, (row.likes || 0) - 1);
        saveDb();
        return json(res, { liked: false });
      }
      arr.push(uid);
      row.liked_by = arr;
      row.likes = (row.likes || 0) + 1;
      saveDb();
      return json(res, { liked: true });
    }
  }

  /* ---- likes：成果橱窗点赞（按 uid 翻转，落盘 data.json；成果来自收集表，不在 submissions 里） ---- */
  if (a === 'likes') {
    if (m === 'GET' && !id) {
      const out = {};
      Object.keys(db.likes).forEach((k) => { out[k] = (db.likes[k] && db.likes[k].count) || 0; });
      return json(res, out);
    }
    if (m === 'POST' && !id) {
      const body = await readBody(req);
      const wid = str(body.id).trim();
      if (!wid) return fail(res, '缺少成果 id');
      const uid = uidOf(req);
      if (!uid) return fail(res, '缺少 x-ty-uid');
      const row = db.likes[wid] || (db.likes[wid] = { count: 0, uids: [] });
      const arr = Array.isArray(row.uids) ? row.uids : [];
      const i = arr.indexOf(uid);
      let liked;
      if (i >= 0) { arr.splice(i, 1); liked = false; }
      else { arr.push(uid); liked = true; }
      row.uids = arr;
      row.count = arr.length;
      saveDb();
      return json(res, { liked: liked, count: row.count });
    }
  }

  return fail(res, 'not found', 404);
}

/* ---------------- 首页橱窗实时聚合（代理审核工作台公开工具接口） ----------------
 * 审核工作台的 tools/call 接口匿名可调但无 CORS 头，浏览器跨域拿不到；
 * 由本服务器代理聚合，只输出「已通过（上墙）」的条目，原始提交不出站。
 * 60 秒内存缓存，避免高频回源；接口失败返回空列表，前端回落到等待卡片。 */
const WB_PAGE_ID = 'dBeLEGIJTNsXmSq5hR88Pz';
const WB_CALL_PATH = '/space/api/page/share/workbench/tools/call';
const TYPE_LABELS = { 'type-prompt': '提示词模板', 'type-flow': '评价流程卡', 'type-guide': '场景清单',
  'type-skill': 'skill 沉淀', 'type-policy': '学生AI规范', 'type-other': '其他' };
const SUBJ_LABELS = { 'subj-chinese': '语文', 'subj-math': '数学', 'subj-science': '科学',
  'subj-it': '信息科技', 'subj-english': '英语', 'subj-art': '美术',
  'subj-social': '社会（历史与社会）', 'subj-all': '跨学科/全员' };
const label = (v) => { v = str(v).trim(); return TYPE_LABELS[v] || SUBJ_LABELS[v] || v; };
const joinWho = (s, keys) => keys.map((k) => str(s[k]).trim()).filter(Boolean).join(' · ');

function wbCall(name, args) {
  return new Promise((resolve) => {
    const payload = JSON.stringify({ pageId: WB_PAGE_ID, name: name, arguments: args || {} });
    const req = https.request({
      hostname: 'www.workbuddy.link', path: WB_CALL_PATH, method: 'POST', timeout: 9000,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        'Referer': 'https://www.workbuddy.link/p/' + WB_PAGE_ID
      }
    }, (r) => {
      let buf = '';
      r.on('data', (c) => { buf += c; });
      r.on('end', () => {
        try {
          const j = JSON.parse(buf);
          const content = j && j.data && j.data.content;
          const text = content && content[0] && content[0].text;
          const parsed = text ? JSON.parse(text) : null;
          resolve((parsed && parsed.rows) || []);
        } catch (e) { resolve([]); }
      });
    });
    req.on('error', () => resolve([]));
    req.on('timeout', () => { req.destroy(); resolve([]); });
    req.write(payload);
    req.end();
  });
}

let wallCache = { at: 0, data: null };
async function wallHandler(res) {
  const now = Date.now();
  if (wallCache.data && now - wallCache.at < 60000) return json(res, wallCache.data);
  const [questions_raw, works_raw, reviews] = await Promise.all([
    wbCall('list_submissions', { source: 'question' }),
    wbCall('list_submissions', { source: 'achieve' }),
    wbCall('list_reviews', {})
  ]);
  const status = {};
  const reviewOf = {};
  (reviews || []).forEach((r) => {
    const id = str(r['提交ID']);
    if (id) { status[id] = str(r['状态']); reviewOf[id] = r; }
  });
  const works = (works_raw || [])
    .filter((s) => status[s._id] === '通过')
    .map((s) => ({
      id: s._id,
      type: label(s['成果类型']), subject: label(s['学科']),
      title: str(s['成果名称']).trim() || '（未填标题）',
      summary: str(s['一句话简介']).trim(), link: str(s['资源链接']).trim(),
      who: joinWho(s, ['作者', '学校', '所属小组']),
      time: str((reviewOf[s._id] || {})['审核时间']),
      likes: (db.likes[s._id] && db.likes[s._id].count) || 0
    }));
  const questions = (questions_raw || [])
    .filter((s) => status[s._id] === '通过')
    .map((s) => ({
      cat: label(s['问题类别']), subject: label(s['任教学科']),
      title: str(s['问题标题']).trim() || '（未填标题）',
      detail: str(s['问题详述']).trim(),
      who: joinWho(s, ['姓名', '学校'])
    }));
  wallCache = { at: now, data: { works: works, questions: questions, updated_at: new Date().toISOString() } };
  return json(res, wallCache.data);
}

/* ---------------- 静态文件（扩展名白名单） ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.gif': 'image/gif', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.json': 'application/json; charset=utf-8'
};
const DENY_SEG = /(^|\/)(server|shots|node_modules|\.git)(\/|$)/;
/* 文本资源 gzip 内存缓存：file → { mtime, buf } */
const gzCache = new Map();
function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  if (DENY_SEG.test(pathname)) { res.writeHead(404); return res.end('not found'); }
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { res.writeHead(400); return res.end('bad path'); }
  rel = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden'); }
  const ext = path.extname(file).toLowerCase();
  if (!MIME[ext] || ext === '.json') { res.writeHead(404); return res.end('not found'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    const headers = { 'Content-Type': MIME[ext], 'X-Content-Type-Options': 'nosniff' };
    /* 字体分片按版本号内容寻址 → 一年长缓存；html 禁缓存；其余 5 分钟 */
    if (/^fonts[\\/]/.test(rel.replace(/^[/\\]+/, ''))) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
    else headers['Cache-Control'] = ext === '.html' ? 'no-cache' : 'public, max-age=300';
    /* 文本类资源 gzip（首页 80KB→约15KB）；内存缓存按 mtime 失效 */
    const compressible = ['.html', '.css', '.js', '.mjs', '.svg'].includes(ext);
    const ae = (req.headers && req.headers['accept-encoding']) || '';
    if (compressible && /\bgzip\b/.test(ae)) {
      let ent = gzCache.get(file);
      const mt = fs.statSync(file).mtimeMs;
      if (!ent || ent.mtime !== mt) {
        ent = { mtime: mt, buf: zlib.gzipSync(buf, { level: 6 }) };
        gzCache.set(file, ent);
        if (gzCache.size > 50) gzCache.clear();   // 防无界增长
      }
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
      res.writeHead(200, headers);
      return res.end(ent.buf);
    }
    res.writeHead(200, headers);
    res.end(buf);
  });
}

/* ---------------- 入口路由 ---------------- */
const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }
  let url;
  try { url = new URL(req.url, 'http://' + (req.headers.host || 'localhost')); }
  catch (e) { res.writeHead(400); return res.end('bad url'); }
  const seg = url.pathname.split('/').filter(Boolean).map((s) => {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  });
  if (seg[0] === 'api' && seg[1] === 'wall.json') {
    wallHandler(res).catch((e) => {
      console.error('[ty-api] wall 聚合失败：', e && e.message);
      if (!res.headersSent) json(res, { works: [], questions: [], updated_at: null });
    });
    return;
  }
  if (seg[0] === 'courses' || seg[0] === 'boards' || seg[0] === 'submissions' || seg[0] === 'likes') {
    api(req, res, seg, url.searchParams).catch((e) => {
      console.error('[ty-api]', e && e.message);
      if (!res.headersSent) fail(res, e && e.message ? e.message : 'internal error', 500);
    });
    return;
  }
  serveStatic(req, res, url.pathname);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('[ty-api] 一起AI工作坊 已启动 http://0.0.0.0:%d', PORT);
});
