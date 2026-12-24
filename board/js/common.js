/* ============================================================
 * TeacherYO · 公共：类型元信息 + 工具 + 结果渲染器（前后端共用）
 * ============================================================ */
window.TY = window.TY || {};

const TYPES = {
  rollcall: { name: '随机点名', icon: '🎯', tip: '访客先报名，再随机点人 / 分组', c: '#bf3f1e' },
  notes:    { name: '便签墙', icon: '🟨', tip: '自由表达，贴出你的想法', c: '#B45309' },
  choice:   { name: '选择题', icon: '🗳️', tip: '点选作答，大屏实时出图', c: '#3a7d44' },
  blank:    { name: '填空题', icon: '✏️', tip: '开放式短回答', c: '#33566b' },
  cloud:    { name: '词云',   icon: '☁️', tip: '一两个词，汇聚成云', c: '#96445c' },
  material: { name: '材料学习', icon: '📎', tip: '先看材料，再答配套问题', c: '#3d5a3d' }
};
/* 兼容别名：早期 API 写入过 type:'note'（单数），TYPES 键是 'notes' */
TYPES.note = TYPES.notes;
const TY_NOTE_COLORS = {
  yellow:  { bg: '#f6e7a1', fg: '#7a5300' },
  red:     { bg: '#f2cfcb', fg: '#8c3b2e' },
  green:   { bg: '#cfe3cf', fg: '#3d5a3d' },
  blue:    { bg: '#cbdce8', fg: '#33566b' },
  purple:  { bg: '#ded4ea', fg: '#5b4a72' },
  orange:  { bg: '#f2ddc3', fg: '#8a5a24' },
  pink:    { bg: '#efd9df', fg: '#96445c' }
};
const EMOJIS = ['📘', '📚', '🧪', '🎤', '🎨', '🧠', '💡', '🌍', '🧮', '🎮', '🎬', '🌱'];
/* 便签形状：颜色之外的第二维度区分度 */
const NOTE_SHAPES = [
  { k: 'square', name: '方形', icon: '▢' },
  { k: 'round',  name: '圆形', icon: '◯' },
  { k: 'pill',   name: '胶囊', icon: '⬭' },
  { k: 'tag',    name: '标签', icon: '🏷' }
];

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const fmtTime = (t) => {
  if (!t) return '';
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
};
function txtRows(v) { return String(v || '').split('\n').map((s) => s.trim()).filter(Boolean); }
/* 6 位互动码显示成「482 391」的分组形式 */
const fmtCode = (c) => String(c || '').trim().replace(/(\d{3})(?=\d)/g, '$1 ');

/* 把一个互动转成「题单元」列表：
 * plain  单题（选择/填空/词云）
 * notes  便签墙 → 每个问题一个单元
 * parts  材料学习 → 每个配套问题一个单元
 */
function noteAnchorLabels(cfg) {
  // 中心关键词锚点：优先新字段 anchors，兼容旧字段 questions
  if (cfg.anchors && cfg.anchors.length) return cfg.anchors.map((a) => (typeof a === 'string' ? a : a.label)).filter(Boolean);
  if (cfg.questions && cfg.questions.length) return cfg.questions;
  return [];
}
function layoutAnchors(labels) {
  // 自动布局：锚点横向均分布于画布上方，多时错落成两行
  const n = labels.length;
  if (!n) return [];
  return labels.map((label, i) => {
    const row = Math.floor(i / 5);               // 每行最多 5 个
    const col = i % 5;
    const inRow = Math.min(5, n - row * 5);
    const x = inRow === 1 ? 0.5 : 0.14 + (0.72 * col / (inRow - 1));
    const y = 0.2 + row * 0.2;
    return { id: 'a' + i, label, x, y };
  });
}
function boardUnits(b) {
  const cfg = b.config || {};
  const out = { units: [], meta: null };
  if (b.type === 'notes') {
    // 中心关键词：默认自动布局，若老师拖动过则用已保存的位置
    const saved = {};
    (cfg.anchors || []).forEach((a) => { if (a && a.id) saved[a.id] = a; });
    // id 必须跟 config 里的锚点对上（与 noteAnchorLabels 同规则过滤后的第 i 个），
    // 不能用布局生成的 'a'+i —— 否则老师板中「加中心词」后新锚点的拖动位置
    // 会存到错误的 id 上，刷新就弹回去。旧版只有创建时预设的锚点，两者恰好同序，看不出问题。
    const srcList = (cfg.anchors || [])
      .map((a) => (typeof a === 'string' ? { label: a } : a))
      .filter((a) => a && a.label);
    const anchors = layoutAnchors(noteAnchorLabels(cfg)).map((a, i) => {
      const src = srcList[i];
      const id = (src && src.id) ? src.id : a.id;
      const s = saved[id];
      return (s && typeof s.x === 'number' && typeof s.y === 'number')
        ? Object.assign({}, a, { id, x: s.x, y: s.y }) : Object.assign({}, a, { id });
    });
    out.units = [{ kind: 'notes', qIdx: 0, title: '', subType: 'note', anchors }];
    out.meta = { note: true, anchors };
  } else if (b.type === 'rollcall') {
    // 随机点名：整场只有「一个名册单元」，访客报名进池，老师随时抽人 / 分组
    out.units = [{ kind: 'roster', qIdx: 0, title: cfg.question || '', subType: 'signin' }];
    out.meta = { roster: true };
  } else if (b.type === 'material') {
    const parts = cfg.parts || [];
    out.meta = { material: cfg.material || { kind: 'article', title: '材料', url: '', desc: '' } };
    out.units = parts.map((p, i) => ({ kind: 'part', qIdx: i, title: p.question, subType: p.ptype, options: p.options || [], multi: !!p.multi }));
  } else {
    out.units = [{ kind: 'plain', qIdx: 0, title: cfg.question || '', subType: b.type, options: cfg.options || [], multi: !!cfg.multi }];
  }
  return out;
}
/* 某单元对应的提交（已按类型/part过滤） */
function subsOf(rows, u) {
  const expectType = (u.subType === 'note') ? 'note' : u.subType;
  const qIdx = (u && typeof u.qIdx === 'number') ? u.qIdx : 0;
  // 缺 part_idx 的历史/种子数据按第 0 题归入，避免预览滤空
  return (rows || []).filter((s) => s.type === expectType && (s.part_idx == null ? 0 : s.part_idx) === qIdx);
}

/* ---------- 渲染器：把一组 submission 画进 el ---------- */
/* opts.mySel（可选）：我自己选的序号数组（访客端用来标「你的选择」）。
 * 老师端不传 → 画出来的东西和以前一模一样。 */
