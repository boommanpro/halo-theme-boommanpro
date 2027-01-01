// 评论区 / 批注共用的部分：Halo 公开评论接口的封装、登录态、渲染片段、文末评论页签
//
// 批注本质上是 Halo 评论，只是 subject 换成了主题自己的：
//   group = theme.halo.boommanpro   kind = PostAnnotation   name = 文章的 metadata.name
// 被划选的位置写在 raw 的首行（@@anno:{...}），content 保持干净，这样控制台里看到的仍是用户输入的原文。

const API = '/apis/api.halo.run/v1alpha1/comments';
export const ANCHOR_PREFIX = '@@anno:';

// 访客颜色：作者固定朱砂（is-author），其他人按第一次出现的顺序取 c-1 … c-4
export const PALETTE = ['c-1', 'c-2', 'c-3', 'c-4'];

export function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 评论内容按纯文本显示，只把换行变成 <br>
export function textToHtml(s) {
  return escapeHtml(s).replace(/\r?\n/g, '<br>');
}

// 评论正文：主题表单发的是纯文字；官方评论组件（以及后台）发的是富文本，content 里就是 HTML。
// 带标签的就先消毒再当 HTML 用，否则按纯文字处理
const ALLOWED_TAGS = new Set(['A', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'DEL', 'CODE', 'PRE', 'BR', 'P', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SPAN', 'MARK', 'HR', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'IMG', 'SUP', 'SUB', 'KBD']);
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'AUDIO', 'VIDEO']);
const SAFE_URL = /^(https?:|mailto:|\/|\.\/|\.\.\/|#)/i;

export function contentHtml(spec) {
  const text = (spec && (spec.content || spec.raw)) || '';
  if (!/<[a-z][^>]*>/i.test(text)) return textToHtml(text);
  const tpl = document.createElement('template');
  tpl.innerHTML = text;
  tpl.content.querySelectorAll('*').forEach((el) => {
    const tag = el.tagName.toUpperCase();
    if (DROP_TAGS.has(tag)) { el.remove(); return; }
    if (!ALLOWED_TAGS.has(tag)) {
      // 不认识的标签：拆开只留里面 内容
      if (el.childNodes.length) el.replaceWith(...el.childNodes); else el.remove();
      return;
    }
    [...el.attributes].forEach((a) => {
      const name = a.name.toLowerCase();
      const keep = (name === 'href' || name === 'src') ? SAFE_URL.test(a.value.trim()) : ['title', 'alt', 'colspan', 'rowspan'].includes(name);
      if (!keep) el.removeAttribute(a.name);
    });
    if (tag === 'A') { el.target = '_blank'; el.rel = 'noopener nofollow ugc'; }
    if (tag === 'IMG') el.loading = 'lazy';
  });
  return tpl.innerHTML;
}

export function timeAgo(iso) {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (isNaN(t)) return '';
  const diff = Date.now() - t;
  const m = 60e3;
  const h = 60 * m;
  const d = 24 * h;
  if (diff < 5 * m) return '刚刚';
  if (diff < h) return Math.floor(diff / m) + ' 分钟前';
  if (diff < d) return Math.floor(diff / h) + ' 小时前';
  if (diff < 30 * d) return Math.floor(diff / d) + ' 天前';
  const dt = new Date(t);
  const pad = (n) => String(n).padStart(2, '0');
  const sameYear = dt.getFullYear() === new Date().getFullYear();
  return sameYear ? `${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}` : `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

async function getJson(url) {
  const r = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ---------- 登录态 / 站点设置（全站只取一次） ----------
let sessionPromise = null;

export function loadSession() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const s = { user: null, allowAnonymous: false, captcha: false };
      const [u, g, c] = await Promise.all([
        getJson('/apis/api.console.halo.run/v1alpha1/users/-').catch(() => null),
        getJson('/actuator/globalinfo').catch(() => null),
        getJson('/apis/api.commentwidget.halo.run/v1alpha1/config').catch(() => null),
      ]);
      if (u && u.user && u.user.metadata && u.user.metadata.name !== 'anonymousUser') s.user = u.user;
      if (g) s.allowAnonymous = !!g.allowAnonymousComments;
      if (c) s.captcha = !!(c.security && c.security.captcha && c.security.captcha.anonymousCommentCaptcha);
      return s;
    })();
    sessionPromise.catch(() => { sessionPromise = null; });
  }
  return sessionPromise;
}

// 匿名评论要带的身份（昵称 / 邮箱 / 网站），记在本地，下次自动填上
const IDENTITY_KEY = 'bp-comment-identity';

export function loadIdentity() {
  try {
    return JSON.parse(localStorage.getItem(IDENTITY_KEY) || 'null');
  } catch (e) {
    return null;
  }
}

export function saveIdentity(id) {
  try {
    if (id && id.displayName) localStorage.setItem(IDENTITY_KEY, JSON.stringify(id));
  } catch (e) {
    /* 隐私模式下写不进去，忽略 */
  }
}

// ---------- 接口封装 ----------
export function createApi(subject) {
  const listUrl = (extra) => {
    const p = new URLSearchParams({ group: subject.group, kind: subject.kind, name: subject.name, ...extra });
    return `${API}?${p.toString()}`;
  };
  return {
    subject,
    list: (page = 1, size = 20, withReplies = true, replySize = 10) => getJson(listUrl({ page, size, withReplies, replySize })),
    replies: (commentName, page = 1, size = 10) => getJson(`${API}/${encodeURIComponent(commentName)}/reply?page=${page}&size=${size}`),
    /**
     * 发评论 / 回复
     * @param {object} o { text, anchor?, commentName?, quoteReply?, identity?, captchaCode? }
     */
    async post(o) {
      const body = { raw: o.text, content: o.text, allowNotification: true };
      if (o.anchor) body.raw = ANCHOR_PREFIX + JSON.stringify(o.anchor) + '\n' + o.text;
      if (o.commentName) {
        if (o.quoteReply) body.quoteReply = o.quoteReply;
      } else {
        body.subjectRef = { ...subject };
      }
      if (o.identity) body.owner = { ...o.identity };
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      if (o.captchaCode) headers['X-Captcha-Code'] = o.captchaCode;
      const url = o.commentName ? `${API}/${encodeURIComponent(o.commentName)}/reply` : API;
      const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers, body: JSON.stringify(body) });
      const data = await r.json().catch(() => ({}));
      const detail = data && data.detail;
      if (r.status === 403 && r.headers.get('X-Require-Captcha')) throw Object.assign(new Error('captcha'), { code: 'captcha', detail });
      if (r.status === 401 || r.status === 403) throw Object.assign(new Error('auth'), { code: 'auth', detail });
      if (!r.ok) throw Object.assign(new Error('fail'), { code: 'fail', detail });
      return data;
    },
    // 验证码图片（评论组件插件提供，没装插件时返回 null）
    async captcha() {
      const r = await fetch('/apis/api.commentwidget.halo.run/v1alpha1/captcha/-/generate', { credentials: 'same-origin' });
      if (!r.ok) return null;
      return 'data:image/png;base64,' + (await r.text()).trim();
    },
  };
}

// ---------- 渲染片段 ----------
// 同一个人全文一个颜色；作者的头像用主题「关于」里那张（authorAvatar），公开接口里没有作者头像
export function createColoring(authorName, authorAvatar = '') {
  const map = new Map();
  const colorOf = (owner) => {
    const name = (owner && owner.displayName) || '匿名';
    const kind = (owner && owner.kind) || '';
    const isAuthor = !!authorName && kind === 'User' && name === authorName;
    const key = kind + '|' + name;
    if (!map.has(key)) {
      const used = new Set(map.values());
      map.set(key, isAuthor ? '' : PALETTE.find((c) => !used.has(c)) || PALETTE[PALETTE.length - 1]);
    }
    return { name, kind, isAuthor, cls: map.get(key), avatar: isAuthor && authorAvatar ? authorAvatar : '' };
  };
  // 重新按出现顺序分色前先清空
  colorOf.reset = () => map.clear();
  return colorOf;
}

export function loginUrl() {
  return '/login?redirect_uri=' + encodeURIComponent(location.pathname + location.search);
}

// 一条评论 / 回复。children 是已经拼好的 HTML（递归）
export function itemHtml(o) {
  const { owner, html, time, isAuthor, cls, acts = '', children = '', extra = '', size = 24, pending = false, avatar = '', stateBadge = '' } = o;
  const name = escapeHtml((owner && owner.displayName) || '匿名');
  const kind = (owner && owner.kind) || '';
  const badge = pending
    ? '<span class="c-badge is-pending">审核中</span>'
    : isAuthor ? '<span class="c-badge is-author">作者</span>'
    : kind === 'User' ? '<span class="c-badge">用户</span>' : '<span class="c-badge">访客</span>';
  const initial = escapeHtml(Array.from(((owner && owner.displayName) || '?').trim())[0] || '?');
  const pic = avatar || (owner && owner.avatar) || '';
  const ava = pic
    ? `<span class="c-ava" style="--size:${size}px"><img src="${escapeHtml(pic)}" alt="" loading="lazy"></span>`
    : `<span class="c-ava" style="--size:${size}px" aria-hidden="true">${initial}</span>`;
  // 访客留了网站就把名字做成链接（公开接口放在 owner.annotations.website）
  const site = !isAuthor && owner && owner.annotations && /^https?:\/\//i.test(owner.annotations.website || '') ? owner.annotations.website : '';
  const who = site ? `<a href="${escapeHtml(site)}" target="_blank" rel="noopener nofollow ugc">${name}</a>` : name;
  return `<div class="c-item${isAuthor ? ' is-author' : ''}${cls ? ' ' + cls : ''}">${ava}<div class="c-main"><div class="c-meta"><b>${who}</b>${badge}${stateBadge}<time datetime="${escapeHtml(time || '')}">${timeAgo(time)}</time></div>${extra}<div class="c-text">${html}</div>${acts ? `<div class="c-acts">${acts}</div>` : ''}${children}</div></div>`;
}

// 把 Halo 的回复列表（平铺 + quoteReply）搭成树
export function replyTree(replies) {
  const nodes = new Map();
  (replies || []).forEach((r) => nodes.set(r.metadata.name, { r, children: [] }));
  const roots = [];
  nodes.forEach((n) => {
    const q = n.r.spec.quoteReply;
    if (q && nodes.has(q)) nodes.get(q).children.push(n);
    else roots.push(n);
  });
  return roots;
}

// 回复按钮：data-act="reply"，data-comment 是所属评论，data-reply 是被回复的那条回复
export function replyAct(commentName, replyName) {
  return `<button type="button" class="c-act" data-act="reply" data-comment="${escapeHtml(commentName)}"${replyName ? ` data-reply="${escapeHtml(replyName)}"` : ''}>回复</button>`;
}

// 递归渲染回复
export function repliesHtml(nodes, coloring) {
  if (!nodes.length) return '';
  return `<div class="c-children">${nodes.map((n) => {
    const r = n.r;
    const owner = r.spec.owner || r.owner || {};
    return itemHtml({
      owner,
      html: contentHtml(r.spec),
      time: r.spec.creationTime,
      ...coloring(owner),
      size: 22,
      acts: replyAct(r.spec.commentName, r.metadata.name),
      children: repliesHtml(n.children, coloring),
    });
  }).join('')}</div>`;
}

// 一条评论（含回复）
export function commentHtml(comment, coloring) {
  const spec = comment.spec || {};
  const owner = spec.owner || comment.owner || {};
  const name = comment.metadata.name;
  const more = comment.replies && comment.replies.hasNext
    ? `<button type="button" class="c-more" data-act="more-replies" data-comment="${escapeHtml(name)}">更多回复</button>`
    : '';
  return itemHtml({
    owner,
    html: contentHtml(spec),
    time: spec.creationTime,
    ...coloring(owner),
    size: 36,
    acts: replyAct(name) + more,
    children: repliesHtml(replyTree(comment.replies && comment.replies.items), coloring),
  });
}

// 匿名访客要填的身份字段（已登录或站点不允许匿名评论时返回空）
export function identityHtml(session, identity) {
  if (session.user || !session.allowAnonymous) return '';
  const id = identity || {};
  return `<div class="c-identity"><input type="text" name="displayName" placeholder="昵称（必填）" required maxlength="50" autocomplete="nickname" value="${escapeHtml(id.displayName || '')}"><input type="email" name="email" placeholder="邮箱（必填，不公开）" required maxlength="100" autocomplete="email" value="${escapeHtml(id.email || '')}"><input type="url" name="website" placeholder="网站（选填）" maxlength="200" value="${escapeHtml(id.website || '')}"></div>`;
}

export function noticeHtml(msg, kind) {
  return `<p class="c-msg${kind ? ' is-' + kind : ''}" role="status">${escapeHtml(msg)}</p>`;
}

// ---------- 提交（文末评论与批注共用） ----------
// 表单结构：<form> 里 textarea、可选 .c-identity、.c-msg、[type=submit]
export async function submitForm(form, api, payload) {
  const ta = form.querySelector('textarea');
  const text = ta.value.trim();
  const msg = form.querySelector('.c-msg');
  const btn = form.querySelector('[type="submit"]');
  const say = (m) => { if (msg) msg.textContent = m; };
  if (!text) { ta.focus(); return null; }
  const session = await loadSession();
  const identity = {};
  form.querySelectorAll('.c-identity input').forEach((i) => { if (i.value.trim()) identity[i.name] = i.value.trim(); });
  if (!session.user && session.allowAnonymous && (!identity.displayName || !identity.email)) {
    form.querySelector('.c-identity').classList.add('is-required');
    say('请填写昵称和邮箱。');
    return null;
  }
  btn.disabled = true;
  const old = btn.textContent;
  btn.textContent = '提交中…';
  say('');
  try {
    const res = await api.post({
      ...payload,
      text,
      identity: session.user ? undefined : identity,
      captchaCode: (form.querySelector('[name="captchaCode"]') || {}).value?.trim() || undefined,
    });
    saveIdentity(identity);
    return res;
  } catch (e) {
    if (e.code === 'captcha') {
      say(e.detail || '需要输入验证码。');
      showCaptcha(form, api);
    } else if (e.code === 'auth') {
      if (msg) msg.innerHTML = `请先<a href="${loginUrl()}" class="c-login">登录</a>后再评论。`;
    } else {
      say(e.detail || '提交失败，稍后再试。');
    }
    return null;
  } finally {
    btn.disabled = false;
    btn.textContent = old;
  }
}

export async function showCaptcha(form, api) {
  const exist = form.querySelector('.c-captcha-row');
  if (exist) { exist.querySelector('input').focus(); return; }
  const img = await api.captcha();
  if (!img) return;
  const row = document.createElement('div');
  row.className = 'c-captcha-row';
  row.innerHTML = `<img src="${img}" alt="验证码"><input type="text" name="captchaCode" placeholder="验证码" autocomplete="off" maxlength="10">`;
  form.querySelector('.c-form-foot') ? form.querySelector('.c-form-foot').before(row) : form.appendChild(row);
  row.querySelector('input').focus();
}

// 回复表单（挂在被回复的那条评论下面）
export function buildReplyForm(session, api, coloring, commentName, replyName, onSubmit) {
  const f = document.createElement('form');
  f.className = 'c-form c-reply-form';
  f.dataset.comment = commentName;
  if (replyName) f.dataset.reply = replyName;
  f.innerHTML = `<textarea rows="3" placeholder="回复…" required maxlength="2000"></textarea>${identityHtml(session, loadIdentity())}<p class="c-msg"></p><div class="c-form-foot"><span class="c-hint">${session.user ? '' : '<a href="' + loginUrl() + '" class="c-login">登录</a>后评论'}</span><button type="button" class="c-btn is-ghost" data-act="cancel">取消</button><button type="submit" class="c-btn">回复</button></div>`;
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await submitForm(f, api, { commentName, quoteReply: replyName });
    if (res) onSubmit(f, res);
  });
  f.querySelector('[data-act="cancel"]').addEventListener('click', () => f.remove());
  watchInvalid(f);
  return f;
}

// 发表后的提示：审核通过 → 刷新；待审核 → 提示。
// keep=true 是页面上的主表单：提示完留在原地；回复 / 批注草稿这类临时表单则稍后收起
export function afterPost(form, res, { keep = false } = {}) {
  const approved = res && res.spec && res.spec.approved;
  const msg = form.querySelector('.c-msg');
  if (approved) {
    form.querySelectorAll('.c-captcha-row').forEach((r) => r.remove());
    return true;
  }
  if (msg) msg.textContent = '已提交，审核通过后显示。';
  const ta = form.querySelector('textarea');
  if (ta) ta.value = '';
  if (keep) {
    setTimeout(() => { if (msg) msg.textContent = ''; }, 6000);
  } else {
    setTimeout(() => { if (form.parentNode) form.remove(); }, 1800);
  }
  return false;
}

// 匿名身份没填时浏览器会先拦下提交（原生提示），这里顺手给字段加高亮
export function watchInvalid(form) {
  form.addEventListener('invalid', () => {
    const box = form.querySelector('.c-identity');
    if (box) box.classList.add('is-required');
  }, true);
}

// ---------- 文末评论区（主题渲染） ----------
export async function initComments() {
  const root = document.querySelector('.cw-list');
  if (!root) return;
  const cfg = root.dataset;
  const api = createApi({ group: cfg.group, kind: cfg.kind, name: cfg.name });
  const coloring = createColoring(cfg.author || '', cfg.authorAvatar || '');
  let page = 1;
  const size = 20;

  const setCount = (n) => {
    document.querySelectorAll('[data-cw-count="end"]').forEach((el) => { el.textContent = n ? String(n) : ''; });
  };

  async function load(reset) {
    if (reset) { page = 1; root.querySelector('.cw-items').innerHTML = ''; }
    const items = root.querySelector('.cw-items');
    const more = root.querySelector('.cw-more');
    try {
      const data = await api.list(page, size, true, 10);
      setCount(data.total);
      const html = (data.items || []).map((c) => commentHtml(c, coloring)).join('');
      items.insertAdjacentHTML('beforeend', html || (reset ? '<p class="c-empty">还没有评论，来说两句。</p>' : ''));
      if (more) more.hidden = !data.hasNext;
    } catch (e) {
      if (reset) items.innerHTML = noticeHtml('评论加载失败，稍后再试。', 'err');
    }
  }

  const session = await loadSession();

  // ---------- 顶部表单 ----------
  const form = document.createElement('form');
  form.className = 'c-form cw-form';
  form.innerHTML = `<textarea rows="4" placeholder="写下评论…" required maxlength="2000"></textarea>${identityHtml(session, loadIdentity())}<p class="c-msg"></p><div class="c-form-foot"><span class="c-hint">${session.user ? '以 ' + escapeHtml(session.user.spec.displayName) + ' 的身份评论' : session.allowAnonymous ? '邮箱不会公开' : ''}</span>${!session.user && !session.allowAnonymous ? `<a href="${loginUrl()}" class="c-login">登录后评论</a>` : '<button type="submit" class="c-btn">发表评论</button>'}</div>`;
  root.prepend(form);
  const items = document.createElement('div');
  items.className = 'cw-items';
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'cw-more';
  more.dataset.act = 'more';
  more.hidden = true;
  more.textContent = '加载更多';
  root.append(items, more);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await submitForm(form, api, {});
    if (!res) return;
    if (afterPost(form, res, { keep: true })) { form.reset(); await load(true); }
    window.dispatchEvent(new CustomEvent('bp:comment:created'));
  });
  watchInvalid(form);
  // 从「全文批注」切回来时顺手刷新一次
  window.addEventListener('bp:comment:refresh', () => load(true));

  // ---------- 列表里的按钮 ----------
  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'reply') {
      root.querySelectorAll('.c-reply-form').forEach((f) => f.remove());
      const item = btn.closest('.c-item');
      const f = buildReplyForm(session, api, coloring, btn.dataset.comment, btn.dataset.reply, async (formEl, res) => {
        if (afterPost(formEl, res)) await load(true);
        window.dispatchEvent(new CustomEvent('bp:comment:created'));
      });
      item.querySelector(':scope > .c-main').appendChild(f);
      f.querySelector('textarea').focus();
    } else if (btn.dataset.act === 'more-replies') {
      btn.disabled = true;
      const item = btn.closest('.c-item');
      const loaded = item.querySelectorAll('.c-children .c-item').length;
      try {
        const data = await api.replies(btn.dataset.comment, Math.floor(loaded / 10) + 1, 10);
        item.querySelector(':scope > .c-main > .c-children')?.insertAdjacentHTML('beforeend', repliesHtml(replyTree(data.items), coloring));
        btn.hidden = !data.hasNext;
      } catch (err) {
        btn.hidden = false;
      }
      btn.disabled = false;
    } else if (btn.dataset.act === 'more') {
      btn.disabled = true;
      page += 1;
      await load(false);
      btn.disabled = false;
    }
  });

  await load(true);
}

// 主题设置改用官方评论组件时，列表不归主题渲染，页签上的条数单独取一次
export function initWidgetCount() {
  const host = document.querySelector('#comment[data-group]');
  if (!host) return;
  const p = new URLSearchParams({ group: host.dataset.group, kind: host.dataset.kind, name: host.dataset.name, page: 1, size: 1 });
  getJson(`${API}?${p.toString()}`)
    .then((d) => { if (d && d.total) document.querySelectorAll('[data-cw-count="end"]').forEach((el) => { el.textContent = String(d.total); }); })
    .catch(() => {});
}

// ① 页签：文末评论 / 全文批注
export function initCommentTabs() {
  const tabs = document.querySelector('.cw-tabs');
  if (!tabs) return;
  tabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.cw-tab');
    if (!tab) return;
    tabs.querySelectorAll('.cw-tab').forEach((t) => {
      const on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.cw-panel').forEach((p) => p.classList.toggle('is-active', p.dataset.panel === tab.dataset.tab));
    if (tab.dataset.tab === 'end') window.dispatchEvent(new CustomEvent('bp:comment:refresh'));
  });
}
