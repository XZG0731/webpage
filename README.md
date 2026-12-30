# 光影主题画廊 · 交互视界（个人导航 / 宇宙历史 / 服务监控）

基于 **Vue 3 + TypeScript + Vite** 构建的沉浸式个人主页与服务门户：首页采用五幅纯 JS Canvas 拟物动态主题画廊（零图片带宽），内置个人导航、宇宙与世界历史 3D 地球、全站服务监控与配置总览、Linux 服务器与 MySQL 实时状态监控，以及全局 QQ 音乐播放条。

## 页面路由一览

| 路由 | 页面 | 说明 |
| :--- | :--- | :--- |
| `#/` | **光影主题画廊** | 五幅手风琴悬停展开的纯 JS Canvas 拟物动态场景 |
| `#/guide` | **个人导航页** | 实时时钟、Bing/Google/百度搜索、今日热搜弹窗、五分类动态特效卡片 |
| `#/history` | **宇宙与世界历史** | 138 亿年 12 纪元时间轴 + 异步按需加载的 3D 交互式世界历史地球 |
| `#/services` | **服务监控** | Caddy、青龙面板、Redis、MySQL、IT-Tools、Webpage API、Docker 等实时探活、配置路径与运维命令 |
| `#/monitor` | **状态监控** | Linux CPU / 内存 / 磁盘 / 负载 / 网络与 MySQL 数据库实时监控 |

## 核心特性

### 1. 纯 JS Canvas 拟物动态画廊（零图片带宽）
- 通过 [ThemeEffectCanvas.vue](src/components/ThemeEffectCanvas.vue) 实现 **离屏宽幅全景缓存 + 居中裁剪（`object-fit: cover` 效果）+ 预渲染 64×64 离屏辉光贴图**，悬停展开期间零重绘、零每帧渐变分配，主面板满帧 60 FPS、收起面板 30 FPS。
- 五大主题场景与标题一一对应：
  - **Geography / Relax**：月海满月、竖向极光光幕、三层雪线山脉、松林剪影、湖面波光倒影与萤火虫
  - **Technology / Innovation**：斜交网格超级地标塔、双子空中连廊塔、斜拉索跨海大桥与双向发光车流、海湾倒影与探照灯
  - **Guide / Travel**：海边落日熔金、晚霞积云、波光海面与 6 只 3D 立体分瓣热气球及远方飞鸟
  - **History / Heritage**：黄昏雅典卫城 3D 凹槽大理石神庙、摇曳青铜火盆、丝柏树剪影与升空暖金孔明灯
  - **Sports / Dare**：破晓受光雪山主峰、缓慢翻涌的金色云海、破晓丁达尔光束与翱翔山鹰
- 交互支持：鼠标 5:1 手风琴展开、指针视差与跟随光斑、点击锁定、键盘方向键导航、触屏竖屏手风琴以及 `prefers-reduced-motion` 无障碍适配。

### 2. 个人导航页（`#/guide`）
- 顶部提供实时时钟、时段问候语、可切换的 Bing / Google / 百度搜索框与今日热搜榜单（`/api/hot-news`）。
- 常用、开发、设计、娱乐、本站服务 5 大分类卡片均采用纯 JS Canvas 动态特效背景，所有分类与链接统一在 [src/config/navigation.ts](src/config/navigation.ts) 中维护。
- 「本站服务」入口依次包含 **服务监控（`#/services`）**、**状态监控（`#/monitor`）**、使用说明与项目源码。

### 3. 宇宙与世界历史（`#/history`）
- **宇宙纪元时间轴**：跨越 138 亿年的 4 大阶段与 12 个纪元节点，全部纪元缩略图已优化为 WebP。
- **3D 世界历史地球**：[WorldHistoryGlobe.vue](src/components/WorldHistoryGlobe.vue) 使用 `d3-geo` + `topojson-client` + `world-atlas` 实现可拖拽旋转的 3D 地球，并通过 `defineAsyncComponent` 异步拆包（146 KB），仅在切换到世界史标签时按需加载。

### 4. 服务监控与配置总览（`#/services`）
- 入口：个人导航页「本站服务」首项 **服务监控**，或直接访问 `/#/services`。
- 后端 [server/servicesStatus.ts](server/servicesStatus.ts) 提供 `GET /api/services-status`，并行检测本机 systemd 单元状态、内存占用、TCP 端口延迟与静态目录可用性。
- 集中展示 **Caddy、青龙面板、Redis、MySQL、Webpage API、IT-Tools、Antigravity Web Hub、Docker** 的运行状态、监听端口、配置文件路径、快捷访问入口与常用运维命令（支持一键复制）；所有敏感密码、Token 与隐藏路径均不会暴露。

### 5. 状态监控与 MySQL 接入（`#/monitor`）
- 每 3 秒从 `GET /api/server-status` 采集 Linux `os`、`/proc/meminfo`、`/proc/net/dev`、根目录磁盘和系统负载，按占用率自动切换绿/黄/红状态色。
- [server/database.ts](server/database.ts) 使用 `mysql2` 连接池接入 MySQL（`app_db`），支持 TLS 证书校验（`server/certs/mysql-ca.pem`）与参数化查询；连接参数通过项目根目录 `.env.local` 配置（模板见 [.env.example](.env.example)，不进入 Git）。

