// 文章页才需要的脚本：批注 + 评论区（含页签）。由 main.js 按需加载
import { initAnnotate } from './annotate.js';
import { initComments, initCommentTabs, initWidgetCount } from './comments.js';

export function initPostExtras() {
  initAnnotate();
  initComments();
  initCommentTabs();
  initWidgetCount();
}
