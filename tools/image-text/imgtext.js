/**
 * 图片加字
 * ------------------------------------------------------------
 * 流程：打开图片 → 选裁切比例和输出宽度 → 输入文字、选样式 → 在预览上拖动 → 导出
 *
 * 预览：原图用 <img> 显示（GIF 会照常动）。上面叠一个裁切框（框外变暗），
 *       框里有一层透明画布写字。写字用 core/text-overlay.js，和导出时是同一个函数，
 *       字号按「裁切后的画面」来算，所以框里看到的就是成品的样子。
 *       在预览上按住文字 = 拖文字；按住框的其它地方 = 拖框；按住四个角 = 改大小。
 *
 * 成品尺寸：
 *   1. 裁切框在原图上框出的那一块（原图像素）
 *   2. 选了输出宽度且比这块窄 → 等比缩小到这个宽度；比这块宽就不动（不放大）
 *   3. 超过浏览器画布上限 → 再整体缩小
 *
 * 导出：
 *   静态图：新建成品大小的画布 → 把原图框出的那块画进去（同时缩放）→ 写字 → 存成 PNG / JPG
 *   动图：  浏览器的 ImageDecoder 把 GIF 一帧一帧拆出来 → 每帧同样裁切、缩放、写字 →
 *           后台线程（worker.js）重新编码成 GIF，每帧时长照搬原图
 *           不支持 ImageDecoder 的浏览器（如部分 iPhone）只能用第一帧，导出静态图
 */
