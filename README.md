# halo-theme-boommanpro

纸与墨（Paper & Ink）风格的 [Halo](https://github.com/halo-dev/halo) 个人技术期刊主题。

- **演示站**：<https://boommanpro.cn/>
- **环境要求**：Halo `>= 2.20.0`
- **许可**：[MIT](LICENSE)

![preview](docs/screenshots/01-desktop-home.png)

## 特性

- **纸墨美学**：衬线标题、无衬线正文、等宽代码的三元字体体系，纸面底色与朱砂强调色
- **亮 / 暗色模式**：一键切换无闪烁，未手动选择时跟随系统；搜索、评论、代码高亮等插件通过 CSS 变量跟随主题配色
- **页面切换不闪屏**：首屏入场动效每个标签页只放一次；字体缓存命中时首帧就是思源宋体，不会中途换字；整页跳转时报头和导航原地不动、正文淡入衔接，没有新旧两页的叠影（Chrome / Edge 126+、Safari 18.2+，其它浏览器原样显示）
- **技术刊 / 生活刊 / 拾贝**：按文章分类在服务端分成三刊，各自有独立的页面与列表
- **Skill 技能中心**：配合 [halo-plugin-skill-showcase](https://github.com/boommanpro/halo-plugin-skill-showcase) 展示技能库与提示词收藏；每条提示词、每个技能都有可分享的真实地址，分享到聊天软件时显示的是条目自己的标题
- **Journey 交互式旅程**：配合 [halo-plugin-journey-home](https://github.com/boommanpro/halo-plugin-journey-home) 呈现可漫步的 3D 纸墨小街
- **可交互的 3D 作者像**：跟随鼠标、可拖拽，不支持 WebGL 或开启省流量时退回静态头像
- **阅读体验**：目录滚动高亮、阅读进度条、相关文章推荐，代码高亮按需加载
- **Word 式段落批注**：划选正文任意文字就能批注，批注卡在右栏目录下方按段落对齐，支持递归回复，作者可以「解决」批注（解决后默认隐藏，顶部可切「全部」）；下划线按人分色、作者固定朱砂；窄屏收进抽屉，另有「全文批注」页签汇总
- **代码块标题栏**：整块默认收起、点标题展开，标题从代码首行标记或上一级标题自动取；`GitHub` 风格的五种提示组件（NOTE / TIP / IMPORTANT / WARNING / CAUTION），可默认折叠
- **评论区由主题渲染**：「文末评论 / 全文批注」两个页签，作者与访客区分，匿名访客填昵称邮箱即可评论，不再依赖评论组件插件
- **SEO 与可访问性**：canonical、Open Graph 与结构化数据，键盘可操作的导航与「跳到正文」入口
- **全站响应式**，不请求任何第三方脚本或字体服务

## 截图

| 桌面文章页 | 移动端首页 |
|---|---|
| ![post](docs/screenshots/02-desktop-post.png) | ![mobile](docs/screenshots/01-mobile-home.png) |

| Skill 技能中心（桌面） | Skill 技能中心（移动端） |
|---|---|
| ![skills](docs/screenshots/06-desktop-skills.png) | ![skills-mobile](docs/screenshots/05-mobile-skills.png) |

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

## 页面模板与可选插件

主题内置四个自定义页面模板，需在 Console → **页面** → 新建页面时选择对应模板：

| 模板 | 文件 | 用途 | 依赖 |
|---|---|---|---|
| Skill 技能中心 | `templates/skill.html` | 技能库与提示词收藏 | [halo-plugin-skill-showcase](https://github.com/boommanpro/halo-plugin-skill-showcase) `>= 0.1.2`；可分享的真实地址需插件 `>= 0.5.0` |
| Journey 交互式旅程 | `templates/journey.html` | 3D 纸墨小街 | [halo-plugin-journey-home](https://github.com/boommanpro/halo-plugin-journey-home)（需主题 `>= 1.3.0`） |
| 生活刊 | `templates/life.html` | 生活类文章的配图卡片网格 | 无 |
| 拾贝 | `templates/picks.html` | 外部收藏的链接卡片 | 无 |

另有两个可选插件，不安装也不影响其它页面：

- [搜索组件](https://www.halo.run/store/apps/app-DlacW)：启用后导航栏出现搜索入口，支持 `⌘K / Ctrl+K`
- 评论组件（PluginCommentWidget）：不装也可以。主题默认自己渲染文章页的「文末评论」；想要官方组件的样式时，在主题设置 → 文章 → 「评论样式」里选「官方评论组件」，装上插件后它就会出现在「文末评论」页签里

## 配置

启用后可在 Console → 外观 → 主题 → Boommanpro → **设置** 中配置全局信息、首页各区块、生活刊与拾贝的分类、文章页和页脚。各模板的启用步骤与全部配置项见 [使用指南](docs/usage.md)。

## 开发

```bash
pnpm install          # 安装依赖
pnpm run build        # 构建 SCSS/JS → templates/assets/dist
pnpm run dev          # 监听模式开发
pnpm run zip          # 打包 Release zip
pnpm run fonts:check  # 校验自托管字体文件是否齐全
pnpm run fonts        # 重新拉取字体切片并生成 fonts.css（需要能访问 Google Fonts）
```

目录结构、3D 作者像与字体的注意事项见 [开发指南](docs/development.md)。

## 发布

推送 `v*` 标签后，GitHub Actions 会自动构建 zip 并创建 Release。发布前先更新 `theme.yaml` 与 `package.json` 中的 `version`。

## 许可

[MIT](LICENSE) © [boommanpro](https://boommanpro.cn)
