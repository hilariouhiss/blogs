// 「双链和标签」最后那三个数字：进屏时从 0 滚到最终值一次（设计文档 6.4）。
//
// 数字在 HTML 里本来就是最终值：没有脚本、读屏与打印拿到的都对。这里只在元素第一次进入
// 视口时把它从 0 数上去；prefers-reduced-motion: reduce 的用户直接看最终值，不滚。

const figures = [...document.querySelectorAll<HTMLElement>('.stats [data-count]')];
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

if (figures.length > 0 && !reduceMotion && 'IntersectionObserver' in window) {
  const values = new Map(figures.map((figure) => [figure, Number(figure.dataset.count ?? '0')]));
  const DURATION = 620;

  const roll = (figure: HTMLElement, target: number): void => {
    if (!Number.isFinite(target) || target === 0) return;
    const start = performance.now();
    const tick = (now: number): void => {
      const progress = Math.min(1, (now - start) / DURATION);
      // 先快后慢：1 - (1 - t)^3
      const eased = 1 - (1 - progress) ** 3;
      figure.textContent = String(Math.round(target * eased));
      if (progress < 1) requestAnimationFrame(tick);
      else figure.textContent = String(target);
    };
    figure.textContent = '0';
    requestAnimationFrame(tick);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        roll(entry.target as HTMLElement, values.get(entry.target as HTMLElement) ?? 0);
      }
    },
    { threshold: 0.6 },
  );

  for (const figure of figures) observer.observe(figure);
}
