import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import exifReader from "exif-reader";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const ORIGINALS = path.join(ROOT, "originals");
const SRC = path.join(ROOT, "src");
const DIST = path.join(ROOT, "dist");

const WIDTHS = [400, 800, 1200, 2400];
const FORMATS = ["webp", "jpg"];

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(s) {
  return escapeHtml(s).replaceAll("'", "&#39;");
}

/** 从图片读取 EXIF；解析失败或文件无 EXIF 时返回空对象。 */
async function readExif(file) {
  try {
    const meta = await sharp(file).metadata();
    if (!meta.exif) return {};
    let exif;
    try {
      exif = exifReader(meta.exif);
    } catch {
      return {};
    }
    const photo = exif?.Photo ?? {};
    const image = exif?.Image ?? {};
    return {
      camera: image.Model ? `${image.Make ?? ""} ${image.Model}`.trim() : "",
      lens: exif?.LensModel ?? "",
      aperture: formatAperture(photo.FNumber),
      shutter: formatShutter(photo.ExposureTime),
      iso: photo.ISOSpeedRatings != null ? `ISO ${photo.ISOSpeedRatings}` : "",
      focalLength: formatFocal(photo.FocalLength),
      date: photo.DateTimeOriginal ? toDateString(photo.DateTimeOriginal) : "",
    };
  } catch {
    return {};
  }
}

function formatAperture(v) {
  if (v == null || Number.isNaN(v)) return "";
  const n = Number(v);
  return `f/${Number.isInteger(n) ? n : n.toFixed(1)}`;
}

function formatShutter(v) {
  if (v == null || Number.isNaN(v)) return "";
  const n = Number(v);
  if (n >= 1) return `${n}s`;
  return `1/${Math.round(1 / n)}s`;
}

function formatFocal(v) {
  if (v == null || Number.isNaN(v)) return "";
  return `${Math.round(Number(v))}mm`;
}

function toDateString(d) {
  if (d instanceof Date && !Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return String(d);
}

/** 合并 JSON 声明的参数与真实 EXIF，JSON 优先（便于手工覆盖），其余用 EXIF。 */
function mergeParams(photo, exif) {
  return {
    camera: photo.camera || exif.camera || "",
    lens: photo.lens || exif.lens || "",
    aperture: photo.aperture || exif.aperture || "",
    shutter: photo.shutter || exif.shutter || "",
    iso: photo.iso || exif.iso || "",
    focalLength: photo.focalLength || exif.focalLength || "",
    date: photo.date || exif.date || "",
  };
}

function paramRows(params) {
  const items = [
    ["相机", params.camera],
    ["镜头", params.lens],
    ["光圈", params.aperture],
    ["快门", params.shutter],
    ["ISO", params.iso],
    ["焦距", params.focalLength],
    ["拍摄日期", params.date],
  ].filter(([, v]) => v);
  return items;
}

function paramListHtml(rows) {
  if (rows.length === 0) return "";
  return `<dl class="exif">${rows
    .map(([k, v]) => `<div class="exif-row"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`)
    .join("")}</dl>`;
}

async function buildImages(photo, site, albums) {
  const src = path.join(ORIGINALS, photo.image);
  if (!fs.existsSync(src)) {
    throw new Error(`找不到原图：originals/${photo.image}`);
  }
  const meta = await sharp(src).metadata();
  const maxWidth = Math.min(meta.width ?? 2400, 2400);
  const imgDir = path.join(DIST, "images");
  ensureDir(imgDir);

  const outputs = {};
  for (const w of WIDTHS) {
    if (w > maxWidth && w !== WIDTHS[0]) continue;
    for (const fmt of FORMATS) {
      const out = path.join(imgDir, `${photo.slug}-${w}w.${fmt}`);
      const pipeline = sharp(src).resize({ width: w, withoutEnlargement: true });
      if (fmt === "webp") await pipeline.webp({ quality: 80 }).toFile(out);
      else await pipeline.jpeg({ quality: 82, mozjpeg: true }).toFile(out);
    }
    outputs[w] = `${photo.slug}-${w}w`;
  }

  // 生成一张较小的 LQIP 用于背景占位
  const lqipPath = path.join(imgDir, `${photo.slug}-lqip.jpg`);
  const lqip = await sharp(src).resize({ width: 24 }).jpeg({ quality: 40 }).toBuffer();
  fs.writeFileSync(lqipPath, lqip);

  return {
    slug: photo.slug,
    widths: outputs,
    lqip: `data:image/jpeg;base64,${lqip.toString("base64")}`,
  };
}

function srcsetHtml(slug, widths, ext) {
  return Object.keys(widths)
    .map((w) => `/images/${slug}-${w}w.${ext} ${w}w`)
    .join(", ");
}

/** <picture>：优先 WebP，回退 JPEG。 */
function pictureHtml(slug, info, { sizes, alt, classes = "", loading = "lazy", fetchpriority = "" }) {
  const widths = info.widths;
  const keys = Object.keys(widths).map(Number);
  const smallest = Math.min(...keys);
  return `<picture>
    <source type="image/webp" srcset="${srcsetHtml(slug, widths, "webp")}" sizes="${sizes}" />
    <img class="${classes}" src="/images/${slug}-${smallest}w.jpg"
         srcset="${srcsetHtml(slug, widths, "jpg")}" sizes="${sizes}"
         alt="${escapeAttr(alt)}" ${loading ? `loading="${loading}"` : ""} ${fetchpriority ? `fetchpriority="${fetchpriority}"` : ""} decoding="async" />
  </picture>`;
}

function photoHref(photo) {
  return `/photo/${photo.slug}.html`;
}

function layout({ site, title, content, bodyClass = "" }) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeAttr(site.description)}" />
  <link rel="stylesheet" href="/styles.css" />
