/**
 * GIF 制作
 * ------------------------------------------------------------
 * 流程：打开视频 → 拖裁切框、选片段 → 设置 → 逐帧截图 → 后台线程编码 GIF → 下载 / 保存到相册
 *
 * 加文字（测试版）：网址带 ?beta=1 打开后才有「加文字」，之后会记住；?beta=0 关掉。
 *   每截一帧，先画画面，再用 core/text-overlay.js 在同一块画布上写字，所以每一帧都有字。
 *   裁切框里叠了一层透明画布，用同一个函数画字，看到的位置和大小就是成品的样子。
 *
 * 页面上有两个 <video>：
 *   video    给你看、拖裁切框、播放选中段
 *   sampler  藏在后台，专门用来截图（做缩略图、估算大小、生成 GIF），不打扰你播放
 */
(function () {
  'use strict';

  const OK = window.OMNIKIT;
  const { store, i18n, toast } = OK;
  const t = (key, vars) => i18n.t(key, vars);
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  /* ========== 常量 ========== */
  const FPS = { standard: 12, smooth: 20 };
  const QUALITY = {
    small: { colors: 64, format: 'rgb444' },
    standard: { colors: 128, format: 'rgb565' },
    high: { colors: 256, format: 'rgb565' }
  };
  const RATIOS = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '9:16': 9 / 16 };
  const MIN_CLIP = 0.2;      // 最短片段（秒）
  const LONG_CLIP = 10;      // 超过这个时长提醒
  const DEFAULT_CLIP = 3;    // 打开视频时默认选前 3 秒
  const THUMB_COUNT = 8;

  /* ========== 设置（会记住） ========== */
  const DEFAULTS = {
    ratio: '1:1',
    width: '240',
    customWidth: 300,
    speed: 1,
    smooth: 'standard',
    quality: 'small',
    loop: 'forever'
  };
  const settings = Object.assign({}, DEFAULTS, store.get('gif:settings', {}));
  const saveSettings = () => store.set('gif:settings', settings);

  /* ========== 加文字（测试版开关） ========== */
  const TX = OK.textOverlay;
  const BETA = (function () {
    const flag = new URLSearchParams(location.search).get('beta');
    if (flag === '1') store.set('gif:beta', true);
    if (flag === '0') store.set('gif:beta', false);
    return !!store.get('gif:beta', false);
  })();
  const textOpts = TX.load();
  let textPanel = null;

  /* ========== 状态 ========== */
  const video = $('#video');
  const sampler = document.createElement('video');
  sampler.muted = true;
  sampler.playsInline = true;
  sampler.preload = 'auto';
  // 放进页面但看不见：iPhone 上不在页面里的视频可能不解码画面
  sampler.setAttribute('aria-hidden', 'true');
  sampler.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;';
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(sampler));

  const state = {
    url: null,
    duration: 0,
    vw: 0,
    vh: 0,
    start: 0,
    end: 0,
    crop: { x: 0, y: 0, w: 1, h: 1 }, // 以视频宽高为 1 的比例坐标
    playing: false,
    busy: false,
    resultUrl: null,
    resultBlob: null,
    stale: false
  };

  const isTouch = window.matchMedia('(hover: none)').matches;
  let canShareFiles = false;
  try {
    canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.gif', { type: 'image/gif' })] }));
  } catch (e) {
    canShareFiles = false;
  }
  const useAlbum = isTouch && canShareFiles;

  /* ========== 后台编码线程 ========== */
  const worker = new Worker('worker.js', { type: 'module' });
  const sampleWaiters = new Map();
  let sampleId = 0;
  let onWorkerProgress = null;
  let onWorkerDone = null;

  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === 'progress' && onWorkerProgress) onWorkerProgress(msg.done);
    if (msg.type === 'done' && onWorkerDone) onWorkerDone(msg.buffer);
    if (msg.type === 'sample' && sampleWaiters.has(msg.id)) {
      sampleWaiters.get(msg.id)(msg.size);
      sampleWaiters.delete(msg.id);
    }
  };

  /* ========== 后台截图：同一时间只做一件事 ========== */
  let samplerQueue = Promise.resolve();
  function withSampler(task) {
    const run = samplerQueue.then(task, task);
    samplerQueue = run.catch(() => {});
    return run;
  }

  /**
   * 等后台视频真的有画面（readyState ≥ 2）才开始截图。
   * iPhone 只读视频信息、不预先加载画面，要「播放一下」才会有画面；
   * 如果系统不让自动播放（例如低电量模式），会一直等到你点「点一下加载画面」。
   */
  function samplerReady() {
    if (sampler.readyState >= 2 && isFinite(sampler.duration)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const ok = () => { cleanup(); resolve(); };
      const bad = () => { cleanup(); reject(new Error('sampler')); };
      const cleanup = () => {
        sampler.removeEventListener('loadeddata', ok);
        sampler.removeEventListener('error', bad);
      };
      sampler.addEventListener('loadeddata', ok);
      sampler.addEventListener('error', bad);
    });
  }

  /**
   * 让视频把画面加载出来：静音播放一下马上暂停。
   * 返回 true = 画面已加载；false = 1.5 秒内没加载出来（系统不让自动播放）
   */
  function prime(v) {
    return new Promise((resolve) => {
      if (v.readyState >= 2) {
        resolve(true);
        return;
      }
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        v.removeEventListener('loadeddata', onData);
        resolve(ok);
      };
      const onData = () => finish(true);
      v.addEventListener('loadeddata', onData);
      playPause(v);
      setTimeout(() => finish(v.readyState >= 2), 1500);
    });
  }

  function playPause(v) {
    v.muted = true;
    try {
      const p = v.play();
      if (p && p.then) {
        p.then(() => {
          v.pause();
          if (v === video) v.currentTime = state.start;
        }).catch(() => {});
      }
    } catch (e) {
      /* 忽略 */
    }
  }

  /* 「点一下加载画面」：由你亲手点，iPhone 一定允许播放 */
  function showTapToLoad(show) {
    $('#tapLoad').hidden = !show;
  }

  async function seek(v, time) {
    if (v === sampler) await samplerReady();
    return new Promise((resolve) => {
      const target = Math.max(0, Math.min(time, (v.duration || 0) - 0.01));
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        v.removeEventListener('seeked', onSeeked);
        // 等画面真的换好（支持的浏览器），最多等 250ms
        if ('requestVideoFrameCallback' in v) {
          let called = false;
          v.requestVideoFrameCallback(() => { called = true; resolve(); });
          setTimeout(() => { if (!called) resolve(); }, 250);
        } else {
          resolve();
        }
      };
      const onSeeked = () => done();
      v.addEventListener('seeked', onSeeked);
      if (Math.abs(v.currentTime - target) < 0.001) {
        v.currentTime = target + 0.001;
      } else {
        v.currentTime = target;
      }
      setTimeout(done, 3000); // 保险：某些视频 seeked 不触发
    });
  }

  /* ============================================================
     计算：输出尺寸、帧数、每帧间隔
     ============================================================ */
  function cropPixels() {
    const c = state.crop;
    return {
      sx: c.x * state.vw,
      sy: c.y * state.vh,
      sw: Math.max(1, c.w * state.vw),
      sh: Math.max(1, c.h * state.vh)
    };
  }

  function outputSize() {
    const p = cropPixels();
    let w = settings.width === 'custom' ? settings.customWidth : Number(settings.width);
    w = Math.max(16, Math.round(w));
    const h = Math.max(16, Math.round(w * p.sh / p.sw));
    return { w: w, h: h };
  }

  function timing() {
    const fps = FPS[settings.smooth];
    const delay = Math.round(100 / fps) * 10;          // GIF 每帧时长只能是 10ms 的倍数
    const step = (delay / 1000) * settings.speed;      // 原视频里每隔多少秒取一帧
    const length = Math.max(0, state.end - state.start);
    const frames = Math.max(1, Math.floor(length / step + 0.0001));
    return { delay: delay, step: step, frames: frames };
  }

  /* ============================================================
     打开视频
     ============================================================ */
  function openFile(file) {
    if (!file) return;
    if (file.type && file.type.indexOf('video/') !== 0 && !/\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(file.name || '')) return;

    stopPlay();
    clearResult();
    if (state.url) URL.revokeObjectURL(state.url);
    state.url = URL.createObjectURL(file);
    state.ready = false;

    $('#badVideo').hidden = true;
    video.src = state.url;
    sampler.src = state.url;
    video.load();
    sampler.load();
  }

  video.addEventListener('loadedmetadata', () => {
    if (!video.videoWidth || !isFinite(video.duration)) {
      showBadVideo();
      return;
    }
    state.duration = video.duration;
    state.vw = video.videoWidth;
    state.vh = video.videoHeight;
    state.start = 0;
    state.end = Math.min(DEFAULT_CLIP, state.duration);
    state.ready = true;

    $('#dropZone').hidden = true;
    $('#stageWrap').hidden = false;
    $('#clip').hidden = false;
    $('#textBlock').hidden = !BETA;
    $('#changeBtn').hidden = false;

    sizeStage();
    applyRatio();
    renderTimeline();
    updateAll();

    // 先让两个视频都把画面加载出来，再做缩略图；加载不出来就请你点一下
    Promise.all([prime(video), prime(sampler)]).then((res) => {
      showTapToLoad(!(res[0] && res[1]));
      if (res[0]) video.currentTime = 0;
    });
    makeThumbs(); // 会自动等到后台视频有画面才开始
  });

  video.addEventListener('loadeddata', () => {
    if (sampler.readyState >= 2) showTapToLoad(false);
  });
  sampler.addEventListener('loadeddata', () => {
    if (video.readyState >= 2) showTapToLoad(false);
  });

  video.addEventListener('error', showBadVideo);

  function showBadVideo() {
    state.ready = false;
    $('#badVideo').hidden = false;
    $('#dropZone').hidden = false;
    $('#stageWrap').hidden = true;
    $('#clip').hidden = true;
    $('#textBlock').hidden = true;
    $('#changeBtn').hidden = true;
    updateActions();
  }

  /* 画面区域：按视频比例，最高不超过屏幕的一半多一点 */
  function sizeStage() {
    if (!state.vw) return;
    const stage = $('#stage');
    const ratio = state.vw / state.vh;
    const maxH = Math.max(220, window.innerHeight * (window.innerWidth > 860 ? 0.58 : 0.5));
    stage.style.aspectRatio = state.vw + ' / ' + state.vh;
    stage.style.maxWidth = Math.round(maxH * ratio) + 'px';
    requestAnimationFrame(renderTextLayer);
  }

  window.addEventListener('resize', sizeStage);

  /* ========== 时间轴缩略图 ========== */
  function makeThumbs() {
    const box = $('#thumbs');
    box.innerHTML = '';
    const urlAtStart = state.url;
    const h = 56 * 2;
    const w = Math.round(h * state.vw / state.vh);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    withSampler(async () => {
      for (let i = 0; i < THUMB_COUNT; i++) {
        if (state.url !== urlAtStart) return; // 中途换了视频
        await seek(sampler, (i + 0.5) * state.duration / THUMB_COUNT);
        ctx.drawImage(sampler, 0, 0, w, h);
        const img = document.createElement('img');
        img.alt = '';
        img.src = canvas.toDataURL('image/jpeg', 0.6);
        box.appendChild(img);
      }
    });
  }

  /* ============================================================
     裁切框
     ============================================================ */

  /** 比例换算成「比例坐标」里的宽高比 */
  function normRatio() {
    const r = RATIOS[settings.ratio];
    return r ? r * state.vh / state.vw : null;
  }

  /** 选比例后：放一个居中、尽量大的框 */
  function applyRatio() {
    if (!state.vw) return;
    if (settings.ratio === 'original') {
      state.crop = { x: 0, y: 0, w: 1, h: 1 };
    } else if (settings.ratio === 'free') {
      state.crop = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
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
    renderTextLayer();
  }

  /** 裁切框上的文字预览：和成品用同一个函数画，比例一样 */
  function renderTextLayer() {
    const canvas = $('#cropText');
    const box = $('#crop');
    if (!BETA || !TX.hasText(textOpts) || !box.clientWidth) {
      canvas.hidden = true;
      return;
    }
    canvas.hidden = false;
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
  }

  function initCropDrag() {
    const stage = $('#stage');
    let drag = null;

    stage.addEventListener('pointerdown', (e) => {
      // 先看是不是按在文字上：是就拖文字，不动裁切框
      const box = $('#crop').getBoundingClientRect();
      const px = e.clientX - box.left;
      const py = e.clientY - box.top;
      if (BETA && !e.target.closest('[data-handle]') && TX.hit(box.width, box.height, textOpts, px, py)) {
        e.preventDefault();
        stage.setPointerCapture(e.pointerId);
        const c = TX.center(box.width, box.height, textOpts);
        drag = { mode: 'text', box: box, dx: c.x - px / box.width, dy: c.y - py / box.height };
        return;
      }

      if (settings.ratio === 'original') return;
      const handle = e.target.closest('[data-handle]');
      const inBox = e.target.closest('#crop');
      if (!handle && !inBox) return;
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      const rect = stage.getBoundingClientRect();
      drag = {
        mode: handle ? handle.dataset.handle : 'move',
        rect: rect,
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
        renderTextLayer();
        if (textPanel) textPanel.sync();
        updateAll();
        return;
      }
      const dx = (e.clientX - drag.px) / drag.rect.width;
      const dy = (e.clientY - drag.py) / drag.rect.height;
      const s = drag.start;
      const MIN = 0.06;

      if (drag.mode === 'move') {
        state.crop.x = clamp(s.x + dx, 0, 1 - s.w);
        state.crop.y = clamp(s.y + dy, 0, 1 - s.h);
      } else {
        // 拖角：对角固定不动
        const right = drag.mode.indexOf('e') >= 0;
        const bottom = drag.mode.indexOf('s') >= 0;
        const ax = right ? s.x : s.x + s.w;   // 固定角
        const ay = bottom ? s.y : s.y + s.h;
        const maxW = right ? 1 - ax : ax;
        const maxH = bottom ? 1 - ay : ay;
        let w = clamp(right ? s.w + dx : s.w - dx, MIN, maxW);
        let h = clamp(bottom ? s.h + dy : s.h - dy, MIN, maxH);

        const nr = normRatio();
        if (nr) {
          // 锁定比例：以变化大的方向为准，再整体缩到边界内
          if (Math.abs(dx) >= Math.abs(dy)) h = w / nr;
          else w = h * nr;
          const k = Math.min(1, maxW / w, maxH / h);
          w *= k;
          h *= k;
        }
        state.crop = {
          x: right ? ax : ax - w,
          y: bottom ? ay : ay - h,
          w: w,
          h: h
        };
      }
      renderCrop();
      updateAll();
    });

    const end = () => { drag = null; };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
  }

  /* ============================================================
     时间轴
     ============================================================ */
  function renderTimeline() {
    const d = state.duration || 1;
    const l = state.start / d * 100;
    const r = state.end / d * 100;
    $('#range').style.left = l + '%';
    $('#range').style.width = (r - l) + '%';
    $('#dimL').style.width = l + '%';
    $('#dimR').style.width = (100 - r) + '%';
    $('#startInput').value = state.start.toFixed(1);
    $('#endInput').value = state.end.toFixed(1);
    $('#startInput').max = state.duration.toFixed(1);
    $('#endInput').max = state.duration.toFixed(1);
    renderPlayhead();
  }

  function renderPlayhead() {
    const d = state.duration || 1;
    $('#playhead').style.left = (video.currentTime / d * 100) + '%';
  }

  function setRange(start, end, moved) {
    const d = state.duration;
    start = clamp(start, 0, d - MIN_CLIP);
    end = clamp(end, start + MIN_CLIP, d);
    state.start = start;
    state.end = end;
    renderTimeline();
    // 拖动时，画面跟着跳到正在拖的那一端，方便找准位置
    if (moved && !state.playing) video.currentTime = moved === 'end' ? end : start;
    updateAll();
  }

  function initTimeline() {
    const tl = $('#timeline');
    let drag = null;

    tl.addEventListener('pointerdown', (e) => {
      if (!state.duration) return;
      e.preventDefault();
      tl.setPointerCapture(e.pointerId);
      const rect = tl.getBoundingClientRect();
      const handle = e.target.closest('[data-th]');
      const time = clamp((e.clientX - rect.left) / rect.width, 0, 1) * state.duration;

      if (handle) {
        drag = { mode: handle.dataset.th, rect: rect };
      } else if (e.target.closest('#range')) {
        drag = { mode: 'range', rect: rect, x: e.clientX, s: state.start, e: state.end };
      } else {
        // 点在时间轴空白处：画面跳到那个时间
        stopPlay();
        video.currentTime = time;
        drag = { mode: 'seek', rect: rect };
      }
    });

    tl.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const time = clamp((e.clientX - drag.rect.left) / drag.rect.width, 0, 1) * state.duration;
      if (drag.mode === 'start') setRange(Math.min(time, state.end - MIN_CLIP), state.end, 'start');
      else if (drag.mode === 'end') setRange(state.start, Math.max(time, state.start + MIN_CLIP), 'end');
      else if (drag.mode === 'seek') video.currentTime = time;
      else if (drag.mode === 'range') {
        const len = drag.e - drag.s;
        const shift = (e.clientX - drag.x) / drag.rect.width * state.duration;
        const s = clamp(drag.s + shift, 0, state.duration - len);
        setRange(s, s + len, 'start');
      }
    });

    const end = () => { drag = null; };
    tl.addEventListener('pointerup', end);
    tl.addEventListener('pointercancel', end);

    $('#startInput').addEventListener('change', (e) => setRange(Number(e.target.value) || 0, state.end, 'start'));
    $('#endInput').addEventListener('change', (e) => setRange(state.start, Number(e.target.value) || 0, 'end'));
  }

  /* ========== 播放选中段（按选定速度、循环） ========== */
  function startPlay() {
    if (!state.ready) return;
    state.playing = true;
    video.playbackRate = settings.speed;
    if (video.currentTime < state.start || video.currentTime >= state.end) video.currentTime = state.start;
    video.play().catch(() => stopPlay());
    renderPlayBtn();
    tick();
  }

  function stopPlay() {
    state.playing = false;
    video.pause();
    renderPlayBtn();
  }

  function tick() {
    if (!state.playing) return;
    if (video.currentTime >= state.end || video.ended) {
      video.currentTime = state.start;
      if (video.paused) video.play().catch(() => {});
    }
    renderPlayhead();
    requestAnimationFrame(tick);
  }

  function renderPlayBtn() {
    const label = $('#playLabel');
    label.dataset.i18n = state.playing ? 'gf.pause' : 'gf.playSel';
    label.textContent = t(label.dataset.i18n);
  }

  video.addEventListener('timeupdate', () => { if (!state.playing) renderPlayhead(); });
  video.addEventListener('seeked', () => { if (!state.playing) renderPlayhead(); });

  /* ============================================================
     预计大小：截一帧真的编码一次，再乘以帧数
     ============================================================ */
  let estimateTimer = null;
  let estimateToken = 0;

  function scheduleEstimate() {
    clearTimeout(estimateTimer);
    if (!state.ready) {
      $('#estimate').hidden = true;
      return;
    }
    const size = outputSize();
    const tm = timing();
    $('#estimate').hidden = false;
    $('#estimate').textContent = t('gf.estimating');
    const token = ++estimateToken;

    estimateTimer = setTimeout(() => {
      withSampler(async () => {
        if (token !== estimateToken) return;
        await seek(sampler, (state.start + state.end) / 2);
        const rgba = grabFrame(size.w, size.h);
        const q = QUALITY[settings.quality];
        const id = ++sampleId;
        const bytes = await new Promise((resolve) => {
          sampleWaiters.set(id, resolve);
          worker.postMessage({ type: 'sample', id: id, buffer: rgba.buffer, width: size.w, height: size.h, colors: q.colors, format: q.format }, [rgba.buffer]);
        });
        if (token !== estimateToken) return;
        // 第一帧带了文件头和循环信息，其余帧略小
        const total = bytes * tm.frames * 0.97;
        $('#estimate').textContent = t('gf.estimate', { size: formatSize(total), n: tm.frames, w: size.w, h: size.h });
      });
    }, 280);
  }

  /** 从后台视频截一帧（裁切 + 缩放），返回 RGBA 像素 */
  const grabCanvas = document.createElement('canvas');
  const grabCtx = grabCanvas.getContext('2d', { willReadFrequently: true });

  function grabFrame(w, h) {
    const p = cropPixels();
    if (grabCanvas.width !== w || grabCanvas.height !== h) {
      grabCanvas.width = w;
      grabCanvas.height = h;
    }
    grabCtx.imageSmoothingEnabled = true;
    grabCtx.imageSmoothingQuality = 'high';
    grabCtx.drawImage(sampler, p.sx, p.sy, p.sw, p.sh, 0, 0, w, h);
    if (BETA) TX.draw(grabCtx, w, h, textOpts);
    return grabCtx.getImageData(0, 0, w, h).data;
  }

  /* ============================================================
     生成 GIF
     ============================================================ */
  async function generate() {
    if (!state.ready || state.busy) return;
    stopPlay();
    state.busy = true;
    updateActions();

    const size = outputSize();
    const tm = timing();
    const q = QUALITY[settings.quality];
    const progress = $('#progress');
    const fill = $('#progressFill');
    const text = $('#progressText');
    progress.hidden = false;
    fill.style.width = '0%';
    text.textContent = t('gf.progress', { done: 0, total: tm.frames });

    const showProgress = (done) => {
      fill.style.width = (done / tm.frames * 100) + '%';
      text.textContent = t('gf.progress', { done: done, total: tm.frames });
    };

    try {
      const buffer = await withSampler(() => new Promise(async (resolve, reject) => {
        onWorkerProgress = showProgress;
        onWorkerDone = resolve;
        worker.onerror = () => reject(new Error('worker'));
        worker.postMessage({
          type: 'start',
          width: size.w,
          height: size.h,
          colors: q.colors,
          format: q.format,
          delay: tm.delay,
          repeat: settings.loop === 'forever' ? 0 : -1
        });
        try {
          for (let i = 0; i < tm.frames; i++) {
            await seek(sampler, state.start + i * tm.step);
            const rgba = grabFrame(size.w, size.h);
            worker.postMessage({ type: 'frame', buffer: rgba.buffer }, [rgba.buffer]);
          }
          worker.postMessage({ type: 'finish' });
        } catch (err) {
          reject(err);
        }
      }));

      clearResult();
      state.resultBlob = new Blob([buffer], { type: 'image/gif' });
      state.resultUrl = URL.createObjectURL(state.resultBlob);
      state.stale = false;
      const img = $('#resultImg');
      img.src = state.resultUrl;
      img.hidden = false;
      $('#resultEmpty').hidden = true;
      $('#resultSize').textContent = formatSize(state.resultBlob.size) + ' · ' + size.w + '×' + size.h;
      toast(t('gf.toast.done'));
      // 手机上结果在下面，自动滚过去
      if (window.matchMedia('(max-width: 860px)').matches) {
        $('#hResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      toast(t('gf.toast.fail'));
    } finally {
      onWorkerProgress = null;
      onWorkerDone = null;
      state.busy = false;
      progress.hidden = true;
      updateActions();
    }
  }

  function clearResult() {
    if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    state.resultUrl = null;
    state.resultBlob = null;
    state.stale = false;
    $('#resultImg').hidden = true;
    $('#resultImg').removeAttribute('src');
    $('#resultEmpty').hidden = false;
    $('#resultSize').textContent = '';
    updateActions();
  }

  /* ========== 导出 ========== */
  function fileName() {
    const d = new Date();
    const p2 = (v) => String(v).padStart(2, '0');
    return t('gf.file') + '-' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes()) + '.gif';
  }

  async function save() {
    if (!state.resultBlob) return;
    if (useAlbum) {
      try {
        const file = new File([state.resultBlob], fileName(), { type: 'image/gif' });
        toast(t('gf.toast.saveHint'));
        await navigator.share({ files: [file] });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return; // 用户取消
      }
    }
    const a = document.createElement('a');
    a.href = state.resultUrl;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast(t('gf.toast.downloaded'));
  }

  /* ============================================================
     界面同步
     ============================================================ */
  /** changed = true 表示设置或选区改动过（已生成的 GIF 会标为过期） */
  function updateAll(changed) {
    const len = state.end - state.start;
    $('#clipLen').textContent = t('gf.selected', { s: len.toFixed(1) });
    const playLen = len / settings.speed;
    const longBox = $('#longNotice');
    longBox.hidden = !(state.ready && playLen > LONG_CLIP);
    longBox.textContent = t('gf.long', { s: playLen.toFixed(1) });

    if (changed !== false && state.resultBlob) state.stale = true;
    scheduleEstimate();
    updateActions();
  }

  function updateActions() {
    const gen = $('#genBtn');
    gen.disabled = !state.ready || state.busy;
    const genLabel = gen.querySelector('[data-i18n]');
    genLabel.dataset.i18n = state.resultBlob ? 'gf.regenerate' : 'gf.generate';
    genLabel.textContent = t(genLabel.dataset.i18n);

    $('#saveBtn').hidden = !state.resultBlob;
    $('#staleNotice').hidden = !(state.resultBlob && state.stale);
    const saveLabel = $('#saveLabel');
    saveLabel.dataset.i18n = 'gf.download';
    saveLabel.textContent = t(saveLabel.dataset.i18n);

    // 手机底部按钮：没结果或设置改过 → 生成；有新结果 → 保存
    const bar = $('#actionBar');
    const btn = $('#mobileAction');
    bar.hidden = !state.ready;
    const wantSave = state.resultBlob && !state.stale;
    btn.disabled = state.busy;
    btn.dataset.action = wantSave ? 'save' : 'generate';
    btn.innerHTML = OK.icon(wantSave ? 'download' : 'film') + '<span>' +
      t(wantSave ? 'gf.download' : (state.resultBlob ? 'gf.regenerate' : 'gf.generate')) + '</span>';
  }

  function syncControls() {
    const map = { ratio: 'ratio', width: 'width', speed: 'speed', smooth: 'smooth', quality: 'quality', loop: 'loop' };
    Object.keys(map).forEach((key) => {
      $$('[data-' + key + ']').forEach((b) => b.classList.toggle('is-on', b.dataset[key] === String(settings[key])));
    });
    $('#customWidthWrap').hidden = settings.width !== 'custom';
    $('#customWidth').value = settings.customWidth;
  }

  function update(patch) {
    const ratioChanged = patch.ratio && patch.ratio !== settings.ratio;
    Object.assign(settings, patch);
    saveSettings();
    syncControls();
    if (ratioChanged) applyRatio();
    if (state.playing && patch.speed) video.playbackRate = settings.speed;
    updateAll();
  }

  /* ============================================================
     事件
     ============================================================ */
  function bindEvents() {
    $$('[data-video-input]').forEach((input) => {
      input.addEventListener('change', (e) => {
        openFile(e.target.files && e.target.files[0]);
        e.target.value = '';
      });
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

    // 设置按钮
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-ratio],[data-width],[data-speed],[data-smooth],[data-quality],[data-loop]');
      if (!el) return;
      const d = el.dataset;
      if (d.ratio) update({ ratio: d.ratio });
      else if (d.width) update({ width: d.width });
      else if (d.speed) update({ speed: Number(d.speed) });
      else if (d.smooth) update({ smooth: d.smooth });
      else if (d.quality) update({ quality: d.quality });
      else if (d.loop) update({ loop: d.loop });
    });

    $('#customWidth').addEventListener('change', (e) => {
      const v = Math.round(Number(e.target.value));
      update({ customWidth: clamp(v || DEFAULTS.customWidth, 60, 1200) });
    });

    $('#playBtn').addEventListener('click', () => (state.playing ? stopPlay() : startPlay()));
    $('#tapLoad').addEventListener('click', (e) => {
      e.stopPropagation();
      playPause(video);
      playPause(sampler);
    });
    $('#genBtn').addEventListener('click', generate);
    $('#saveBtn').addEventListener('click', save);
    $('#mobileAction').addEventListener('click', (e) => {
      if (e.currentTarget.dataset.action === 'save') save();
      else generate();
    });

    document.addEventListener('omnikit:lang', () => {
      renderPlayBtn();
      updateAll(false);
    });
  }

  /* ========== 小工具 ========== */
  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function formatSize(bytes) {
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
    return (bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 2 : 1) + ' MB';
  }

  /* ========== 启动 ========== */
  function init() {
    if (isTouch) $('#dropSub').dataset.i18n = 'gf.drop.subTouch';
    OK.fillIcons();
    i18n.apply();
    syncControls();
    bindEvents();
    if (BETA) {
      textPanel = TX.mountPanel($('#textPanel'), textOpts, () => {
        renderTextLayer();
        updateAll();
      });
    }
    initCropDrag();
    initTimeline();
    updateActions();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
