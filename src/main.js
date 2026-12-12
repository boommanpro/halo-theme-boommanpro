// boommanpro · 纸与墨 —— 脚本入口
import './css/main.scss';
import { initTheme } from './js/theme.js';
import { initProgress } from './js/progress.js';
import { initReveal } from './js/reveal.js';
import { initNavSpy, initHomeSkills } from './js/home.js';
import { initNavDrop } from './js/nav.js';
import { initToc } from './js/toc.js';
import { initHighlight } from './js/highlight.js';
import { initSearch } from './js/search.js';

// 告知 head 里的防闪烁脚本：主脚本已执行，入场动效可以接管（否则它会到点取消隐藏）
document.documentElement.dataset.jsReady = '1';

function boot() {
  initTheme();
  initProgress();
  initReveal();
  initNavDrop();
  initNavSpy();
  initHomeSkills();
  initToc();
  initHighlight();
  initSearch();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