### 6. 性能与生产架构
- **首屏极致轻量化**：首页与导航页图片带宽为 **0 KB**，首屏主包经 zstd 压缩后仅约 **40 KB**；`QqMusicPlayer`、`NavigationHome`、`HistoryHome`、`WorldHistoryGlobe`、`ServicesHome`、`MonitorHome` 全部异步按需拆包。
- **Caddy 静态直出 + 预压缩强缓存**：静态产物通过 `npm run deploy` 生成 `.zst`（level 19）与 `.gz`（level 9）预压缩文件并同步到 `/var/www/webpage`，由 Caddy `file_server { precompressed zstd gzip }` 直出：
  - `/webpage/assets/*`：`Cache-Control: public, max-age=31536000, immutable`
  - `/webpage/*`（HTML）：`Cache-Control: no-cache`
  - `/webpage/api/*`：`Cache-Control: no-store`，反代至本机 `127.0.0.1:4173`
- **纯 Node 轻量 API 服务**：生产环境通过 systemd（`webpage-preview.service`）直接运行 Node 24 原生 TS 入口 [server/monitor-server.ts](server/monitor-server.ts)，承载全部 `/api/*` 接口。

## 本地运行与一键部署

需要 Node.js `^22.18.0` 或 `>=24.12.0`。

```sh
npm install
cp .env.example .env.local   # 按需填写 MySQL / QQ 音乐配置（不入库）
npm run dev                  # 开发模式，默认 http://localhost:5173/
```

常用生产命令：

```sh
npm run build       # vue-tsc 类型检查 + Vite 生产构建
npm run precompress # 为 dist/ 中的文本资源生成 .zst/.gz 预压缩（不部署，可本地单独运行）
npm run deploy      # 一键类型检查 + 构建 + 生成 .zst/.gz 预压缩 + 同步到 /var/www/webpage
npm run monitor     # 纯 Node 启动 API 与静态服务（默认 0.0.0.0:8787，可用 HOST/PORT 覆盖）
npm run preview     # 本地 Vite 预览构建产物
```

## 目录结构

```text
scripts/
└── deploy.mjs                    # 一键构建、zstd/gzip 预压缩与 /var/www/webpage 同步脚本

src/
├── App.vue                       # 根组件与 #/ #/guide #/history #/services #/monitor 路由
├── components/
│   ├── GalleryPanel.vue          # 首页画廊面板、悬停展开、视差与鼠标光斑
│   ├── ThemeEffectCanvas.vue     # 纯 JS Canvas 拟物主题引擎（离屏全景缓存 + 零 GC 辉光）
│   ├── QqMusicPlayer.vue         # 全局 QQ 音乐顶栏播放器（异步拆包）
│   ├── WorldHistoryGlobe.vue     # 3D 交互式世界历史地球（异步拆包）
│   ├── HistoryResourcesBar.vue   # 历史外部参考资源栏
│   └── StatusRing.vue            # 百分比环形进度条
├── composables/
│   ├── useDevice.ts              # 桌面 / 移动端设备识别
│   ├── useEraAudio.ts            # 历史纪元环境音与恐龙音效
│   └── useQqMusic.ts             # QQ 音乐播放状态与接口封装
├── config/
│   └── navigation.ts             # 导航分类、链接与搜索引擎配置
├── data/
│   ├── gallery.ts                # 首页五主题文案与特效映射
│   ├── history.ts                # 宇宙 12 纪元时间轴数据
│   └── worldHistory.ts           # 世界各国历史编年数据
├── views/
│   ├── NavigationHome.vue        # 个人导航页（#/guide）
│   ├── HistoryHome.vue           # 宇宙与世界历史页（#/history）
│   ├── ServicesHome.vue          # 服务监控与配置总览页（#/services）
│   └── MonitorHome.vue           # 服务器与数据库状态监控页（#/monitor）
├── types/
│   ├── qqMusic.ts                # QQ 音乐数据结构
│   ├── serverStatus.ts           # 服务器监控数据结构
│   └── servicesStatus.ts         # 服务监控与配置数据结构
└── assets/
    ├── main.css                  # 全局基础样式
    └── history/                  # 历史纪元 WebP 图片与音效

server/
├── monitor-server.ts             # 生产用纯 Node HTTP 服务入口
├── systemMetrics.ts              # Linux 系统指标采集（/api/server-status）
├── database.ts                   # MySQL 连接池与状态检查（/api/database-status）
├── servicesStatus.ts             # 服务器多服务实时探活与配置总览（/api/services-status）
├── hotNews.ts                    # 今日热搜聚合接口（/api/hot-news）
├── qqMusic.ts                    # QQ 音乐代理接口（/api/qqmusic/*）
└── certs/mysql-ca.pem            # MySQL TLS CA 证书（公钥，不含私钥）
```

## 致谢与图标来源

- 首页手风琴交互灵感参考：[CodePen — Advanced Hover Expand Gallery](https://codepen.io/mr-zouraiz123/pen/BypVpVB)
- 界面图标：[Lucide](https://lucide.dev/)
- 品牌图标：[Simple Icons](https://simpleicons.org/)
