// ② 批注：Word 式右侧批注栏
//
// 批注是 Halo 评论（subject 见 comments.js），锚点写在 raw 首行：
//   @@anno:{"v":1,"b":段落下标,"s":起点,"e":终点,"q":"原句","p":"前文","x":"后文"}
// 段落下标按正文里所有「文字块」（p / li / 标题 / 单元格）的文档顺序编号。
// 文章改过之后先按 s/e 校验原句，对不上再在本段、全文里找原句，找不到就只在「全文批注」页签里列出来。
import { afterPost, ANCHOR_PREFIX, buildReplyForm, contentHtml, createApi, createColoring, escapeHtml, identityHtml, itemHtml, loadIdentity, loadSession, repliesHtml, replyAct, replyTree, submitForm, watchInvalid } from './comments.js';

const GROUP = 'theme.halo.boommanpro';
const KIND = 'PostAnnotation';
const BLOCK_SEL = 'p, li, h2, h3, h4, h5, h6, td, th, dd, dt, figcaption';
const SKIP_SEL = 'pre, shiki-code, script, style, .cb, .anno-pane, .anno-drawer';
const QUOTE_MAX = 400;
// 「已解决」记在批注这条评论的 metadata.annotations 上，值是解决时间；只有作者能改
const SOLVED_KEY = 'theme.halo.boommanpro/resolved';

const textOf = (el) => el.textContent;

// 正文里的文字块：按文档顺序，取每个文字节点最近的块级祖先
function collectBlocks(content) {
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const set = new Set();
  const list = [];
  let n;
  while ((n = walker.nextNode())) {
    if (!n.data.trim()) continue;
    // 跳过代码块等区域里的文字（看文字节点自己的祖先，而不只是它所在的块）
    if (n.parentElement && n.parentElement.closest(SKIP_SEL)) continue;
    const blk = n.parentElement && n.parentElement.closest(BLOCK_SEL);
    if (!blk || !content.contains(blk) || blk.closest(SKIP_SEL) || set.has(blk)) continue;
    set.add(blk);
    list.push(blk);
  }
  return list;
}

// 节点内某个位置在块文本里的下标
function offsetIn(blk, node, o) {
  const walker = document.createTreeWalker(blk, NodeFilter.SHOW_TEXT);
  let pos = 0;
  let n;
  while ((n = walker.nextNode())) {
    if (n === node) return pos + o;
    pos += n.data.length;
  }
  return -1;
}

// 把块文本里 [s, e) 的文字包进 <mark>；跨行内元素时会被分成多段，每段都由 mk() 造
function wrapRange(blk, s, e, mk) {
  const walker = document.createTreeWalker(blk, NodeFilter.SHOW_TEXT);
  const parts = [];
  let pos = 0;
  let n;
  while ((n = walker.nextNode())) {
    const len = n.data.length;
    const ns = pos;
    const ne = pos + len;
    pos = ne;
    if (ne <= s || ns >= e) continue;
    parts.push([n, Math.max(s, ns) - ns, Math.min(e, ne) - ns]);
  }
  const out = [];
  parts.forEach(([node, a, b]) => {
    let t = node;
    if (a > 0) t = t.splitText(a);
    if (b - a < t.data.length) t.splitText(b - a);
    const mark = mk();
    t.parentNode.insertBefore(mark, t);
    mark.appendChild(t);
    out.push(mark);
  });
  return out;
}

// 解开 <mark>
function unwrap(marks) {
  marks.forEach((m) => {
    const parent = m.parentNode;
    if (!parent) return;
    while (m.firstChild) parent.insertBefore(m.firstChild, m);
    m.remove();
  });
}

function parseAnchor(raw) {
  if (!raw || !raw.startsWith(ANCHOR_PREFIX)) return null;
  const line = raw.slice(ANCHOR_PREFIX.length).split('\n', 1)[0];
  try {
    const a = JSON.parse(line);
    return a && Number.isInteger(a.b) ? a : null;
  } catch (e) {
    return null;
  }
}

