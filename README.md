# 个人网站（作品集 + 博客 + 简历）

火星主题的纯静态个人网站。**零依赖、零构建**——不需要安装任何东西，改完文件就是成品。

线上地址：<https://zcx-666666-zcx.github.io>

## 设计方向

首页采用火星影像与玻璃星环，浮层控件沿用 Liquid Glass 风格。

- 首屏突出姓名与作品，点击「终端」可输入命令；玻璃材质留给导航、命令面板、唱机等浮层
- 内容层保持实底可读，避免玻璃叠玻璃
- `Ctrl/⌘ + K` 命令面板；Vim 风 `g` 后再按字母跳转
- Sora 显示字体 + 系统中文；尊重 `prefers-reduced-transparency`

## 文件结构

```
personal-website/
├── index.html          首页（作品 / 关于 / GitHub / 开源 / 联系）
├── blog.html           博客列表
├── resume.html         简历（支持「打印 / 导出 PDF」）
├── 404.html            路由未命中
├── robots.txt          搜索引擎抓取规则
├── sitemap.xml         站点地图
├── posts/              博客文章（复制 _template.html）
├── assets/
│   ├── css/style.css   设计系统
│   ├── js/main.js      主题 / 导航 / 博客 / 统计
│   ├── js/sky.js       恒星投影 / 银河背景 / 观星手势
│   ├── js/orbit.js     首页交互 / 作品详情 / 贡献日历
│   ├── js/hud.js       命令面板 / 启动日志 / 视差 / 进度轨
│   ├── js/music.js     碟片音乐播放器
│   └── data/           GitHub 动态与博客统计（部署时刷新）
└── .github/workflows/  同步到公开 Pages 仓库
```

## 公开内容

作品区使用概念图，工作内容写在首页和简历中。开源项目链接在首页手动维护，自动同步仅更新 GitHub 贡献日历。发布前请同时检查页面、分享预览和 assets 目录中的可访问文件。

修改火星首屏后可运行 `python make_og_image.py`，用本机 Chrome 生成分享图。

## 本地预览

```bash
# Python
python -m http.server 8000

# 或 Node
npx serve .
```

访问 http://localhost:8000 。站点通过 `fetch` 加载数据，请勿直接双击打开 HTML。

## 快捷键

| 按键 | 作用 |
|------|------|
| `Ctrl/⌘ + K` | 打开 / 关闭命令面板 |
| `g` 然后 `h/s/w/a/o/g/b/r/m/x` | 跳转首页 / 观星 / 作品 / 关于 / GitHub / 开源 / 博客 / 简历 / 邮件 / 外链 GitHub |
| `t`（面板内） | 切换主题 |

## 星空漫游

首页点击空白处触发流星，点击「观星」或打开 [星空漫游](https://zcx-666666-zcx.github.io/index.html#stargaze) 进入星图。拖动或按方向键环顾，滚轮、双指或加减键缩放，点击恒星查看视星等。点击目标名称或按 Home 重新定位，按 Esc 退出。

天空使用 J2000 坐标，不按本地时间和经纬度计算地平线。银河底图来自 [NASA SVS](https://svs.gsfc.nasa.gov/4851/)，星表来自 [D3-Celestial](https://github.com/ofrohn/d3-celestial)，筛选视星等不超过 6.5 的恒星。数据字段和许可见 `assets/credits.json`。火星、星环和流星为艺术效果。无 WebGL 时保留可交互的恒星层，无星表时保留静态首屏。

## 写新博客

1. 复制 `posts/_template.html`，英文短横线命名；
2. 修改标题、日期、正文、摘要和两处 example.html；
3. 在 sitemap.xml 加入网址，并在 assets/js/main.js 的 POST_LOG 数组开头添加一条记录。博客目录、标签、相邻文章、命令面板和终端共用这份列表，第一篇发布后空页自动隐藏。

```js
{ path: '/posts/my-first-post.html', title: '文章标题', date: '2026-12-26',
  summary: '一句话摘要', tags: ['随笔'], hint: '随笔' },
```

4. 本地可跑 `python make_site_stats.py` 预览字数（部署时也会自动统计）。

## 部署

- **源码（私有）**：`zcx-666666-zcx/personal-website`
- **发布（公开）**：`zcx-666666-zcx/zcx-666666-zcx.github.io`
- push 到 `main` → Actions 同步站点文件（含 `robots.txt` / `sitemap.xml`）并刷新 GitHub 动态数据

## 约定

见 `AGENTS.md`：中文 commit、改完推送、保持纯静态。
