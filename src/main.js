// 轻量交互：键盘导航与减少动效偏好。
(() => {
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    document.documentElement.style.setProperty("--sepia", "none");
  }

  // 在详情页按左右方向键可在同专题照片间切换（若存在专题导航链接）。
  const prev = document.querySelector("a[data-nav='prev']");
  const next = document.querySelector("a[data-nav='next']");
  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" && prev) prev.click();
    if (e.key === "ArrowRight" && next) next.click();
  });
})();
