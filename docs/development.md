# 开发指南

halo-theme-boommanpro 的目录结构与开发注意事项。构建与打包命令见 [README](../README.md#开发)。

## 目录结构

构建产物 `templates/assets/dist/` 由 Vite 生成，源码位于 `src/`：

```
src/
├── css/
│   ├── _variables.scss   # 色板、字体栈、正文列宽等设计变量
│   ├── _base.scss        # 重置、正文、按钮、入场动效、页面间过渡、无障碍工具类
│   ├── _layout.scss      # 顶部信息条、报头、导航、页脚
│   ├── _home.scss        # 首页各区块
│   ├── _post.scss        # 文章与独立页面
│   ├── _pages.scss       # 内页标题区（文章、生活、拾贝、分类、标签与技能库顶部共用的版式）、文章列表、分类、标签、友链、错误页
│   ├── _life.scss        # 生活刊的卡片网格
│   ├── _picks.scss       # 拾贝的链接卡片与标签筛选
│   ├── _widgets.scss     # 搜索 / 评论组件的配色对接
│   ├── _codeblock.scss   # 代码块标题栏 + 整块收起
│   ├── _callout.scss     # 提示组件
│   ├── _annotate.scss    # 批注：右栏布局、下划线、卡片、抽屉、悬浮入口
│   ├── _comments.scss    # 评论区：页签、评论项、表单（文末评论与批注共用）
│   └── _print.scss
├── js/                   # 主题切换、进度条、入场动效、导航、目录、高亮、搜索等行为脚本
└── main.js               # 入口
```

## 文章页增强

四个模块都在 `src/js/` 下：

- `codeblock.js`、`callout.js` 由 `main.js` 直接调用，先改正文 DOM（包代码块、转换提示组件）
- `annotate.js`（批注）、`comments.js`（评论区与共用引擎：接口、渲染片段、表单）由 `post-extras.js` 包在一起，只有页面里出现批注栏或评论区时才动态加载成单独一个块；它接着在改完的正文的段落上定位

批注是 Halo 评论，存在合成的 subject `theme.halo.boommanpro / PostAnnotation / <文章 metadata.name>` 下，锚点（段落序号、起止偏移、所引文字与前后缀）以 `@@anno:{...}` 写在 raw 第一行，`content` 保持干净。段落序号按 `.post-content` 里的 `p / li / h2–h6 / td / th / dd / dt / figcaption` 的文档顺序数，所以代码块标题栏和提示组件必须在 `initAnnotate()` 之前处理完，而且这两个处理不能再改变段落集合（标题栏里的文字要排除在段落之外）。

右栏在 ≥1200px 时是三列网格「正文 | 伸缩空隙 | 目录+批注」，正文贴容器左边、右栏贴容器右边，和首页的内容边线对齐；卡片用绝对定位按所评段落排，放不下时往下顺延。

## 3D 作者像

`src/js/avatar.js` 是首页的 3D 作者像，会被单独打成一个块，只有页面里出现作者像（`#aboutAvatar`）时才动态加载。它用到的 three.js r128、GLTFLoader 和 meshopt 解码器放在 `templates/assets/vendor/`，模型放在 `templates/assets/avatar/avatar.glb`。换了模型文件记得把 `avatar.js` 里的 `MODEL_REV` 加一，访客本地的缓存才会更新。

主题自带的静态头像在 `templates/assets/avatar/avatar.jpg`。

## 页面切换与首帧

这是多页站点，每点一个链接都是整页刷新。为了不让每次跳转都「闪一下」，有四层处理，分布在 `templates/modules/head.html` 的内联脚本、`src/js/reveal.js` 和 `_base.scss` 里：

- **首屏入场只放一次**。首页 hero 的五个元素带 `data-enter`，首次到访时淡入 + 上移（终端逐行打字也是这一幕的一部分）；放过就在 `sessionStorage` 记一笔，之后内联脚本给 `<html>` 加 `enter-done`，样式表不再隐藏首屏，首帧即完整。新开标签页会再放一次。首屏以下的区块仍用 `data-reveal` 滚动入场。
- **首屏内的滚动入场元素直接显示**。加载时就在视口里的 `data-reveal` 元素（含刷新、返回时滚动恢复到的位置）加 `.is-in.is-instant`，不做过渡；只有读者滚到的才淡入。原来它们在首帧是透明的，要等 IntersectionObserver 回调后才浮出来，每开一页都先空一块。
- **字体 `font-display: fallback`**。`swap` 在多页站点里等于每次开页都「先画系统宋体，分片到了再换一遍」。`fallback` 是先等字体 100ms，等得到就用它画首帧——老访客的分片在缓存里，几毫秒就到，首帧就是思源宋体；等不到才先画回退字体，分片到了再换上，所以最终一定是思源宋体。第一次到访那页会换一次字。以前用的 `optional` 没有这一步：机器忙、分片超过 100ms 才到时，整页会一直停在回退字体，翻页时刊名忽宽忽窄。
- **跨文档 View Transition**。`@view-transition { navigation: auto }` 让支持它的浏览器（Chrome / Edge 126+、Safari 18.2+）在整页跳转时保留旧页、等新页画好再交接，中间不露空白；其它浏览器原样硬切，不需要脚本。地址栏输入、书签、刷新不触发；跟随系统「减弱动态效果」时关闭。过渡本身不用浏览器默认的交叉淡入——那是新旧两页整屏半透明叠在一起，「文章」压着「拾贝」，看起来就是切换时闪一下。现在顶部信息条、报头、导航各是一组（`view-transition-name: site-utility / site-masthead / site-nav`），两页里一样的它们直接换成新版、始终清晰；其余内容旧的立刻撤掉，只露纸色底，新的在上面 0.16s 淡入。

另外 `<html>` 也铺了纸色（原来只有 `body`），macOS 回弹和比视口矮的页面不再露出浏览器默认的白底，深色模式下尤其明显。

还有一处主题管不到：Halo 给 HTML 的响应头是 `Cache-Control: no-store`，浏览器每次都重新请求页面，也不进往返缓存（「后退」同样整页重载），链接预取也用不上。要改善得在反向代理上把 HTML 的这个头改成 `no-cache`，静态资源不受影响。

## 站点图标

站点图标在 `templates/assets/` 下：`favicon.svg` 是黑白线稿，靠 SVG 里的 `prefers-color-scheme` 跟着浏览器变色（浅色黑线、深色白线）——favicon 是一张独立图片，读不到页面里的变量，标签栏是深是浅只能这样判断；`favicon-ink.svg` 是固定黑线的版本；`favicon-32x32*.png` 给不认 SVG 的 Safari 兜底，`apple-touch-icon.png` 给 iOS 加到主屏幕用。用哪一版在主题设置的「站点图标配色」里选。

## 字体

标题用的思源宋体（Noto Serif SC）随主题打包，按 `unicode-range` 切片，用到哪些字才下载对应的片；正文走系统字体。这样大陆访客不会因为连不上 Google Fonts 而看不到设计稿的标题效果。`font-display` 统一用 `optional`，原因见「页面切换与首帧」。

`templates/assets/fonts/` 下的 `fonts.css` 由 `scripts/sync-fonts.py` 生成，请勿手改。两套字体均为 SIL OFL 1.1 许可，许可原文见同目录的 `LICENSE-*.txt`。

## 本地调试

可将构建产物同步到 Halo 工作目录 `themes/halo-theme-boommanpro/`。模板默认有缓存，改模板文件后需要重载主题，或以 `--spring.thymeleaf.cache=false` 启动 Halo。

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
