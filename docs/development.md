# 开发指南

halo-theme-boommanpro 的目录结构与开发注意事项。构建与打包命令见 [README](../README.md#开发)。

## 目录结构

构建产物 `templates/assets/dist/` 由 Vite 生成，源码位于 `src/`：

```
src/
├── css/
│   ├── _variables.scss   # 色板、字体栈、正文列宽等设计变量
│   ├── _base.scss        # 重置、正文、按钮、入场动效、无障碍工具类
│   ├── _layout.scss      # 顶部信息条、报头、导航、页脚
│   ├── _home.scss        # 首页各区块
│   ├── _post.scss        # 文章与独立页面
│   ├── _pages.scss       # 内页标题区（文章、生活、拾贝、分类、标签与技能库顶部共用的版式）、文章列表、分类、标签、友链、错误页
│   ├── _life.scss        # 生活刊的卡片网格
│   ├── _picks.scss       # 拾贝的链接卡片与标签筛选
│   ├── _widgets.scss     # 搜索 / 评论组件的配色对接
│   └── _print.scss
├── js/                   # 主题切换、进度条、导航、目录、高亮、搜索等行为脚本
└── main.js               # 入口
```

## 3D 作者像

`src/js/avatar.js` 是首页的 3D 作者像，会被单独打成一个块，只有页面里出现作者像（`#aboutAvatar`）时才动态加载。它用到的 three.js r128、GLTFLoader 和 meshopt 解码器放在 `templates/assets/vendor/`，模型放在 `templates/assets/avatar/avatar.glb`。换了模型文件记得把 `avatar.js` 里的 `MODEL_REV` 加一，访客本地的缓存才会更新。

主题自带的静态头像在 `templates/assets/avatar/avatar.jpg`。

## 站点图标

站点图标在 `templates/assets/` 下：`favicon.svg` 是黑白线稿，靠 SVG 里的 `prefers-color-scheme` 跟着浏览器变色（浅色黑线、深色白线）——favicon 是一张独立图片，读不到页面里的变量，标签栏是深是浅只能这样判断；`favicon-ink.svg` 是固定黑线的版本；`favicon-32x32*.png` 给不认 SVG 的 Safari 兜底，`apple-touch-icon.png` 给 iOS 加到主屏幕用。用哪一版在主题设置的「站点图标配色」里选。

## 字体

标题用的思源宋体（Noto Serif SC）随主题打包，按 `unicode-range` 切片，用到哪些字才下载对应的片；正文走系统字体。这样大陆访客不会因为连不上 Google Fonts 而看不到设计稿的标题效果。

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