// 按锚点找回位置
function resolveAnchor(a, blocks) {
  const blk = blocks[a.b];
  if (!blk) return null;
  const t = textOf(blk);
  if (Number.isInteger(a.s) && Number.isInteger(a.e) && a.e > a.s && t.slice(a.s, a.e) === a.q) return { blk, s: a.s, e: a.e };
  // 文章改过：本段里原句只出现一次就直接用它
  const i = t.indexOf(a.q);
  if (a.q && i >= 0 && t.indexOf(a.q, i + 1) < 0) return { blk, s: i, e: i + a.q.length };
  // 再到全文里找，带前后文的优先
  let best = null;
  let found = 0;
  blocks.forEach((b) => {
    const bt = textOf(b);
    let j = bt.indexOf(a.q);
    while (j >= 0) {
      found += 1;
      const okP = !a.p || bt.slice(j - a.p.length, j) === a.p;
      const okX = !a.x || bt.slice(j + a.q.length, j + a.q.length + a.x.length) === a.x;
      const score = (okP ? 2 : 0) + (okX ? 1 : 0);
      if (!best || score > best.score) best = { blk: b, s: j, e: j + a.q.length, score };
      j = bt.indexOf(a.q, j + 1);
    }
  });
  if (best && (best.score >= 1 || found === 1)) return best;
  return null;
}

