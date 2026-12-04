/**
 * 吉日小签
 * ------------------------------------------------------------
 * 逻辑：
 *   1. 把今天的日期换算成「第几天」（dayIndex）
 *   2. 每一层（背景、边框、主角、幸运物、幸运色、宜、忌、祝福）
 *      都先用固定的种子把列表打乱一次，然后按 dayIndex 依次往后取
 *      → 同一层在「一轮」之内不会重复；不同层的轮长不同，整张卡很久才会完全一样
 *   3. 同一天打开，算出来永远是同一张卡（不需要保存任何东西）
 *   4. 宜和忌不会出现同一个 tag，避免互相矛盾
 *   5. 卡片直接画在 1080 × 1350 的 canvas 上：
 *      屏幕上看到的，就是复制 / 下载得到的图片
 */
(function () {
  'use strict';

  const OK = window.OMNIKIT;
  const { i18n, toast } = OK;
  const D = window.DAILY;
  const V = '?v=' + OK.version;
  const t = (key, vars) => i18n.t(key, vars);
  const $ = (sel) => document.querySelector(sel);

  /* ========== 固定种子的随机数（同样的种子 → 同样的结果） ========== */
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let x = Math.imul(a ^ (a >>> 15), 1 | a);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** 用种子把 0..n-1 打乱成一个固定顺序 */
  function shuffled(n, seed) {
    const arr = Array.from({ length: n }, (_, i) => i);
    const r = rng(seed);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** 某一层第 k 次取到的位置：按打乱后的顺序循环 */
  function pick(layer, n, k) {
    const order = shuffled(n, hash(layer));
    return order[((k % n) + n) % n];
  }


  function dayIndexOf(date) {
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  }

  /* ========== 算出当天的组合 ========== */
  function compose(date) {
    const day = dayIndexOf(date);
    const bg = pick('bg', D.backgrounds.length, day);
    const frame = pick('frame', D.frames.length, day);
    const ch = pick('char', D.characters.length, day);
    const item = pick('item', D.items.length, day);
    const color = pick('color', D.colors.length, day);
    const bless = pick('bless', D.blessing.length, day);

    // 宜：每天取两条（按顺序连着取，一轮内不重复）
    const g1 = pick('good', D.good.length, day * 2);
    const g2 = pick('good', D.good.length, day * 2 + 1);
    const goodTags = [D.good[g1].t, D.good[g2].t];

    // 忌：每天取两条，跳过跟「宜」同 tag 的
    const bad = [];
    for (let k = day * 2; bad.length < 2 && k < day * 2 + D.bad.length; k++) {
      const b = pick('bad', D.bad.length, k);
      if (goodTags.indexOf(D.bad[b].t) < 0 && bad.indexOf(b) < 0) bad.push(b);
    }

    // 运势星级（3～5 星，只给好运）和幸运数字
    const r = rng(day * 7919);
    const stars = 3 + Math.floor(r() * 3);
    const number = 1 + Math.floor(r() * 99);

    return { bg, frame, ch, item, color, bless, good: [g1, g2], bad, stars, number };
  }

  /* ========== 小工具 ========== */
  const canvas = $('#card');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;   // 1080
  const H = canvas.height;  // 1350

  // 卡片按「420 宽」的设计稿来排版，再整体放大到 canvas 上
  const MARGIN = 40;
  const S = (W - MARGIN * 2) / 420;       // 放大倍数
  const CARD_H = (H - MARGIN * 2) / S;    // 卡片在设计稿里的高度（约 533）

  const FONT = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const font = (weight, size) => weight + ' ' + size + 'px ' + FONT;

  /** 两个颜色按比例混合，amount = 第一个颜色占的比例 */
  function mix(hexA, hexB, amount) {
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const ch = (n, shift) => (n >> shift) & 255;
    const m = (shift) => Math.round(ch(a, shift) * amount + ch(b, shift) * (1 - amount));
    return 'rgb(' + m(16) + ',' + m(8) + ',' + m(0) + ')';
  }

  /** 颜色够不够浅（浅色底要配深色字） */
  function isLight(hex) {
    const n = parseInt(hex.slice(1), 16);
    const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return lum > 0.78;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** 图片只加载一次，之后直接用 */
  const imageCache = {};
  function loadImage(file) {
    if (!imageCache[file]) {
      imageCache[file] = new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = 'assets/' + file + V;
      });
    }
    return imageCache[file];
  }

  /** 一个字一个字画，模拟字间距（有些浏览器的 canvas 不支持 letterSpacing） */
  function spacedText(text, cx, y, spacing) {
    const widths = Array.from(text).map((c) => ctx.measureText(c).width);
    const total = widths.reduce((s, w) => s + w, 0) + spacing * (widths.length - 1);
    let x = cx - total / 2;
    ctx.textAlign = 'left';
    Array.from(text).forEach((c, i) => {
      ctx.fillText(c, x, y);
      x += widths[i] + spacing;
    });
  }

  /* ========== 画卡片 ========== */
  function weekday(date) {
    const zh = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const en = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return (i18n.lang === 'en' ? en : zh)[date.getDay()];
  }

  const today = new Date();
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let drawToken = 0;

  async function draw() {
    const token = ++drawToken;
    const c = compose(date);
    const bg = D.backgrounds[c.bg];
    const color = D.colors[c.color];
    const item = D.items[c.item];
    const lucky = color.hex;

    const [bgImg, charImg, itemImg] = await Promise.all([
      loadImage(bg.img),
      loadImage(D.characters[c.ch].img),
      loadImage('item-' + item.id + '.png')
    ]);
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    if (token !== drawToken) return; // 期间又触发了重画（比如切换语言），这次作废

    ctx.save();
    ctx.clearRect(0, 0, W, H);

    /* --- 外圈渐变底色 --- */
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, bg.c1);
    grad.addColorStop(1, bg.c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    /* --- 白色卡片（之后都用设计稿坐标） --- */
    ctx.translate(MARGIN, MARGIN);
    ctx.scale(S, S);
    ctx.textBaseline = 'middle';

    ctx.save();
    ctx.shadowColor = 'rgba(120, 50, 120, 0.22)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#fffaf7';
    roundRect(0, 0, 420, CARD_H, 28);
    ctx.fill();
    ctx.restore();

    /* --- 头部：日期 + 标题 --- */
    const ink = '#3b1d4a';
    const day = String(date.getDate()).padStart(2, '0');
    const month = i18n.lang === 'en'
      ? date.toLocaleString('en', { month: 'short' }).toUpperCase() + ' ' + date.getFullYear()
      : date.getFullYear() + '年' + (date.getMonth() + 1) + '月';

    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.font = font(900, 46);
    ctx.fillText(day, 24, 46);
    const metaX = 24 + ctx.measureText(day).width + 10;
    ctx.font = font(800, 13);
    ctx.fillText(month, metaX, 38);
    ctx.fillStyle = '#7a5a8a';
    ctx.font = font(600, 12);
    ctx.fillText(weekday(date), metaX, 55);

    const title = t('dc.card.title');
    ctx.font = font(800, 12);
    const pillW = ctx.measureText(title).width + 24;
    ctx.fillStyle = lucky;
    roundRect(396 - pillW, 34, pillW, 24, 12);
    ctx.fill();
    ctx.fillStyle = isLight(lucky) ? ink : '#fff'; // 浅色（比如奶油黄）上用深色字，才看得清
    ctx.textAlign = 'center';
    ctx.fillText(title, 396 - pillW / 2, 46.5);

    /* --- 插画区 3:2：背景 + 角色（居中）+ 幸运物（右下）+ 星星（左上） --- */
    const ax = 18, ay = 78, aw = 384, ah = 256;
    ctx.save();
    roundRect(ax, ay, aw, ah, 20);
    ctx.clip();
    ctx.fillStyle = bg.c1;
    ctx.fillRect(ax, ay, aw, ah);
    ctx.drawImage(bgImg, ax, ay, aw, ah);

    // 角色图 800 × 800：高度 = 插画区的 108%，水平居中，底边超出 4%（脚踩在地上）
    const cs = ah * 1.08;
    ctx.save();
    ctx.shadowColor = 'rgba(90, 30, 80, 0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(charImg, ax + aw / 2 - cs / 2, ay + ah * 1.04 - cs, cs, cs);
    ctx.restore();

    // 幸运物：半透明白色圆底
    const ir = aw * 0.25 / 2;
    const icx = ax + aw - aw * 0.05 - ir;
    const icy = ay + ah - ah * 0.08 - ir;
    ctx.save();
    ctx.shadowColor = 'rgba(90, 30, 80, 0.3)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.arc(icx, icy, ir, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.drawImage(itemImg, icx - ir, icy - ir, ir * 2, ir * 2);

    // 运势星星
    ctx.font = font(400, 17);
    ctx.textAlign = 'left';
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < c.stars ? '#ffc53d' : 'rgba(255, 255, 255, 0.75)';
      ctx.fillText('★', ax + 12 + i * 18, ay + 20);
    }
    ctx.restore();

    /* --- 宜 / 忌 两行 --- */
    const chipBg = mix(bg.c1, '#ffffff', 0.7);
    function tagRow(y, label, labelColor, texts) {
      ctx.fillStyle = labelColor;
      roundRect(24, y, 26, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = font(900, 14);
      ctx.textAlign = 'center';
      ctx.fillText(label, 37, y + 13.5);

      // 字太长放不下时，整行字号缩小一点
      let size = 14;
      ctx.font = font(600, size);
      const room = 396 - 58;
      const need = () => texts.reduce((s, x) => s + ctx.measureText(x).width + 22, 0) + 6 * (texts.length - 1);
      while (need() > room && size > 10) {
        size -= 0.5;
        ctx.font = font(600, size);
      }
      let x = 58;
      texts.forEach((text) => {
        const w = ctx.measureText(text).width + 22;
        ctx.fillStyle = chipBg;
        roundRect(x, y + 1, w, 24, 12);
        ctx.fill();
        ctx.fillStyle = ink;
        ctx.fillText(text, x + w / 2, y + 13.5);
        x += w + 6;
      });
    }
    tagRow(348, t('dc.card.good'), '#f0577f', c.good.map((i) => D.good[i].zh));
    tagRow(384, t('dc.card.bad'), '#8d78c7', c.bad.map((i) => D.bad[i].zh));

    /* --- 虚线分隔 --- */
    ctx.save();
    ctx.strokeStyle = mix(bg.c2, '#cccccc', 0.8);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(24, 424);
    ctx.lineTo(396, 424);
    ctx.stroke();
    ctx.restore();

    /* --- 幸运色 / 幸运数字 / 幸运物（三栏，两端对齐） --- */
    const cols = [
      { label: t('dc.card.color'), value: color.zh, swatch: true },
      { label: t('dc.card.number'), value: String(c.number) },
      { label: t('dc.card.item'), value: item.zh }
    ];
    cols.forEach((col) => {
      ctx.font = font(600, 11);
      const lw = ctx.measureText(col.label).width;
      ctx.font = font(700, 14);
      const vw = ctx.measureText(col.value).width + (col.swatch ? 20 : 0);
      col.w = Math.max(lw, vw);
    });
    const gapW = (372 - cols.reduce((s, col) => s + col.w, 0)) / 2;
    let cx = 24;
    ctx.textAlign = 'left';
    cols.forEach((col) => {
      ctx.fillStyle = '#9a7aa8';
      ctx.font = font(600, 11);
      ctx.fillText(col.label, cx, 442);
      let vx = cx;
      if (col.swatch) {
        ctx.fillStyle = lucky;
        ctx.beginPath();
        ctx.arc(cx + 7, 463, 7, 0, Math.PI * 2);
        ctx.fill();
        vx += 20;
      }
      ctx.fillStyle = ink;
      ctx.font = font(700, 14);
      ctx.fillText(col.value, vx, 463);
      cx += col.w + gapW;
    });

    /* --- 祝福 + 落款 --- */
    ctx.fillStyle = '#7a5a8a';
    ctx.font = font(600, 14);
    ctx.textAlign = 'center';
    ctx.fillText(D.blessing[c.bless], 210, 494);
    ctx.fillStyle = '#c3a9cf';
    ctx.font = font(800, 10);
    spacedText('OmniKit', 210, CARD_H - 22, 2);

    /* --- 边框（三种轮流） --- */
    const frame = D.frames[c.frame];
    ctx.save();
    if (frame === 'solid') {
      ctx.strokeStyle = bg.c1;
      ctx.lineWidth = 6;
      roundRect(3, 3, 414, CARD_H - 6, 25);
      ctx.stroke();
    } else if (frame === 'stitch') {
      ctx.strokeStyle = mix(lucky, '#ffffff', 0.7);
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      roundRect(9, 9, 402, CARD_H - 18, 20);
      ctx.stroke();
    } else {
      ctx.lineWidth = 4;
      ctx.strokeStyle = bg.c2;
      roundRect(2, 2, 416, CARD_H - 4, 26);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = bg.c1;
      roundRect(10, 10, 400, CARD_H - 20, 19);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
    canvas.setAttribute('aria-label', t('dc.card.title') + ' ' + month + ' ' + day + '：' +
      t('dc.card.good') + ' ' + c.good.map((i) => D.good[i].zh).join('、') + '；' +
      t('dc.card.bad') + ' ' + c.bad.map((i) => D.bad[i].zh).join('、'));
  }

  /* ========== 导出 ========== */
  // 画好之后马上把 PNG 准备好：手机分享要在点击的当下调用，不能等太久
  let ready;
  function redraw() {
    ready = draw().then(() => new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png');
    }));
    ready.catch(() => toast(t('dc.toast.fail')));
  }

  function pngBlob() {
    return ready;
  }

  function fileName() {
    const p = (n) => String(n).padStart(2, '0');
    return 'daily-card-' + date.getFullYear() + p(date.getMonth() + 1) + p(date.getDate()) + '.png';
  }

  /** 复制：Safari 要求在点击当下就创建 ClipboardItem，所以传进去的是 Promise */
  async function copy() {
    if (!navigator.clipboard || !window.ClipboardItem) {
      toast(t('dc.toast.copyFail'));
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]);
      toast(t('dc.toast.copied'));
    } catch (e) {
      toast(t('dc.toast.copyFail'));
    }
  }

  /**
   * 下载
   * 手机（支持分享文件时）：弹出系统分享菜单，里面有「存储图像」，可以直接存进相册
   * 电脑：直接下载 PNG
   */
  let useShare = false;
  try {
    const touch = window.matchMedia('(hover: none)').matches;
    const testFile = new File([''], 'a.png', { type: 'image/png' });
    useShare = !!(touch && navigator.canShare && navigator.canShare({ files: [testFile] }));
  } catch (e) {
    useShare = false;
  }

  async function download() {
    let blob;
    try {
      blob = await pngBlob();
    } catch (e) {
      toast(t('dc.toast.fail'));
      return;
    }
    if (useShare) {
      try {
        await navigator.share({ files: [new File([blob], fileName(), { type: 'image/png' })] });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return; // 用户自己取消
        // 其他错误：往下走普通下载
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(t('dc.toast.downloaded'));
  }

  /* ========== 事件 ========== */
  $('#copyBtn').addEventListener('click', copy);
  $('#downloadBtn').addEventListener('click', download);
  document.addEventListener('omnikit:lang', redraw);

  OK.fillIcons();
  i18n.apply();
  redraw();
})();
