/**
 * 图片拼接
 * ------------------------------------------------------------
 * 流程：加入图片 → 计算排版 → 画到预览画布 → 导出（复制 / 下载 / 分享）
 *
 * 排版计算的思路：
 *   每种排列方式都把成图宽度拆成「随缩放变化的部分 A」和「固定像素 B」
 *   （间距、外边距不随缩放变化），所以缩放比例 s = (目标宽度 - B) / A。
 *   选「原图」时 s = 1。成图太大时再整体缩小，保证浏览器画得出来。
 */
(function () {
  'use strict';

  const OK = window.OMNIKIT;
  const { store, i18n, toast } = OK;
  const t = (key, vars) => i18n.t(key, vars);
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  /* ========== 浏览器画布上限 ========== */
  const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const MAX_SIDE = IS_IOS ? 8192 : 16384;
  const MAX_AREA = IS_IOS ? 16000000 : 100000000;
  const PREVIEW_MAX = 1600; // 预览画布最长边

  /* ========== 设置（会记住） ========== */
  const DEFAULTS = {
    layout: 'vertical',   // horizontal / vertical / grid
    cols: 3,
    fit: 'contain',       // contain / cover（网格用）
    unify: true,          // 横排统一高度 / 竖排统一宽度
    gap: 0,
    pad: 0,
    radius: 0,
    bg: '#ffffff',        // 颜色值或 'transparent'
    format: 'png',        // png / jpeg / webp
    quality: 92,
    width: 'original',    // original / 1080 / 2048 / custom
    customWidth: 1600
  };

  const settings = Object.assign({}, DEFAULTS, store.get('stitch:settings', {}));
  const saveSettings = () => store.set('stitch:settings', settings);

  /** 已加入的图片：{ id, name, img, w, h, url } */
  let images = [];
  let uid = 0;
  let useShare = false; // 手机上「下载」是否改用系统分享

  /* ============================================================
     加入图片
     ============================================================ */
  function loadImage(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({
        id: ++uid,
        name: file.name || 'image',
        img: img,
        w: img.naturalWidth,
        h: img.naturalHeight,
        url: url
      });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        const name = file.name || 'image';
        const heic = /\.(heic|heif)$/i.test(name) || /hei[cf]/i.test(file.type);
        toast(t(heic ? 'st.toast.heic' : 'st.toast.bad', { name: name }));
        resolve(null);
      };
      img.src = url;
    });
  }

  async function addFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) =>
      (f.type && f.type.indexOf('image/') === 0) || /\.(heic|heif|png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name || '')
    );
    if (!files.length) return;

    const loaded = (await Promise.all(files.map(loadImage))).filter(Boolean);
    if (!loaded.length) return;

    images = images.concat(loaded);
    toast(t('st.toast.added', { n: loaded.length }));
    renderThumbs();
    renderPreview();
  }

  function removeImage(id) {
    const item = images.find((x) => x.id === id);
    if (item) URL.revokeObjectURL(item.url);
    images = images.filter((x) => x.id !== id);
    renderThumbs();
    renderPreview();
  }

  function clearImages() {
    images.forEach((x) => URL.revokeObjectURL(x.url));
    images = [];
    renderThumbs();
    renderPreview();
    toast(t('st.toast.cleared'));
  }

  /* ============================================================
     排版计算
     ============================================================ */

  /** 网格每格的宽高比：取所有图片宽高比的中位数 */
  function medianRatio(list) {
    const ratios = list.map((x) => x.h / x.w).sort((a, b) => a - b);
    const mid = Math.floor(ratios.length / 2);
    return ratios.length % 2 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2;
  }

  /**
   * 算出成图尺寸和每张图的位置
   * 返回 { W, H, items: [{ item, dx, dy, dw, dh, sx, sy, sw, sh }], clamped }
   */
  function computeLayout() {
    const list = images;
    const n = list.length;
    if (!n) return null;

    const gap = settings.gap;
    const pad = settings.pad;
    const layout = settings.layout;

    // 1) 每张图在「未缩放」时的尺寸，以及宽度里的 A、B 两部分
    let base;       // 每张图未缩放尺寸 [{w, h}]
    let A;          // 随缩放变化的宽度
    let B;          // 固定像素宽度
    let cols = 1;
    let cell = null;

    if (layout === 'horizontal') {
      const maxH = Math.max.apply(null, list.map((x) => x.h));
      base = list.map((x) => settings.unify ? { w: x.w * maxH / x.h, h: maxH } : { w: x.w, h: x.h });
      A = base.reduce((sum, b) => sum + b.w, 0);
      B = pad * 2 + gap * (n - 1);
    } else if (layout === 'vertical') {
      const maxW = Math.max.apply(null, list.map((x) => x.w));
      base = list.map((x) => settings.unify ? { w: maxW, h: x.h * maxW / x.w } : { w: x.w, h: x.h });
      A = maxW;
      B = pad * 2;
    } else {
      cols = Math.min(settings.cols, n);
      const maxW = Math.max.apply(null, list.map((x) => x.w));
      cell = { w: maxW, h: maxW * medianRatio(list) };
      A = cell.w * cols;
      B = pad * 2 + gap * (cols - 1);
    }

    // 2) 缩放比例
    let target = null;
    if (settings.width === 'custom') target = settings.customWidth;
    else if (settings.width !== 'original') target = Number(settings.width);
    let s = target ? Math.max(0.01, (target - B) / A) : 1;

    // 3) 按比例排位置；太大就缩小后重排
    let result = place(s);
    let clamped = false;
    for (let i = 0; i < 30 && (result.W > MAX_SIDE || result.H > MAX_SIDE || result.W * result.H > MAX_AREA); i++) {
      const k = Math.min(MAX_SIDE / result.W, MAX_SIDE / result.H, Math.sqrt(MAX_AREA / (result.W * result.H)), 1) * 0.98;
      s *= k;
      result = place(s);
      clamped = true;
    }
    result.clamped = clamped;
    return result;

    function place(scale) {
      const items = [];
      let W;
      let H;

      if (layout === 'horizontal') {
        const sizes = base.map((b) => ({ w: Math.max(1, Math.round(b.w * scale)), h: Math.max(1, Math.round(b.h * scale)) }));
        const rowH = Math.max.apply(null, sizes.map((z) => z.h));
        W = sizes.reduce((sum, z) => sum + z.w, 0) + B;
        H = rowH + pad * 2;
        let x = pad;
        sizes.forEach((z, i) => {
          items.push(full(list[i], x, pad + Math.round((rowH - z.h) / 2), z.w, z.h));
          x += z.w + gap;
        });
      } else if (layout === 'vertical') {
        const sizes = base.map((b) => ({ w: Math.max(1, Math.round(b.w * scale)), h: Math.max(1, Math.round(b.h * scale)) }));
        const colW = Math.max.apply(null, sizes.map((z) => z.w));
        W = colW + pad * 2;
        H = sizes.reduce((sum, z) => sum + z.h, 0) + gap * (n - 1) + pad * 2;
        let y = pad;
        sizes.forEach((z, i) => {
          items.push(full(list[i], pad + Math.round((colW - z.w) / 2), y, z.w, z.h));
          y += z.h + gap;
        });
      } else {
        const cw = Math.max(1, Math.round(cell.w * scale));
        const ch = Math.max(1, Math.round(cell.h * scale));
        const rows = Math.ceil(n / cols);
        W = cw * cols + gap * (cols - 1) + pad * 2;
        H = ch * rows + gap * (rows - 1) + pad * 2;
        list.forEach((item, i) => {
          const cx = pad + (i % cols) * (cw + gap);
          const cy = pad + Math.floor(i / cols) * (ch + gap);
          items.push(settings.fit === 'cover' ? coverCell(item, cx, cy, cw, ch) : containCell(item, cx, cy, cw, ch));
        });
      }
      return { W: W, H: H, items: items };
    }

    function full(item, x, y, w, h) {
      return { item: item, dx: x, dy: y, dw: w, dh: h, sx: 0, sy: 0, sw: item.w, sh: item.h };
    }

    function containCell(item, x, y, w, h) {
      const k = Math.min(w / item.w, h / item.h);
      const dw = Math.round(item.w * k);
      const dh = Math.round(item.h * k);
      return full(item, x + Math.round((w - dw) / 2), y + Math.round((h - dh) / 2), dw, dh);
    }

    function coverCell(item, x, y, w, h) {
      const k = Math.max(w / item.w, h / item.h);
      const sw = w / k;
      const sh = h / k;
      return { item: item, dx: x, dy: y, dw: w, dh: h, sx: (item.w - sw) / 2, sy: (item.h - sh) / 2, sw: sw, sh: sh };
    }
  }

  /* ============================================================
     绘制
     ============================================================ */

  /** 把排版画到画布上；p 是额外缩放（预览用） */
  function draw(canvas, layout, p, forExport) {
    const W = Math.max(1, Math.round(layout.W * p));
    const H = Math.max(1, Math.round(layout.H * p));
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, W, H);

    let bg = settings.bg;
    if (forExport && bg === 'transparent' && settings.format === 'jpeg') bg = '#ffffff';
    if (bg !== 'transparent') {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }

    const r = settings.radius * p;
    layout.items.forEach((it) => {
      const x = it.dx * p;
      const y = it.dy * p;
      const w = it.dw * p;
      const h = it.dh * p;
      ctx.save();
      if (r > 0) {
        roundRectPath(ctx, x, y, w, h, Math.min(r, w / 2, h / 2));
        ctx.clip();
      }
      ctx.drawImage(it.item.img, it.sx, it.sy, it.sw, it.sh, x, y, w, h);
      ctx.restore();
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ========== 预览（合并同一帧内的多次更新） ========== */
  let previewQueued = false;

  function renderPreview() {
    if (previewQueued) return;
    previewQueued = true;
    requestAnimationFrame(() => {
      previewQueued = false;
      drawPreview();
    });
  }

  function drawPreview() {
    const canvas = $('#previewCanvas');
    const empty = $('#emptyState');
    const layout = computeLayout();

    updateNotice(layout);

    if (!layout) {
      canvas.hidden = true;
      empty.hidden = false;
      $('#sizeInfo').textContent = '';
      $('#preview').classList.remove('is-clear');
      return;
    }

    empty.hidden = true;
    canvas.hidden = false;
    $('#preview').classList.toggle('is-clear', settings.bg === 'transparent');
    const p = Math.min(1, PREVIEW_MAX / Math.max(layout.W, layout.H));
    draw(canvas, layout, p, false);
    $('#sizeInfo').textContent = layout.W + ' × ' + layout.H + ' px';
  }

  function updateNotice(layout) {
    const box = $('#notice');
    const lines = [];
    if (layout && layout.clamped) lines.push(t('st.notice.clamped', { w: layout.W, h: layout.H }));
    if (settings.bg === 'transparent' && settings.format === 'jpeg') lines.push(t('st.notice.jpgClear'));
    box.textContent = lines.join(' ');
    box.hidden = lines.length === 0;
  }

  /* ============================================================
     导出
     ============================================================ */
  function exportBlob(type) {
    return new Promise((resolve, reject) => {
      const layout = computeLayout();
      if (!layout) {
        reject(new Error('empty'));
        return;
      }
      const canvas = document.createElement('canvas');
      draw(canvas, layout, 1, true);
      const q = type === 'image/png' ? undefined : settings.quality / 100;
      canvas.toBlob((blob) => {
        canvas.width = canvas.height = 0; // 尽快释放内存
        blob ? resolve(blob) : reject(new Error('toBlob failed'));
      }, type, q);
    });
  }

  function mimeType() {
    return 'image/' + settings.format;
  }

  function fileName() {
    const d = new Date();
    const pad2 = (v) => String(v).padStart(2, '0');
    const stamp = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
    const ext = settings.format === 'jpeg' ? 'jpg' : settings.format;
    return t('st.file') + '-' + stamp + '.' + ext;
  }

  function needImages() {
    if (images.length) return false;
    toast(t('st.toast.needImages'));
    return true;
  }

  /**
   * 下载
   * 手机（支持系统分享时）：弹出系统分享菜单，里面有「存储图像」，直接存进相册
   * 电脑：直接下载文件
   */
  async function download() {
    if (needImages()) return;
    if (useShare) {
      const shared = await share();
      if (shared) return; // 已分享或用户取消；分享失败才往下走普通下载
    }
    toast(t('st.toast.busy'));
    try {
      const blob = await exportBlob(mimeType());
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(t('st.toast.downloaded'));
    } catch (e) {
      toast(t('st.toast.copyFail'));
    }
  }

  /** 复制：剪贴板只支持 PNG。Safari 要求在点击时立刻创建 ClipboardItem */
  async function copy() {
    if (needImages()) return;
    if (!navigator.clipboard || !window.ClipboardItem) {
      toast(t('st.toast.copyFail'));
      return;
    }
    try {
      const item = new ClipboardItem({ 'image/png': exportBlob('image/png') });
      await navigator.clipboard.write([item]);
      toast(t('st.toast.copied'));
    } catch (e) {
      toast(t('st.toast.copyFail'));
    }
  }

  /** 系统分享。返回 true 表示已处理（分享成功或用户取消），false 表示分享不可用 */
  async function share() {
    try {
      const blob = await exportBlob(mimeType());
      const file = new File([blob], fileName(), { type: blob.type });
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      return !!(e && e.name === 'AbortError');
    }
  }

  /* ============================================================
     缩略图列表
     ============================================================ */
  function renderThumbs() {
    const list = $('#thumbs');
    list.innerHTML = '';
    images.forEach((item, i) => {
      const li = document.createElement('li');
      li.className = 'thumb';
      li.dataset.id = String(item.id);
      li.title = item.name;

      const img = document.createElement('img');
      img.src = item.url;
      img.alt = '';
      img.draggable = false;

      const num = document.createElement('span');
      num.className = 'thumb__num';
      num.textContent = String(i + 1);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'thumb__del';
      del.dataset.remove = String(item.id);
      del.setAttribute('aria-label', t('st.remove', { n: i + 1 }));
      del.innerHTML = OK.icon('close');

      li.append(img, num, del);
      list.appendChild(li);
    });

    $('#imgCount').textContent = images.length ? t('st.count', { n: images.length }) : '';
    $('#listActions').hidden = images.length === 0;
    $('#dropZone').classList.toggle('is-compact', images.length > 0);
  }

  function initSortable() {
    if (!window.Sortable) return;
    window.Sortable.create($('#thumbs'), {
      animation: 160,
      ghostClass: 'thumb--ghost',
      filter: '.thumb__del',
      preventOnFilter: false,
      delay: 120,
      delayOnTouchOnly: true,
      onEnd: () => {
        const order = $$('#thumbs .thumb').map((el) => Number(el.dataset.id));
        images = order.map((id) => images.find((x) => x.id === id)).filter(Boolean);
        renderThumbs();
        renderPreview();
      }
    });
  }

  /* ============================================================
     设置面板
     ============================================================ */
  function syncControls() {
    $$('[data-layout]').forEach((b) => {
      const on = b.dataset.layout === settings.layout;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
    });
    $$('[data-cols]').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.cols) === settings.cols));
    $$('[data-fit]').forEach((b) => b.classList.toggle('is-on', b.dataset.fit === settings.fit));
    $$('[data-format]').forEach((b) => b.classList.toggle('is-on', b.dataset.format === settings.format));
    $$('[data-width]').forEach((b) => b.classList.toggle('is-on', b.dataset.width === String(settings.width)));
    $$('[data-bg]').forEach((b) => b.classList.toggle('is-on', b.dataset.bg === settings.bg));

    const isGrid = settings.layout === 'grid';
    $('#colsField').hidden = !isGrid;
    $('#fitField').hidden = !isGrid;
    $('#unifyField').hidden = isGrid;
    const unifyLabel = $('#unifyLabel');
    unifyLabel.dataset.i18n = settings.layout === 'horizontal' ? 'st.unify.h' : 'st.unify.v';
    unifyLabel.textContent = t(unifyLabel.dataset.i18n);
    $('#unifySwitch').setAttribute('aria-checked', String(settings.unify));

    setRange('gap', settings.gap);
    setRange('pad', settings.pad);
    setRange('radius', settings.radius);

    const custom = !['#ffffff', '#000000', 'transparent'].includes(settings.bg);
    const customSwatch = $('.swatch--custom');
    customSwatch.classList.toggle('is-on', custom);
    if (custom) {
      customSwatch.style.setProperty('--c', settings.bg);
      $('#bgCustom').value = settings.bg;
    }

    $('#qualityField').hidden = settings.format === 'png';
    $('#qualityRange').value = settings.quality;
    $('#qualityOut').textContent = settings.quality + '%';

    $('#customWidthWrap').hidden = settings.width !== 'custom';
    $('#customWidth').value = settings.customWidth;
  }

  function setRange(name, value) {
    $('#' + name + 'Range').value = value;
    $('#' + name + 'Out').textContent = value + ' px';
  }

  /** 改一项设置：保存、同步控件、刷新预览 */
  function update(patch) {
    Object.assign(settings, patch);
    saveSettings();
    syncControls();
    renderPreview();
  }

  /* ============================================================
     事件
     ============================================================ */
  function bindEvents() {
    // 选择文件
    $('#fileInput').addEventListener('change', (e) => {
      addFiles(e.target.files);
      e.target.value = '';
    });

    // 粘贴
    document.addEventListener('paste', (e) => {
      const items = Array.from((e.clipboardData && e.clipboardData.items) || []);
      const files = items.filter((it) => it.kind === 'file').map((it) => it.getAsFile()).filter(Boolean);
      if (files.length) {
        e.preventDefault();
        addFiles(files);
      }
    });

    // 拖入整个页面
    const overlay = $('#dropOverlay');
    let dragDepth = 0;
    const hasFiles = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');
    document.addEventListener('dragenter', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth++;
      overlay.classList.add('is-show');
    });
    document.addEventListener('dragover', (e) => {
      if (hasFiles(e)) e.preventDefault();
    });
    document.addEventListener('dragleave', (e) => {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) overlay.classList.remove('is-show');
    });
    document.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      overlay.classList.remove('is-show');
      addFiles(e.dataTransfer.files);
    });

    // 缩略图删除
    $('#thumbs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove]');
      if (btn) removeImage(Number(btn.dataset.remove));
    });

    $('#btnReverse').addEventListener('click', () => {
      images.reverse();
      renderThumbs();
      renderPreview();
    });
    $('#btnClear').addEventListener('click', clearImages);

    // 设置按钮（用 data-* 区分）
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-layout],[data-cols],[data-fit],[data-format],[data-width],[data-bg]');
      if (!el) return;
      if (el.dataset.layout) update({ layout: el.dataset.layout });
      else if (el.dataset.cols) update({ cols: Number(el.dataset.cols) });
      else if (el.dataset.fit) update({ fit: el.dataset.fit });
      else if (el.dataset.format) update({ format: el.dataset.format });
      else if (el.dataset.width) update({ width: el.dataset.width });
      else if (el.dataset.bg) update({ bg: el.dataset.bg });
    });

    $('#unifySwitch').addEventListener('click', () => update({ unify: !settings.unify }));

    ['gap', 'pad', 'radius'].forEach((name) => {
      $('#' + name + 'Range').addEventListener('input', (e) => update({ [name]: Number(e.target.value) }));
    });
    $('#qualityRange').addEventListener('input', (e) => update({ quality: Number(e.target.value) }));
    $('#bgCustom').addEventListener('input', (e) => update({ bg: e.target.value }));
    $('#customWidth').addEventListener('change', (e) => {
      const v = Math.round(Number(e.target.value));
      update({ customWidth: Math.min(16384, Math.max(100, v || DEFAULTS.customWidth)) });
    });

    // 导出
    $('#btnCopy').addEventListener('click', copy);
    $('#btnDownload').addEventListener('click', download);

    // Ctrl+C：没选中文字时复制成图
    document.addEventListener('copy', (e) => {
      const typing = /input|textarea/i.test((document.activeElement || {}).tagName || '');
      const selected = String(window.getSelection ? window.getSelection() : '').length > 0;
      if (typing || selected || !images.length) return;
      e.preventDefault();
      copy();
    });

    // 切换语言时刷新动态文字
    document.addEventListener('omnikit:lang', () => {
      renderThumbs();
      syncControls();
      renderPreview();
    });
  }

  /* ============================================================
     启动
     ============================================================ */
  function init() {
    const touch = window.matchMedia('(hover: none)').matches;
    if (touch) $('.drop__sub').dataset.i18n = 'st.drop.subTouch';

    // 手机：支持分享文件时，「下载」改用系统分享（可以直接存进相册）
    try {
      const testFile = new File([''], 'a.png', { type: 'image/png' });
      useShare = !!(touch && navigator.canShare && navigator.canShare({ files: [testFile] }));
    } catch (e) {
      useShare = false;
    }

    OK.fillIcons();
    i18n.apply();
    syncControls();
    bindEvents();
    initSortable();
    renderThumbs();
    renderPreview();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
