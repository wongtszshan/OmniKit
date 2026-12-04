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

1. 复制 `tools/_template/`，改名为工具 id（如 `tools/image-stitch/`）。
2. 在 `tools/registry.js` 的 `tools` 数组里加一项，`status` 设为 `'ready'`。
3. 有立体图标就放进 `icons/`，并填写 `icon` 字段。

## 图片规格

| 用途 | 尺寸 | 格式 | 放哪里 |
|---|---|---|---|
| 工具图标 | 512 × 512 | 透明背景 WebP / PNG | `icons/<tool-id>.webp` |
| 首页横幅插画 | 1200 × 640 | 透明背景 WebP / PNG | `assets/hero.webp`，填到 `registry.js` 的 `config.heroImage` |
| Logo | 256 × 256 | 透明背景 WebP / PNG / SVG | `assets/logo.webp`，填到 `config.logoImage` |

## 快捷键

- `/` 或 `Ctrl + K`：搜索
- `Enter`：打开第一个搜索结果
- `Esc`：清空搜索 / 关闭面板
