// boommanpro · 纸与墨 —— 脚本入口
import './css/main.scss';
import { initTheme } from './js/theme.js';
import { initProgress } from './js/progress.js';
import { initReveal } from './js/reveal.js';
import { initHomeSkills } from './js/home.js';
import { initNavDrop } from './js/nav.js';
import { initToc } from './js/toc.js';
import { initHighlight } from './js/highlight.js';
import { initSearch } from './js/search.js';
import { initPicks } from './js/picks.js';
import { initCallouts } from './js/callout.js';
import { initCodeBlocks } from './js/codeblock.js';

// 3D 作者像：three.js 和模型都比较大，只有页面里真的有它（目前是首页的「关于」）才去加载
function initAvatar() {
  if (!document.getElementById('aboutAvatar')) return;
  import('./js/avatar.js')
    .then((avatar) => avatar.initAvatar())
    .catch(() => {
      /* 加载不了就保留静态作者像 */
    });
}

// 批注 + 评论区：只有文章页用得到，页面里有它们的位置才去加载
function initPostExtras() {
  if (!document.querySelector('.anno-pane, .cw-list')) return;
  import('./js/post-extras.js')
    .then((m) => m.initPostExtras())
    .catch(() => {
      /* 加载失败：正文照常可读，只是没有批注和评论 */
    });
}

// 告知 head 里的防闪烁脚本：主脚本已执行，入场动效可以接管（否则它会到点取消隐藏）
document.documentElement.dataset.jsReady = '1';

function boot() {
  // 顺序有意义（正文增强那段见下面的注释），但彼此不连坐：任何一个初始化抛错，
  // 后面的照常执行，正文始终可读——否则一处异常等于整页的交互全没
  [
    initTheme,
    initProgress,
    initReveal,
    initNavDrop,
    initHomeSkills,
    initToc,
    // 正文增强：提示组件和代码块先改 DOM，批注再按改完后的正文定位段落
    initCallouts,
    initCodeBlocks,
    initHighlight,
    initPostExtras,
    initSearch,
    initPicks,
    initAvatar
  ].forEach((init) => {
    try {
      init();
    } catch (e) {
      console.error('[theme] init failed:', init.name, e);
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
