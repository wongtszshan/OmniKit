/**
 * OmniKit 工具登记表
 * ------------------------------------------------------------
 * 每张卡片都是下面 tools 数组里同一格式的一段，只是填的内容不同。
 * 想把某个预留位变成真工具：改它的 id、path、name、desc，
 * 把 status 改成 'ready'，再按图片路径放进对应的图即可。
 *
 * 字段说明：
 *   id           编号 / 英文标识，同时也是工具文件夹名
 *   path         点开卡片后去的页面
 *   category     分类 id（见 categories）
 *   color        卡片颜色：pink / purple / mint / peach / sky
 *   iconWide     电脑版插画（插画在上，16:10，800 × 500）
 *   iconCompact  手机版插画（文字在左插画在右，5:4，400 × 320）
 *                图片不存在或留 null 时，自动显示 config 里的默认插画
 *   glyph        没有任何插画时的线条图标（见 core/core.js 的 ICONS）
 *   status       'ready' 可用 / 'soon' 建造中
 *   hidden       true = 先不在工具箱里显示（预留位、还没做好的工具）
 *   name / desc  中英文名称与简介
 *   tags         搜索关键词（中英文都可以）
 */
window.OMNIKIT = window.OMNIKIT || {};

window.OMNIKIT.config = {

  // 首页 banner 整张图：电脑横版 2720 × 600，手机 1080 × 540
  heroDesktop: 'assets/hero-desktop.png',
  heroMobile: 'assets/hero-mobile.png?v=2',   // 换图后把 v= 的数字加 1，避免手机用旧缓存

  // 默认插画：工具还没有自己的图时显示这一张
  defaultIconWide: 'icons/wide/image-stitch.png',
  defaultIconCompact: 'icons/compact/image-stitch.png',

  // 左上角 Logo
  logoImage: 'assets/logo.png'
};

window.OMNIKIT.categories = [
  { id: 'image', glyph: 'image', name: { zh: '图片', en: 'Images' } },
  { id: 'doc', glyph: 'doc', name: { zh: '文档', en: 'Docs' } },
  { id: 'video', glyph: 'film', name: { zh: '视频', en: 'Video' } },
  { id: 'text', glyph: 'text', name: { zh: '文字', en: 'Text' } },
  { id: 'quick', glyph: 'bolt', name: { zh: '小工具', en: 'Quick Tools' } },
  { id: 'fun', glyph: 'star', name: { zh: '趣味', en: 'Fun' } }
];