function renderChoice(holder, unit, rows, opts) {
  const mySel = (opts && opts.mySel) || [];
  const totalRows = rows.filter((r) => Array.isArray(r.data.sel)).length;
  const base = Math.max(totalRows, 1);
  holder.innerHTML = '';
  (unit.options || []).forEach((opt, i) => {
    const picked = rows.filter((r) => Array.isArray(r.data.sel) && r.data.sel.includes(i));
    const cn = picked.length;
    const pct = Math.round((cn / base) * 100);
    const isMine = mySel.indexOf(i) >= 0;
    const d = document.createElement('div'); d.className = 'opt-bar' + (isMine ? ' mine' : '');
    const chips = cn > 0
      ? `<div class="ob-pickers">${picked.map((r) => `<span class="picker-chip" title="${fmtTime(r.created_at)}">${esc(r.author)}</span>`).join('')}</div>`
      : '';
    d.innerHTML = `<div class="ob-fill" style="width:${pct}%"></div>
      <div class="ob-row"><span>${String.fromCharCode(65 + i)}. ${esc(opt)}${isMine ? '<span class="ob-mine">你的选择</span>' : ''}</span><span class="ob-pct">${cn > 0 ? pct + '%' : ''}</span></div>
      <div class="ob-count">${cn} 人选择${unit.multi ? '（多选）' : ''}</div>
      ${chips}`;
    holder.appendChild(d);
  });
  const m = document.createElement('div'); m.className = 'side-note'; m.style.cssText = 'text-align:right;margin-top:4px';
  m.textContent = `共 ${totalRows} 人作答`;
  holder.appendChild(m);
}
function renderBlank(holder, unit, rows) {
  holder.innerHTML = '';
  if (!rows.length) { holder.innerHTML = '<div class="side-note" style="padding:18px 0;text-align:center">还没有回答，等访客提交…</div>'; return; }
  const g = document.createElement('div'); g.className = 'ans-grid';
  [...rows].sort((a, b) => (b.created_at || 0) - (a.created_at || 0)).forEach((r) => {
    const it = document.createElement('div'); it.className = 'ans-item';
    it.innerHTML = `<div class="a-author">${esc(r.author)}<small>${fmtTime(r.created_at)}</small></div><div class="a-text">${esc(r.data.text)}</div>`;
    g.appendChild(it);
  });
  holder.appendChild(g);
}
function renderCloud(holder, unit, rows) {
  holder.innerHTML = '';
  if (!rows.length) { holder.innerHTML = '<div class="side-note" style="padding:22px 0;text-align:center">还没有词，等访客提交…</div>'; return; }
  const freq = {};
  rows.forEach((r) => { const k = String(r.data.text || '').trim(); if (k) freq[k] = (freq[k] || 0) + 1; });
  const items = Object.entries(freq).sort((a, b) => b[1] - a[1]);
  const max = items.length ? items[0][1] : 1;
  const pal = ['#bf3f1e', '#3a7d44', '#33566b', '#96445c', '#B45309', '#3d5a3d', '#5b4a72'];
  const box = document.createElement('div'); box.className = 'cloud-box';
  items.forEach(([w, cn], i) => {
    const s = document.createElement('span'); s.className = 'cloud-w';
    s.style.fontSize = (16 + Math.round((cn / max) * 30)) + 'px';
    s.style.color = pal[i % pal.length]; s.style.opacity = cn === 1 ? '.6' : '1';
    s.textContent = w; s.title = `${cn} 人提到`;
    box.appendChild(s);
  });
  holder.appendChild(box);
}
/* ---------- 随机点名 · 名册 ----------
 * 名单来源就是普通的 submissions 行：type='signin'、author=名字、data.name=名字。
 * 刻意不新增表、不新增 TY.db.* 接口 —— 复用已有的 listSubmissions / submit /
 * removeSubmission，所以本地模式和云端模式都不用改数据层。
 *
 * 去重规则：**按名字去重**，同名的以最新那条为准。
 * 为什么不用 uid 去重？本地模式下整台浏览器共用一个 uid（store.local.js 的
 * currentUid 存在 localStorage 里），用 uid 去重会把「一台电脑演示多个访客」
 * 全合并成一个人，功能在本地直接失效。课堂上「名字」本来就是点名的身份，
 * 所以按名字去重；同名同学会被合并成一条，属于已知取舍（见 AGENTS.md）。
 */
function rosterItems(rows) {
  const map = {};
  const order = [];
  (rows || []).slice().sort((a, b) => (a.created_at || 0) - (b.created_at || 0)).forEach((r) => {
    if (!r || r.type !== 'signin') return;
    const name = signinName(r);
    if (!name) return;
    if (!(name in map)) order.push(name);
    map[name] = { id: r.id, uid: r.uid || '', name, created_at: r.created_at, sub: r };
  });
  return order.map((n) => map[n]);
}
function rosterNames(rows) { return rosterItems(rows).map((x) => x.name); }
/* 一行 signin 提交对应的「名字」。名册去重、移除名册里的人等地方都用它，
 * 保证「同一个名字」在所有地方是同一个口径（前后空格/连续空格先归一）。 */
function signinName(row) {
  return String((row && row.data && row.data.name) || (row && row.author) || '').replace(/\s+/g, ' ').trim();
}
/* 名册渲染器：访客端 / 老师端 / 下发弹窗三处共用 */
function renderRoster(holder, unit, rows, opts) {
  opts = opts || {};
  const items = rosterItems(rows);
  holder.innerHTML = '';
  if (!items.length) {
    holder.innerHTML = '<div class="side-note" style="padding:18px 0;text-align:center">还没有人报名，等访客扫码填名字…</div>';
    return;
  }
  const box = document.createElement('div');
  box.className = 'rc-roster';
  items.forEach((it) => {
    const c = document.createElement('span');
    c.className = 'rc-chip';
    c.innerHTML = '<span class="rc-avatar">' + esc(it.name.slice(0, 1)) + '</span><span class="rc-nm">' + esc(it.name) + '</span>'
      + (opts.canDel ? '<button type="button" class="rc-del" data-id="' + esc(it.id) + '" title="把这个人从名册里移除">✕</button>' : '');
    box.appendChild(c);
  });
  holder.appendChild(box);
  if (opts.canDel) {
    box.querySelectorAll('.rc-del').forEach((b) => {
      b.addEventListener('click', () => { if (opts.onDel) opts.onDel(b.dataset.id); });
    });
  }
}
function noteRot(seed) {
  // 确定性微旋转：基于种子（author+id）生成 -2.5 ~ +2.5 度的旋转
  const h = String(seed).split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  return ((h % 51) - 25) / 10; // -2.5 ~ +2.5
}
function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)); }
function clampNum(v, a, b) { const n = Number(v); return Math.max(a, Math.min(b, isNaN(n) ? a : n)); }

/* ---------- 无限白板：世界坐标系统 ----------
 * 世界坐标：便签/锚点在「无限平面」上的像素位置 —— 原点在基准区左上角，
 *          可以是负数、也可以远超基准区。这是「真无限」的关键：
 *          位置不再被归一化到 0~1，所以便签能贴到任意远的地方。
 * 画布坐标：世界坐标 + NC_ORIGIN，把原点挪到画布正中，负坐标也画得出来。
 * 兼容历史数据：只存了归一化 x/y（0-1）的旧便签，按基准区尺寸换算成世界坐标。
 */
const NC_BASE_W = 1560;             // 历史归一化坐标的换算基准宽
const NC_BASE_H = 1080;             // 历史归一化坐标的换算基准高
const NC_ORIGIN = 12000;            // 世界原点在画布内的偏移
const NC_EXTENT = NC_ORIGIN * 2;    // 画布边长（足够大 ≈ 无限）
const toCvX = (wx) => wx + NC_ORIGIN;
const toCvY = (wy) => wy + NC_ORIGIN;
/* 一个便签的世界坐标：优先新字段 px/py，其次旧归一化 x/y，最后确定性散点 */
function noteWorldPos(n, idx, total, anchors) {
  const d = (n && n.data) || {};
  if (typeof d.px === 'number' && typeof d.py === 'number') return { x: d.px, y: d.py };
  if (typeof d.x === 'number' && typeof d.y === 'number') return { x: d.x * NC_BASE_W, y: d.y * NC_BASE_H };
  const s = noteSeedPos(n && n.id, idx || 0, total || 10);
  // 自动散点也要避开中心词圆圈，否则访客随机落点会盖住锚点
  return avoidAnchorZones(s.x * NC_BASE_W, s.y * NC_BASE_H, anchors);
}
/* 锚点（中心关键词）的世界坐标：config 里存的仍是归一化 x/y */
function anchorWorldPos(a) {
  const x = (typeof a.x === 'number') ? a.x : 0.5;
  const y = (typeof a.y === 'number') ? a.y : 0.2;
  return { x: x * NC_BASE_W, y: y * NC_BASE_H };
}
/* 锚点正圆直径（与 renderNotes 画圆的公式一致，别处都从这里取） */
function anchorDiameter(a) {
  const len = String((a && a.label) || '').length;
  return Math.round(Math.max(116, Math.min(212, 84 + len * 8)));
}
/* 渲染兜底去重叠（2026-12-22）：存储的 px/py 若互相压住或压住中心词，渲染时在原位附近
 * 螺旋挪到空位 —— 只影响显示、不改存储；老师/访客手动拖过的便签带 data.moved=true，
 * 永远按存储位置画（自由白板允许故意叠放）。同一输入结果稳定，轮询重绘不闪。 */
function declutterPos(pos, w, h, placed, anchors) {
  const GAP = 24;
  const hit = (p) => placed.some((r) =>
    p.x < r.x + r.w + GAP && r.x < p.x + w + GAP &&
    p.y < r.y + r.h + GAP && r.y < p.y + h + GAP)
    || (anchors || []).some((a) => {
      const ap = anchorWorldPos(a);
      const minD = anchorDiameter(a) / 2 + Math.max(w, h) * 0.5 + 20;
      return Math.hypot((p.x + w / 2) - ap.x, (p.y + h / 2) - ap.y) < minD;
    });
  if (!placed.length || !hit(pos)) return pos;
  for (let i = 1; i < 240; i++) {
    const ang = i * 2.399963229728653;          // 黄金角
    const rad = 56 + 46 * Math.sqrt(i);
    const c = { x: pos.x + Math.cos(ang) * rad * 1.5, y: pos.y + Math.sin(ang) * rad };
    if (!hit(c)) return c;
  }
  return pos;
}
/* 便签落点避让中心词：便签中心和锚点中心至少拉开「锚点半径 + 便签半宽余量」，
   否则贴上墙会盖住中心词（2026-12-21 用户反馈）。返回调整后的便签左上角世界坐标。 */