export async function initAnnotate() {
  const pane = document.getElementById('annoPane');
  const content = document.querySelector('.post-content');
  if (!pane || !content) return;

  const cfg = pane.dataset;
  const api = createApi({ group: GROUP, kind: KIND, name: cfg.post });
  const coloring = createColoring(cfg.author || '', cfg.authorAvatar || '');
  const body = pane.querySelector('.anno-pane-body');
  const moreBtn = pane.querySelector('.anno-more');
  const drawer = document.getElementById('annoDrawer');
  const backdrop = document.getElementById('annoBackdrop');
  const fab = document.getElementById('annoFab');
  const summary = document.getElementById('annoSummary');
  const blocks = collectBlocks(content);

  const session = await loadSession();
  const threads = new Map(); // commentName -> thread
  let order = []; // 卡片顺序：按所评段落的位置
  let page = 1;
  let hasNext = false;
  let draft = null; // { card, marks, naturalTop, anchor }
  // 抽屉打开前的焦点：关闭时还回去（键盘 / 读屏用户不会「消失」在背景里）
  let drawerReturnFocus = null;
  let activeId = null;
  let resizeTimer = null;
  let showSolved = false; // 右栏顶部「未解决 / 全部」
  // 只有文章作者（按用户名比对）登录着，才给「解决」按钮
  const canSolve = !!(session.user && cfg.authorName && session.user.metadata.name === cfg.authorName);
  const isSolved = (th) => !!(th.comment.metadata.annotations && th.comment.metadata.annotations[SOLVED_KEY]);

  const isPane = () => getComputedStyle(pane).display !== 'none';
  const LOST = 1e9; // 找不到对应正文时的排序用位置
  const marksOf = (id) => content.querySelectorAll(`.anno[data-anno="${CSS.escape(id)}"]`);
  const cardOf = (id) => pane.querySelector(`.anno-card[data-anno="${CSS.escape(id)}"]`);
  const ownerOf = (c) => (c.spec && c.spec.owner) || c.owner || {};

  // ---------- 取数据 ----------
  async function load(reset) {
    if (reset) page = 1;
    const data = await api.list(page, 50, true, 10);
    hasNext = !!data.hasNext;
    (data.items || []).forEach((c) => {
      const name = c.metadata.name;
      if (threads.has(name)) threads.get(name).comment = c;
      else threads.set(name, { comment: c, anchor: parseAnchor(c.spec.raw), marks: [], el: null, color: null });
    });
    resolveAll();
    renderAll();
  }

  // 解锚点、分颜色、画下划线。每次都整体重做（量很小），这样颜色能按正文里的先后顺序分
  function resolveAll() {
    threads.forEach((th) => {
      unwrap(th.marks);
      th.marks = [];
      th.solved = isSolved(th);
      th.resolved = th.anchor ? resolveAnchor(th.anchor, blocks) : null;
    });
    // 卡片顺序：按所评段落的位置，同一段里先发的在前
    order = [...threads.values()].sort((a, b) => {
      const ia = a.resolved ? blocks.indexOf(a.resolved.blk) : 1e9;
      const ib = b.resolved ? blocks.indexOf(b.resolved.blk) : 1e9;
      return ia - ib || (a.comment.spec.creationTime > b.comment.spec.creationTime ? 1 : -1);
    });
    // 同一个人全文一个颜色；作者固定朱砂，其他人按在正文里第一次出现的位置取色（已解决的也占位，颜色不会因为筛选而变）
    coloring.reset();
    order.forEach((th) => { th.color = coloring(ownerOf(th.comment)); });
    const seen = new Set();
    visible().forEach((th) => {
      if (!th.resolved) return;
      const { blk, s, e } = th.resolved;
      const name = th.comment.metadata.name;
      const owner = ownerOf(th.comment);
      const c = th.color;
      th.marks = wrapRange(blk, s, e, () => {
        const m = document.createElement('mark');
        m.className = 'anno' + (c.isAuthor ? ' is-author' : '') + (c.cls ? ' ' + c.cls : '') + (th.solved ? ' is-solved' : '');
        m.dataset.anno = name;
        m.tabIndex = 0;
        m.setAttribute('role', 'button');
        m.setAttribute('aria-label', (owner.displayName || '匿名') + ' 的批注：' + (th.comment.spec.content || '').slice(0, 40));
        return m;
      });
      // 同一段里第二条及以后的批注用虚线，避免两条实线叠在一起分不清
      th.dashed = seen.has(blk);
      seen.add(blk);
      th.marks.forEach((m) => m.classList.toggle('is-dashed', th.dashed));
      // 合并被 <mark> 切碎的文字节点，下一条锚点再按整段文本找
      if (th.marks.length) th.marks[0].parentNode.normalize();
    });
  }

  // 当前筛选下要显示的批注：已解决的只在切到「全部」时出现
  const visible = () => order.filter((th) => !th.solved || showSolved);
  const openCount = () => order.filter((th) => !th.solved).length;

  // 「未解决 / 全部」切换：右栏顶部、抽屉、「全文批注」页签各一份，一起联动
  const filterHtml = () => `<div class="anno-filter" role="group" aria-label="显示哪些批注"${order.length ? '' : ' hidden'}><button type="button" class="anno-filter-btn${showSolved ? '' : ' is-active'}" data-act="filter" data-filter="open" aria-pressed="${!showSolved}">未解决</button><button type="button" class="anno-filter-btn${showSolved ? ' is-active' : ''}" data-act="filter" data-filter="all" aria-pressed="${showSolved}">全部 <b class="anno-count-all">${order.length}</b></button></div>`;

  function syncFilter() {
    document.querySelectorAll('.anno-filter').forEach((box) => {
      box.hidden = !order.length;
      box.querySelectorAll('.anno-filter-btn').forEach((b) => {
        const on = (b.dataset.filter === 'all') === showSolved;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      const all = box.querySelector('.anno-count-all');
      if (all) all.textContent = String(order.length);
    });
    const hint = pane.querySelector('.anno-hint');
    if (hint) hint.hidden = order.length > 0;
  }

  function setShowSolved(on) {
    showSolved = on;
    resolveAll();
    renderAll();
  }

  const emptyHtml = () => (order.length
    ? '<p class="c-empty">未解决的批注都处理完了。切到「全部」可以看已解决的。</p>'
    : '<p class="c-empty">还没有批注。划选正文里的任意文字就能批注。</p>');

  // ---------- 卡片 ----------
  function quoteOf(th) {
    if (!th.anchor) return '';
    if (!th.resolved) return `<blockquote class="anno-quote is-lost">${escapeHtml(th.anchor.q || '')}<span class="anno-lost">原文已修改，无法定位</span></blockquote>`;
    const t = textOf(th.resolved.blk);
    if (th.resolved.s === 0 && th.resolved.e === t.length) return ''; // 整段批注不用引用
    return `<blockquote class="anno-quote">${escapeHtml(t.slice(th.resolved.s, th.resolved.e))}</blockquote>`;
  }

  function cardHtml(th, opts = {}) {
    const c = th.comment;
    const spec = c.spec || {};
    const owner = ownerOf(c);
    const name = c.metadata.name;
    const more = c.replies && c.replies.hasNext ? `<button type="button" class="c-more" data-act="more-replies" data-comment="${escapeHtml(name)}">更多回复</button>` : '';
    const locate = opts.locate === false ? '' : `<button type="button" class="c-act" data-act="locate" data-anno="${escapeHtml(name)}">定位</button>`;
    const solve = !canSolve ? '' : th.solved
      ? `<button type="button" class="c-act" data-act="unsolve" data-anno="${escapeHtml(name)}">撤销解决</button>`
      : `<button type="button" class="c-act" data-act="solve" data-anno="${escapeHtml(name)}">解决</button>`;
    // 右栏 / 抽屉里地方窄，回复默认收起只给一个「N 条回复」，点开再看；全文批注页签里始终展开
    const tree = replyTree(c.replies && c.replies.items);
    th.replyCount = countReplies(tree);
    const children = opts.collapsed && th.replyCount
      ? `<button type="button" class="c-toggle-replies${th.open ? ' is-open' : ''}" data-act="toggle-replies" aria-expanded="${th.open ? 'true' : 'false'}"><span class="c-toggle-label">${th.open ? '收起回复' : th.replyCount + ' 条回复'}</span><span class="c-caret" aria-hidden="true">▸</span></button><div class="c-children-box"${th.open ? '' : ' hidden'}>${repliesHtml(tree, coloring)}</div>`
      : repliesHtml(tree, coloring);
    return `${quoteOf(th)}${itemHtml({
      owner,
      html: contentHtml(spec),
      time: spec.creationTime,
      ...th.color,
      size: 24,
      acts: replyAct(name) + locate + more + solve,
      stateBadge: th.solved ? '<span class="c-badge is-solved">已解决</span>' : '',
      children,
    })}`;
  }

  const countReplies = (nodes) => (nodes || []).reduce((n, x) => n + 1 + countReplies(x.children), 0);

  // 展开 / 收起回复：右栏卡片和抽屉里同一批注的卡片一起变
  function setRepliesOpen(th, open) {
    th.open = open;
    document.querySelectorAll(`.anno-card[data-anno="${CSS.escape(th.comment.metadata.name)}"]`).forEach((card) => {
      const b = card.querySelector('.c-toggle-replies');
      if (!b) return;
      b.setAttribute('aria-expanded', String(open));
      b.classList.toggle('is-open', open);
      b.querySelector('.c-toggle-label').textContent = open ? '收起回复' : th.replyCount + ' 条回复';
      card.querySelector('.c-children-box').hidden = !open;
    });
    layout();
  }

  function buildCard(th, opts = {}) {
    const card = document.createElement('article');
    const col = th.color;
    card.className = 'anno-card' + (col.isAuthor ? ' is-author' : '') + (col.cls ? ' ' + col.cls : '') + (th.solved ? ' is-solved' : '');
    card.dataset.anno = th.comment.metadata.name;
    card.innerHTML = cardHtml(th, opts);
    return card;
  }

  function renderAll() {
    body.querySelectorAll(':scope > .anno-card:not(.is-draft)').forEach((el) => el.remove());
    const list = visible();
    order.forEach((th) => { th.el = null; });
    list.forEach((th) => {
      th.el = buildCard(th, { collapsed: true });
      body.appendChild(th.el);
    });
    moreBtn.hidden = !hasNext;
    const open = openCount();
    pane.querySelector('.anno-count').textContent = String(open);
    document.querySelectorAll('[data-cw-count="anno"]').forEach((el) => { el.textContent = open ? String(open) : ''; });
    if (fab) fab.querySelector('.anno-fab-count').textContent = String(open);
    if (summary) {
      summary.innerHTML = filterHtml() + (list.length ? list.map((th) => buildCard(th).outerHTML).join('') : emptyHtml());
    }
    syncFilter();
    layout();
    if (drawer && drawer.classList.contains('is-open') && drawer.dataset.mode === 'all') fillDrawer('all');
  }

  // 卡片按所评段落定位，放不下时往下顺延（同 Word 的页边批注）。正在写的草稿也排进队伍，后面的卡片给它让位
  function layout() {
    if (!isPane()) return;
    const bodyTop = body.getBoundingClientRect().top + window.scrollY;
    const queue = order
      .filter((th) => th.el)
      .map((th) => ({ el: th.el, natural: th.marks.length ? th.marks[0].getBoundingClientRect().top + window.scrollY - bodyTop : LOST }));
    if (draft && draft.card.parentNode === body) queue.push({ el: draft.card, natural: draft.naturalTop });
    queue.sort((a, b) => a.natural - b.natural);
    let cursor = 0;
    queue.forEach(({ el, natural }) => {
      // 原文已改、找不到位置的批注（natural 为 LOST）排在所有卡片后面
      const y = natural >= LOST ? cursor : Math.max(natural, cursor);
      el.style.top = y + 'px';
      cursor = y + el.offsetHeight + 12;
    });
    // 右栏的竖线跟着最后一张卡片走
    body.style.minHeight = cursor ? Math.round(cursor) + 'px' : '';
    if (activeId) ensureVisible(cardOf(activeId));
  }

  // 平滑滚动；个别环境（比如不出帧的内嵌 webview）动画不跑，稍后还没到位就直接跳过去
  let scrollTimer = null;
  function scrollToEl(el, block) {
    el.scrollIntoView({ block, behavior: 'smooth' });
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      const r = el.getBoundingClientRect();
      const off = block === 'nearest' ? r.top < 80 || r.bottom > window.innerHeight - 24 : r.top < 0 || r.bottom > window.innerHeight;
      if (off) el.scrollIntoView({ block, behavior: 'instant' });
    }, 900);
  }

  function ensureVisible(card) {
    if (!card) return;
    const r = card.getBoundingClientRect();
    if (r.top < 80 || r.bottom > window.innerHeight - 24) scrollToEl(card, 'nearest');
  }

  // ---------- 选中态 ----------
  function activate(id, opts = {}) {
    activeId = id;
    content.querySelectorAll('.anno[data-anno]').forEach((m) => m.classList.toggle('is-active', !!id && m.dataset.anno === id));
    pane.querySelectorAll('.anno-card[data-anno]').forEach((c) => c.classList.toggle('is-active', !!id && c.dataset.anno === id));
    if (!id) return;
    if (opts.from === 'card' || opts.from === 'summary') {
      const m = marksOf(id)[0];
      if (m) scrollToEl(m, 'center');
    } else if (isPane()) {
      ensureVisible(cardOf(id));
    }
  }

  // ---------- 划词 → 草稿 ----------
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'anno-pill';
  pill.textContent = '✎ 批注';
  pill.hidden = true;
  document.body.appendChild(pill);
  let pendingSel = null;

  function hidePill() {
    pill.hidden = true;
    pendingSel = null;
  }

  function blockOf(node) {
    const el = node.nodeType === 3 ? node.parentElement : node;
    const blk = el && el.closest(BLOCK_SEL);
    if (!blk || el.closest(SKIP_SEL) || blk.closest(SKIP_SEL)) return null;
    const i = blocks.indexOf(blk);
    return i >= 0 ? { blk, i } : null;
  }

  function rangeToAnchor(range) {
    const sb = blockOf(range.startContainer);
    const eb = blockOf(range.endContainer);
    if (!sb) return null;
    const t = textOf(sb.blk);
    let s = offsetIn(sb.blk, range.startContainer, range.startOffset);
    // 跨段的选区只取第一段
    let e = eb && eb.blk === sb.blk ? offsetIn(sb.blk, range.endContainer, range.endOffset) : t.length;
    if (s < 0 || e <= s) return null;
    while (s < e && /\s/.test(t[s])) s += 1;
    while (e > s && /\s/.test(t[e - 1])) e -= 1;
    if (e <= s) return null;
    if (e - s > QUOTE_MAX) e = s + QUOTE_MAX;
    const q = t.slice(s, e);
    return { v: 1, b: sb.i, s, e, q, p: t.slice(Math.max(0, s - 16), s), x: t.slice(e, e + 16) };
  }

  function onSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || draft) { hidePill(); return; }
    const range = sel.getRangeAt(0);
    const startEl = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
    if (!content.contains(startEl)) { hidePill(); return; }
    const anchor = rangeToAnchor(range);
    if (!anchor) { hidePill(); return; }
    const r = range.getBoundingClientRect();
    if (!r.width && !r.height) { hidePill(); return; }
    pendingSel = { anchor, rect: r };
    pill.style.left = Math.max(8, Math.min(r.right + 8, window.innerWidth - 96)) + window.scrollX + 'px';
    pill.style.top = Math.max(0, r.top + window.scrollY - 32) + 'px';
    pill.hidden = false;
  }

  function openDraft() {
    if (!pendingSel) return;
    const { anchor, rect } = pendingSel;
    hidePill();
    // 先让选区收起，否则点输入框时 selectionchange 会把卡片当成「取消」
    window.getSelection().removeAllRanges();
    const marks = wrapRange(blocks[anchor.b], anchor.s, anchor.e, () => {
      const m = document.createElement('mark');
      m.className = 'anno-sel';
      return m;
    });
    const card = document.createElement('article');
    card.className = 'anno-card is-draft';
    card.innerHTML = `<blockquote class="anno-quote">${escapeHtml(anchor.q)}</blockquote><form class="c-form anno-form"><textarea rows="3" placeholder="写下批注…" required maxlength="2000"></textarea>${identityHtml(session, loadIdentity())}<p class="c-msg"></p><div class="c-form-foot"><button type="button" class="c-btn is-ghost" data-act="cancel">取消</button><button type="submit" class="c-btn">发表批注</button></div></form>`;
    const form = card.querySelector('form');
    watchInvalid(form);
    draft = { card, marks, naturalTop: 0, anchor };
    if (isPane()) {
      const bodyTop = body.getBoundingClientRect().top + window.scrollY;
      draft.naturalTop = rect.top + window.scrollY - bodyTop;
      body.appendChild(card);
      layout();
    } else {
      openDrawer('draft');
    }
    form.querySelector('textarea').focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await submitForm(form, api, { anchor });
      if (!res) return;
      if (afterPost(form, res)) {
        closeDraft();
        await load(true);
        activate(res.metadata.name, { from: 'card' });
        window.dispatchEvent(new CustomEvent('bp:comment:created'));
      } else {
        setTimeout(closeDraft, 1800);
      }
    });
    card.querySelector('[data-act="cancel"]').addEventListener('click', closeDraft);
  }

  function closeDraft() {
    if (!draft) return;
    const blk = draft.marks[0] && draft.marks[0].parentNode;
    unwrap(draft.marks);
    if (blk) blk.normalize();
    draft.card.remove();
    draft = null;
    if (drawer && drawer.dataset.mode === 'draft') closeDrawer();
    layout();
  }

  // 解决 / 撤销解决：改批注这条评论的 annotation（扩展接口，需要作者登录态），成功后整体重排
  async function setSolved(th, solved) {
    const url = `/apis/content.halo.run/v1alpha1/comments/${encodeURIComponent(th.comment.metadata.name)}`;
    const r = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('GET ' + r.status);
    const c = await r.json();
    const meta = c.metadata || (c.metadata = {});
    meta.annotations = meta.annotations || {};
    if (solved) meta.annotations[SOLVED_KEY] = new Date().toISOString();
    else delete meta.annotations[SOLVED_KEY];
    const p = await fetch(url, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(c) });
    if (!p.ok) throw new Error('PUT ' + p.status + ' ' + (await p.text()).slice(0, 200));
    const saved = await p.json().catch(() => null);
    th.comment.metadata.annotations = (saved && saved.metadata && saved.metadata.annotations) || { ...meta.annotations };
    resolveAll();
    renderAll();
  }

  // ---------- 窄屏：抽屉 / 底部弹层 ----------
  function fillDrawer(mode, ids) {
    const box = drawer.querySelector('.anno-drawer-body');
    box.innerHTML = '';
    if (mode === 'draft' && draft) {
      box.appendChild(draft.card);
    } else {
      const list = mode === 'all' ? visible() : (ids || []).map((id) => threads.get(id)).filter(Boolean);
      list.forEach((th) => box.appendChild(buildCard(th, { collapsed: true })));
      if (!list.length) box.innerHTML = mode === 'all' ? emptyHtml() : '<p class="c-empty">这条批注已经解决了。</p>';
    }
    drawer.querySelector('.anno-drawer-count').textContent = String(mode === 'all' ? visible().length : (ids || []).length);
    drawer.dataset.mode = mode;
    // 抽屉开着时重填（发了回复后 renderAll 会再来一次）：原先聚焦的按钮已随旧内容移除，
    // 把焦点收回抽屉头部，下面的 Tab 循环才有起点（草稿模式由 openDraft 随后把焦点交给输入框）
    if (drawer.classList.contains('is-open') && !drawer.contains(document.activeElement)) {
      const close = drawer.querySelector('.anno-drawer-close');
      if (close) close.focus({ preventScroll: true });
    }
  }

  function openDrawer(mode, ids, returnTo) {
    if (!drawer) return;
    // 已经开着（比如从「全部」切到草稿）就不重记，否则焦点会记成抽屉里的按钮
    if (!drawer.classList.contains('is-open')) {
      drawerReturnFocus = returnTo || (document.activeElement !== document.body ? document.activeElement : null);
    }
    fillDrawer(mode, ids);
    drawer.hidden = false;
    backdrop.hidden = false;
    drawer.classList.add('is-open');
    backdrop.classList.add('is-open');
    document.documentElement.classList.add('anno-lock');
    // 焦点进抽屉：草稿模式下 openDraft 随后会把焦点交给输入框
    const close = drawer.querySelector('.anno-drawer-close');
    if (close) close.focus({ preventScroll: true });
  }

  function closeDrawer() {
    if (!drawer) return;
    const wasOpen = drawer.classList.contains('is-open');
    drawer.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    document.documentElement.classList.remove('anno-lock');
    setTimeout(() => {
      if (!drawer.classList.contains('is-open')) {
        drawer.hidden = true;
        backdrop.hidden = true;
      }
    }, 240);
    if (!wasOpen) return;
    const back = drawerReturnFocus;
    drawerReturnFocus = null;
    if (back && back.isConnected && typeof back.focus === 'function' && !drawer.contains(back)) {
      back.focus({ preventScroll: true });
    }
  }

  // ---------- 事件 ----------
  document.addEventListener('click', (e) => {
    const t = e.target;
    // 文末评论列表里的按钮由评论区自己处理，这里不接管
    if (t.closest('.cw-list')) return;
    if (t.closest('.anno-pill')) { openDraft(); return; }

    const mark = t.closest('.anno[data-anno]');
    if (mark) {
      const id = mark.dataset.anno;
      if (isPane()) activate(id);
      else openDrawer('one', [id], mark);
      return;
    }

    if (t.closest('.anno-fab')) { openDrawer('all'); return; }
    if (t.closest('.anno-drawer-close') || t.closest('.anno-backdrop')) { closeDrawer(); return; }

    const btn = t.closest('[data-act]');
    if (btn) {
      const act = btn.dataset.act;
      if (act === 'locate') {
        closeDrawer();
        activate(btn.dataset.anno, { from: 'summary' });
        return;
      }
      if (act === 'reply') {
        document.querySelectorAll('.c-reply-form').forEach((f) => f.remove());
        const item = btn.closest('.c-item');
        const th = threads.get(btn.dataset.comment);
        const f = buildReplyForm(session, api, coloring, btn.dataset.comment, btn.dataset.reply, async (formEl, res) => {
          if (afterPost(formEl, res)) {
            if (th) th.open = true;
            await load(true);
            window.dispatchEvent(new CustomEvent('bp:comment:created'));
          }
        });
        item.querySelector(':scope > .c-main').appendChild(f);
        f.querySelector('textarea').focus();
        return;
      }
      if (act === 'filter') {
        setShowSolved(btn.dataset.filter === 'all');
        return;
      }
      if (act === 'solve' || act === 'unsolve') {
        const th = threads.get(btn.dataset.anno);
        if (!th || btn.disabled) return;
        btn.disabled = true;
        const label = btn.textContent;
        setSolved(th, act === 'solve').catch(() => {
          btn.disabled = false;
          btn.textContent = '没有权限，或稍后再试';
          setTimeout(() => { btn.textContent = label; }, 2200);
        });
        return;
      }
      if (act === 'toggle-replies') {
        const th = threads.get(btn.closest('.anno-card').dataset.anno);
        if (th) setRepliesOpen(th, !th.open);
        return;
      }
      if (act === 'more-replies') {
        const th = threads.get(btn.dataset.comment);
        if (!th) return;
        btn.disabled = true;
        const loaded = ((th.comment.replies && th.comment.replies.items) || []).length;
        api.replies(btn.dataset.comment, Math.floor(loaded / 10) + 1, 10)
          .then((data) => {
            th.comment.replies.items = th.comment.replies.items.concat(data.items || []);
            th.comment.replies.hasNext = data.hasNext;
            renderAll();
          })
          .catch(() => { btn.disabled = false; });
        return;
      }
      return;
    }

    // 点卡片正文 → 定位到段落（点在按钮 / 表单上不算）
    const card = t.closest('.anno-card[data-anno]');
    if (card && isPane() && !t.closest('button, form, a')) activate(card.dataset.anno, { from: 'card' });
  });

  // 悬停同步：下划线 ↔ 卡片
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest('.anno[data-anno], .anno-card[data-anno]');
    if (!el) return;
    const id = CSS.escape(el.dataset.anno);
    document.querySelectorAll(`.anno[data-anno="${id}"], .anno-card[data-anno="${id}"]`).forEach((x) => x.classList.add('is-hover'));
  });
  document.addEventListener('mouseout', (e) => {
    const el = e.target.closest('.anno[data-anno], .anno-card[data-anno]');
    if (!el) return;
    const id = CSS.escape(el.dataset.anno);
    document.querySelectorAll(`.anno[data-anno="${id}"], .anno-card[data-anno="${id}"]`).forEach((x) => x.classList.remove('is-hover'));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      // 焦点在评论表单里且已经写了字：Esc 不动它（想关别的却一键丢稿最气人）；空表单照常关闭
      const form = e.target && e.target.closest && e.target.closest('form');
      if (form && Array.from(form.querySelectorAll('textarea, input')).some((f) => f.value.trim())) return;
      closeDrawer();
      closeDraft();
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.anno[data-anno]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  // 划词
  let selTimer = null;
  document.addEventListener('selectionchange', () => { clearTimeout(selTimer); selTimer = setTimeout(onSelection, 140); });
  pill.addEventListener('mousedown', (e) => e.preventDefault());
  window.addEventListener('scroll', hidePill, { passive: true });
  window.addEventListener('resize', () => {
    hidePill();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (isPane()) closeDrawer(); layout(); }, 120);
  });
  const toc = document.getElementById('postToc');
  if (toc) toc.addEventListener('toggle', () => setTimeout(layout, 30));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  moreBtn.addEventListener('click', async () => {
    moreBtn.disabled = true;
    page += 1;
    try {
      await load(false);
    } catch (e) {
      page -= 1;
    }
    moreBtn.disabled = false;
  });

  // 右栏头部和抽屉头部各放一份「未解决 / 全部」（全文批注页签那份随列表一起渲染）
  const make = (html) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    return tpl.content.firstElementChild;
  };
  const hint = pane.querySelector('.anno-hint');
  if (hint) hint.before(make(filterHtml()));
  const closeBtn = drawer && drawer.querySelector('.anno-drawer-close');
  if (closeBtn) closeBtn.before(make(filterHtml()));
  // 抽屉是模态的：Tab 在抽屉里循环，不跑到背后的正文去（抽屉每次填充内容都不同，所以每次按键时现算）
  if (drawer) {
    drawer.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const items = drawer.querySelectorAll('a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = drawer.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
    });
  }

  // 启动
  pane.hidden = false;
  if (fab) fab.hidden = false;
  try {
    await load(true);
  } catch (e) {
    body.innerHTML = '<p class="c-empty">批注加载失败，稍后再试。</p>';
  }
  // 直达某条批注：#anno-<name>（字体 / 高亮渲染完再对一次位置）
  const hash = location.hash.match(/^#anno-(.+)$/);
  if (hash && threads.has(hash[1])) {
    const target = threads.get(hash[1]);
    if (target.solved && !showSolved) setShowSolved(true);
    activate(hash[1], { from: 'summary' });
  }
  setTimeout(layout, 400);
}
