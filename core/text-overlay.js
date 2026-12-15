/**
 * OmniKit 公共模块：在图片 / 动图上写文字
 * ------------------------------------------------------------
 * 「图片加字」和「GIF 制作」共用这一份，画出来的效果完全一样。
 *
 * 文字设置（opts）：
 *   text   要写的字，可以换行
 *   pos    位置：top 上 / middle 中 / bottom 下 / free 手动拖过
 *   x, y   pos 为 free 时，文字中心在画面里的位置（0~1）
 *   size   字号：s / m / l / xl，按画面短边的比例算，画面多大字就跟着多大
 *   style  样式：classic 白字黑边 / inverse 黑字白边 / yellow 黄字黑边 /
 *          pink 白字粉边 / band 白字黑底条 / custom 自选颜色
 *   color  style 为 custom 时的文字颜色（描边自动选黑或白）
 *   stroke 描边粗细：字号的百分之几（0 = 不描边），用滑动条调
 *
 * 画字的步骤（draw）：
 *   1. 算字号：画面短边 × 比例
 *   2. 自动换行：一行超过画面宽度 90% 就折行（中文按字折，英文尽量按单词折，
 *      标点不放在行首）
 *   3. 算位置：上 / 下贴边留一点距离，中间居中，拖过的用记下的位置
 *   4. 先画描边（或底条），再画字，字就清楚
 *
 * 用法：
 *   OMNIKIT.textOverlay.draw(ctx, 宽, 高, opts)
 *   OMNIKIT.textOverlay.hit(宽, 高, opts, 点的x, 点的y)   点到文字上了吗
 *   OMNIKIT.textOverlay.mountPanel(容器, opts, 改动时回调)  生成设置面板
 */
