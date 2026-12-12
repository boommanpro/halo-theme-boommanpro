// 站点导航：子菜单下拉。当前项的高亮在服务端按路径判定（见 modules/layout.html）。
export function initNavDrop() {
  const items = document.querySelectorAll('.nav-item');
  if (!items.length) return;
  const canHover = () => window.matchMedia('(hover: hover)').matches;
  const focusVisible = (el) => {
    try {
      return el.matches(':focus-visible');
    } catch (e) {
      return false;
    }
  };
  // 最近一次按下指针设备的时间：用来区分「键盘移入焦点」和「点按带来的焦点」
  let pointerAt = -1e9;
  document.addEventListener(
    'pointerdown',
    () => {
      pointerAt = performance.now();
    },
    true
  );
  let openItem = null;

  function place(drop, link) {
    const rect = link.getBoundingClientRect();
    // 靠近右边缘时左移，避免下拉被视口裁掉
    const left = Math.min(rect.left, window.innerWidth - drop.offsetWidth - 8);
    drop.style.left = Math.max(8, left) + 'px';
    drop.style.top = rect.bottom + 'px';
  }

  function open(item) {
    if (openItem === item) return;
    close();
    const drop = item.querySelector('.nav-drop');
    const link = item.querySelector('.nav-link');
    if (!drop || !link) return;
    place(drop, link);
    item.classList.add('is-open');
    link.setAttribute('aria-expanded', 'true');
    openItem = item;
  }

  function close(restoreFocus) {
    if (!openItem) return;
    const link = openItem.querySelector('.nav-link');
    openItem.classList.remove('is-open');
    if (link) {
      link.setAttribute('aria-expanded', 'false');
      if (restoreFocus) link.focus();
    }
    openItem = null;
  }

  items.forEach((item) => {
    const drop = item.querySelector('.nav-drop');
    const link = item.querySelector('.nav-link');
    if (!drop || !link) return;

    // 桌面：悬停展开
    item.addEventListener('mouseenter', () => {
      if (canHover()) open(item);
    });
    item.addEventListener('mouseleave', () => {
      if (canHover()) close();
    });

    // 触屏：首次点击展开，再次点击放行跳转
    link.addEventListener('click', (e) => {
      if (canHover()) return;
      if (openItem === item) return;
      e.preventDefault();
      open(item);
    });

    // 键盘：焦点落在菜单项内的链接上即展开，焦点离开整个菜单项即收起。
    // 触屏点按也会带来焦点，不算数（否则会跳过上面的「首次点击展开」）：
    // 优先看 :focus-visible，不支持它的浏览器再看焦点之前 500ms 内有没有按下指针设备
    item.addEventListener('focusin', (e) => {
      if (focusVisible(e.target) || performance.now() - pointerAt > 500) open(item);
    });
    item.addEventListener('focusout', (e) => {
      if (!item.contains(e.relatedTarget)) close();
    });
    link.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown') return;
      e.preventDefault();
      open(item);
      const first = drop.querySelector('a');
      if (first) first.focus();
    });
  });

  // 点击外部 / ESC / 滚动与缩放时收起
  document.addEventListener('click', (e) => {
    if (openItem && !openItem.contains(e.target)) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close(true);
  });
  window.addEventListener('scroll', () => close(), { passive: true });
  window.addEventListener('resize', () => close());
}
