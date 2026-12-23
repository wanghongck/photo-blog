# 拾光 · 摄影集（photo-blog）

纯静态个人摄影博客：多尺寸 WebP/JPEG 图片管线、**拍摄参数展示**、胶片复古展示层。从零搭建，不依赖前端框架。

## 特性

- 零框架、零运行时：构建期生成纯静态 HTML/CSS/JS，可部署到任意静态托管
- 图片管线（sharp）：每张原图生成 400 / 800 / 1200 / 2400w 多档，WebP + JPEG 双格式，`<picture>` 优先 WebP、回退 JPEG，附 LQIP 背景占位
- **拍摄参数展示**：详情页展示相机、镜头、光圈、快门、ISO、焦距、拍摄日期；自动读取图片 EXIF，也可在 `data/photos.json` 手工覆盖
- 胶片复古视觉：暗房噪点、渐晕、sepia 褪色、拍立得卡片微倾斜与悬停回正
- 页面：首页 CSS 瀑布流、照片详情（书信体排版 + 参数区）、专题页、404

## 目录

```
├── data/photos.json     # 内容：站点信息、照片、专题
├── originals/           # 原始照片
├── scripts/build.mjs    # 构建：图片管线 + EXIF + 生成页面 → dist/
├── scripts/serve.mjs    # 本地预览
├── src/styles.css       # 样式
├── src/main.js          # 轻量交互
└── dist/                # 构建产物（gitignore，部署时生成）
```

## 开发

需要 Node.js 20+。

```bash
npm install
npm run build     # 生成 dist/
npm run dev       # 本地预览 http://localhost:4321
```

## 添加照片

1. 把原图放入 `originals/`
2. 在 `data/photos.json` 的 `photos` 里加一条记录（`slug`、`title`、`image`、`date`、`location`、`story`、`album`、`camera`、`lens` 等）
3. `npm run build` 重新构建

## 部署

`npm run build` 后把 `dist/` 目录部署到 EdgeOne Makers 等任意静态托管即可。
