# OmniKit

日常在线小工具合集，部署在 GitHub Pages。电脑浏览器为主，手机也能用。
所有处理都在浏览器本地完成，不上传文件。

## 目录结构

```
OmniKit/
├── index.html            主界面（工具箱）
├── assets/               Logo、横幅插画
├── icons/                每个工具的立体图标
├── core/
│   ├── theme.css         配色、字号、圆角、阴影（换风格只改这里）
│   ├── ui.css            公共组件：按钮、标签、开关、面板、卡片
│   ├── shell.css         主界面布局
│   ├── tool.css          工具页面布局
│   ├── core.js           本地存储、中英文切换、深浅色、图标、提示
│   ├── shell.js          主界面逻辑：搜索、分类、收藏、最近使用
│   └── tool.js           工具页面顶部栏逻辑
└── tools/
    ├── registry.js       工具登记表
    ├── _template/        新工具模板
    └── <tool-id>/        每个工具一个文件夹
```

## 新增一个工具

登记表里有 `slot-02` 到 `slot-13` 共 12 个预留位，用来看排版效果。把预留位变成真工具：

1. 复制 `tools/_template/`，改名为工具 id（如 `tools/qr-maker/`）。
2. 在 `tools/registry.js` 里改那个预留位的 `id`、`path`、`name`、`desc`，`status` 设为 `'ready'`。
3. 插画放进 `icons/wide/` 和 `icons/compact/`，填 `iconWide` / `iconCompact`。
   还没有图时留 `null`，会自动显示 `config` 里的默认插画。

## 图片规格

| 用途 | 比例 | 导出尺寸 | 放哪里 / 填哪里 |
|---|---|---|---|
| 工具插画 · 电脑版（插画在上） | 16:10 | 800 × 500 | `icons/wide/<tool-id>.png` → `iconWide` |
| 工具插画 · 手机版（插画在右） | 5:4 | 400 × 320 | `icons/compact/<tool-id>.png` → `iconCompact` |
| Banner · 电脑横版 | 约 4.5:1 | 2720 × 600 | `assets/hero-desktop.png` → `config.heroDesktop` |
| Banner · 手机版 | 2:1 | 1080 × 540 | `assets/hero-mobile.png` → `config.heroMobile` |
| Logo | 1:1 | 256 × 256 | `assets/logo.png` → `config.logoImage` |

- 工具插画：透明背景，WebP 或 PNG；只给一套时电脑和手机共用。
- 电脑横版 banner：左边约 50% 留给文字；屏幕窄时会从左边裁掉一些，角色放右侧。
- 手机 banner：左边约 55% 留给文字，角色放在右边 45%。

## 快捷键

- `/` 或 `Ctrl + K`：搜索
- `Enter`：打开第一个搜索结果
- `Esc`：清空搜索 / 关闭面板

## 发布新版本

1. 把 `core/core.js` 里的 `OK.version` 和根目录 `version.json` 改成同一个新版本号（如 `0.3.1`）。
2. 把各页面 HTML 里引用文件的 `?v=` 也改成这个版本号。
3. 推送后：首页打开或从后台切回来时会自动刷新到新版本；工具页会在底部提示「有新版本，点这里更新」。
