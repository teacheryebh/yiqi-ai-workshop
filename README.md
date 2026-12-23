# 一起AI · 智汇共研 — 工作坊网站

「一起AI·智汇共研」教师研训系列的主站 + 互动白板。零构建纯前端：没有打包器、没有框架、没有 npm 依赖，改完即用。

## 功能一览

| | |
|---|---|
| <img src="docs/screenshots/home-hero.png" width="430"> 主站首页：教研纸面设计语言，logo「组装」动画 | <img src="docs/screenshots/home-timeline.png" width="430"> 系列研训档案：往期活动安排/照片/通讯弹层归档 |
| <img src="docs/screenshots/teacher-home.png" width="430"> 讲师端：课程与互动管理 | <img src="docs/screenshots/board-notes.png" width="430"> 大屏白板：便签墙（无限画布 · 围绕中心词聚拢） |
| <img src="docs/screenshots/board-dart.png" width="430"> 扔飞镖：随机命中一张便签 = 抽签发言 | <img src="docs/screenshots/board-share-qr.png" width="430"> 一键下发：二维码 + 互动码 + 访客链接（手机直接扫） |
| <img src="docs/screenshots/student-mobile.png" width="430"> 访客端（手机）：选色选形贴便签，无需注册 | <img src="docs/screenshots/review-workbench.png" width="430"> 审核工作台：提交实时汇入，主持人点「通过」即上墙 |

## 结构

```
├── index.html          主站（研训介绍 / 报名 / 资源库 / 问题墙 / 成果橱窗 / 往期活动）
├── server.js           零依赖 Node 数据服务（board 的多人协作后端，数据存 data.json）
├── data.json           种子数据（发布上线前恢复此文件）
├── favicon.svg/png     站点图标（HTML 内另有内联 data-URI 版，file:// 打开也生效）
├── ima-kb-qr.png       ima 知识库邀请二维码（主站资源库弹窗用）
└── board/              互动白板（基于开源 TeacherYO 换肤改造）
    ├── teacher.html    讲师端：课程/互动管理、大屏白板、围绕中心词、扔飞镖抽签
    ├── student.html    访客端：输互动码 → 昵称门 → 贴便签/答题/上墙
    ├── config.js       公开配置（数据 API 地址、访客链接域名、分享码）
    ├── config.local.js 本地覆盖配置（不进 Git，见 .gitignore）
    ├── css/style.css   设计令牌：米纸底 #f7f2ea / 暖墨 #221e19 / 朱砂 #bf3f1e
    └── js/             common.js（画布/便签/演出）、db.js（链接与数据层）
```

## 本地运行

```bash
# 静态预览（无数据 API，白板走 localStorage 演示模式）
python3 -m http.server 8765

# 或带数据 API（访客提交落 data.json，多端同步）
PORT=8765 node server.js
```

打开 `http://localhost:8765/`；讲师端在 `/board/teacher.html`。

## 回归测试（改完必跑）

```bash
npm test            # 测线上站点（30 项冒烟检查，约 1 分钟）
npm run test:local  # 测本地（先 PORT=8924 node server.js）
```

覆盖：首页加载健康度/锚点/外链、现场二维码真渲染、成果橱窗实时数据、筛选/页签/审核门/ima 弹窗、
白板教师端（课程→互动→大屏→分享码）、学生端全链路（提交→落库→教师大屏→自动清理）、
接口安全（data.json 防下载/路径遍历）、两个收集页公开版可用性。
依赖：本机 Chrome + `npm i -g @playwright/cli`（仅需一次）。

## 线上地址

- 主站：`https://yiqi-ai-workshop.app.workbuddy.host/?sharecode=NJHFSTIGYX`
- 发布方式：WorkBuddy「应用发布」（增量上传，不删旧文件），对应仓库目录整体发布
- **发布前必做**：`data.json` 恢复种子内容（测试产生的便签/提交不要带上线上）

## 关键约定（改代码前先读）

1. **访客链接域名写死**在 `board/config.js` 的 `baseUrl`：二维码/访问链接永远指向线上地址，教师端从本地副本（file://）打开也能正确下发。换了部署域名要同步改这里。
2. **改动 JS/CSS 后必须升版本号**：`teacher.html` / `student.html` 引用带 `?v=YYYYMMDDx`，内容变了就递增，否则线上浏览器吃缓存。
3. **分享弹层只保留**：二维码 + 互动码 + 访问链接（2026-12-23 定版，勿加回实时汇总/警告块）。
4. 白板「围绕中心词」用蜂巢网格布点（列距 250px、行距 215px），落点只由锚点决定、与视口缩放无关。
5. 全屏白板 z-index=9000，演出/弹窗层在其上（9400–9600），别让新弹层掉到白板下面。
6. `data.json` 的种子便签坐标是网格位，勿用测试坐标覆盖发布。

## 版本管理

- 主分支 `main`；重大更新 commit + tag（v1.0 / v1.1 / v2.0…），小修只 commit
- 推送身份：本机 `~/.ssh/id_ed25519_teacheryebh`（仓库级 `core.sshCommand` 已绑定；换机器先 `ssh-add --apple-use-keychain ~/.ssh/id_ed25519_teacheryebh` 解锁）
- 详细需求与口径见 `需求规格书.md`

## 更新日志

- **v1.0（2026-12-23）**：纸面风格定版。主站 UI 重做（logo 组装动画、ima 知识库弹窗、审核墙入口）；白板全套换肤；分享弹层精简；访客链接固定线上地址；审核工作台（Workbench）上线并通过全链路测试。