function avoidAnchorZones(x, y, anchors, nw, nh) {
  const list = anchors || [];
  if (!list.length) return { x, y };
  const w = nw || 190, h = nh || 170;
  let px = x, py = y;
  list.forEach((a) => {
    const ap = anchorWorldPos(a);
    const minD = anchorDiameter(a) / 2 + Math.max(w, h) * 0.62 + 20;
    let dx = (px + w / 2) - ap.x, dy = (py + h / 2) - ap.y;
    let d = Math.sqrt(dx * dx + dy * dy);
    if (d >= minD) return;
    if (d < 1e-3) { dx = 1; dy = 0.4; d = Math.sqrt(dx * dx + dy * dy); }
    const k = minD / d;
    px = ap.x + dx * k - w / 2;
    py = ap.y + dy * k - h / 2;
  });
  return { x: px, y: py };
}
/* 黄金角散点：低差异序列，天然铺开、几乎不扎堆（同样输入结果稳定） */
function goldenSpot(i, total) {
  const G = 2.399963229728653;
  const rr = Math.sqrt((i + 0.5) / Math.max(total, 1));
  const x = 0.5 + rr * Math.cos(i * G) * 0.44;
  const y = 0.5 + rr * Math.sin(i * G) * 0.44;
  return { x: clamp01(x), y: clamp01(y) };
}
function noteSeedPos(id, idx, total) {
  const s = goldenSpot(idx || 0, total || 10);
  const h = String(id || idx).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return { x: clamp01(s.x + ((h % 13) - 6) / 220), y: clamp01(s.y + (((h >> 4) % 13) - 6) / 220) };
}
/* 找「最空」的落点：从视口中心向外做黄金角搜索，挑离已有便签最远的点。
 * 返回**世界坐标**（不再归一化），所以便签能贴到基准区之外的任意地方。
 * box（可选）：{w,h} 当前可视区的世界尺寸，{nw,nh} 这张便签的尺寸。给了就把落点夹在
 * 可视区内 —— 否则搜索会一路往外跑，便签虽然「不扎堆」却贴到了屏幕外，访客看不到自己那张。
 * 注意 px/py 是便签的**左上角**（渲染时就是按左上角定位的），所以夹的范围是
 * [-半边, +半边 - 便签自身尺寸]，不能当成中心对称地夹。 */
function clampSpan(v, lo, hi) { return (hi < lo) ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)); }
function findFreeSpot(rows, center, box, anchors) {
  const pts = (rows || []).filter((r) => r && r.data).map((r) => noteWorldPos(r, 0, 10, anchors));
  const cx = (center && typeof center.x === 'number') ? center.x : NC_BASE_W / 2;
  const cy = (center && typeof center.y === 'number') ? center.y : NC_BASE_H / 2;
  const hw = (box && box.w) ? box.w / 2 : Infinity;          // 可视区半宽（世界像素）
  const hh = (box && box.h) ? box.h / 2 : Infinity;
  const nw = (box && box.nw) || 190;                          // 便签自身尺寸
  const nh = (box && box.nh) || 170;
  const GAP = 200;                      // 期望的最小间距（世界像素）
  // 中心词圆圈是「硬禁区」：候选落点只要盖住锚点就直接换下一个（2026-12-21 反馈）
  const hitsAnchor = (c) => (anchors || []).some((a) => {
    const ap = anchorWorldPos(a);
    const minD = anchorDiameter(a) / 2 + Math.max(nw, nh) * 0.62 + 20;
    const dx = (c.x + nw / 2) - ap.x, dy = (c.y + nh / 2) - ap.y;
    return dx * dx + dy * dy < minD * minD;
  });
  let best = { x: cx, y: cy }, bestD = -1;
  for (let i = 0; i < 200; i++) {
    const ang = i * 2.399963229728653;  // 黄金角
    const rad = 95 + 54 * Math.sqrt(i);
    const ox = clampSpan(Math.cos(ang) * rad * 1.5, -hw, hw - nw);
    const oy = clampSpan(Math.sin(ang) * rad, -hh, hh - nh);
    const c = { x: cx + ox, y: cy + oy };
    if (hitsAnchor(c)) continue;        // 盖住中心词，跳过
    if (!pts.length) return c;
    let d = Infinity;
    for (let j = 0; j < pts.length; j++) {
      const dx = pts[j].x - c.x, dy = (pts[j].y - c.y) * 0.9;
      const v = dx * dx + dy * dy;
      if (v < d) d = v;
    }
    const jitter = Math.random() * 40;
    if (d + jitter > bestD) { bestD = d + jitter; best = c; }
    if (d >= GAP * GAP) return avoidAnchorZones(c.x, c.y, anchors, nw, nh);       // 已经够空，收工
  }
  // 兜底：视口太小时 200 个候选可能全困在中心词禁区内 —— 把最终落点沿径向推到圈边
  return avoidAnchorZones(best.x, best.y, anchors, nw, nh);
}
/* 自动整理：返回 [{id,x,y}]（**世界坐标**），供白板一键排布
 *
 * ⚠️ 便签墙 UI 目前只暴露「👍 按点赞排序」这一个动作（2026-09-17 起）。
 *    其余 mode 的实现保留着 —— 想恢复只需在 teacher.html 的整理条里加回按钮，
 *    不需要动这里（`time` 走的是和 `like` 同一段网格代码，只是排序键不同）。
 *
 * box（可选）：当前视口的**世界尺寸**（{w,h}，已按缩放折算），由 viewport.__worldSize() 给。
 *   不给就退回按 1560×1080 基准区铺 —— 这正是一开始「点了整理像没反应」的原因：
 *   网格是围着基准区算的，而老师眼前的视口可能比基准区窄/矮，排完便签落在视野上方之外。 */
