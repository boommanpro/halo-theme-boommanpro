// 代码高亮：highlight.js（常用语言子集），按需加载。
// 启用了代码高亮插件（页面上出现 <shiki-code>）时交给插件处理，不再重复加载。
export function initHighlight() {
  const content = document.querySelector('.post-content');
  if (!content || content.querySelector('shiki-code')) return;
  const blocks = content.querySelectorAll('pre code');
  if (!blocks.length) return;

  import('highlight.js/lib/common')
    .then(({ default: hljs }) => {
      blocks.forEach((block) => {
        try {
          hljs.highlightElement(block);
        } catch (e) {
          /* ignore */
        }
      });
    })
    .catch(() => {
      /* 高亮库加载失败时保留纯文本代码块 */
    });
}
