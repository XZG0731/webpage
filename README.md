# Advanced Hover Expand Gallery

把 [mr-zouraiz123 的 CodePen 作品](https://codepen.io/mr-zouraiz123/pen/BypVpVB) 用 **Vue 3 + Vite** 重新实现为可直接运行的导航页：五幅全屏影像、手风琴式悬停展开、点击锁定、模糊背景切换和跟随鼠标的光斑。

## 交互

- **悬停预览**：鼠标移入任意面板，面板按 `5:1` 的比例平滑展开，文案依次浮现，背景同步交叉淡入。
- **点击锁定**：点击面板后锁定为当前选择；鼠标移到其他面板仍可预览，移出后回到已锁定面板。
- **鼠标光斑**：面板内的柔光跟随指针，即使面板正在展开，光斑也保持在指针下方。
- **键盘操作**：`Tab` 聚焦面板，`←` / `→` / `↑` / `↓` 切换预览，`Home` / `End` 跳到首尾，`Enter` / `Space` 选定。
- **触屏操作**：点击 / 轻触面板即可选中并展开；竖屏自动切换为纵向手风琴，横屏保持横向布局。
- **无障碍**：使用原生 `button`、`aria-pressed`、描述性 `aria-label`、屏幕阅读器操作说明和选中播报；支持 `prefers-reduced-motion`。

## 本地运行

```sh
npm install
npm run dev
```

生产构建：

```sh
npm run build
npm run preview
```

## 目录

```text
src/
├── App.vue                       # 状态、选中 / 悬停 / 键盘预览、背景
├── components/
│   └── GalleryPanel.vue          # 面板、文案入场、图片缩放、鼠标光斑
├── data/
│   └── gallery.ts                # 五组标题、文案与本地图片
└── assets/
    ├── main.css                  # 全局样式与站内重置
    └── gallery/                  # 5 张本地化 WebP 影像
```

## 素材与来源

- 设计 / 交互参考：[CodePen — Advanced Hover Expand Gallery](https://codepen.io/mr-zouraiz123/pen/BypVpVB)
- 作者公开源码：[zouraiz523/Advanced-Hover-Expand-Gallery](https://github.com/zouraiz523/Advanced-Hover-Expand-Gallery)
- 图片：前四张为原作品使用的 [Unsplash](https://unsplash.com/license) 照片；第五张「Dare」为 [Michael Jordan](https://commons.wikimedia.org/wiki/File:Michael_Jordan.jpg)，摄影：Joshua Massel，[CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)，已缩放并转换为 WebP。
- 所有图片均已本地化到 `src/assets/gallery/`，页面运行时不请求外部图床。
