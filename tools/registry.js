/**
 * OmniKit 工具登记表
 * ------------------------------------------------------------
 * 新增工具只需两步：
 *   1. 在 tools/ 下新建文件夹（可复制 tools/_template/）
 *   2. 在下面的 tools 数组里加一项
 *
 * 字段说明：
 *   id        唯一英文标识，同时也是文件夹名
 *   path      工具页面路径
 *   category  分类 id（见 categories）
 *   color     卡片颜色：pink / purple / mint / peach / sky
 *   iconWide     电脑版插画（插画在上，16:10，800 × 500），
 *                如 'icons/wide/image-stitch.webp'
 *   iconCompact  手机版插画（插画在右，5:4，400 × 320），
 *                如 'icons/compact/image-stitch.webp'
 *                两个都留 null 时显示 glyph 占位图标；只给一个时两边共用
 *   glyph     占位线条图标名（见 core/core.js 的 ICONS）
 *   status    'ready' 可用 / 'soon' 建造中
 *   demo      true = 仅用于测试布局的占位卡片，正式上线前删掉
 *   name/desc 中英文名称与简介
 *   tags      搜索关键词（中英文都可以）
 */
window.OMNIKIT = window.OMNIKIT || {};

window.OMNIKIT.config = {
  version: '0.1.0',
  // 首页 banner 整张图：电脑横版 2720 × 600，手机 1080 × 540
  // 提供后填路径，如 'assets/hero-desktop.webp' / 'assets/hero-mobile.webp'
  heroDesktop: null,
  heroMobile: null,
  // Logo 图片，提供后填路径，如 'assets/logo.webp'
  logoImage: null
};

window.OMNIKIT.categories = [
  { id: 'image', glyph: 'image', name: { zh: '图片', en: 'Images' } },
  { id: 'doc', glyph: 'doc', name: { zh: '文档', en: 'Docs' } },
  { id: 'video', glyph: 'film', name: { zh: '视频', en: 'Video' } },
  { id: 'text', glyph: 'text', name: { zh: '文字', en: 'Text' } },
  { id: 'quick', glyph: 'bolt', name: { zh: '小工具', en: 'Quick Tools' } }
];