(function () {
  'use strict';

  const OK = window.OMNIKIT;
  const { i18n, toast } = OK;
  const TX = OK.textOverlay;
  const t = (key, vars) => i18n.t(key, vars);
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  /* ========== 浏览器画布上限 ========== */
  const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const MAX_SIDE = IS_IOS ? 8192 : 16384;
  const MAX_AREA = IS_IOS ? 16000000 : 100000000;
  const GIF_MAX_SIDE = 1600; // 动图太大会很慢，最长边超过就缩小

  const RATIOS = { '1:1': 1, '4:3': 4 / 3, '3:4': 3 / 4, '16:9': 16 / 9, '9:16': 9 / 16 };
  const MIN_CROP = 0.06; // 裁切框最小占原图的比例

  /* ========== 设置（会记住） ========== */
  const DEFAULTS = {
    ratio: 'original',   // original 不裁 / 1:1 / 4:3 / 3:4 / 16:9 / 9:16 / free
    width: 'original',   // original / 1080 / 720 / custom
    customWidth: 800
  };
  const settings = Object.assign({}, DEFAULTS, OK.store.get('imgtext:settings', {}));
  const saveSettings = () => OK.store.set('imgtext:settings', settings);

  /* ========== 状态 ========== */
  const textOpts = TX.load();
  let textPanel = null;

  const state = {
    url: null,
    name: '',
    w: 0,
    h: 0,
    type: '',         // 原图格式
    decoder: null,    // 动图拆帧器（只有能保留动画时才有）
    frames: 1,
    format: 'png',    // 静态图导出格式：png / jpeg
    crop: { x: 0, y: 0, w: 1, h: 1 }, // 以原图宽高为 1 的比例坐标
    busy: false
  };

  const touch = window.matchMedia('(hover: none)').matches;
  let useShare = false; // 手机上「下载」改用系统分享（可以存进相册）

  const isAnimated = () => !!state.decoder && state.frames > 1;

  /* ============================================================
     打开图片
     ============================================================ */
  async function openFile(file) {
    if (!file) return;
    const name = file.name || 'image';
    const looksLikeImage = (file.type && file.type.indexOf('image/') === 0) ||
      /\.(heic|heif|png|jpe?g|webp|gif|bmp|avif)$/i.test(name);
    if (!looksLikeImage) return;

    const img = $('#srcImg');
    const url = URL.createObjectURL(file);
    const ok = await new Promise((resolve) => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });

    if (!ok) {
      URL.revokeObjectURL(url);
      if (state.url) img.src = state.url; // 换回原来那张
      const heic = /\.(heic|heif)$/i.test(name) || /hei[cf]/i.test(file.type);
      toast(t(heic ? 'it.toast.heic' : 'it.toast.bad', { name: name }));
      return;
    }

    if (state.url) URL.revokeObjectURL(state.url);
    if (state.decoder) state.decoder.close();
    state.url = url;
    state.name = name;
    state.w = img.naturalWidth;
    state.h = img.naturalHeight;
    state.type = file.type || '';
    state.decoder = null;
    state.frames = 1;
    state.format = /jpe?g/i.test(state.type) || /\.jpe?g$/i.test(name) ? 'jpeg' : 'png';

    // 动图：试着用 ImageDecoder 拆帧
    const isGif = /gif/i.test(state.type) || /\.gif$/i.test(name);
    let firstOnly = false;
    if (isGif) {
      if ('ImageDecoder' in window) {
        try {
          const decoder = new window.ImageDecoder({ data: await file.arrayBuffer(), type: 'image/gif' });
          // 先等「有几条轨道」读好，再等整个文件读完，帧数才准
          await decoder.tracks.ready;
          await decoder.completed;
          const track = decoder.tracks.selectedTrack;
          if (track && track.frameCount > 1) {
            state.decoder = decoder;
            state.frames = track.frameCount;
          } else {
            decoder.close();
          }
        } catch (e) {
          firstOnly = true;
        }
      } else {
        firstOnly = true;
      }
    }

    $('#gifNotice').hidden = !firstOnly;
    $('#gifNotice').textContent = firstOnly ? t('it.gifFirstOnly') : '';
    renderAll();
    applyRatio();
  }

  /* ============================================================
     裁切框
     ============================================================ */

  /** 比例换算成「比例坐标」里的宽高比（原图不是正方形，所以要换算） */
  function normRatio() {
    const r = RATIOS[settings.ratio];
    return r ? r * state.h / state.w : null;
  }

  /** 选比例后：放一个居中、尽量大的框 */
  function applyRatio() {
    if (!state.w) return;
    if (settings.ratio === 'original') {
      state.crop = { x: 0, y: 0, w: 1, h: 1 };
    } else if (settings.ratio === 'free') {
      state.crop = { x: 0.08, y: 0.08, w: 0.84, h: 0.84 };
    } else {
      const nr = normRatio();
      let w = 1;
      let h = w / nr;
      if (h > 1) {
        h = 1;
        w = h * nr;
      }
      state.crop = { x: (1 - w) / 2, y: (1 - h) / 2, w: w, h: h };
    }
    renderCrop();
  }

  function renderCrop() {
    const c = state.crop;
    const el = $('#crop');
    el.style.left = c.x * 100 + '%';
    el.style.top = c.y * 100 + '%';
    el.style.width = c.w * 100 + '%';
    el.style.height = c.h * 100 + '%';
    el.classList.toggle('is-locked', settings.ratio === 'original');
    renderSize();
    renderText();
  }

  /* ============================================================
     预览
     ============================================================ */
  function renderAll() {
    const has = !!state.url;
    $('#dropZone').hidden = has;
    $('#changeBtn').hidden = !has;
    $('#fileInfo').hidden = !has;
    $('#emptyState').hidden = has;
    $('#stage').hidden = !has;

    if (has) {
      $('#fileName').textContent = state.name;
      const meta = isAnimated()
        ? t('it.metaGif', { w: state.w, h: state.h, n: state.frames })
        : t('it.meta', { w: state.w, h: state.h });
      $('#fileMeta').textContent = meta;
    } else {
      $('#sizeInfo').textContent = '';
    }

    $('#formatField').hidden = isAnimated();
    $('#gifOut').hidden = !isAnimated();
    $$('[data-format]').forEach((b) => b.classList.toggle('is-on', b.dataset.format === state.format));
    $('#btnCopy').disabled = isAnimated();
    renderSize();
    renderText();
  }

  /** 设置按钮的选中状态 + 成品尺寸 */
  function renderSize() {
    $$('[data-ratio]').forEach((b) => b.classList.toggle('is-on', b.dataset.ratio === settings.ratio));
    $$('[data-width]').forEach((b) => b.classList.toggle('is-on', b.dataset.width === settings.width));
    $('#customWidthWrap').hidden = settings.width !== 'custom';
    $('#customWidth').value = settings.customWidth;
    if (!state.url) {
      $('#outSize').textContent = '';
      return;
    }
    const size = outputSize(isAnimated() ? GIF_MAX_SIDE : 0);
    $('#outSize').textContent = t('it.outSize', { w: size.w, h: size.h });
    $('#sizeInfo').textContent = size.w + ' × ' + size.h + ' px';
  }

  /** 文字层：大小跟着裁切框在屏幕上显示的大小走 */
  function renderText() {
    const box = $('#crop');
    const canvas = $('#textLayer');
    const stage = $('#stage');
    if (!state.url || !box.clientWidth) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(box.clientWidth * dpr));
    const h = Math.max(1, Math.round(box.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    TX.draw(ctx, w, h, textOpts);
    stage.classList.toggle('is-grab', TX.hasText(textOpts));
  }

  /* ========== 在预览上拖动：文字 / 裁切框 / 四个角 ========== */
  function initDrag() {
    const stage = $('#stage');
    let drag = null;

    stage.addEventListener('pointerdown', (e) => {
      const box = $('#crop').getBoundingClientRect();
      const px = e.clientX - box.left;
      const py = e.clientY - box.top;
      const handle = e.target.closest('[data-handle]');

      // 1) 按在文字上：拖文字
      if (!handle && TX.hit(box.width, box.height, textOpts, px, py)) {
        e.preventDefault();
        stage.setPointerCapture(e.pointerId);
        stage.classList.add('is-dragging');
        // 记下按住的点和文字中心的距离，拖的时候文字不会跳
        const c = TX.center(box.width, box.height, textOpts);
        drag = { mode: 'text', box: box, dx: c.x - px / box.width, dy: c.y - py / box.height };
        return;
      }

      // 2) 不裁时没有框可拖
      if (settings.ratio === 'original') return;

      // 3) 按在角上：改大小；按在框里：移动框
      if (!handle && !e.target.closest('#crop')) return;
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      drag = {
        mode: handle ? handle.dataset.handle : 'move',
        rect: $('#srcImg').getBoundingClientRect(),
        px: e.clientX,
        py: e.clientY,
        start: Object.assign({}, state.crop)
      };
    });

    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;

      if (drag.mode === 'text') {
        const b = drag.box;
        TX.moveTo(textOpts, (e.clientX - b.left) / b.width + drag.dx, (e.clientY - b.top) / b.height + drag.dy);
        renderText();
        if (textPanel) textPanel.sync();
        return;
      }

      const dx = (e.clientX - drag.px) / drag.rect.width;
      const dy = (e.clientY - drag.py) / drag.rect.height;
      const s = drag.start;

      if (drag.mode === 'move') {
        state.crop.x = clamp(s.x + dx, 0, 1 - s.w);
        state.crop.y = clamp(s.y + dy, 0, 1 - s.h);
      } else {
        // 拖角：对角固定不动
        const right = drag.mode.indexOf('e') >= 0;
        const bottom = drag.mode.indexOf('s') >= 0;
        const ax = right ? s.x : s.x + s.w;
        const ay = bottom ? s.y : s.y + s.h;
        const maxW = right ? 1 - ax : ax;
        const maxH = bottom ? 1 - ay : ay;
        let w = clamp(right ? s.w + dx : s.w - dx, MIN_CROP, maxW);
        let h = clamp(bottom ? s.h + dy : s.h - dy, MIN_CROP, maxH);

        const nr = normRatio();
        if (nr) {
          // 锁定比例：以变化大的方向为准，再整体缩到边界内
          if (Math.abs(dx) >= Math.abs(dy)) h = w / nr;
          else w = h * nr;
          const k = Math.min(1, maxW / w, maxH / h);
          w *= k;
          h *= k;
        }
        state.crop = { x: right ? ax : ax - w, y: bottom ? ay : ay - h, w: w, h: h };
      }
      renderCrop();
    });

    const end = () => {
      drag = null;
      stage.classList.remove('is-dragging');
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
  }

  /* ============================================================
     导出
     ============================================================ */

  /** 裁切框在原图上框出的那一块（原图像素） */
  function cropPixels() {
    const c = state.crop;
    return {
      sx: c.x * state.w,
      sy: c.y * state.h,
      sw: Math.max(1, c.w * state.w),
      sh: Math.max(1, c.h * state.h)
    };
  }

  /**
   * 成品尺寸：先按输出宽度缩小（只缩不放），再保证不超过浏览器上限。
   * maxSide：动图另外限制最长边，太大会很慢
   */
  function outputSize(maxSide) {
    const p = cropPixels();
    let target = p.sw;
    if (settings.width === 'custom') target = settings.customWidth;
    else if (settings.width !== 'original') target = Number(settings.width);
    let k = Math.min(1, target / p.sw);
    const limit = Math.min(MAX_SIDE, maxSide || Infinity);
    k = Math.min(k, limit / (Math.max(p.sw, p.sh)), Math.sqrt(MAX_AREA / (p.sw * p.sh)));
    return { w: Math.max(1, Math.round(p.sw * k)), h: Math.max(1, Math.round(p.sh * k)) };
  }

  /** 静态图：画原图 + 写字，返回图片文件 */
  function exportStill(type) {
    return new Promise((resolve, reject) => {
      const size = outputSize();
      const canvas = document.createElement('canvas');
      canvas.width = size.w;
      canvas.height = size.h;
      const ctx = canvas.getContext('2d');
      if (type === 'image/jpeg') {
        // JPG 没有透明，透明处填白色
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size.w, size.h);
      }
      const p = cropPixels();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage($('#srcImg'), p.sx, p.sy, p.sw, p.sh, 0, 0, size.w, size.h);
      TX.draw(ctx, size.w, size.h, textOpts);
      canvas.toBlob((blob) => {
        canvas.width = canvas.height = 0; // 尽快释放内存
        blob ? resolve(blob) : reject(new Error('toBlob'));
      }, type, type === 'image/jpeg' ? 0.92 : undefined);
    });
  }

  /** 动图：逐帧拆开 → 写字 → 后台重新编码 */
  let worker = null;

  async function exportGif() {
    if (!worker) worker = new Worker('worker.js', { type: 'module' });
    const decoder = state.decoder;
    const total = state.frames;
    const size = outputSize(GIF_MAX_SIDE);
    const p = cropPixels();
    const track = decoder.tracks.selectedTrack;
    const repeat = track && track.repetitionCount === 0 ? -1 : 0; // 原图只播一次就照搬，其余都无限循环

    const canvas = document.createElement('canvas');
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const progress = $('#progress');
    const fill = $('#progressFill');
    const text = $('#progressText');
    const show = (done) => {
      fill.style.width = (done / total * 100) + '%';
      text.textContent = t('it.progress', { done: done, total: total });
    };
    progress.hidden = false;
    show(0);

    try {
      return await new Promise(async (resolve, reject) => {
        worker.onmessage = (e) => {
          if (e.data.type === 'progress') show(e.data.done);
          if (e.data.type === 'done') resolve(new Blob([e.data.buffer], { type: 'image/gif' }));
        };
        worker.onerror = () => reject(new Error('worker'));

        try {
          for (let i = 0; i < total; i++) {
            const res = await decoder.decode({ frameIndex: i });
            const frame = res.image;
            // 每帧显示多久：原图记的是微秒，GIF 只能是 10 毫秒的倍数；没记时长的按 100 毫秒
            const ms = frame.duration ? frame.duration / 1000 : 100;
            const delay = Math.max(20, Math.round(ms / 10) * 10);
            ctx.clearRect(0, 0, size.w, size.h);
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(frame, p.sx, p.sy, p.sw, p.sh, 0, 0, size.w, size.h);
            frame.close();
            TX.draw(ctx, size.w, size.h, textOpts);
            const rgba = ctx.getImageData(0, 0, size.w, size.h).data;

            if (i === 0) {
              worker.postMessage({ type: 'start', width: size.w, height: size.h, repeat: repeat, alpha: hasAlpha(rgba) });
            }
            worker.postMessage({ type: 'frame', buffer: rgba.buffer, delay: delay }, [rgba.buffer]);
          }
          worker.postMessage({ type: 'finish' });
        } catch (err) {
          reject(err);
        }
      });
    } finally {
      progress.hidden = true;
      canvas.width = canvas.height = 0;
    }
  }

  /** 有没有透明的地方 */
  function hasAlpha(rgba) {
    for (let i = 3; i < rgba.length; i += 4) {
      if (rgba[i] < 128) return true;
    }
    return false;
  }

  function makeFile() {
    if (isAnimated()) return exportGif();
    return exportStill('image/' + state.format);
  }

  /**
   * 文件名：日期-编号，例如 20261217-01.png
   * 编号每天从 01 开始，记在本机浏览器里；换了一天自动重来。
   */
  function fileName(blob) {
    const d = new Date();
    const p2 = (v) => String(v).padStart(2, '0');
    const day = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate());
    const seq = OK.store.get('imgtext:fileSeq', {});
    const n = seq.day === day ? seq.n + 1 : 1;
    OK.store.set('imgtext:fileSeq', { day: day, n: n });
    const ext = blob.type === 'image/gif' ? 'gif' : blob.type === 'image/jpeg' ? 'jpg' : 'png';
    return day + '-' + p2(n) + '.' + ext;
  }

  /** 能不能导出：有图片就行。不输入文字也可以，只裁切、缩小 */
  function ready() {
    if (!state.url) {
      toast(t('it.toast.needImage'));
      return false;
    }
    return !state.busy;
  }

  function setBusy(busy) {
    state.busy = busy;
    $('#btnDownload').disabled = busy;
    $('#btnCopy').disabled = busy || isAnimated();
  }

  /**
   * 下载
   * 手机（支持系统分享时）：弹出系统分享菜单，选「存储图像」就进相册
   * 电脑：直接下载文件
   */
  async function download() {
    if (!ready()) return;
    setBusy(true);
    if (!isAnimated()) toast(t('it.toast.busy'));
    try {
      const blob = await makeFile();
      const name = fileName(blob);
      if (useShare) {
        try {
          toast(t('it.toast.saveHint'));
          await navigator.share({ files: [new File([blob], name, { type: blob.type })] });
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') return; // 用户取消
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(t('it.toast.downloaded'));
    } catch (e) {
      toast(t('it.toast.fail'));
    } finally {
      setBusy(false);
    }
  }

  /** 复制：剪贴板只认 PNG。Safari 要求点击时立刻创建 ClipboardItem */
  async function copy() {
    if (isAnimated()) {
      toast(t('it.toast.copyGif'));
      return;
    }
    if (!ready()) return;
    if (!navigator.clipboard || !window.ClipboardItem) {
      toast(t('it.toast.copyFail'));
      return;
    }
    try {
      const item = new ClipboardItem({ 'image/png': exportStill('image/png') });
      await navigator.clipboard.write([item]);
      toast(t('it.toast.copied'));
    } catch (e) {
      toast(t('it.toast.copyFail'));
    }
  }

  /* ============================================================
     事件
     ============================================================ */
  function bindEvents() {
    $$('[data-file-input]').forEach((input) => {
      input.addEventListener('change', (e) => {
        openFile(e.target.files && e.target.files[0]);
        e.target.value = '';
      });
    });

    // 粘贴截图（正在输入文字时不拦截）
    document.addEventListener('paste', (e) => {
      const items = Array.from((e.clipboardData && e.clipboardData.items) || []);
      const file = items.filter((it) => it.kind === 'file').map((it) => it.getAsFile()).find(Boolean);
      if (file) {
        e.preventDefault();
        openFile(file);
      }
    });

    // 拖入整个页面
    const overlay = $('#dropOverlay');
    let depth = 0;
    const hasFiles = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');
    document.addEventListener('dragenter', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      overlay.classList.add('is-show');
    });
    document.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    document.addEventListener('dragleave', (e) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) overlay.classList.remove('is-show');
    });
    document.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      overlay.classList.remove('is-show');
      openFile(e.dataTransfer.files[0]);
    });

    // 尺寸设置
    $$('[data-ratio]').forEach((b) => {
      b.addEventListener('click', () => {
        settings.ratio = b.dataset.ratio;
        saveSettings();
        applyRatio();
      });
    });
    $$('[data-width]').forEach((b) => {
      b.addEventListener('click', () => {
        settings.width = b.dataset.width;
        saveSettings();
        renderSize();
      });
    });
    $('#customWidth').addEventListener('change', (e) => {
      const v = Math.round(Number(e.target.value));
      settings.customWidth = clamp(v || DEFAULTS.customWidth, 16, 8192);
      saveSettings();
      renderSize();
    });

    $$('[data-format]').forEach((b) => {
      b.addEventListener('click', () => {
        state.format = b.dataset.format;
        renderAll();
      });
    });

    $('#btnCopy').addEventListener('click', copy);
    $('#btnDownload').addEventListener('click', download);

    // 图片在屏幕上的大小变了（转屏、拉窗口），文字层跟着重画
    if ('ResizeObserver' in window) {
      new ResizeObserver(renderText).observe($('#srcImg'));
    } else {
      window.addEventListener('resize', renderText);
    }

    document.addEventListener('omnikit:lang', () => {
      renderAll();
      if (!$('#gifNotice').hidden) $('#gifNotice').textContent = t('it.gifFirstOnly');
    });
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  /* ========== 启动 ========== */
  function init() {
    if (touch) $('#dropSub').dataset.i18n = 'it.drop.subTouch';
    try {
      const testFile = new File([''], 'a.png', { type: 'image/png' });
      useShare = !!(touch && navigator.canShare && navigator.canShare({ files: [testFile] }));
    } catch (e) {
      useShare = false;
    }

    OK.fillIcons();
    i18n.apply();
    textPanel = TX.mountPanel($('#textPanel'), textOpts, renderText);
    bindEvents();
    initDrag();
    renderAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