window.OMNIKIT.tools = [
  {
    id: 'image-stitch',
    path: 'tools/image-stitch/',
    category: 'image',
    color: 'pink',
    iconWide: 'icons/wide/image-stitch.png',
    iconCompact: 'icons/compact/image-stitch.png',
    glyph: 'stitch',
    status: 'ready',
    name: { zh: '图片拼接', en: 'Image Stitching' },
    desc: { zh: '把多张图片拼成一张长图或网格图。', en: 'Combine multiple images into one long image or grid.' },
    tags: ['拼图', '长图', '拼接', 'collage', 'merge', 'stitch']
  },

  {
    id: 'gif-maker',
    path: 'tools/gif-maker/',
    category: 'video',
    color: 'purple',
    iconWide: 'icons/wide/gif-maker.png',
    iconCompact: 'icons/compact/gif-maker.png',
    glyph: 'film',
    status: 'ready',
    name: { zh: 'GIF 制作', en: 'GIF Maker' },
    desc: { zh: '截一段视频，做成动图表情包。', en: 'Turn a video clip into an animated GIF.' },
    tags: ['动图', '表情包', 'gif', '视频', 'video', 'sticker']
  },

  {
    id: 'image-text',
    path: 'tools/image-text/',
    category: 'image',
    color: 'mint',
    iconWide: 'icons/wide/image-text.png',
    iconCompact: 'icons/compact/image-text.png',
    glyph: 'text',
    status: 'ready',
    name: { zh: '图片加字', en: 'Add Text' },
    desc: { zh: '给图片或 GIF 动图加文字，可以裁切、缩小。', en: 'Add text to a picture or GIF. Crop and resize too.' },
    tags: ['加字', '文字', '配字', '表情包', '水印', '裁切', '缩小', 'text', 'caption', 'meme', 'gif', 'crop', 'resize']
  },

  {
    id: 'jiaobei',
    path: 'tools/jiaobei/',
    category: 'fun',
    color: 'peach',
    iconWide: 'icons/wide/jiaobei.png',
    iconCompact: 'icons/compact/jiaobei.png',
    glyph: 'star',
    status: 'ready',
    name: { zh: '掷圣杯', en: 'Moon Blocks' },
    desc: { zh: '心里默念问题，掷杯看答案。', en: 'Ask a question and toss the moon blocks.' },
    tags: ['圣杯', '掷杯', '筊', '求签', '占卜', 'jiaobei', 'fun']
  },

  {
    id: 'daily-card',
    path: 'tools/daily-card/',
    category: 'fun',
    color: 'sky',
    iconWide: 'icons/wide/daily-card.png?v=2',
    iconCompact: 'icons/compact/daily-card.png',
    glyph: 'star',
    status: 'ready',
    name: { zh: '吉日小签', en: 'Daily Card' },
    desc: { zh: '每天一张小签，看看今日宜忌。', en: 'A little card of luck for every day.' },
    tags: ['小签', '运势', '宜忌', '黄历', 'daily', 'luck']
  },

  /* ---------- 以下为预留位：先隐藏，需要看排版效果时把 hidden 改成 false ---------- */
  {
    id: 'slot-03',
    path: 'tools/slot-03/',
    category: 'doc',
    color: 'mint',
    iconWide: null,      // 有图后填 'icons/wide/slot-03.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-03.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 03', en: 'Tool 03' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-04',
    path: 'tools/slot-04/',
    category: 'video',
    color: 'peach',
    iconWide: null,      // 有图后填 'icons/wide/slot-04.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-04.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 04', en: 'Tool 04' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-05',
    path: 'tools/slot-05/',
    category: 'text',
    color: 'sky',
    iconWide: null,      // 有图后填 'icons/wide/slot-05.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-05.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 05', en: 'Tool 05' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-06',
    path: 'tools/slot-06/',
    category: 'quick',
    color: 'pink',
    iconWide: null,      // 有图后填 'icons/wide/slot-06.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-06.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 06', en: 'Tool 06' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-07',
    path: 'tools/slot-07/',
    category: 'image',
    color: 'purple',
    iconWide: null,      // 有图后填 'icons/wide/slot-07.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-07.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 07', en: 'Tool 07' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-08',
    path: 'tools/slot-08/',
    category: 'doc',
    color: 'mint',
    iconWide: null,      // 有图后填 'icons/wide/slot-08.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-08.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 08', en: 'Tool 08' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-09',
    path: 'tools/slot-09/',
    category: 'video',
    color: 'peach',
    iconWide: null,      // 有图后填 'icons/wide/slot-09.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-09.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 09', en: 'Tool 09' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-10',
    path: 'tools/slot-10/',
    category: 'text',
    color: 'sky',
    iconWide: null,      // 有图后填 'icons/wide/slot-10.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-10.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 10', en: 'Tool 10' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-11',
    path: 'tools/slot-11/',
    category: 'quick',
    color: 'pink',
    iconWide: null,      // 有图后填 'icons/wide/slot-11.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-11.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 11', en: 'Tool 11' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-12',
    path: 'tools/slot-12/',
    category: 'image',
    color: 'purple',
    iconWide: null,      // 有图后填 'icons/wide/slot-12.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-12.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 12', en: 'Tool 12' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  },
  {
    id: 'slot-13',
    path: 'tools/slot-13/',
    category: 'doc',
    color: 'mint',
    iconWide: null,      // 有图后填 'icons/wide/slot-13.png'
    iconCompact: null,   // 有图后填 'icons/compact/slot-13.png'
    glyph: 'star',
    status: 'soon',
    hidden: true,
    name: { zh: '工具 13', en: 'Tool 13' },
    desc: { zh: '预留位置，功能待定。', en: 'Reserved slot, coming soon.' },
    tags: []
  }
];