(function () {
  'use strict';

  const OK = window.OMNIKIT;
  const { store, i18n } = OK;

  const FONT = '"PingFang SC", "HarmonyOS Sans SC", "MiSans", "Microsoft YaHei UI", ' +
    '"Microsoft YaHei", "Noto Sans SC", "Source Han Sans SC", system-ui, -apple-system, ' +
    '"Segoe UI", sans-serif';
  const WEIGHT = 800;

  /** 字号：画面短边的比例 */
  const SIZES = { s: 0.075, m: 0.105, l: 0.14, xl: 0.19 };

  /** 样式：字的颜色、描边颜色、底条颜色 */
  const STYLES = {
    classic: { fill: '#ffffff', stroke: '#111111' },
    inverse: { fill: '#111111', stroke: '#ffffff' },
    yellow: { fill: '#ffd43b', stroke: '#111111' },
    pink: { fill: '#ffffff', stroke: '#f0577f' },
    band: { fill: '#ffffff', stroke: null, band: 'rgba(0, 0, 0, 0.62)' }
  };
  const STYLE_ORDER = ['classic', 'inverse', 'yellow', 'pink', 'band'];

  const LINE_HEIGHT = 1.22;   // 行高 = 字号 × 1.22
  const STROKE_MAX = 25;      // 描边最粗：字号的 25%
  const MAX_WIDTH = 0.9;      // 一行最宽占画面宽度的 90%
  const EDGE = 0.045;         // 上下贴边时离边缘的距离（画面短边的比例）

  const DEFAULTS = {
    text: '',
    pos: 'bottom',
    x: 0.5,
    y: 0.85,
    size: 'm',
    style: 'classic',
    color: '#ff5c8a',
    stroke: 9
  };

  /* 这些标点不放在一行开头 */
  const NO_LINE_START = /[，。！？、；：）》」』】〕”’,.!?;:)\]}%…~～]/;

  /* ========== 记住样式（不记文字内容） ========== */
  function load() {
    const saved = store.get('text:prefs', {});
    const o = Object.assign({}, DEFAULTS, saved);
    o.text = '';
    if (o.pos === 'free') o.pos = 'bottom';
    return o;
  }

  function save(o) {
    store.set('text:prefs', {
      pos: o.pos === 'free' ? 'bottom' : o.pos,
      size: o.size,
      style: o.style,
      color: o.color,
      stroke: o.stroke
    });
  }

  /* ========== 颜色 ========== */

  /** 自选颜色：浅色字配黑边，深色字配白边 */
  function contrastStroke(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#111111';
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.6 ? '#111111' : '#ffffff';
  }

  function styleOf(o) {
    if (o.style === 'custom') return { fill: o.color, stroke: contrastStroke(o.color) };
    return STYLES[o.style] || STYLES.classic;
  }

  /* ========== 自动换行 ========== */

  /**
   * 换行时让每行长度尽量平均，避免最后一行只剩一两个字：
   * 先按最宽能放多少折一次，记下要几行；再把宽度慢慢收窄，
   * 找到「行数不变」的最窄宽度，用它来折行。
   */
  function wrap(ctx, text, maxW) {
    const lines = [];
    String(text).replace(/\r/g, '').split('\n').forEach((para) => {
      const greedy = wrapGreedy(ctx, para, maxW);
      if (greedy.length < 2) {
        lines.push.apply(lines, greedy);
        return;
      }
      let lo = maxW / greedy.length;
      let hi = maxW;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (wrapGreedy(ctx, para, mid).length > greedy.length) lo = mid;
        else hi = mid;
      }
      lines.push.apply(lines, wrapGreedy(ctx, para, hi));
    });
    // 去掉末尾的空行
    while (lines.length > 1 && !lines[lines.length - 1].trim()) lines.pop();
    return lines;
  }

  /** 一段文字（没有手动换行）按最大宽度折行 */
  function wrapGreedy(ctx, para, maxW) {
    const lines = [];
    let line = '';
    Array.from(para).forEach((ch) => {
      const next = line + ch;
      if (!line || ctx.measureText(next).width <= maxW) {
        line = next;
        return;
      }
      // 超宽了，需要折行
      const space = line.lastIndexOf(' ');
      if (/[A-Za-z0-9'’-]/.test(ch) && /[A-Za-z0-9'’-]$/.test(line) && space > 0) {
        // 英文单词中间：退回到上一个空格处折行
        lines.push(line.slice(0, space));
        line = line.slice(space + 1) + ch;
      } else if (NO_LINE_START.test(ch) && Array.from(line).length > 1) {
        // 标点不放行首：把上一行最后一个字一起带下来
        const chars = Array.from(line);
        const last = chars.pop();
        lines.push(chars.join(''));
        line = last + ch;
      } else {
        lines.push(line.replace(/\s+$/, ''));
        line = ch === ' ' ? '' : ch;
      }
    });
    lines.push(line);
    return lines;
  }

  /* ========== 排版：字号、折行、位置 ========== */
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');

  function fontOf(px) {
    return WEIGHT + ' ' + px + 'px ' + FONT;
  }

  /**
   * 算出文字怎么摆。返回 null 表示没有文字。
   * { fs, lines, lh, blockW, blockH, cx, cy, pad, style }
   * cx, cy 是整段文字的中心点（像素）
   */
  function layout(ctx, w, h, o) {
    if (!o || !String(o.text || '').trim()) return null;
    const base = Math.min(w, h);
    const fs = Math.max(8, Math.round(base * (SIZES[o.size] || SIZES.m)));
    const st = styleOf(o);
    // 描边往字外伸出去的宽度
    const ratio = Math.min(STROKE_MAX, Math.max(0, Number(o.stroke) || 0)) / 100;
    const strokeW = st.stroke ? fs * ratio : 0;
    const pad = st.band ? fs * 0.38 : 0;

    ctx.save();
    ctx.font = fontOf(fs);
    const lines = wrap(ctx, o.text, Math.max(fs, w * MAX_WIDTH - strokeW - pad * 2));
    const blockW = Math.max.apply(null, lines.map((l) => ctx.measureText(l).width));
    ctx.restore();

    const lh = fs * LINE_HEIGHT;
    const blockH = lines.length * lh;
    const edge = base * EDGE + strokeW / 2 + pad;

    let cx = w / 2;
    let cy;
    if (o.pos === 'top') cy = edge + blockH / 2;
    else if (o.pos === 'middle') cy = h / 2;
    else if (o.pos === 'free') {
      cx = o.x * w;
      cy = o.y * h;
    } else cy = h - edge - blockH / 2;

    return { fs: fs, lines: lines, lh: lh, blockW: blockW, blockH: blockH, cx: cx, cy: cy, pad: pad, strokeW: strokeW, style: st };
  }

  /* ========== 画字 ========== */
  function draw(ctx, w, h, o) {
    const L = layout(ctx, w, h, o);
    if (!L) return;
    const st = L.style;

    ctx.save();
    ctx.font = fontOf(L.fs);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 底条
    if (st.band) {
      const bw = L.blockW + L.pad * 2;
      const bh = L.blockH + L.pad * 1.2;
      ctx.fillStyle = st.band;
      roundRect(ctx, L.cx - bw / 2, L.cy - bh / 2, bw, bh, L.fs * 0.28);
      ctx.fill();
    }

    const top = L.cy - L.blockH / 2;
    L.lines.forEach((line, i) => {
      const y = top + L.lh * (i + 0.5);
      if (st.stroke && L.strokeW > 0) {
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.lineWidth = L.strokeW * 2;
        ctx.strokeStyle = st.stroke;
        ctx.strokeText(line, L.cx, y);
      }
      ctx.fillStyle = st.fill;
      ctx.fillText(line, L.cx, y);
    });
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ========== 拖动 ========== */

  /** 点 (px, py) 是否落在文字上（四周多留一点，手指好点中） */
  function hit(w, h, o, px, py) {
    const L = layout(measureCtx, w, h, o);
    if (!L) return false;
    const m = L.fs * 0.45 + L.pad;
    return Math.abs(px - L.cx) <= L.blockW / 2 + m && Math.abs(py - L.cy) <= L.blockH / 2 + m;
  }

  /** 文字中心点（0~1），开始拖动时用 */
  function center(w, h, o) {
    const L = layout(measureCtx, w, h, o);
    if (!L) return { x: 0.5, y: 0.5 };
    return { x: L.cx / w, y: L.cy / h };
  }

  /** 拖到新位置：改成 free，并保证中心点不出画面 */
  function moveTo(o, nx, ny) {
    o.pos = 'free';
    o.x = Math.min(0.98, Math.max(0.02, nx));
    o.y = Math.min(0.98, Math.max(0.02, ny));
  }

  /* ========== 设置面板 ========== */
  i18n.extend({
    zh: {
      'tx.placeholder': '输入文字，可以换行',
      'tx.pos': '位置',
      'tx.pos.top': '上',
      'tx.pos.middle': '中',
      'tx.pos.bottom': '下',
      'tx.size': '字号',
      'tx.size.s': '小',
      'tx.size.m': '中',
      'tx.size.l': '大',
      'tx.size.xl': '特大',
      'tx.style': '样式',
      'tx.stroke': '描边',
      'tx.strokeNone': '无',
      'tx.style.classic': '白字黑边',
      'tx.style.inverse': '黑字白边',
      'tx.style.yellow': '黄字黑边',
      'tx.style.pink': '白字粉边',
      'tx.style.band': '白字黑底条',
      'tx.style.custom': '自选颜色',
      'tx.clear': '清除文字',
      'tx.dragHint': '在画面上按住文字可以拖动位置',
      'tx.dragged': '已手动拖动，点上 / 中 / 下可以复位'
    },
    en: {
      'tx.placeholder': 'Type your text. Line breaks are fine.',
      'tx.pos': 'Position',
      'tx.pos.top': 'Top',
      'tx.pos.middle': 'Middle',
      'tx.pos.bottom': 'Bottom',
      'tx.size': 'Size',
      'tx.size.s': 'S',
      'tx.size.m': 'M',
      'tx.size.l': 'L',
      'tx.size.xl': 'XL',
      'tx.style': 'Style',
      'tx.stroke': 'Outline',
      'tx.strokeNone': 'None',
      'tx.style.classic': 'White, black outline',
      'tx.style.inverse': 'Black, white outline',
      'tx.style.yellow': 'Yellow, black outline',
      'tx.style.pink': 'White, pink outline',
      'tx.style.band': 'White on dark band',
      'tx.style.custom': 'Pick a color',
      'tx.clear': 'Clear text',
      'tx.dragHint': 'Drag the text on the picture to move it',
      'tx.dragged': 'Moved by hand. Tap Top / Middle / Bottom to reset.'
    }
  });

  /**
   * 在 root 里生成文字设置面板。
   * o 会被直接修改；每次改动后调用 onChange(o)。
   * 返回 { sync }：文字被拖动后调用 sync() 刷新按钮状态。
   */
  function mountPanel(root, o, onChange) {
    const styleBtns = STYLE_ORDER.map((id) => {
      const st = STYLES[id];
      const css = '--tx-fill:' + st.fill + ';--tx-stroke:' + (st.stroke || 'transparent') +
        ';--tx-band:' + (st.band || 'transparent');
      return '<button type="button" class="tx-style" data-tx-style="' + id + '" style="' + css + '" ' +
        'data-i18n-aria="tx.style.' + id + '" data-i18n-title="tx.style.' + id + '"><span>字</span></button>';
    }).join('');

    root.innerHTML =
      '<div class="tx">' +
        '<div class="tx__input-wrap">' +
          '<textarea class="tx__input" rows="2" maxlength="200" data-i18n-placeholder="tx.placeholder"></textarea>' +
          '<button type="button" class="tx__clear" data-tx-clear data-i18n-aria="tx.clear" hidden>' + OK.icon('close') + '</button>' +
        '</div>' +
        '<div class="tx__row">' +
          '<span class="tx__label" data-i18n="tx.pos"></span>' +
          '<div class="segmented">' +
            '<button type="button" data-tx-pos="top" data-i18n="tx.pos.top"></button>' +
            '<button type="button" data-tx-pos="middle" data-i18n="tx.pos.middle"></button>' +
            '<button type="button" data-tx-pos="bottom" data-i18n="tx.pos.bottom"></button>' +
          '</div>' +
        '</div>' +
        '<div class="tx__row">' +
          '<span class="tx__label" data-i18n="tx.size"></span>' +
          '<div class="segmented">' +
            '<button type="button" data-tx-size="s" data-i18n="tx.size.s"></button>' +
            '<button type="button" data-tx-size="m" data-i18n="tx.size.m"></button>' +
            '<button type="button" data-tx-size="l" data-i18n="tx.size.l"></button>' +
            '<button type="button" data-tx-size="xl" data-i18n="tx.size.xl"></button>' +
          '</div>' +
        '</div>' +
        '<div class="tx__row tx__row--stack">' +
          '<span class="tx__label" data-i18n="tx.style"></span>' +
          '<div class="tx__styles">' + styleBtns +
            '<label class="tx-style tx-style--custom" data-tx-style="custom" data-i18n-title="tx.style.custom">' +
              '<input type="color" class="sr-only" data-tx-color>' +
              '<span>字</span>' +
            '</label>' +
          '</div>' +
        '</div>' +
        '<div class="tx__row tx__row--range" data-tx-stroke-row>' +
          '<span class="tx__label" data-i18n="tx.stroke"></span>' +
          '<input type="range" class="tx__range" min="0" max="' + STROKE_MAX + '" step="1" data-tx-stroke data-i18n-aria="tx.stroke">' +
          '<output class="tx__value" data-tx-stroke-value></output>' +
        '</div>' +
        '<p class="tx__hint" data-tx-hint></p>' +
      '</div>';

    const input = root.querySelector('.tx__input');
    const colorInput = root.querySelector('[data-tx-color]');
    const custom = root.querySelector('.tx-style--custom');
    const hint = root.querySelector('[data-tx-hint]');
    const clearBtn = root.querySelector('[data-tx-clear]');
    const strokeInput = root.querySelector('[data-tx-stroke]');
    const strokeRow = root.querySelector('[data-tx-stroke-row]');
    const strokeValue = root.querySelector('[data-tx-stroke-value]');

    function showStroke() {
      const v = Number(o.stroke) || 0;
      strokeValue.textContent = v ? String(v) : i18n.t('tx.strokeNone');
      // 滑动条左边一段填上颜色，看得出现在的位置
      strokeInput.style.setProperty('--fill', (v / STROKE_MAX * 100) + '%');
    }

    function sync() {
      if (input.value !== o.text) input.value = o.text;
      clearBtn.hidden = !o.text;
      root.querySelectorAll('[data-tx-pos]').forEach((b) => b.classList.toggle('is-on', b.dataset.txPos === o.pos));
      root.querySelectorAll('[data-tx-size]').forEach((b) => b.classList.toggle('is-on', b.dataset.txSize === o.size));
      root.querySelectorAll('[data-tx-style]').forEach((b) => b.classList.toggle('is-on', b.dataset.txStyle === o.style));
      colorInput.value = o.color;
      strokeInput.value = o.stroke;
      strokeRow.hidden = o.style === 'band'; // 底条样式没有描边
      showStroke();
      custom.style.setProperty('--tx-fill', o.color);
      custom.style.setProperty('--tx-stroke', contrastStroke(o.color));
      hint.dataset.i18n = o.pos === 'free' ? 'tx.dragged' : 'tx.dragHint';
      hint.textContent = i18n.t(hint.dataset.i18n);
    }

    function changed() {
      save(o);
      sync();
      onChange(o);
    }

    input.addEventListener('input', () => {
      o.text = input.value;
      clearBtn.hidden = !o.text;
      onChange(o);
    });

    clearBtn.addEventListener('click', () => {
      o.text = '';
      input.value = '';
      input.focus();
      changed();
    });

    root.addEventListener('click', (e) => {
      const pos = e.target.closest('[data-tx-pos]');
      const size = e.target.closest('[data-tx-size]');
      const style = e.target.closest('button[data-tx-style]');
      if (pos) o.pos = pos.dataset.txPos;
      else if (size) o.size = size.dataset.txSize;
      else if (style) o.style = style.dataset.txStyle;
      else return;
      changed();
    });

    // 拖动时实时预览，松手后记住
    strokeInput.addEventListener('input', () => {
      o.stroke = Number(strokeInput.value);
      showStroke();
      onChange(o);
    });
    strokeInput.addEventListener('change', () => save(o));

    colorInput.addEventListener('input', () => {
      o.color = colorInput.value;
      o.style = 'custom';
      changed();
    });
    // 只点开取色器、没换颜色时，也切到自选颜色
    colorInput.addEventListener('click', () => {
      if (o.style !== 'custom') {
        o.style = 'custom';
        changed();
      }
    });

    i18n.apply(root);
    sync();
    return { sync: sync };
  }

  OK.textOverlay = {
    DEFAULTS: DEFAULTS,
    load: load,
    save: save,
    layout: layout,
    draw: draw,
    hit: hit,
    center: center,
    moveTo: moveTo,
    hasText: (o) => !!(o && String(o.text || '').trim()),
    mountPanel: mountPanel
  };
})();
