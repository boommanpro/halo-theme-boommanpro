// 首页：导航栏的滚动栏目指示 + 封面故事里的 Skill 卡片

export function initNavSpy() {
  const navCurrent = document.getElementById('navCurrent');
  const sections = document.querySelectorAll('main section[data-navlabel]');
  if (!navCurrent || !sections.length) return;

  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            navCurrent.textContent = entry.target.dataset.navlabel;
          }
        });
      },
      { rootMargin: '-42% 0px -52% 0px' }
    );
    sections.forEach((s) => spy.observe(s));
  }
}

// 用 skill-showcase 插件的实时数据替换服务端渲染的静态示意；
// 接口地址与详情页路径由模板写在 data 属性上，接口不可用时保留降级内容。
export function initHomeSkills() {
  const grid = document.getElementById('homeSkillsGrid');
  const api = grid && grid.dataset.skillApi;
  if (!api || !window.fetch) return;
  const skillUrl = grid.dataset.skillUrl || '/skill';

  fetch(api, { headers: { Accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((skills) => {
      if (!Array.isArray(skills) || !skills.length) return;
      const frag = document.createDocumentFragment();
      skills.slice(0, 6).forEach((s) => {
        const chip = document.createElement('a');
        chip.className = 'skill-chip';
        chip.href = skillUrl + '#/d/' + encodeURIComponent(s.name);
        if (s.categoryName) {
          const badge = document.createElement('span');
          badge.className = 'sk-badge';
          badge.textContent = s.categoryName;
          chip.appendChild(badge);
        }
        const name = document.createElement('span');
        name.className = 'sk-name';
        name.textContent = s.displayName || s.name;
        chip.appendChild(name);
        const desc = document.createElement('span');
        desc.className = 'sk-desc';
        desc.textContent = String(s.summary || '').replace(/\s+/g, ' ').slice(0, 26);
        chip.appendChild(desc);
        frag.appendChild(chip);
      });
      grid.replaceChildren(frag);
    })
    .catch(() => {
      /* 保留降级内容 */
    });
}
