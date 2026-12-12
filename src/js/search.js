// 站内搜索：调用「搜索组件」插件（PluginSearchWidget）提供的弹窗。
// 插件只负责注入脚本与样式，不会自动绑定任何入口，需要主题自己放一个按钮。
// 插件脚本晚于本模块执行，所以 SearchWidget 只能在点击时再去取。
export function initSearch() {
  const button = document.getElementById('navSearch');
  if (!button) return;

  const open = () => {
    const widget = window.SearchWidget;
    if (widget && typeof widget.open === 'function') widget.open();
  };

  button.addEventListener('click', open);
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      open();
    }
  });
}
