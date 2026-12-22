// 拾贝：按标签筛选链接卡片，随机回顾一条。
// 卡片、标签胶囊都在服务端排好（见 modules/picks.html），这里只做显隐，不改地址栏：
// 没有脚本时筛选条不显示，卡片全部可见。
export function initPicks() {
  const root = document.querySelector('[data-picks]');
  if (!root) return;

  const toolbar = root.querySelector('[data-picks-toolbar]');
  const live = root.querySelector('[data-picks-live]');
  const random = root.querySelector('[data-picks-random]');
  const cards = Array.from(root.querySelectorAll('.picks-card'));
  if (!toolbar || !cards.length) return;

  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tagsOf = (card) => (card.dataset.tags || '').split(',').filter(Boolean);
  const say = (text) => {
    if (live) live.textContent = text;
  };

  // tag 为空字符串时是「全部」。卡片上的 data-tags 是这篇文章的标签名，和胶囊上的 data-filter 对应
  function apply(tag) {
    let shown = 0;
    cards.forEach((card) => {
      const hit = !tag || tagsOf(card).includes(tag);
      card.hidden = !hit;
      if (hit) shown += 1;
    });
    // 当前筛选用 aria-pressed 标出来：筛选条上的胶囊和各卡片里的同名标签一起亮
    root.querySelectorAll('[data-filter]').forEach((el) => {
      el.setAttribute('aria-pressed', (el.dataset.filter || '') === tag ? 'true' : 'false');
    });
    say(tag ? `已按标签筛选，显示 ${shown} 条` : `已显示全部 ${shown} 条`);
  }

  // 随机回顾：在当前显示着的卡片里挑一张（正在筛选时就只在筛出来的里面挑），滚到屏幕中间并描一圈边
  let lastPick = null;
  let pickTimer = 0;
  function review() {
    const pool = cards.filter((card) => !card.hidden);
    if (!pool.length) return;
    let card = pool[Math.floor(Math.random() * pool.length)];
    // 不连续两次抽到同一张
    if (pool.length > 1 && card === lastPick) card = pool[(pool.indexOf(card) + 1) % pool.length];
    lastPick = card;
    cards.forEach((c) => c.classList.remove('is-picked'));
    card.classList.add('is-picked');
    clearTimeout(pickTimer);
    pickTimer = setTimeout(() => card.classList.remove('is-picked'), 4000);
    card.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    const title = card.querySelector('.picks-title');
    say(title ? `随机回顾：${title.textContent.trim()}` : '已定位到一条收藏');
  }

  // 胶囊和卡片里的标签在模板里是 span（没有脚本时它们本来就是普通文字），这里补成可以点、可以用键盘操作的按钮
  function press(el, handler) {
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.addEventListener('click', handler);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handler();
      }
    });
  }

  root.querySelectorAll('[data-filter]').forEach((el) => {
    press(el, () => apply(el.dataset.filter || ''));
  });
  if (random) random.addEventListener('click', review);

  toolbar.hidden = false;
}