function arrangeLayout(mode, rows, anchors, center, box) {
  const list = (rows || []).filter((r) => r && r.data);
  const out = [];
  const put = (id, x, y) => out.push({ id, x, y });
  if (!list.length) return out;
  const cx = (center && typeof center.x === 'number') ? center.x : NC_BASE_W / 2;
  const cy = (center && typeof center.y === 'number') ? center.y : NC_BASE_H / 2;
  const LEFT = cx - NC_BASE_W / 2 + 110;
  const RIGHT = cx + NC_BASE_W / 2 - 110;
  const TOP = cy - NC_BASE_H / 2 + 130;
  const GAPY = 200;
  if (mode === 'like' || mode === 'time') {
    const arr = [...list].sort((a, b) => mode === 'like'
      ? ((b.likes || 0) - (a.likes || 0))
      : ((a.created_at || 0) - (b.created_at || 0)));
    /* 「赞赏榜」排布：从左到右、从上到下 = 排名 1、2、3……
     *  - 格距放大到 72px（老版只有 34px，宽便签互相压住显得「挤成一团」）；
     *  - 整块网格**让开中心词圆圈**：锚点包围盒四侧（下/右/上/左）找落位，
     *     挑「不碰任何圆」且离视口中心最近的一块；兜底放包围盒正下方（必然不碰）；
     *  - 圆形便签（ns-round）按正方形占位参与格高，免得第二行压到圆上；
     *  - 排名徽标由 teacher.html 按 plan 顺序盖在便签角上（App.likeRanks）。 */
    const n = arr.length;
    const bw = (box && box.w) || NC_BASE_W;
    const bh = (box && box.h) || NC_BASE_H;
    /* 圆/胶囊默认宽与渲染处（下方 autoW）同口径：字数自适应，手动缩放过的 d.w 优先 */
    const shapeAutoW = (r) => {
      const sh = (r.data && r.data.shape) || 'square';
      if (sh !== 'round' && sh !== 'pill') return 170;
      const len = String((r.data && r.data.text) || '').length;
      return sh === 'round' ? clampNum(96 + len * 15, 150, 320) : clampNum(72 + len * 13, 132, 380);
    };
    const effW = (r) => clampNum((r.data && r.data.w) || shapeAutoW(r), 90, 560);
    const effH = (r) => ((r.data && r.data.shape === 'round') ? effW(r) : 224);
    const maxW = arr.reduce((m, r) => Math.max(m, effW(r)), 170);
    const maxH = arr.reduce((m, r) => Math.max(m, effH(r)), 224);
    const CW = Math.max(240, maxW + 72);        // 单格宽（含横向间距）
    const CH = Math.max(280, maxH + 56);        // 单格高（含纵向间距）
    let bestCols = 1, bestScore = Infinity;
    for (let c = 1; c <= n; c++) {
      const rw = c * CW, rh = Math.ceil(n / c) * CH;
      const score = Math.abs(Math.log((rw / rh) / (bw / bh)));   // 长宽比越接近越小
      if (score < bestScore - 1e-9) { bestScore = score; bestCols = c; }
    }
    const rowsN = Math.ceil(n / bestCols);
    const gridW = bestCols * CW, gridH = rowsN * CH;
    // 中心词禁区（圆心±半径+24px 呼吸位）
    const circles = (anchors || []).map((a) => {
      const p = anchorWorldPos(a);
      return { x: p.x, y: p.y, r: anchorDiameter(a) / 2 + 24 };
    });
    const hitAny = (rx, ry) => circles.some((c) =>
      c.x > rx - c.r && c.x < rx + gridW + c.r && c.y > ry - c.r && c.y < ry + gridH + c.r);
    let gx = cx - gridW / 2, gy = cy - gridH / 2;
    if (circles.length) {
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      circles.forEach((c) => {
        bx0 = Math.min(bx0, c.x - c.r); by0 = Math.min(by0, c.y - c.r);
        bx1 = Math.max(bx1, c.x + c.r); by1 = Math.max(by1, c.y + c.r);
      });
      const M = 90;
      const cands = [
        { x: cx - gridW / 2, y: by1 + M },                 // 锚点包围盒正下方（兜底，必然安全）
        { x: bx1 + M, y: cy - gridH / 2 },                 // 右侧
        { x: cx - gridW / 2, y: by0 - M - gridH },         // 上方
        { x: bx0 - M - gridW, y: cy - gridH / 2 }          // 左侧
      ];
      let bestC = null, bestD = Infinity;
      cands.forEach((c) => {
        if (hitAny(c.x, c.y)) return;
        const d = Math.hypot((c.x + gridW / 2) - cx, (c.y + gridH / 2) - cy);
        if (d < bestD) { bestD = d; bestC = c; }
      });
      if (bestC) { gx = bestC.x; gy = bestC.y; }
      else { gx = cx - gridW / 2; gy = by1 + M; }          // 全都碰圈时放包围盒下方
    }
    arr.forEach((r, i) => put(r.id,
      gx + (i % bestCols) * CW + 36,
      gy + Math.floor(i / bestCols) * CH + 28));
  } else if (mode === 'color' || mode === 'shape') {
    const keyOf = (r) => mode === 'color' ? (r.data.color || 'yellow') : (r.data.shape || 'square');
    const keys = [];
    list.forEach((r) => { const k = keyOf(r); if (keys.indexOf(k) < 0) keys.push(k); });
    const bandW = (RIGHT - LEFT) / keys.length;
    keys.forEach((k, bi) => {
      list.filter((r) => keyOf(r) === k).forEach((r, i) => {
        put(r.id, LEFT + bi * bandW + (i % 2) * (bandW / 2.2), TOP + Math.floor(i / 2) * GAPY);
      });
    });
  } else if (mode === 'anchor' && anchors && anchors.length) {
    const aw = anchors.map((a) => ({ label: a.label, p: anchorWorldPos(a) }));
    const buckets = aw.map(() => []);
    const other = [];
    // 关键词匹配：整句包含优先；拆词后中文 ≥2 字、英文 ≥3 字才算命中
    //（否则 "AI" 这种两字母缩写会把全场便签都吸到同一个中心词下）；多锚点命中取最长关键词
    const toks = (s) => String(s || '').split(/[\s,，、。？?！!·:：;；()（）【】\[\]]+/).filter((t) => {
      const cjk = (t.match(/[\u4e00-\u9fff]/g) || []).length;
      return cjk >= 2 || t.length >= 3;
    });
    list.forEach((r) => {
      const t = String(r.data.text || '');
      let hit = -1, bestScore = 0;
      aw.forEach((a, ai) => {
        if (!a.label) return;
        let score = 0;
        if (t.indexOf(a.label) >= 0) score = 1000 + a.label.length;
        else toks(a.label).forEach((tk) => { if (t.indexOf(tk) >= 0 && tk.length > score) score = tk.length; });
        if (score > bestScore) { bestScore = score; hit = ai; }
      });
      (hit >= 0 ? buckets[hit] : other).push(r);
    });
    /* 环绕中心词 = 聚拢到锚点正下方的居中网格：每行 4 张、列距 250 / 行距 215，
     * 均大于便签典型尺寸（宽 ≤220、高 ≤200），一两张也绝不压叠（2026-12-23 反馈）。
     * 落点只由锚点决定，与视口缩放无关，重复点击结果收敛（2026-12-22 反馈遗留）。 */
    const place = (arr, ax, ay) => {
      const COLW = 250, ROWH = 215, PER = 4;
      arr.forEach((r, i) => {
        const row = Math.floor(i / PER);
        const inRow = Math.min(PER, arr.length - row * PER);
        put(r.id, ax - ((inRow - 1) * COLW) / 2 + (i % PER) * COLW, ay + 190 + row * ROWH);
      });
    };
    aw.forEach((a, i) => place(buckets[i], a.p.x, a.p.y));
    if (other.length) {
      /* 没提到关键词的便签排在第一个中心词那组网格的正下方，不与已命中组抢位置 */
      const base = aw[0].p;
      const rowsUsed = Math.ceil(buckets[0].length / 4);
      place(other, base.x, base.y + 190 + rowsUsed * 215 + 30);
    }
  } else {
    list.forEach((r, i) => { const s = noteSeedPos(r.id, i, list.length); put(r.id, s.x * NC_BASE_W, s.y * NC_BASE_H); });
  }
  return out;
}
function makeDraggable(el, canvas, onMove) {
  let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.note-like') || e.target.closest('.note-del') || e.target.closest('.note-resize') || e.target.closest('.note-cmt')) return;
    dragging = true;
    el.classList.add('dragging');
    /* 选中态：点选（含拖动起步）才描边，同时只保留一个选中（.sel 样式见 style.css） */
    if (canvas) canvas.querySelectorAll('.note-mini.sel').forEach((n) => { if (n !== el) n.classList.remove('sel'); });
    el.classList.add('sel');
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    startX = e.clientX; startY = e.clientY;
    origLeft = el.offsetLeft; origTop = el.offsetTop;
    TY._ncBusy = true;
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const z = canvas.__z || 1;
    let left = origLeft + (e.clientX - startX) / z;
    let top = origTop + (e.clientY - startY) / z;
    left = Math.max(0, Math.min(canvas.offsetWidth - el.offsetWidth, left));
    top = Math.max(0, Math.min(canvas.offsetHeight - el.offsetHeight, top));
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    el.classList.remove('dragging');
    TY._ncBusy = false;
    if (onMove) onMove(el.dataset.id, el.offsetLeft - NC_ORIGIN, el.offsetTop - NC_ORIGIN);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
/* 锚点（中心关键词）拖拽：老师端可自己摆关键词的位置 */
function makeAnchorDraggable(el, canvas, onMove) {
  let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;
  el.addEventListener('pointerdown', (e) => {
    dragging = true;
    el.classList.add('dragging');
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    startX = e.clientX; startY = e.clientY;
    origLeft = el.offsetLeft; origTop = el.offsetTop;
    TY._ncBusy = true;
    e.preventDefault(); e.stopPropagation();
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const z = canvas.__z || 1;
    let left = origLeft + (e.clientX - startX) / z;
    let top = origTop + (e.clientY - startY) / z;
    left = Math.max(0, Math.min(canvas.offsetWidth - el.offsetWidth, left));
    top = Math.max(0, Math.min(canvas.offsetHeight - el.offsetHeight, top));
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    el.classList.remove('dragging');
    TY._ncBusy = false;
    if (onMove) onMove(el.dataset.id, el.offsetLeft - NC_ORIGIN, el.offsetTop - NC_ORIGIN);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
function makeResizable(el, onResize) {
  const handle = el.querySelector('.note-resize');
  if (!handle) return;
  let resizing = false, startX = 0, origW = 0;
  handle.addEventListener('pointerdown', (e) => {
    resizing = true;
    el.classList.add('resizing');
    try { handle.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    startX = e.clientX; origW = el.offsetWidth;
    TY._ncBusy = true;
    e.preventDefault(); e.stopPropagation();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!resizing) return;
    const z = (el.closest('.note-canvas') || {}).__z || 1;
    const w = clampNum(origW + (e.clientX - startX) / z, 90, 560);
    el.style.width = w + 'px';
  });
  const end = () => {
    if (!resizing) return;
    resizing = false;
    el.classList.remove('resizing');
    TY._ncBusy = false;
    if (onResize) onResize(el.dataset.id, el.offsetWidth);
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
/* 无限画布：视图状态（缩放/平移）按 viewKey 跨轮询保留 */
TY._ncViews = TY._ncViews || {};
/* 视口中心对应的世界坐标（每次重绘刷新）—— 新便签落点用它，保证贴在你眼前 */
TY._ncCenter = TY._ncCenter || {};
/* 视口对应的世界尺寸（宽/高，已按缩放折算）—— 整理网格按它铺，见 arrangeLayout */
TY._ncSize = TY._ncSize || {};
TY._ncCenterLast = TY._ncCenterLast || null;
TY._ncBusy = false;
/* 白板内正在输入/拖拽时，页面轮询应跳过重绘，避免打断操作 */
TY.noteUiBusy = function () {
  if (TY._ncBusy) return true;
  if (document.querySelector('.note-dock-wrap.open')) return true;   // 贴便签面板开着，别刷掉
  const a = document.activeElement;
  if (a && a.closest && a.closest('.note-dock')) return true;
  return false;
};
/* 全屏白板：把白板铺满整屏，只留白板内容（Esc 或 ⤡ 退出） */
TY.toggleNoteFull = function (viewport, force) {
  if (!viewport) return;
  const already = viewport.classList.contains('is-full');
  const on = (typeof force === 'boolean') ? force : !already;
  const key = viewport.dataset.viewKey || 'default';
  const parent = viewport.parentElement;
  // 进入时从卡片里找整理条；退出时用之前记下的元素引用（不能存容器，否则 insertBefore 会撞层级异常）
  const bar = on ? (viewport.__barEl || (parent && parent.querySelector('.note-arrange'))) : viewport.__barEl;
  const st = viewport.__viewState ? viewport.__viewState() : null;
  // 状态真的切换了才重新定位。若已经是目标状态（轮询重绘后同步全屏 UI），
  // 重新定位会拿「卡片尺寸」算中心、再按「全屏尺寸」落位，每轮累计偏移 —— 就是「一直往右下角跳」的根因。
  const changed = (already !== on);

  viewport.classList.toggle('is-full', on);
  if (document.documentElement) document.documentElement.classList.toggle('nc-full-lock', on);
  TY._ncFullKeys = TY._ncFullKeys || {};
  if (on) TY._ncFullKeys[key] = true; else delete TY._ncFullKeys[key];

  // 整理条：全屏时搬进白板当浮层，退出时归位到卡片顶部
  try {
    if (on && bar && !viewport.contains(bar)) {
      viewport.__barEl = bar;
      viewport.__barHome = bar.parentElement;
      bar.classList.add('full-float');
      viewport.appendChild(bar);
    } else if (!on && bar && viewport.__barHome && viewport.contains(bar)) {
      bar.classList.remove('full-float');
      viewport.__barHome.insertBefore(bar, viewport.__barHome.firstChild);
      viewport.__barHome = null;
    }
  } catch (err) { /* 归位失败不影响全屏本身 */ }

  const btn = viewport.querySelector('[data-nc="full"]');
  if (btn) {
    btn.textContent = on ? '⤡' : '⛶';
    btn.title = on ? '退出全屏（Esc）' : '全屏白板（只留白板）';
  }
  // 视口尺寸变了，按原来的中心点重新定位，避免内容跑丢（仅状态切换时做一次）
  if (changed) setTimeout(() => { if (st && viewport.__zoomTo) viewport.__zoomTo(st.cx, st.cy, st.z); }, 60);
};
/* 站内风格对话框：替代浏览器原生 prompt/confirm（原生弹窗与站点风格完全脱节）
   TY.askDialog({ mode:'input'|'confirm'|'text', title, sub, placeholder, value, okText, cancelText, icon, danger, text })
   → Promise：input 模式 resolve(string|null)；confirm 模式 resolve(boolean)；text 模式 resolve() */
TY.askDialog = function (opts) {
  return new Promise((resolve) => {
    const o = opts || {};
    const mode = o.mode || 'input';
    let box = document.getElementById('ty-ask');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ty-ask';
      box.className = 'mask';
      box.style.display = 'none';
      box.innerHTML = '<div class="modal" style="width:430px">'
        + '<h3><span class="m-ico" id="ty-ask-ico"></span><span id="ty-ask-title"></span></h3>'
        + '<div class="m-sub" id="ty-ask-sub"></div>'
        + '<div class="field" id="ty-ask-field"><input id="ty-ask-input" autocomplete="off"></div>'
        + '<div class="field" id="ty-ask-textf" style="display:none"><textarea id="ty-ask-text" readonly rows="6"></textarea></div>'
        + '<div class="modal-foot">'
        + '<button type="button" class="btn btn-ghost" id="ty-ask-cancel">取消</button>'
        + '<button type="button" class="btn btn-primary" id="ty-ask-ok">确定</button>'
        + '</div></div>';
      document.body.appendChild(box);
    }
    const byId = (id) => document.getElementById(id);
    const input = byId('ty-ask-input'), textf = byId('ty-ask-textf'), textEl = byId('ty-ask-text');
    const okBtn = byId('ty-ask-ok'), cancelBtn = byId('ty-ask-cancel');
    byId('ty-ask-ico').textContent = o.icon || (mode === 'confirm' ? '❓' : mode === 'text' ? '📋' : '✏️');
    byId('ty-ask-title').textContent = o.title || (mode === 'confirm' ? '请确认' : mode === 'text' ? '内容' : '输入');
    byId('ty-ask-sub').textContent = o.sub || '';
    byId('ty-ask-sub').style.display = o.sub ? '' : 'none';
    okBtn.textContent = o.okText || (mode === 'text' ? '复制' : '确定');
    cancelBtn.textContent = o.cancelText || (mode === 'text' ? '关闭' : '取消');
    okBtn.className = 'btn ' + (o.danger ? 'btn-danger' : 'btn-primary');
    byId('ty-ask-field').style.display = mode === 'input' ? '' : 'none';
    textf.style.display = mode === 'text' ? '' : 'none';
    if (mode === 'input') { input.value = o.value || ''; input.placeholder = o.placeholder || ''; }
    if (mode === 'text') { textEl.value = o.text || ''; }
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      box.style.display = 'none';
      document.removeEventListener('keydown', onKey, true);
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); finish(mode === 'confirm' ? false : null); }
      else if (e.key === 'Enter' && mode === 'input' && e.target === input) { e.preventDefault(); finish(input.value.trim()); }
    };
    okBtn.onclick = () => {
      if (mode === 'confirm') return finish(true);
      if (mode === 'text') {
        const t = textEl.value;
        const okMsg = () => { if (window.toast) toast('已复制'); finish(); };
        if (navigator.clipboard) navigator.clipboard.writeText(t).then(okMsg, () => { textEl.select(); okMsg(); });
        else { textEl.select(); okMsg(); }
        return;
      }
      finish(input.value.trim());
    };
    cancelBtn.onclick = () => finish(mode === 'confirm' ? false : null);
    box.onclick = (e) => { if (e.target === box) finish(mode === 'confirm' ? false : null); };
    document.addEventListener('keydown', onKey, true);
    box.style.display = 'flex';
    if (mode === 'input') setTimeout(() => { input.focus(); input.select(); }, 60);
  });
};
/* 站内留言弹层：便签的 💬 点开这里（对齐 teacheryo 的「点赞、留言」交互）
 * TY.commentDialog({ author, text, comments:[{author,text,created_at}], onSend(text) })
 * 发送后不关闭（可连着聊），onSend 负责落库；Esc / ✕ / 点遮罩关闭 */
TY.commentDialog = function (o) {
  o = o || {};
  let box = document.getElementById('ty-cmt');
  if (!box) {
    box = document.createElement('div');
    box.id = 'ty-cmt';
    box.className = 'mask';
    box.style.display = 'none';
    box.innerHTML = '<div class="modal cmt-modal">'
      + '<h3><span class="m-ico">💬</span><span>留言</span>'
      + '<button type="button" class="cmt-x" id="ty-cmt-x" title="关闭">✕</button></h3>'
      + '<div class="cmt-quote" id="ty-cmt-quote"></div>'
      + '<div class="cmt-list" id="ty-cmt-list"></div>'
      + '<div class="cmt-input-row">'
      + '<input id="ty-cmt-input" placeholder="说点什么…" maxlength="120" autocomplete="off">'
      + '<button type="button" class="btn btn-primary" id="ty-cmt-send">发送</button>'
      + '</div></div>';
    document.body.appendChild(box);
  }
  const $ = (id) => document.getElementById(id);
  const listEl = $('ty-cmt-list'), input = $('ty-cmt-input');
  $('ty-cmt-quote').innerHTML = '<b>' + esc(o.author || '匿名访客') + '</b>：' + esc(o.text || '（图片便签）');
  /* 留言落库结构是 { data: { ref, text } }，发送后本地临时对象是 { text }——两种都要能显示
   * （2026-12-24 用户反馈「重开留言内容丢失」，根因是只读了 c.text） */
  const ctext = (c) => (c.text != null && c.text !== '') ? c.text : ((c.data && c.data.text) || '');
  const renderList = (arr) => {
    const rows = (arr || []).slice().sort((a, b) => (a.created_at || 0) - (b.created_at || 0));
    listEl.innerHTML = rows.length
      ? rows.map((c) => '<div class="cmt-item"><span class="ci-name">' + esc(c.author || '匿名访客') + '</span>'
          + '<span class="ci-time">' + fmtTime(c.created_at) + '</span>'
          + '<div class="ci-text">' + esc(ctext(c)) + '</div></div>').join('')
      : '<div class="cmt-empty">还没有留言 · 第一个说点什么</div>';
  };
  renderList(o.comments || []);
  const close = () => { box.style.display = 'none'; document.removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  $('ty-cmt-x').onclick = close;
  box.onclick = (e) => { if (e.target === box) close(); };
  const send = async () => {
    const t = (input.value || '').trim();
    if (!t) { input.focus(); return; }
    if (o.onSend) {
      try { await o.onSend(t); } catch (e) { if (window.toast) toast('发送失败：' + (e && e.message ? e.message : e)); return; }
    }
    const arr = (o.comments || []).slice();
    arr.push({ author: o.me || '我', text: t, created_at: Date.now() });
    o.comments = arr;
    renderList(arr);
    input.value = '';
    input.focus();
  };
  $('ty-cmt-send').onclick = send;
  input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
  document.addEventListener('keydown', onKey, true);
  box.style.display = 'flex';
  setTimeout(() => input.focus(), 60);
};
TY.setupInfiniteCanvas = function (viewport, canvas, opts) {
  const key = (opts && opts.viewKey) || 'default';
  const st = TY._ncViews[key] || (TY._ncViews[key] = { z: 1, tx: 0, ty: 0, ready: false });
  const MINZ = 0.3, MAXZ = 3.2;
  const label = viewport.querySelector('.nc-zoom-label');
  const apply = () => {
    canvas.style.transformOrigin = '0 0';
    canvas.style.transform = 'translate(' + Math.round(st.tx) + 'px,' + Math.round(st.ty) + 'px) scale(' + st.z + ')';
    canvas.__z = st.z;
    if (label) label.textContent = Math.round(st.z * 100) + '%';
    // 网格背景跟着平移/缩放走 → 视觉上无限延伸，不再有「一块白板」的边界
    const g = Math.max(9, 26 * st.z);
    viewport.style.backgroundSize = g + 'px ' + g + 'px';
    viewport.style.backgroundPosition = (st.tx % g) + 'px ' + (st.ty % g) + 'px';
    // 视口中心对应的世界坐标：新便签就落在你眼前
    TY._ncCenter[key] = {
      x: (viewport.clientWidth / 2 - st.tx) / st.z - NC_ORIGIN,
      y: (viewport.clientHeight / 2 - st.ty) / st.z - NC_ORIGIN
    };
    TY._ncCenterLast = TY._ncCenter[key];
    // 视口对应的世界尺寸：「一键整理」按它算网格，排完才正好落在你看得见的地方
    TY._ncSize[key] = { w: viewport.clientWidth / st.z, h: viewport.clientHeight / st.z };
  };
  const clampPan = () => {
    const vw = viewport.clientWidth, vh = viewport.clientHeight;
    if (!vw || !vh) return;             // 还没进 DOM（宽高为 0）时别动，等下一帧重算
    // 画布大到近乎无限，只需保证它不完全滑出视口，其余完全自由
    const cw = canvas.offsetWidth * st.z, ch = canvas.offsetHeight * st.z;
    const pad = 140;
    st.tx = Math.min(vw - pad, Math.max(pad - cw, st.tx));
    st.ty = Math.min(vh - pad, Math.max(pad - ch, st.ty));
  };
  const zoomAt = (cx, cy, factor) => {
    const r = viewport.getBoundingClientRect();
    const px = (cx - r.left - st.tx) / st.z;
    const py = (cy - r.top - st.ty) / st.z;
    st.z = clampNum(st.z * factor, MINZ, MAXZ);
    st.tx = (cx - r.left) - px * st.z;
    st.ty = (cy - r.top) - py * st.z;
    clampPan(); apply();
  };
  const fit = () => {
    // 「适应」= 把所有便签/锚点框进视口（不再是把固定画布缩到视口里）
    // 下限放宽到 0.05：发布弹层右侧的小预览也要能把整板框进来（MINZ=0.3 时小窗里只看得到一角）
    const vw = viewport.clientWidth, vh = viewport.clientHeight;
    const bb = canvas.__bbox || { x: NC_ORIGIN + NC_BASE_W * 0.12, y: NC_ORIGIN + NC_BASE_H * 0.12, w: NC_BASE_W * 0.76, h: NC_BASE_H * 0.7 };
    st.z = clampNum(Math.min(vw / Math.max(bb.w, 120), vh / Math.max(bb.h, 120)) * 0.96, 0.05, MAXZ);
    st.tx = vw / 2 - (bb.x + bb.w / 2) * st.z;
    st.ty = vh / 2 - (bb.y + bb.h / 2) * st.z;
    clampPan(); apply();
  };
  if (!st.ready && viewport.clientWidth > 0) {
    // 初始：把「基准区」（历史归一化坐标所在的 1560×1080 区域）居中显示
    st.z = 1;
    st.tx = Math.round(viewport.clientWidth / 2 - (NC_ORIGIN + NC_BASE_W / 2) * st.z);
    st.ty = Math.round(viewport.clientHeight / 2 - (NC_ORIGIN + NC_BASE_H / 2) * st.z);
    st.ready = true;
  }
  clampPan(); apply();

  if (!viewport.__wired) {
    viewport.__wired = true;
    // Esc 退出全屏白板（全局只绑一次）
    if (!window.__ncFullEsc) {
      window.__ncFullEsc = true;
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' && e.key !== 'Esc') return;
        document.querySelectorAll('.note-viewport.is-full').forEach((v) => TY.toggleNoteFull(v, false));
      });
    }
    viewport.querySelectorAll('[data-nc]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const r = viewport.getBoundingClientRect();
        const k = btn.dataset.nc;
        if (k === 'in') zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.2);
        else if (k === 'out') zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1 / 1.2);
        else if (k === 'full') TY.toggleNoteFull(viewport);
        else if (k === 'fit') fit();
      });
    });
    let panning = false, sx = 0, sy = 0, ox = 0, oy = 0;
    viewport.addEventListener('pointerdown', (e) => {
      /* .note-arrange 必须排除：全屏时整理条搬进视口当浮层（full-float），
         漏了它的话按下按钮就触发平移 + setPointerCapture，pointerup 被捕获重定向到视口，
         浏览器把 click 判给视口 —— 按钮 onclick 永远不触发（2026-12-22 用户反馈「全屏后按钮都没反应」）。
         卡片模式下整理条在视口外，所以之前没暴露。 */
      if (e.target.closest('.note-mini') || e.target.closest('.note-anchor') || e.target.closest('.note-toolbar') || e.target.closest('.note-dock-wrap') || e.target.closest('.note-arrange')) return;
      /* 点空白处/平移画布 = 取消便签选中（点选描边只在操作单张便签时出现） */
      if (canvas) canvas.querySelectorAll('.note-mini.sel').forEach((n) => n.classList.remove('sel'));
      panning = true;
      viewport.classList.add('panning');
      sx = e.clientX; sy = e.clientY; ox = st.tx; oy = st.ty;
      try { viewport.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      TY._ncBusy = true;
      e.preventDefault();
    });
    viewport.addEventListener('pointermove', (e) => {
      if (!panning) return;
      st.tx = ox + (e.clientX - sx);
      st.ty = oy + (e.clientY - sy);
      clampPan(); apply();
    });
    const pend = () => {
      if (!panning) return;
      panning = false;
      viewport.classList.remove('panning');
      TY._ncBusy = false;
    };
    viewport.addEventListener('pointerup', pend);
    viewport.addEventListener('pointercancel', pend);
    // Ctrl/⌘ + 滚轮（触控板双指捏合）缩放
    viewport.addEventListener('wheel', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.1 : 1 / 1.1);
    }, { passive: false });
    // 触屏双指捏合
    const tpts = new Map();
    let pinchD = 0;
    viewport.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      tpts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (tpts.size > 1) { panning = false; viewport.classList.remove('panning'); }
    });
    viewport.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch' || !tpts.has(e.pointerId)) return;
      tpts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const arr = Array.from(tpts.values());
      if (arr.length < 2) return;
      const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      if (pinchD) zoomAt((arr[0].x + arr[1].x) / 2, (arr[0].y + arr[1].y) / 2, d / pinchD);
      pinchD = d;
    });
    const tend = (e) => { tpts.delete(e.pointerId); pinchD = 0; };
    viewport.addEventListener('pointerup', tend);
    viewport.addEventListener('pointercancel', tend);
  }
  viewport.__viewState = () => ({
    z: st.z,
    cx: ((viewport.clientWidth / 2 - st.tx) / st.z) / (canvas.offsetWidth || 1),
    cy: ((viewport.clientHeight / 2 - st.ty) / st.z) / (canvas.offsetHeight || 1)
  });
  viewport.__zoomTo = (x, y, z) => {
    st.z = clampNum(z, MINZ, MAXZ);
    st.tx = viewport.clientWidth / 2 - x * canvas.offsetWidth * st.z;
    st.ty = viewport.clientHeight / 2 - y * canvas.offsetHeight * st.z;
    clampPan(); apply();
  };
  viewport.__resetView = () => {
    st.ready = false; st.z = 1;
    st.tx = Math.round(viewport.clientWidth / 2 - (NC_ORIGIN + NC_BASE_W / 2));
    st.ty = Math.round(viewport.clientHeight / 2 - (NC_ORIGIN + NC_BASE_H / 2));
    st.ready = true; clampPan(); apply();
  };
  /* 「适应内容」：一键把所有便签框进视口（整理完 / 迷路时用） */
  viewport.__fitContent = fit;
  /* 当前视口中心的世界坐标 —— 新增便签的落点参考 */
  viewport.__worldCenter = () => TY._ncCenter[key] || null;
  /* 当前视口的世界尺寸 —— 「一键整理」用它决定铺几列，排完便签正好在视野内 */
  viewport.__worldSize = () => TY._ncSize[key] || null;
};
function renderNotes(holder, unit, rows, opts) {
  // 便签墙：无限自由白板 —— 可缩放平移 + 中心关键词锚点 + 便签自由摆放/缩放/换形状
  opts = opts || {};
  const anchors = unit.anchors || [];
  holder.innerHTML = '';

  const viewport = document.createElement('div');
  viewport.className = 'note-viewport';
  const canvas = document.createElement('div');
  canvas.className = 'note-canvas' + (opts.draggable ? ' is-draggable' : '');
  const tb = document.createElement('div');
  tb.className = 'note-toolbar';
  tb.innerHTML = '<button type="button" class="nc-btn" data-nc="out" title="缩小">−</button>'
    + '<span class="nc-zoom-label">100%</span>'
    + '<button type="button" class="nc-btn" data-nc="in" title="放大">＋</button>'
    + '<button type="button" class="nc-btn nc-fit" data-nc="fit" title="适应画布">⤢</button>'
    + (opts.fullscreen === false ? '' : '<button type="button" class="nc-btn nc-full" data-nc="full" title="全屏白板（只留白板）">⛶</button>');
  viewport.appendChild(canvas);
  viewport.appendChild(tb);
  holder.appendChild(viewport);

  // 逻辑画布：一张「无限大」的平面，世界原点落在画布正中 —— 正负坐标都画得出来
  canvas.style.width = NC_EXTENT + 'px';
  canvas.style.height = NC_EXTENT + 'px';

  // 中心关键词锚点（老师端可拖拽预设位置；editable 时双击删除）
  anchors.forEach((a, i) => {
    const el = document.createElement('div');
    el.className = 'note-anchor' + (opts.anchorEditable ? ' editable' : '');
    const ap = anchorWorldPos(a);
    el.style.left = Math.round(toCvX(ap.x)) + 'px';
    el.style.top = Math.round(toCvY(ap.y)) + 'px';
    // 正圆：宽高必须相等（border-radius:50% 在非正方元素上会变成椭圆），直径随字数调整
    const label = String(a.label || '');
    const d = anchorDiameter(a);
    el.style.width = d + 'px';
    el.style.height = d + 'px';
    if (label.length > 10) el.classList.add('na-long');
    const sp = document.createElement('span');
    sp.className = 'na-label';
    sp.textContent = label;
    el.appendChild(sp);
    el.dataset.id = a.id || ('a' + i);
    canvas.appendChild(el);
    if (opts.anchorEditable) {
      makeAnchorDraggable(el, canvas, opts.onAnchorMove);
      if (opts.onAnchorDelete) {
        el.title = '双击删除这个中心词';
        el.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          const ask = TY.askDialog || null;
          if (ask) {
            ask({ mode: 'confirm', title: '删除中心词', sub: '删除「' + a.label + '」？便签不会被删。', icon: '🗑️', danger: true, okText: '删除' })
              .then((yes) => { if (yes) opts.onAnchorDelete(el.dataset.id); });
          } else if (window.confirm('删除中心词「' + a.label + '」？')) {
            opts.onAnchorDelete(el.dataset.id);
          }
        });
      }
    }
  });

  // 便签
  const total = rows.length;
  /* 留言（type='comment'，data.ref 指向便签 id）：计数进脚部，点开走 opts.bind('comment') */
  const cmts = (opts.comments || []).filter((c) => c && c.data && c.data.ref);
  const cmtCount = (nid) => cmts.filter((c) => c.data.ref === nid).length;
  const placed = [];   // 已落位便签包围盒（渲染兜底去重叠用，见 declutterPos）
  rows.forEach((n, idx) => {
    const d = n.data || {};
    const c = TY_NOTE_COLORS[d.color] || TY_NOTE_COLORS.yellow;
    const shape = NOTE_SHAPES.some((s) => s.k === d.shape) ? d.shape : 'square';
    /* 圆/胶囊按字数给默认宽：字多形大、字少形小（用户手动缩放过的 d.w 优先），避免字硬塞进固定形状 */
    const textLen = String(d.text || '').length;
    const autoW = shape === 'round' ? clampNum(96 + textLen * 15, 150, 320)
                : shape === 'pill'  ? clampNum(72 + textLen * 13, 132, 380)
                : 170;
    const w = clampNum(d.w || autoW, 90, 560);
    const estH = (shape === 'round') ? w : 224;   // 展示估算高：圆形按正方，其余按最高卡片
    /* 存储坐标 → 世界坐标；没被手动拖过（data.moved）且互相压住时，渲染时挪到空位 */
    const raw = noteWorldPos(n, idx, total, anchors);   // 世界坐标：可为负、可远超基准区（自动散点避开中心词）
    const pos = d.moved ? raw : declutterPos(raw, w, estH, placed, anchors);
    placed.push({ x: pos.x, y: pos.y, w, h: estH });
    const r = noteRot(n.author + (n.id || ''));
    const isTeacher = (d.role === 'teacher');
    const el = document.createElement('div');
    el.className = 'note-mini note-free ns-' + shape + (isTeacher ? ' is-teacher' : '');
    el.style.background = c.bg; el.style.color = c.fg;
    el.style.left = Math.round(toCvX(pos.x)) + 'px';
    el.style.top = Math.round(toCvY(pos.y)) + 'px';
    el.style.width = w + 'px';
    el.style.transform = 'rotate(' + r.toFixed(1) + 'deg)';
    el.dataset.id = n.id;
    // 扔飞镖命中：本轮被抽中的卡片高亮 + 飞镖角标（opts.dartHitIds = Set）
    const isHit = opts.dartHitIds && opts.dartHitIds.has && opts.dartHitIds.has(n.id);
    if (isHit) el.classList.add('note-hit');
    const delBtn = opts.canDel ? '<span class="note-del" data-id="' + n.id + '" title="删除">✕</span>' : '';
    const handle = opts.resizable ? '<span class="note-resize" title="拖动调整大小"></span>' : '';
    const avatar = isTeacher ? '<span class="note-avatar">👩🏻‍🏫</span>' : '';
    const badge = isTeacher ? '<span class="note-tbadge">老师</span>' : '';
    const img = d.img ? '<div class="note-img"><img src="' + esc(d.img) + '" alt="便签图片" loading="lazy"></div>' : '';
    const rank = opts.rankMap && opts.rankMap[n.id];
    const rankEl = rank ? '<span class="note-rank' + (rank <= 3 ? ' r' + rank : '') + '">' + rank + '</span>' : '';
    el.innerHTML = rankEl
      + '<div class="note-author-row"><span class="na-name">' + avatar + esc(n.author) + badge + '</span>' + delBtn + '</div>'
      + img
      + (d.text ? '<div class="note-body">' + esc(d.text) + '</div>' : '')
      + '<div class="note-foot">'
      + '<span class="note-like ' + ((n.liked_by && n.liked_by.length) ? 'on' : '') + '" data-id="' + n.id + '">👍 <b>' + (n.likes || 0) + '</b></span>'
      + '<span class="note-cmt" data-id="' + n.id + '" title="留言">💬 <b>' + cmtCount(n.id) + '</b></span>'
      + '<span class="note-time">' + fmtTime(n.created_at) + '</span></div>' + handle;
    canvas.appendChild(el);
    if (opts.draggable) makeDraggable(el, canvas, opts.onMove);
    if (opts.resizable) makeResizable(el, opts.onResize);
  });

  if (!rows.length && !anchors.length) {
    const h = document.createElement('div');
    h.className = 'note-empty-hint';
    h.textContent = '无限白板已就绪 · 便签贴上来会落在这里，可拖动、可缩放、可换形状';
    viewport.appendChild(h);
  }

  // 全屏状态跨轮询保留：上一轮是全屏的，重绘后自动回到全屏
  const keepKey = opts.viewKey || 'default';
  viewport.dataset.viewKey = keepKey;
  // 关键：上一轮处于全屏时，必须「先」把新视口标记成全屏（尺寸立即变成整屏），再做任何定位计算。
  // 否则会先按卡片宽度算中心、切全屏后又按整屏宽度落位，每轮轮询固定偏移半个宽度差，
  // 表现为「画布一直往右下角跳，永不停」。同步标记后，__viewState/__zoomTo 的视口尺寸始终一致。
  TY._ncFullKeys = TY._ncFullKeys || {};
  const wasFull = !!TY._ncFullKeys[keepKey] && opts.fullscreen !== false;
  if (wasFull) {
    viewport.classList.add('is-full');
    if (document.documentElement) document.documentElement.classList.add('nc-full-lock');
    const fb = viewport.querySelector('[data-nc="full"]');
    if (fb) { fb.textContent = '⤡'; fb.title = '退出全屏（Esc）'; }
  }

  /* 整理条（只有老师端传 opts.arrangeBar）：**必须在这里同步摆好**。
   * 以前是 teacher.html 先 insertBefore 到卡片里，再由下面的
   * setTimeout(() => TY.toggleNoteFull(viewport, true), 80) 搬进白板浮层 ——
   * 于是每轮轮询都有 ~100ms 待在卡片里（全屏时那个位置在浮层后面，根本看不见），
   * 便签墙左上角的整理条就成了「一直在闪」。实测每 2500ms 跳一次位。
   * 现在：全屏 → 直接落成浮层；非全屏 → 直接放回卡片顶部。全程同步，不经过中间态。 */
  if (opts.arrangeBar) {
    const bar = opts.arrangeBar;
    if (wasFull) {
      bar.classList.add('full-float');
      viewport.__barEl = bar;
      viewport.__barHome = holder;
      viewport.appendChild(bar);
    } else {
      holder.insertBefore(bar, holder.firstChild);
    }
  }

  // 渲染时 viewport 还没进 DOM（宽高为 0），所有尺寸依赖的计算都拿不到正确值。
  // 延迟一帧等元素进入文档后再 setup，避免「放大就往右下角跳」的首屏闪烁
  const _needsDefer = !viewport.clientWidth;
  if (_needsDefer) {
    /* ⚠️ 只有**首屏**才需要把画布藏起来。renderNotes 一直在「还没插进文档」的时候被调用
     * （卡片是渲染完才 append 到页面上的），所以 _needsDefer 每轮轮询都为真 ——
     * 原来无脑 visibility:hidden 的结果是「白板内容每 2.5s 白一帧」。
     * 位置是上一轮存好的（TY._ncViews），先把它同步打上去，就不用藏。 */
    const savedSt = TY._ncViews && TY._ncViews[keepKey];
    if (savedSt && savedSt.ready) {
      /* 位置 + 可见性都**同步**一次性打上：新画布元素刚建出来时 visibility 是 ''（等于可见），
       * 若留给下面的 rAF 再补一个 'visible'，逐帧记录里就会看到「'' → visible」的抖动
       * ——视觉上无变化，但它会让「到底还闪不闪」这件事没法用一条断言证明。 */
      canvas.style.transformOrigin = '0 0';
      canvas.style.transform = 'translate(' + Math.round(savedSt.tx) + 'px,' + Math.round(savedSt.ty) + 'px) scale(' + savedSt.z + ')';
      canvas.style.visibility = 'visible';
    } else {
      canvas.style.visibility = 'hidden';   // 首屏：还不知道该放哪儿，先藏
    }
    requestAnimationFrame(() => {
      TY.setupInfiniteCanvas(viewport, canvas, opts);
      canvas.style.visibility = 'visible';
      // 量一遍内容包围盒
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      canvas.querySelectorAll('.note-mini').forEach((el) => {
        x0 = Math.min(x0, el.offsetLeft); y0 = Math.min(y0, el.offsetTop);
        x1 = Math.max(x1, el.offsetLeft + el.offsetWidth); y1 = Math.max(y1, el.offsetTop + el.offsetHeight);
      });
      canvas.querySelectorAll('.note-anchor').forEach((el) => {
        x0 = Math.min(x0, el.offsetLeft - el.offsetWidth / 2); y0 = Math.min(y0, el.offsetTop - el.offsetHeight / 2);
        x1 = Math.max(x1, el.offsetLeft + el.offsetWidth / 2); y1 = Math.max(y1, el.offsetTop + el.offsetHeight / 2);
      });
      canvas.__bbox = (x0 === Infinity)
        ? { x: NC_ORIGIN + NC_BASE_W * 0.12, y: NC_ORIGIN + NC_BASE_H * 0.12, w: NC_BASE_W * 0.76, h: NC_BASE_H * 0.7 }
        : { x: x0 - 70, y: y0 - 70, w: (x1 - x0) + 140, h: (y1 - y0) + 140 };
      // opts.fitView：首帧把内容框进视口（发布弹层小预览用）；fit 后用户仍可平移缩放，状态按 viewKey 保留
      if (opts.fitView && viewport.__fitContent) {
        const stv = TY._ncViews[keepKey] || {};
        if (!stv.fitted) { viewport.__fitContent(); stv.fitted = true; TY._ncViews[keepKey] = stv; }
      }
      // 整理条的摆放已经在上面同步做完了（以前这里还有个 setTimeout 80ms 的搬运动作 ——
      // 那正是「全屏下整理条每轮轮询闪一次」的元凶，别再搬第二次）
    });
  } else {
    TY.setupInfiniteCanvas(viewport, canvas, opts);
    requestAnimationFrame(() => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      canvas.querySelectorAll('.note-mini').forEach((el) => {
        x0 = Math.min(x0, el.offsetLeft); y0 = Math.min(y0, el.offsetTop);
        x1 = Math.max(x1, el.offsetLeft + el.offsetWidth); y1 = Math.max(y1, el.offsetTop + el.offsetHeight);
      });
      canvas.querySelectorAll('.note-anchor').forEach((el) => {
        x0 = Math.min(x0, el.offsetLeft - el.offsetWidth / 2); y0 = Math.min(y0, el.offsetTop - el.offsetHeight / 2);
        x1 = Math.max(x1, el.offsetLeft + el.offsetWidth / 2); y1 = Math.max(y1, el.offsetTop + el.offsetHeight / 2);
      });
      canvas.__bbox = (x0 === Infinity)
        ? { x: NC_ORIGIN + NC_BASE_W * 0.12, y: NC_ORIGIN + NC_BASE_H * 0.12, w: NC_BASE_W * 0.76, h: NC_BASE_H * 0.7 }
        : { x: x0 - 70, y: y0 - 70, w: (x1 - x0) + 140, h: (y1 - y0) + 140 };
      if (opts.fitView && viewport.__fitContent) {
        const stv = TY._ncViews[keepKey] || {};
        if (!stv.fitted) { viewport.__fitContent(); stv.fitted = true; TY._ncViews[keepKey] = stv; }
      }
    });
  }

  if (opts.bind) {
    holder.querySelectorAll('.note-like').forEach((x) => x.addEventListener('click', () => opts.bind('like', x.dataset.id)));
    holder.querySelectorAll('.note-cmt').forEach((x) => x.addEventListener('click', () => opts.bind('comment', x.dataset.id)));
    holder.querySelectorAll('.note-del').forEach((x) => x.addEventListener('click', () => opts.bind('del', x.dataset.id)));
  }
  return { viewport, canvas };
}

/* 单个互动里一个题单元的总参与数 */
function joinCount(b) {
  const cfg = b.config || {};
  if (b.type === 'notes') {
    const c = {}; (cfg.legend || []).forEach((l) => { c[l.color] = true; });
    return { n: 0, base: 0 };
  }
  return 0;
}

/* 生成课程封面（不传 cover 时按索引）：便签色 + 斜纹纸面，替代旧饱和渐变 */
const COVERS = [
  'repeating-linear-gradient(-45deg,#f6e7a1 0 14px,#f2e194 14px 28px)',
  'repeating-linear-gradient(-45deg,#cfe3cf 0 14px,#c3dcc3 14px 28px)',
  'repeating-linear-gradient(-45deg,#f2cfcb 0 14px,#ecc2bd 14px 28px)',
  'repeating-linear-gradient(-45deg,#cbdce8 0 14px,#bdd3e2 14px 28px)'
];
