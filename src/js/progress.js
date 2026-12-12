// 阅读进度条 + 返回顶部
export function initProgress() {
  const bar = document.getElementById('progressBar');
  const topBtn = document.getElementById('backToTop');
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ticking = false;
  let lastY = 0;

  function update() {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    if (bar) {
      bar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + '%';
    }
    if (topBtn) {
      topBtn.classList.toggle('is-show', h.scrollTop > 400);
      // 向下阅读时收起，往回滚才出现（手机端由样式表接管显示）
      if (Math.abs(h.scrollTop - lastY) >= 6) {
        root.classList.toggle('bt-hide', h.scrollTop > lastY);
        lastY = h.scrollTop;
      }
    }
    ticking = false;
  }

  const schedule = () => {
    if (!ticking) {
      requestAnimationFrame(update);
      ticking = true;
    }
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();

  if (topBtn) {
    topBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }
}