</head>
<body class="${bodyClass}">
  <header class="site-header">
    <a class="brand" href="/">
      <span class="brand-mark">拾光</span>
      <span class="brand-sub">${escapeHtml(site.subtitle)}</span>
    </a>
    <nav>
      <a href="/">全部</a>
      <a href="/albums.html">专题</a>
    </nav>
  </header>
  <main>${content}</main>
  <footer class="site-footer">
    <p>${escapeHtml(site.title)} — ${escapeHtml(site.description)}</p>
    <p class="footer-hint">纯静态 · 图片多尺寸 WebP/JPEG · 拍摄参数展示</p>
  </footer>
  <script src="/main.js" defer></script>
</body>
</html>`;
}

function galleryCard(photo, info) {
  const w = Object.keys(info.widths).map(Number);
  const small = Math.min(...w);
  const mid = w.includes(800) ? 800 : small;
  return `<a class="card" href="${photoHref(photo)}">
    <div class="card-photo" style="background-image:url('${info.lqip}')">
      ${pictureHtml(photo.slug, info, { sizes: "(max-width: 700px) 90vw, 30vw", alt: photo.title })}
    </div>
    <div class="card-body">
      <h3>${escapeHtml(photo.title)}</h3>
      <p class="card-meta">${escapeHtml(photo.location || "")}${photo.date ? " · " + escapeHtml(photo.date) : ""}</p>
    </div>
  </a>`;
}

export async function build() {
  const photosData = readJson("photos.json");
  const site = photosData.site;
  const photos = photosData.photos;
  const albums = photosData.albums || [];

  // 清空构建输出
  fs.rmSync(DIST, { recursive: true, force: true });
  ensureDir(DIST);
  fs.copyFileSync(path.join(SRC, "styles.css"), path.join(DIST, "styles.css"));
  fs.copyFileSync(path.join(SRC, "main.js"), path.join(DIST, "main.js"));

  // 图片 + 参数
  const infos = {};
  const exifMap = {};
  for (const photo of photos) {
    const exif = await readExif(path.join(ORIGINALS, photo.image));
    exifMap[photo.slug] = mergeParams(photo, exif);
    infos[photo.slug] = await buildImages(photo, site, albums);
  }

  // 首页
  const cards = photos.map((p) => galleryCard(p, infos[p.slug])).join("\n");
  fs.writeFileSync(
    path.join(DIST, "index.html"),
    layout({ site, title: `${site.title}`, content: `<section class="intro"><h1>${escapeHtml(site.title)}</h1><p>${escapeHtml(site.subtitle)}</p></section><div class="masonry">${cards}</div>` })
  );

  // 照片详情页
  for (const photo of photos) {
    const info = infos[photo.slug];
    const params = paramRows(exifMap[photo.slug]);
    const w = Object.keys(info.widths).map(Number);
    const mid = w.includes(800) ? 800 : Math.min(...w);
    const big = Math.max(...w);
    const content = `
      <article class="photo-detail">
        <a class="back" href="/">← 返回</a>
        <h1>${escapeHtml(photo.title)}</h1>
        <p class="detail-meta">${escapeHtml(photo.location || "")}${photo.date ? " · " + escapeHtml(photo.date) : ""}</p>
        <figure>
          ${pictureHtml(photo.slug, info, { sizes: "90vw", alt: photo.title, classes: "detail-img", loading: "", fetchpriority: "high" })}
        </figure>
        <section class="params">
          <h2>拍摄参数</h2>
          ${paramListHtml(params) || "<p class='no-exif'>这张照片没有可读的拍摄参数。</p>"}
        </section>
        <section class="letter">
          <p class="letter-salutation">见字如晤：</p>
          ${String(photo.story || "")
            .split(/\n{2,}/)
            .map((para) => `<p>${escapeHtml(para)}</p>`)
            .join("")}
          <p class="letter-sign">— ${escapeHtml(site.author)}</p>
        </section>
      </article>`;
    ensureDir(path.join(DIST, "photo"));
    fs.writeFileSync(path.join(DIST, "photo", `${photo.slug}.html`), layout({ site, title: `${photo.title} — ${site.title}`, content, bodyClass: "photo-page" }));
  }

  // 专题页
  const albumCards = albums
    .map((a) => {
      const cover = photos.find((p) => p.album === a.slug) || photos[0];
      const info = infos[cover.slug];
      const min = Math.min(...Object.keys(info.widths).map(Number));
      return `<a class="album-card" href="/album/${a.slug}.html">
        <div class="album-cover"><img src="/images/${cover.slug}-${min}w.jpg" alt="${escapeAttr(a.title)}" loading="lazy" /></div>
        <h3>${escapeHtml(a.title)}</h3>
        <p>${escapeHtml(a.description || "")}</p>
      </a>`;
    })
    .join("\n");
  ensureDir(path.join(DIST, "album"));
  fs.writeFileSync(
    path.join(DIST, "albums.html"),
    layout({ site, title: `专题 — ${site.title}`, content: `<section class="intro"><h1>专题</h1></section><div class="album-grid">${albumCards}</div>` })
  );
  for (const a of albums) {
    const list = photos.filter((p) => p.album === a.slug).map((p) => galleryCard(p, infos[p.slug])).join("\n");
    fs.writeFileSync(
      path.join(DIST, "album", `${a.slug}.html`),
      layout({ site, title: `${a.title} — ${site.title}`, content: `<section class="intro"><a class="back" href="/albums.html">← 专题</a><h1>${escapeHtml(a.title)}</h1><p>${escapeHtml(a.description || "")}</p></section><div class="masonry">${list}</div>` })
    );
  }

  // 404
  fs.writeFileSync(
    path.join(DIST, "404.html"),
    layout({ site, title: `404 — ${site.title}`, content: `<section class="intro"><h1>404</h1><p>这一页没有光。</p><a class="back" href="/">回到首页</a></section>` })
  );

  console.log(`✓ 构建完成：${photos.length} 张照片，输出到 ${DIST}`);
}

const isMain = (() => {
  try {
    return path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isMain) {
  build().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