window.OMNIKIT.tools = [
  {
    id: 'image-stitch',
    path: 'tools/image-stitch/',
    category: 'image',
    color: 'pink',
    iconWide: null,
    iconCompact: null,
    glyph: 'stitch',
    status: 'soon',
    name: { zh: '图片拼接', en: 'Image Stitching' },
    desc: { zh: '把多张图片拼成一张长图或网格图。', en: 'Combine multiple images into one long image or grid.' },
    tags: ['拼图', '长图', '拼接', 'collage', 'merge', 'stitch']
  },

  /* ---------- 以下为布局测试用的占位卡片（demo: true） ---------- */
  {
    id: 'gif-maker', path: 'tools/gif-maker/', category: 'video', color: 'purple',
    iconWide: null, iconCompact: null, glyph: 'film', status: 'soon', demo: true,
    name: { zh: 'GIF 制作', en: 'GIF Maker' },
    desc: { zh: '把图片或视频片段做成 GIF 动图。', en: 'Turn images or videos into a GIF.' },
    tags: ['动图', 'gif', 'animation']
  },
  {
    id: 'bg-remover', path: 'tools/bg-remover/', category: 'image', color: 'mint',
    iconWide: null, iconCompact: null, glyph: 'scissors', status: 'soon', demo: true,
    name: { zh: '背景移除', en: 'Background Remover' },
    desc: { zh: '一键去掉图片背景。', en: 'Remove image background with one click.' },
    tags: ['抠图', '去背景', 'cutout']
  },
  {
    id: 'image-compress', path: 'tools/image-compress/', category: 'image', color: 'peach',
    iconWide: null, iconCompact: null, glyph: 'compress', status: 'soon', demo: true,
    name: { zh: '图片压缩', en: 'Image Compressor' },
    desc: { zh: '缩小图片体积，尽量不损失画质。', en: 'Reduce image size without losing quality.' },
    tags: ['压缩', '缩小', 'compress']
  },
  {
    id: 'format-convert', path: 'tools/format-convert/', category: 'image', color: 'sky',
    iconWide: null, iconCompact: null, glyph: 'convert', status: 'soon', demo: true,
    name: { zh: '格式转换', en: 'Format Converter' },
    desc: { zh: '在 JPG、PNG、WebP 等格式之间转换。', en: 'Convert between JPG, PNG, WebP and more.' },
    tags: ['转换', 'jpg', 'png', 'webp']
  },
  {
    id: 'pdf-merge', path: 'tools/pdf-merge/', category: 'doc', color: 'pink',
    iconWide: null, iconCompact: null, glyph: 'doc', status: 'soon', demo: true,
    name: { zh: 'PDF 合并', en: 'PDF Merge' },
    desc: { zh: '把多个 PDF 合成一个文件。', en: 'Combine multiple PDFs into one file.' },
    tags: ['pdf', '合并', 'merge']
  },
  {
    id: 'qr-maker', path: 'tools/qr-maker/', category: 'quick', color: 'sky',
    iconWide: null, iconCompact: null, glyph: 'qr', status: 'soon', demo: true,
    name: { zh: '二维码生成', en: 'QR Code Maker' },
    desc: { zh: '为链接或文字生成二维码。', en: 'Create QR codes for links and text.' },
    tags: ['二维码', 'qr']
  },
  {
    id: 'screenshot-mark', path: 'tools/screenshot-mark/', category: 'image', color: 'purple',
    iconWide: null, iconCompact: null, glyph: 'pen', status: 'soon', demo: true,
    name: { zh: '截图标注', en: 'Screenshot Annotation' },
    desc: { zh: '在截图上画框、高亮、写备注。', en: 'Mark up, highlight and note screenshots.' },
    tags: ['标注', '截图', 'annotate']
  },
  {
    id: 'icon-maker', path: 'tools/icon-maker/', category: 'image', color: 'pink',
    iconWide: null, iconCompact: null, glyph: 'star', status: 'soon', demo: true,
    name: { zh: '图标生成', en: 'Icon Generator' },
    desc: { zh: '用文字或图片生成各种尺寸的图标。', en: 'Create icons from text or images.' },
    tags: ['图标', 'icon', 'favicon']
  },
  {
    id: 'color-picker', path: 'tools/color-picker/', category: 'image', color: 'mint',
    iconWide: null, iconCompact: null, glyph: 'dropper', status: 'soon', demo: true,
    name: { zh: '取色器', en: 'Color Picker' },
    desc: { zh: '从图片中取色，得到 HEX / RGB 值。', en: 'Pick colors from images, get HEX/RGB.' },
    tags: ['取色', '颜色', 'color', 'hex']
  },
  {
    id: 'word-count', path: 'tools/word-count/', category: 'text', color: 'peach',
    iconWide: null, iconCompact: null, glyph: 'text', status: 'soon', demo: true,
    name: { zh: '字数统计', en: 'Word Counter' },
    desc: { zh: '统计中英文字数、字符数和段落。', en: 'Count words, characters and paragraphs.' },
    tags: ['字数', '统计', 'count']
  },
  {
    id: 'unit-convert', path: 'tools/unit-convert/', category: 'quick', color: 'purple',
    iconWide: null, iconCompact: null, glyph: 'calc', status: 'soon', demo: true,
    name: { zh: '单位换算', en: 'Unit Converter' },
    desc: { zh: '长度、重量、温度等常用单位换算。', en: 'Convert length, weight, temperature and more.' },
    tags: ['换算', '单位', 'unit']
  },
  {
    id: 'video-trim', path: 'tools/video-trim/', category: 'video', color: 'sky',
    iconWide: null, iconCompact: null, glyph: 'play', status: 'soon', demo: true,
    name: { zh: '视频剪切', en: 'Video Trimmer' },
    desc: { zh: '截取视频中的一段并导出。', en: 'Cut a clip out of a video.' },
    tags: ['视频', '剪辑', 'trim']
  }
];
