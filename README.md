# Advanced Hover Expand Gallery · 个人导航与服务器监控

把 [mr-zouraiz123 的 CodePen 作品](https://codepen.io/mr-zouraiz123/pen/BypVpVB) 用 **Vue 3 + Vite** 重新实现为可直接运行的导航页：五幅全屏影像、手风琴式悬停展开、点击锁定、模糊背景切换、跟随鼠标的光斑和随画面切换的专属配乐。

点击相册第三幅 **Guide** 图片，或直接打开 `/#/guide`，即可进入个人导航页；在导航页「本站服务」中点击 **状态监控**（或打开 `/#/monitor`）即可查看服务器性能。

## 交互

- **悬停预览**：鼠标移入任意面板，面板按 `5:1` 的比例平滑展开，文案依次浮现，背景同步交叉淡入。
- **点击锁定**：点击面板后锁定为当前选择；鼠标移到其他面板仍可预览，移出后回到已锁定面板。
- **鼠标光斑**：面板内的柔光跟随指针，即使面板正在展开，光斑也保持在指针下方。
- **悬停配乐**：点击左上角的声音开关后，将鼠标移入面板即可试听对应的本地配乐。每段配乐每次只从头播放一遍，不循环，也不在选中或离开后自动重播；移到另一张面板时旧曲淡出、新曲从头播放。浏览器禁止页面在无交互时自动出声，因此首次需手动开启声音。
- **音量调节**：声音开关右侧带有音量滑块，可在播放时实时调节（0–100%）；音量调到 0 时自动静音，再次点击声音开关可恢复上一次的音量。
- **键盘操作**：`Tab` 聚焦面板，`←` / `→` / `↑` / `↓` 切换预览，`Home` / `End` 跳到首尾，`Enter` / `Space` 选定。
- **触屏操作**：点击 / 轻触面板即可选中并展开；竖屏自动切换为纵向手风琴，横屏保持横向布局。
- **无障碍**：使用原生 `button`、`aria-pressed`、描述性 `aria-label`、屏幕阅读器操作说明和选中播报；支持 `prefers-reduced-motion`。

## 个人导航页（首屏预览）

- **顶部**：实时时钟、日期、按时段变化的问候语，以及可切换 Google / Bing / 百度的搜索框。
- **分类**：常用、开发、设计、娱乐、本站服务五张专辑式毛玻璃封面。桌面端鼠标悬停时封面放大高亮并展开链接，页面背景交叉淡入；键盘可用方向键在分类间移动。
- **手机**：没有悬停时轻触封面展开链接，分类行可横向滑动；输入框、卡片和返回按钮均适配窄屏。
- **入口**：点击相册里的 Guide 图进入 `/#/guide`，导航页左下角「返回影像相册」回到相册。hash 路由刷新后仍可保留当前页面。
- **进入动画**：点击 Guide 后，画面从封面原位展开至全屏，其他相册内容轻微虚化淡出，随后平滑露出导航页并带出内容入场动画；键盘触发同样生效，`prefers-reduced-motion` 下直接跳转。
- **调整内容**：所有链接、分类图标/封面、搜索服务都集中在 `src/config/navigation.ts`。增删网站只需编辑对应分类的 `links` 数组；`icon` 用于 Simple Icons 品牌 logo，站内服务可用 `lucideIcon` 指定 Lucide 图标，`hint` 可替代网址作为链接第二行说明。

> 目前是首屏预览：链接为可替换的示例数据，确认设计方向后再继续补全。

## 状态监控页

- **入口**：个人导航页「本站服务」里的 **状态监控**，点击后进入独立的 `/#/monitor` 页面；页面顶部与底部都可返回个人导航。
- **实时指标**：CPU、内存、磁盘和系统负载四张卡片都带有图标、百分比环形进度条与线性进度条，下方展示网络吞吐、内核、架构、运行时间、交换分区和处理器型号。
- **状态颜色**：所有环形进度条和状态标签按占用率自动换色：低于 `65%` 为绿色「正常」，`65%–84%` 为黄色「偏高」，`85%` 及以上为红色「告警」。页面顶部有对应图例。
- **自动刷新**：每 3 秒从 `GET ./api/server-status` 拉取一次本机指标，也支持手动刷新；接口不可用时会显示错误提示并保留上一次成功采集的数据，不会用随机假数据冒充服务器数据。
- **数据来源**：Linux 下直接读取 `os`、`/proc/meminfo`、`/proc/net/dev`、根目录磁盘和 load average。开发服务器和 `vite preview` 自带监控接口；生产环境请使用 `npm run monitor` 同时提供静态页面与接口（见下方部署）。

## 数据库接入（MySQL）

- **连接方式**：[database.ts](server/database.ts) 使用 `mysql2` 连接池访问 MySQL，包含连接超时、参数化查询和统一的错误码处理。`/api/server-status` 会附带 `database` 状态，也可以用 `GET /api/database-status` 单独检查。
- **监控页面**：状态监控页底部新增「数据库连接」卡片，显示连接状态、MySQL 版本、数据库名、账号、响应延迟、数据表数量以及是否使用 TLS 加密。
- **本地配置**：连接参数从项目根目录的 `.env.local` 读取（已被 `.gitignore` 忽略），字段模板见 `.env.example`：`DB_HOST`、`DB_PORT`、`DB_USER`、`DB_PASSWORD`、`DB_NAME`、`DB_SSL`、`DB_SSL_CA`、`DB_SSL_SERVER_NAME`、`DB_SSL_REJECT_UNAUTHORIZED`。生产部署时也可以用 systemd 环境变量提供这些值。
- **TLS**：远程 MySQL 的自签证书已保存为 `server/certs/mysql-ca.pem`，当前配置会校验证书并启用 TLS；服务器更换证书后需要同步更新 CA 证书和 `DB_SSL_SERVER_NAME`。不要把 `DB_SSL_REJECT_UNAUTHORIZED` 设为 `false` 作为长期方案。
- **后续业务查询**：在 `server/database.ts` 导出的 `queryDatabase()` / `executeDatabase()` / `withDatabaseTransaction()` 上继续写参数化 SQL（事务用法类似 Java 的 `@Transactional`）或接入 Prisma/Drizzle；不要向浏览器暴露可执行任意 SQL 的接口。当前 `app_db` 暂无业务表，因此页面会如实显示 0 张表。
- **安全建议**：MySQL 的 `developer@%` 目前可验证登录并有 `app_db` 全部权限，公网部署时建议把 3306 仅放行给后端服务器 IP，并按业务进一步收紧账号权限。

## 本地运行

需要 Node.js `^22.18.0` 或 `>=24.12.0`。

```sh
npm install
npm run dev
```

首次运行请先将 `.env.example` 复制为 `.env.local` 并填写 MySQL 连接信息；`.env.local` 不会进入 Git。

打开终端输出的本地地址（默认 `http://localhost:5173/`）；个人导航页可直接访问 `http://localhost:5173/#/guide`，状态监控页为 `http://localhost:5173/#/monitor`。开发模式的监控接口为 `http://localhost:5173/api/server-status`。

生产构建：

```sh
npm run build
npm run preview       # 仅本地预览；监控接口同样可用
npm run monitor       # 生产模式：同时提供 dist 静态资源与真实监控接口
```

`npm run monitor` 默认监听 `0.0.0.0:8787`，可通过 `PORT` 和 `HOST` 环境变量调整。若前端与监控接口分开部署，可在构建前设置 `VITE_MONITOR_API_URL` 指向返回相同 JSON 结构的接口地址。

## 部署

构建命令为 `npm run build`，发布目录为 `dist/`。项目已使用 hash 路由和相对资源路径（`base: './'`），因此构建结果可以放在任意域名、子目录或静态托管服务中，不需要额外的服务端重写规则。**注意：纯静态托管无法读取服务器性能**；状态监控页需要可用的 `/api/server-status` 接口，Linux 服务器上推荐直接运行 `npm run build && npm run monitor`（可用 Nginx 将 `/api/server-status` 与页面反向代理到 8787 端口），或者在构建前通过 `VITE_MONITOR_API_URL` 指定外部监控接口。

- **GitHub Pages**：执行 `npm run build`，将 `dist/` 发布到 Pages（例如 `gh-pages` 分支或 GitHub Actions 的 Pages workflow）。
- **Vercel / Netlify / Cloudflare Pages**：Build command 填 `npm run build`，Output directory 填 `dist`。
- **Linux 服务器（推荐）**：执行 `npm run build && npm run monitor`。该服务会同时托管 `dist/` 和 `/api/server-status`；默认端口 8787，可用 `PORT=... HOST=127.0.0.1 npm run monitor` 调整后交给 Nginx 反向代理。
- **Nginx / 对象存储 / 其他静态空间**：静态页面可上传 `dist/`，但监控数据需额外提供接口并通过 `VITE_MONITOR_API_URL` 接入。

## 目录

```text
src/
├── App.vue                       # 相册 / 个人导航 / 状态监控的 hash 路由
├── components/
│   ├── GalleryPanel.vue          # 面板、文案入场、图片缩放、鼠标光斑
│   └── StatusRing.vue            # 可访问的百分比环形进度条
├── composables/
│   └── useGalleryMusic.ts        # Web Audio 单次悬停配乐、缓存、音量与淡入淡出
├── config/
│   └── navigation.ts             # 导航分类、链接、搜索服务（改链接只需编辑此文件）
├── data/
│   └── gallery.ts                # 五组标题、文案、本地图片与配乐
├── views/
│   ├── NavigationHome.vue        # 个人导航首屏：时钟、搜索、分类封面与背景
│   └── MonitorHome.vue           # 状态监控：轮询、状态色、环形进度与主机信息
├── types/
│   └── serverStatus.ts           # 前后端共用的监控数据结构
└── assets/
    ├── main.css                  # 全局样式与站内重置
    ├── gallery/                  # 5 张本地化 WebP 影像
    ├── music/                    # 5 段本地配乐
    └── navigation/               # 5 张导航分类免费背景图

server/
├── database.ts                  # MySQL 连接池、数据库状态检查与参数化查询
├── systemMetrics.ts             # Linux 指标采集与 /api/server-status 处理
├── certs/mysql-ca.pem           # 当前 MySQL TLS CA 证书（公开证书，不含私钥）
└── monitor-server.ts            # 生产用静态资源 + 监控接口服务
```

## 素材与来源

- 设计 / 交互参考：[CodePen — Advanced Hover Expand Gallery](https://codepen.io/mr-zouraiz123/pen/BypVpVB)
- 作者公开源码：[zouraiz523/Advanced-Hover-Expand-Gallery](https://github.com/zouraiz523/Advanced-Hover-Expand-Gallery)
- 图片：第一、二、四张为原作品使用的 [Unsplash](https://unsplash.com/license) 照片；第三张「Travel」使用 `03-guide.webp`（由 `03-guide.jpg` 缩放并转为 WebP）；第五张「Dare」使用项目内的 `05-sports.webp`（由 `img.png` 无损转换）。
- 配乐：Explore、Travel、Achieve 三段为本项目用程序合成的原创循环音乐；第一张「Relax」和第五张「Dare」分别使用项目内的 `01-geography.mp3`、`05-sports.mp3`。
- 导航页背景：5 张来自 [Unsplash](https://unsplash.com/license) 的免费照片（`photo-1499750310107-5fef28a66643`、`photo-1461749280684-dccba630e2f6`、`photo-1561070791-2526d30994b5`、`photo-1492684223066-81342ee5ff30`、`photo-1558494949-ef010cbdcc31`），经裁切缩放后以 WebP 本地保存。
- 图标：界面图标使用 [Lucide](https://lucide.dev/)，品牌 logo 使用 [Simple Icons](https://simpleicons.org/)。
- 所有图片与配乐均已本地化到 `src/assets/`，页面运行时不请求外部资源。
