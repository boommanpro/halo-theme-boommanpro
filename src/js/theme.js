// 主题切换（亮/暗）。首帧的防闪烁脚本内联在模板 head 中，这里负责切换与跟随系统。
const STORAGE_KEY = 'bp-theme';

function readStored() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return null;
  }
}

function apply(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  // 搜索、评论、代码高亮等插件按 data-color-scheme 判断深浅色，与主题状态保持一致
  root.setAttribute('data-color-scheme', theme);
  const toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
  }
}

export function initTheme() {
  const root = document.documentElement;
  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');

  const toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      root.classList.add('theme-anim');
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch (e) {
        /* ignore */
      }
      setTimeout(() => root.classList.remove('theme-anim'), 450);
    });
  }

  // 没有手动选择过时，跟随系统的深浅色变化
  const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  const stored = readStored();
  if (mq && stored !== 'dark' && stored !== 'light') {
    const onChange = (e) => apply(e.matches ? 'dark' : 'light');
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
    } else if (mq.addListener) {
      mq.addListener(onChange);
    }
  }
}
