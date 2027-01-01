// ③ 代码块：标题栏 + 整块收起
//
// Halo 的编辑器只保留代码块语言标记的第一个词，```ts 标题 里的标题到不了前台，所以标题按这个顺序取：
//   1. 代码首行的标记：// 标题：xxx   # 标题：xxx   <!-- 标题：xxx -->   （也认 title:）
//   2. <pre data-title="xxx">（其它编辑器或插件可能给）
//   3. 紧挨着代码块的上一级标题
//   4. 都没有就只显示语言和行数
// 首行标记会从代码里去掉，复制时也不会带上。
// 默认整块收起、点标题栏展开；展开状态按块记在本地，下次打开保持。
// 启用了代码高亮插件时，代码本体还是插件渲染（<shiki-code>），这里只在它外面套一层标题栏。

const TITLE_RE = /^\s*(?:(?:\/\/|#|--|;|%|>)\s*(?:标题|title)\s*[:：]\s*(.+?)\s*$|(?:\/\*|<!--|\{\/\*)\s*(?:标题|title)\s*[:：]\s*(.+?)\s*(?:\*\/|--\>|\*\/\})\s*$)/i;
const LANG_NAMES = {
  js: 'JavaScript', javascript: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JSX', ts: 'TypeScript', typescript: 'TypeScript', tsx: 'TSX',
  vue: 'Vue', html: 'HTML', xml: 'XML', svg: 'SVG', css: 'CSS', scss: 'SCSS', less: 'Less', sass: 'Sass', styl: 'Stylus', json: 'JSON', jsonc: 'JSON', json5: 'JSON5',
  bash: 'Shell', sh: 'Shell', shell: 'Shell', zsh: 'Shell', console: 'Shell', powershell: 'PowerShell', ps1: 'PowerShell', cmd: 'CMD', dos: 'CMD',
  yml: 'YAML', yaml: 'YAML', toml: 'TOML', ini: 'INI', properties: 'Properties', env: '.env', dockerfile: 'Dockerfile', docker: 'Dockerfile', makefile: 'Makefile', make: 'Makefile',
  md: 'Markdown', markdown: 'Markdown', mdx: 'MDX', text: '文本', txt: '文本', plain: '文本', plaintext: '文本', diff: 'Diff',
  java: 'Java', kotlin: 'Kotlin', kt: 'Kotlin', groovy: 'Groovy', go: 'Go', golang: 'Go', rust: 'Rust', rs: 'Rust', c: 'C', cpp: 'C++', 'c++': 'C++', h: 'C', hpp: 'C++',
  cs: 'C#', csharp: 'C#', swift: 'Swift', objectiveC: 'Objective-C', objc: 'Objective-C', php: 'PHP', py: 'Python', python: 'Python', rb: 'Ruby', ruby: 'Ruby',
  sql: 'SQL', mysql: 'SQL', postgresql: 'SQL', psql: 'SQL', graphql: 'GraphQL', gql: 'GraphQL', proto: 'Protobuf', lua: 'Lua', r: 'R', matlab: 'MATLAB', dart: 'Dart',
  scala: 'Scala', clojure: 'Clojure', erlang: 'Erlang', elixir: 'Elixir', haskell: 'Haskell', ocaml: 'OCaml', perl: 'Perl', nim: 'Nim', zig: 'Zig', vim: 'Vim', asm: 'Assembly',
  http: 'HTTP', nginx: 'Nginx', apache: 'Apache', latex: 'LaTeX', tex: 'LaTeX', bpy: 'Blender', glsl: 'GLSL', hlsl: 'HLSL', wasm: 'WebAssembly',
};

export function initCodeBlocks() {
  const content = document.querySelector('.post-content');
  if (!content) return;
  const pres = content.querySelectorAll('pre');
  if (!pres.length) return;

  const body = document.body;
  const mode = body.dataset.codeCollapse || 'all';
  const longLines = Number(body.dataset.codeLines) || 12;
  const storeKey = 'bp-cb:' + location.pathname;

  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(storeKey) || '{}');
    } catch (e) {
      return {};
    }
  })();
  const persist = () => {
    try {
      localStorage.setItem(storeKey, JSON.stringify(saved));
    } catch (e) {
      /* 忽略 */
    }
  };

  pres.forEach((pre, i) => {
    const code = pre.querySelector('code');
    const host = pre.closest('shiki-code') || pre;
    if (host.parentElement && host.parentElement.classList.contains('cb-body')) return;
    const holder = code || pre;
    let text = holder.textContent;
    const hasShiki = host !== pre || !!pre.closest('shiki-code');

    // 标题
    let title = pre.getAttribute('data-title') || pre.getAttribute('title') || '';
    if (!title) {
      const first = text.split('\n', 1)[0];
      const m = first.match(TITLE_RE);
      if (m) {
        title = m[1] || m[2];
        // 把标记行从代码里去掉：此时 <code> 里只有一个文字节点
        if (holder.firstChild && holder.firstChild.nodeType === 3) {
          const rest = text.slice(first.length).replace(/^\n/, '');
          holder.firstChild.data = rest;
          text = rest;
          holder.normalize();
        }
      }
    }
    let lang = '';
    (holder.className || '').split(/\s+/).forEach((c) => {
      const m = c.match(/^(?:language|lang)-(.+)$/);
      if (m) lang = m[1].toLowerCase();
    });
    const lines = text.replace(/\n+$/, '').split('\n').length;

    if (!title) {
      // 紧挨着的上一级标题（列表里的代码块跳过：上一级多半是另一项）
      let prev = host.previousElementSibling;
      if (!prev && host.parentElement && host.parentElement.tagName === 'LI') prev = host.parentElement.previousElementSibling;
      if (prev && /^H[2-6]$/.test(prev.tagName)) title = prev.textContent.trim();
    }

    const open = mode === 'none' ? true : i in saved ? !!saved[i] : !(mode === 'all' || (mode === 'long' && lines > longLines));

    const fig = document.createElement('figure');
    fig.className = 'cb' + (hasShiki ? ' cb--shiki' : '') + (open ? ' is-open' : '');
    fig.dataset.cb = String(i);

    const head = document.createElement('div');
    head.className = 'cb-head';
    head.innerHTML = `<button type="button" class="cb-toggle" aria-expanded="${open}" aria-controls="cb-body-${i}"><span class="cb-caret" aria-hidden="true">▸</span><span class="cb-title">${escape(title || '代码')}</span><span class="cb-meta">${lang ? `<span class="cb-lang">${escape(LANG_NAMES[lang] || lang)}</span>` : ''}${lang ? '<span class="cb-sep"> · </span>' : ''}<span class="cb-lines">${lines} 行</span></span><span class="cb-toggle-hint">展开</span></button><div class="cb-acts"><button type="button" class="cb-act" data-act="copy">复制</button></div>`;
    const bodyEl = document.createElement('div');
    bodyEl.className = 'cb-body';
    bodyEl.id = 'cb-body-' + i;
    if (!open) bodyEl.hidden = true;

    // 先把 figure 放到代码块原来的位置，再把代码块挪进去（顺序反了会把代码块从页面里摘掉）
    host.parentNode.insertBefore(fig, host);
    fig.appendChild(head);
    bodyEl.appendChild(host);
    fig.appendChild(bodyEl);

    const set = (isOpen) => {
      fig.classList.toggle('is-open', isOpen);
      bodyEl.hidden = !isOpen;
      head.querySelector('.cb-toggle').setAttribute('aria-expanded', String(isOpen));
      saved[i] = isOpen;
      persist();
    };
    head.querySelector('.cb-toggle').addEventListener('click', () => set(!fig.classList.contains('is-open')));
    head.querySelector('[data-act="copy"]').addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.currentTarget;
      const src = (code || pre).textContent;
      try {
        await navigator.clipboard.writeText(src);
      } catch (err) {
        const ta = document.createElement('textarea');
        ta.value = src;
        ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e2) { /* ignore */ }
        ta.remove();
      }
      btn.classList.add('is-done');
      const old = btn.textContent;
      btn.textContent = '已复制 ✓';
      setTimeout(() => { btn.classList.remove('is-done'); btn.textContent = old; }, 1400);
    });
  });
}

function escape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
