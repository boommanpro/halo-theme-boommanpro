// ④ 提示组件：GitHub Alerts 写法
//   > [!NOTE]      提示
//   > [!TIP]       建议
//   > [!IMPORTANT] 重要
//   > [!WARNING]   注意
//   > [!CAUTION]   警告
//   > [!NOTE]-     默认收起（点标题展开）
// Halo 的编辑器不认识这种写法，渲染出来是普通引用块、第一段以 [!NOTE] 开头，这里把它就地换成提示组件。
// 没有脚本时它仍是引用块，可读性不受影响。

const TYPES = {
  note: { zh: '提示', icon: 'M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  tip: { zh: '建议', icon: 'M9.669 17.669a8.25 8.25 0 014.662 0M12 3v1.5m6.364 1.136l-1.06 1.06M21 12h-1.5M4.5 12H3m3.864-5.136l-1.06-1.06M7.5 14.25l-1.5 3M9.75 14.25l-.75 1.5M12 14.25v3m2.25-3l.75 1.5m-6-7.5a4.5 4.5 0 119 0 4.5 4.5 0 01-9 0z' },
  important: { zh: '重要', icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.008v.008H12v-.008z' },
  warning: { zh: '注意', icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.008v.008H12v-.008z' },
  caution: { zh: '警告', icon: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.008v.008H12v-.008z' },
};
// 与警示三角区分：警告用八边形
TYPES.caution.icon = 'M9.348 3.037H6.282a1.5 1.5 0 00-1.06.44L2.477 6.22a1.5 1.5 0 00-.44 1.06v3.072a1.5 1.5 0 00.44 1.06l7.72 7.72a1.5 1.5 0 002.122 0l4.743-4.743a1.5 1.5 0 000-2.122l-7.72-7.72a1.5 1.5 0 00-1.06-.44zM7.5 8.25v.008m0 4.492v.008M10.5 8.25v.008m0 4.492v.008M12 10.5h.008v.008H12V10.5z';

const MARKER = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](-)?(?=\s|$)/i;

export function initCallouts() {
  const content = document.querySelector('.post-content');
  if (!content || document.body.dataset.callouts === 'off') return;
  content.querySelectorAll('blockquote').forEach((bq) => {
    if (bq.closest('.callout')) return;
    const first = bq.firstElementChild;
    if (!first || first.tagName !== 'P') return;
    const node = first.firstChild;
    if (!node || node.nodeType !== 3) return;
    const m = node.data.match(MARKER);
    if (!m) return;

    // 去掉标记行
    node.data = node.data.slice(m[0].length).replace(/^\s*\n/, '');
    if (!node.data.trim()) node.remove();
    if (!first.hasChildNodes()) first.remove();

    const type = m[1].toLowerCase();
    const folded = !!m[2];
    const t = TYPES[type];
    bq.className = 'callout callout--' + type + (folded ? ' is-folded' : '');
    bq.dataset.callout = type;
    const label = document.createElement('div');
    label.className = 'callout-label';
    label.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${t.icon}"/></svg><span class="cl-zh">${t.zh}</span><span class="cl-en">${m[1].toUpperCase()}</span>${folded ? '<span class="cl-caret" aria-hidden="true">▾</span>' : ''}`;
    if (folded) {
      label.setAttribute('role', 'button');
      label.tabIndex = 0;
      label.setAttribute('aria-expanded', 'false');
      const toggle = () => {
        const off = bq.classList.toggle('is-folded');
        label.setAttribute('aria-expanded', String(!off));
      };
      label.addEventListener('click', toggle);
      label.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    }
    bq.prepend(label);
  });
}
