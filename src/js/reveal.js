// 入场动效，两种：
//   [data-enter]  首屏入场（目前只有首页 hero 的五个元素）：淡入 + 上移，按 --d 错峰。每个标签页只放一次——
//                 放过的那次写进 sessionStorage，之后 head 里的内联脚本会给 html 加 enter-done，首帧即完整显示。
//                 否则这个多页站点里每点一次首页都是「空纸 → 内容浮出」。
//   [data-reveal] 滚动入场：进入视口才显示。首屏内（含刷新 / 返回时滚动恢复到的位置）的元素在首帧前直接显示、
//                 不做过渡，否则每次开页都会先空一块再浮出来。
// 隐藏态只在 html.js 下生效；main.js 没能执行时内联脚本会到点去掉 .js。
const ENTER_KEY = 'bp-enter';

export function initReveal() {
  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 首屏入场 ----------
  const enter = document.querySelectorAll('[data-enter]');
  if (enter.length && !root.classList.contains('enter-done')) {
    try {
      sessionStorage.setItem(ENTER_KEY, '1');
    } catch (e) {
      /* 读不了会话存储（隐私模式等）：退回每次都放 */
    }
    // 先让隐藏态经过一次样式计算，再加 .is-in，过渡才会从隐藏态开始播；
    // 放过就立刻记账，中途点走也不会在下一页重放
    void root.offsetWidth;
    enter.forEach((el) => el.classList.add('is-in'));
  }

  // ---------- 滚动入场 ----------
  const els = document.querySelectorAll('[data-reveal]');
  if (!els.length) return;
  const show = (el, instant) => el.classList.add('is-in', ...(instant ? ['is-instant'] : []));

  if (!('IntersectionObserver' in window) || reduce) {
    els.forEach((el) => show(el, true));
    return;
  }

  // 加载时就在视口里的直接显示
  const vh = window.innerHeight || root.clientHeight;
  const pending = [];
  els.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.top < vh && r.bottom > 0) show(el, true);
    else pending.push(el);
  });
  if (!pending.length) return;

  // 第一批回调反映的是刚加载完时的位置（滚动恢复可能晚于脚本执行），这批也不做过渡；
  // 之后进入视口的才是读者滚到的，照常淡入
  let first = true;
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        show(entry.target, first);
        observer.unobserve(entry.target);
      });
      first = false;
    },
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
  );
  pending.forEach((el) => observer.observe(el));
}
