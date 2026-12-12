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

// 封面故事右侧的卡片框里放几个技能。固定为两行两列：框的高度不随技能数量变
// （多到 5 个会多出第三行、右下角还空着一格），其余的进 Skill 中心看。
const HOME_SKILL_COUNT = 4;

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
      const shown = skills.slice(0, HOME_SKILL_COUNT);
      // 分类角标的作用是区分不同类别的卡片；这几张同属一类时它没有信息量，不显示
      const categories = new Set(shown.map((s) => s.categoryName || ''));
      const showBadge = categories.size > 1;
      const frag = document.createDocumentFragment();
      shown.forEach((s) => {
        const chip = document.createElement('a');
        chip.className = 'skill-chip';
        chip.href = skillUrl + '#/d/' + encodeURIComponent(s.name);
        if (showBadge && s.categoryName) {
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
        // 简介交给样式截成两行并带省略号（见 .sk-desc）。不按字数硬切：卡片宽度会变，
        // 硬切会出现「（React +」这样断在半截、又没有省略号的句子。
        // 只留前 120 个字：两行最多也就用到这些，再长的部分不必带进页面。
        desc.textContent = String(s.summary || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        chip.appendChild(desc);
        frag.appendChild(chip);
      });
      grid.replaceChildren(frag);
    })
    .catch(() => {
      /* 保留降级内容 */
    });
}
