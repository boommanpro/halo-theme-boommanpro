# halo-theme-boommanpro

纸与墨（Paper & Ink）风格的 [Halo](https://github.com/halo-dev/halo) 个人技术期刊主题，基于 [boommanpro.cn](https://boommanpro.cn/) 站点设计概念稿重构。

![preview](docs/screenshots/01-desktop-home.png)

## 特性

- **纸墨美学**：衬线标题 + 无衬线正文 + 等宽代码的三元字体体系，双细线分隔、纸面底色、朱砂强调色
- **字体自托管**：标题用的思源宋体（Noto Serif SC）随主题打包，按 `unicode-range` 切片、用到哪些字才下载对应的片；正文走系统字体。大陆访客不再因为连不上 Google Fonts 而看不到设计稿的标题效果
- **亮 / 暗色模式**：三层变量体系（基础色板 → 语义映射 → 组件消费），一键切换无闪烁，未手动选择时跟随系统
- **插件配色对接**：通过 `data-color-scheme` 与 CSS 变量，让「搜索组件」「评论组件」「代码高亮」等官方插件跟随主题的深浅色与纸墨色板
- **全站响应式**：移动端导航可横向滚动、搜索入口固定在导航条右端、Hero 统计一行三格、文章目录折叠为面板
- **阅读体验**：代码高亮按需加载（启用了代码高亮插件时自动让位）、阅读进度条、目录滚动高亮、标签与上下篇、相关文章推荐
- **可访问性**：「跳到正文」、导航当前项（`aria-current`）在服务端判定、下拉菜单支持键盘操作、错误页不收录
- **SEO**：标题、描述、canonical、Open Graph 与结构化数据（文章 BlogPosting / 站点 WebSite / 作者 Person）由模板统一生成
- **Skill 技能中心**：配套 [halo-plugin-skill-showcase](https://github.com/boommanpro/halo-plugin-skill-showcase) 插件，以自定义页面模板呈现纸墨风技能库（卡片网格 / 分类筛选 / 搜索 / 多文件浏览），首页封面故事右侧的示意卡片取插件实时数据。每条提示词、每个技能都有可分享的真实地址（`/skill/p/{name}`、`/skill/d/{name}` 等），发到聊天软件里显示的是它自己的标题和摘要
- **可交互的 3D 作者像**：首页「关于」的作者像可以是一个 3D 人物——鼠标移到哪儿它转到哪儿，按住能拖着转，点一下会跳。滚到「关于」附近才开始加载，模型下载完存进本地；不支持 WebGL 或者访客开着省流量时，自动退回静态作者像。右上角有「3D / 头像」切换，访客可以换成静态头像，点过之后会记住；默认展示哪个、出不出这个按钮都能在主题设置里配
- **技术刊 / 生活刊 / 拾贝**：站点按文章所属的分类在服务端分成三刊。归入「生活」分类的文章不进首页、归档、分类与标签的列表和统计，只在「生活刊」页面里按「配图 + 日期」的卡片网格展示；归入「拾贝」分类的文章同样独立出来，在「拾贝」页面里按「链接卡片 + 标签筛选」展示，用来收外部信息（每条收藏是一篇文章，卡片直接链到原文，方便学习和回顾）；导航里的「生活」「拾贝」和「技能」一样是普通菜单项
- **不依赖外部服务**：视觉全部由 CSS/SVG 完成，字体和 3D 用的 three.js 都随主题自托管，不请求任何第三方脚本或字体服务

## 截图

| 桌面文章页 | 移动端首页 |
|---|---|
| ![post](docs/screenshots/02-desktop-post.png) | ![mobile](docs/screenshots/01-mobile-home.png) |

| Skill 技能中心（桌面） | Skill 技能中心（移动端） |
|---|---|
| ![skills](docs/screenshots/06-desktop-skills.png) | ![skills-mobile](docs/screenshots/05-mobile-skills.png) |

## 环境要求

- Halo `>= 2.20.0`
- 可选插件（不装也不影响其它页面）：
  - [搜索组件](https://www.halo.run/store/apps/app-DlacW)：启用后导航栏出现搜索入口，支持 `⌘K / Ctrl+K`
  - 评论组件（PluginCommentWidget）：启用后文章与页面底部出现评论区
  - [halo-plugin-skill-showcase](https://github.com/boommanpro/halo-plugin-skill-showcase) `>= 0.1.2`：Skill 技能中心；`>= 0.5.0` 时技能库的每个视图有可分享的真实地址

## 安装

### 方式一：Release 下载（推荐）

1. 前往 [Releases](https://github.com/boommanpro/halo-theme-boommanpro/releases) 下载最新的 `halo-theme-boommanpro-x.x.x.zip`
2. Halo Console → **外观** → **主题** → **安装** → 上传 zip 包
3. 安装完成后 **启用** 本主题

### 方式二：在线安装

Console → 外观 → 主题 → 安装，填入仓库地址：

```
https://github.com/boommanpro/halo-theme-boommanpro.git
```

## 启用 Skill 技能中心

主题内置 `skill` 自定义页面模板，配合 skill-showcase 插件使用：

1. 安装并启用 [halo-plugin-skill-showcase](https://github.com/boommanpro/halo-plugin-skill-showcase) 插件
2. 在插件管理界面添加技能分类与技能条目（支持 Markdown / ZIP 项目 / 外链三种类型）
3. Console → **页面** → **新建页面**，模板选择 **「Skill 技能中心」**，slug 建议设为 `skills`，发布
4. 访问 `https://你的域名/skills` 即可看到纸墨风技能中心
5. 在主题设置的「首页 · 封面故事」里把 **Skill 页面路径** 填成上一步的地址（如 `/skills`），首页示意卡片的链接才会指向正确

> 未安装插件时，该模板页会显示空数据提示，首页保留设置里填写的静态示意卡片。

### 分享到聊天软件时的标题

技能库的站内跳转用的是真实地址（`/skill/prompts`、`/skill/pt/{主题}`、`/skill/c/{分类}`、`/skill/p/{提示词}`、`/skill/d/{技能}`），不是 `#` 后面的 hash。原因很直接：聊天软件、社交平台抓链接预览时不执行脚本，`#` 后面的部分也不会发给服务器，hash 链接只能拿到 `/skill` 自己的标题。

这些地址由插件（`>= 0.5.0`）按路径渲染本主题的 `skill.html`，并把这一条的标题、摘要放进模型变量 `skillRoute`，模板据此输出 `<title>`、Open Graph 标签和一份不依赖脚本的正文。页面的 slug 改了，这些地址跟着变。

旧的 hash 链接（`/skill#/p/xxx`）仍然可用：打开后脚本会把它换成对应的真实地址。

> 插件低于 0.5.0 时，页面照常可用，但真实地址打不开（404）。升级顺序是先插件、后主题。

## 启用生活刊

主题把文章分成「技术刊」「生活刊」和「拾贝」三刊，按**文章所属的分类**在服务端区分：

- **技术刊**：其余所有文章。首页的封面故事、文章索引、「写作存档」统计，归档、分类、标签的列表和篇数都只算技术刊
- **生活刊**：归入生活分类的文章。文章页照常，上一篇 / 下一篇和相关阅读只在生活刊里找
- **拾贝**：归入拾贝分类的文章，见下一节

1. 在主题设置「生活刊」里填**生活分类别名**（多个用英文逗号分隔，默认 `thoughts`），别名可在「文章 → 分类」里查看
2. Console → **页面** → **新建页面**，模板选择 **「生活刊」**，slug 建议设为 `life`，发布。页面正文不显示，只借用标题和摘要
3. Console → **系统** → **菜单**，在主菜单里加一项指向这个页面（如 `/life`），顺序随意
4. 给生活刊的文章配上封面。卡片的配图依次取文章封面、正文里的第一张图，都没有时显示「日期卡」

> 从旧版本升级后，「生活刊」设置组会自动补上默认值，不改设置也能直接生效。
> 搜索组件、RSS / 站点地图和 Journey 插件用的是 Halo 与插件各自的数据，仍会包含生活刊和拾贝的文章。
> 文章列表一次取最新的 1000 篇，超出部分不参与三刊的划分和统计。
> 标签页的篇数是实际带着该标签的技术文章数，不用 Halo 记在标签上的数字：删过文章的站点上那个数容易偏大，会和点进去看到的条数对不上。

## 启用拾贝

拾贝用来收外部信息：读到的好文章、好用的工具、想回头再看的论文，每捡一条就在拾贝分类下发一篇文章。**每条收藏是一篇文章**，标题写这篇东西叫什么，摘要写一句心得，想跳原文就在摘要里贴上链接。

1. 在主题设置「拾贝」里填**拾贝分类别名**（多个用英文逗号分隔，默认 `picks`），别名可在「文章 → 分类」里查看
2. Console → **页面** → **新建页面**，模板选择 **「拾贝」**，slug 建议设为 `picks`，发布。页面正文不显示，只借用标题和摘要
3. Console → **系统** → **菜单**，在主菜单里加一项指向这个页面（如 `/picks`），顺序随意
4. 在拾贝分类下发文章。给文章打上标签（如「AI」「工具」「论文」），页面上就能按标签筛

拾贝页面是按时间倒序的链接卡片，每张卡片：

- **来源 + 日期**：来源是原文的域名（如 `github.com`）
- **标题**：点进去是自己写的这篇（心得和笔记）
- **心得**：文章摘要，摘要里夹着的链接不重复显示
- **标签**：点一下等于在顶部选中这个标签
- **原文**：外链，新标签页打开

**原文地址怎么取**：先看文章摘要里的第一个链接；摘要里没有链接，再读正文里的第一个链接。都没有时卡片上显示「笔记」，不出现「原文」按钮。摘要是必填的心得，建议把链接直接放在摘要里。

页面顶部有标签筛选和「随机回顾一条」（在学习集合里随手翻一条，滚过去并描一圈边）。两者都靠脚本，没有脚本时筛选条不显示、卡片全部可见。

> 同时属于生活分类和拾贝分类的文章算生活刊。拾贝的文章同样不进首页、归档、分类与标签的列表和统计；标签页如果只剩拾贝的文章，会指一下去哪儿看。
> 从旧版本升级后，「拾贝」设置组会自动补上默认值；没有建拾贝分类之前，拾贝页面会显示一行提示，不影响其它页面。

## 页面模板一览

| 模板 | 路径 | 说明 |
|---|---|---|
| 首页 | `templates/index.html` | Hero + 封面故事 + 最新文章 + 宣言 + 精选项目 + 关于 |
| 文章 | `templates/post.html` | 正文 / 目录 / 标签 / 版权 / 上下篇 / 相关阅读 |
| 归档 | `templates/archives.html` | 年份速查 + 按年月分组 |
| 分类列表 / 分类 | `categories.html` / `category.html` | |
| 标签列表 / 标签 | `tags.html` / `tag.html` | 标签胶囊带文章数 |
| 独立页面 | `page.html` | |
| 友链 | `links.html` | 需启用友情链接插件 |
| Skill 技能中心 | `skill.html` | 自定义页面模板，需配合插件 |
| Journey 交互式旅程 | `journey.html` | 自定义页面模板，需配合 JourneyHome 插件 |
| 生活刊 | `life.html` | 自定义页面模板，卡片在 `modules/life.html` |
| 拾贝 | `picks.html` | 自定义页面模板，链接卡片在 `modules/picks.html` |
| 404 / 错误页 | `error/error.html` | 按状态码给出中文说明，不收录 |

## 主题配置

启用主题后，Console → 外观 → 主题 → Boommanpro → **设置**，可配置：

- **全局**：报头刊名与副标题、站点描述、分享封面图、站点图标配色、社交链接、评论开关、备案号、归档页路径
- **首页 · 开篇**：大标题、副标题、按钮、统计数字（可勾选「实时统计文章总数」）、终端演示内容
- **首页 · 封面故事**：界面示意开关、图注、Skill 页面路径、降级示意卡片
- **首页 · 宣言 / 精选项目 / 关于**：宣言引语与出处、项目卡片、作者像与信息列表。作者像有四项：「作者像」填一张正方形的彩色头像，显示时裁成圆形（留空则用主题自带的）；「3D 作者像」填 `default` 用主题自带的模型，也可以填自己的 `.glb` 地址，留空则只显示静态图片；「默认展示」选先给访客看 3D 还是头像；「切换按钮」决定出不出右上角的「3D / 头像」切换（后两项只在启用了 3D 时有意义）
- **生活刊**：生活分类别名、生活刊引言、没有封面时是否用正文第一张图作配图
- **拾贝**：拾贝分类别名、拾贝引言
- **文章**：目录开关、相关文章数量、版权声明
- **页脚**：标语、起始年份、底部左右文字

> **关于首页的 description**：Halo 会在首页追加「设置 → SEO」里的站点描述，而主题也会输出一条。两者都填会出现两条 description，请把后台 SEO 设置里的站点描述留空，统一在主题的「站点描述」里维护。

## 开发

```bash
# 安装依赖
pnpm install

# 构建（SCSS/JS → templates/assets/dist）
pnpm run build

# 监听模式开发
pnpm run dev

# 打包 Release zip
pnpm run zip

# 校验自托管字体文件是否齐全
pnpm run fonts:check

# 重新拉取字体切片并生成 fonts.css（需要能访问 Google Fonts）
pnpm run fonts
```

构建产物 `templates/assets/dist/` 由 Vite 生成，源码位于 `src/`：

```
src/
├── css/
│   ├── _variables.scss   # 色板、字体栈、正文列宽等设计变量
│   ├── _base.scss        # 重置、正文、按钮、入场动效、无障碍工具类
│   ├── _layout.scss      # 顶部信息条、报头、导航、页脚
│   ├── _home.scss        # 首页各区块
│   ├── _post.scss        # 文章与独立页面
│   ├── _pages.scss       # 归档、分类、标签、友链、错误页
│   ├── _life.scss        # 生活刊的卡片网格
│   ├── _picks.scss       # 拾贝的链接卡片与标签筛选
│   ├── _widgets.scss     # 搜索 / 评论组件的配色对接
│   └── _print.scss
├── js/                   # 主题切换、进度条、导航、目录、高亮、搜索等行为脚本
└── main.js               # 入口
```

`src/js/avatar.js` 是首页的 3D 作者像，会被单独打成一个块，只有页面里出现作者像（`#aboutAvatar`）时才动态加载。它用到的 three.js r128、GLTFLoader 和 meshopt 解码器放在 `templates/assets/vendor/`，模型放在 `templates/assets/avatar/avatar.glb`。换了模型文件记得把 `avatar.js` 里的 `MODEL_REV` 加一，访客本地的缓存才会更新。

主题自带的静态头像在 `templates/assets/avatar/avatar.jpg`。站点图标也在 `templates/assets/` 下：`favicon.svg` 是黑白线稿，靠 SVG 里的 `prefers-color-scheme` 跟着浏览器变色（浅色黑线、深色白线）——favicon 是一张独立图片，读不到页面里的变量，标签栏是深是浅只能这样判断；`favicon-ink.svg` 是固定黑线的版本；`favicon-32x32*.png` 给不认 SVG 的 Safari 兜底，`apple-touch-icon.png` 给 iOS 加到主屏幕用。用哪一版在主题设置的「站点图标配色」里选。

`templates/assets/fonts/` 下的 `fonts.css` 由 `scripts/sync-fonts.py` 生成，请勿手改。两套字体均为 SIL OFL 1.1 许可，许可原文见同目录的 `LICENSE-*.txt`。

本地调试可将构建产物同步到 Halo 工作目录 `themes/halo-theme-boommanpro/`。模板默认有缓存，改模板文件后需要重载主题，或以 `--spring.thymeleaf.cache=false` 启动 Halo。

## 发布流程

仓库配置了 GitHub Actions 自动构建：

- **CI**：push / PR 时自动安装依赖并构建校验
- **Release**：推送 `v*` 标签时自动构建 zip 并创建 Release

```bash
# 例：发布 1.4.0
# 1. 更新 theme.yaml 与 package.json 中的 version
# 2. 提交并打标签
git tag v1.4.0 && git push origin v1.4.0
# 3. Actions 自动构建并发布 Release
```

## 许可

[MIT](LICENSE) © [boommanpro](https://boommanpro.cn)
