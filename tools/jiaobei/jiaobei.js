/**
 * 掷圣杯
 * ------------------------------------------------------------
 * 逻辑：
 *   1. 点「掷杯」时，先决定结果：两块杯各自随机，一半机会「平面朝上」、一半「凸面朝上」
 *      （用浏览器的安全随机数，不是普通的 Math.random）
 *   2. 按这个结果，算出每块杯落地的位置和朝向
 *   3. 播放动画：抛起 → 空中翻转 → 落地弹两下 → 凸面朝下的那块会多晃几下
 *   4. 停稳后显示结果：一平一凸 = 圣杯，两平 = 笑杯，两凸 = 阴杯
 *   画面一定跟结果一致，因为动画就是照着结果做的。
 */
import * as THREE from '../../vendor/three-0.187.0/three.module.js';

const OK = window.OMNIKIT;
const { i18n, store, theme } = OK;
const t = (key, vars) => i18n.t(key, vars);
const $ = (sel) => document.querySelector(sel);

/* ========== 杯的尺寸（单位：场景里的长度） ========== */
const BLOCK = {
  spineR: 0.8,    // 月牙中线的弯曲半径
  spread: 2.4,    // 月牙从一头到另一头弯过的角度（弧度）
  width: 0.36,    // 中间最宽处的一半
  height: 0.33,   // 凸面最高处
  segU: 56,
  segV: 28
};

const COLORS = {
  dome: '#ec4d62',   // 凸面：红漆
  flat: '#f6c690'    // 平面：木色
};

/* ========== 状态 ========== */
const state = {
  busy: false,
  history: store.get('jb:history', []), // ['sheng' | 'xiao' | 'yin']
  sound: store.get('jb:sound', true)
};

/* ========== 安全随机数 ========== */
function rand() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}
const between = (min, max) => min + rand() * (max - min);

/* ============================================================
   3D 场景
   ============================================================ */
const canvas = $('#scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
} catch (e) {
  $('#noWebGL').hidden = false;
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 4 / 3, 0.1, 100);

if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

// 灯光：柔和的天光 + 一盏投影的主灯
scene.add(new THREE.HemisphereLight('#ffffff', '#f3dcff', 2.1));
const sun = new THREE.DirectionalLight('#ffffff', 2.4);
sun.position.set(2.2, 6, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -3;
sun.shadow.camera.right = 3;
sun.shadow.camera.top = 3;
sun.shadow.camera.bottom = -3;
sun.shadow.bias = -0.0008;
sun.shadow.radius = 5;
scene.add(sun);

// 地面：一块圆形的软垫
const MAT_R = 2.2;
const mat = new THREE.Mesh(
  new THREE.CircleGeometry(MAT_R, 64),
  new THREE.MeshLambertMaterial({ color: '#ffe8f1' })
);
mat.rotation.x = -Math.PI / 2;
mat.receiveShadow = true;
scene.add(mat);

const rim = new THREE.Mesh(
  new THREE.RingGeometry(MAT_R, MAT_R + 0.14, 64),
  new THREE.MeshLambertMaterial({ color: '#ffc2d6' })
);
rim.rotation.x = -Math.PI / 2;
rim.position.y = 0.002;
scene.add(rim);

/* 只接收影子的透明地面：有场景插画时，用它代替软垫，让杯的影子落在插画的托盘上 */
const shadowCatcher = new THREE.Mesh(
  new THREE.CircleGeometry(MAT_R, 64),
  new THREE.ShadowMaterial({ opacity: 0.18 })
);
shadowCatcher.rotation.x = -Math.PI / 2;
shadowCatcher.position.y = 0.001;
shadowCatcher.receiveShadow = true;
shadowCatcher.visible = false;
scene.add(shadowCatcher);

/* 场景插画：加载成功 → 用插画当背景，隐藏 3D 软垫；没有插画 → 保持渐变背景 + 软垫 */
function initSceneArt() {
  const img = $('#sceneImg');
  const ok = () => {
    $('#stage').classList.add('has-scene');
    mat.visible = false;
    rim.visible = false;
    shadowCatcher.visible = true;
    render();
  };
  const missing = () => { $('#scenePic').hidden = true; };
  if (img.complete && img.naturalWidth) ok();
  else if (img.complete) missing();
  else {
    img.addEventListener('load', ok, { once: true });
    img.addEventListener('error', missing, { once: true });
  }
  // 三种结果的配图：没有图时隐藏
  document.querySelectorAll('.jb__rule-img').forEach((el) => {
    const hide = () => el.classList.add('is-missing');
    if (el.complete && !el.naturalWidth) hide();
    else el.addEventListener('error', hide, { once: true });
  });
}

function applySceneTheme() {
  const dark = theme.resolved() === 'dark';
  mat.material.color.set(dark ? '#4a3463' : '#ffe8f1');
  rim.material.color.set(dark ? '#6b4a86' : '#ffc2d6');
  render();
}

/* ============================================================
   杯的 3D 模型：沿着月牙中线，把「半个椭圆」的截面一路扫过去
   平面朝下（y = 0），凸面朝上
   ============================================================ */
function buildBlockGeometry() {
  const { spineR, spread, width, height, segU, segV } = BLOCK;
  const domePos = [];
  const flatPos = [];

  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    const phi = (u - 0.5) * spread;                  // 从左端到右端的角度
    const taper = Math.max(0.03, Math.sin(Math.PI * u));
    const w = width * Math.pow(taper, 0.42);         // 两头圆钝、中间宽
    const h = height * Math.pow(taper, 0.4);
    // 中线上的点和向外的方向
    const px = spineR * Math.sin(phi);
    const pz = -spineR * Math.cos(phi) + spineR * 0.62;
    const nx = Math.sin(phi);
    const nz = -Math.cos(phi);

    for (let j = 0; j <= segV; j++) {
      const th = (j / segV) * Math.PI;
      const r = w * Math.cos(th);
      domePos.push(px + nx * r, h * Math.sin(th), pz + nz * r);
    }
    flatPos.push(px + nx * w, 0, pz + nz * w, px - nx * w, 0, pz - nz * w);
  }

  const domeIdx = [];
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * (segV + 1) + j;
      const b = a + segV + 1;
      domeIdx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const flatIdx = [];
  for (let i = 0; i < segU; i++) {
    const a = i * 2;
    flatIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const dome = new THREE.BufferGeometry();
  dome.setAttribute('position', new THREE.Float32BufferAttribute(domePos, 3));
  dome.setIndex(domeIdx);
  dome.computeVertexNormals();

  const flat = new THREE.BufferGeometry();
  flat.setAttribute('position', new THREE.Float32BufferAttribute(flatPos, 3));
  flat.setIndex(flatIdx);
  flat.computeVertexNormals();

  // 保证凸面法线朝上、平面法线朝下（不然光照会反）
  fixFacing(dome, 1);
  fixFacing(flat, -1);

  // 把杯的中心挪到原点，旋转和影子才会对准
  dome.computeBoundingBox();
  const c = new THREE.Vector3();
  dome.boundingBox.getCenter(c);
  dome.translate(-c.x, 0, -c.z);
  flat.translate(-c.x, 0, -c.z);
  return { dome: dome, flat: flat };
}

function fixFacing(geo, wantSign) {
  const n = geo.getAttribute('normal');
  let sum = 0;
  for (let i = 0; i < n.count; i++) sum += n.getY(i);
  if (Math.sign(sum) !== wantSign) {
    const idx = geo.getIndex().array;
    for (let i = 0; i < idx.length; i += 3) {
      const tmp = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = tmp;
    }
    geo.getIndex().needsUpdate = true;
    geo.computeVertexNormals();
  }
}

const geo = buildBlockGeometry();
const domeMat = new THREE.MeshPhysicalMaterial({
  color: COLORS.dome, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25, side: THREE.DoubleSide
});
const flatMat = new THREE.MeshStandardMaterial({ color: COLORS.flat, roughness: 0.65, side: THREE.DoubleSide });

function makeBlock() {
  const group = new THREE.Group();
  const d = new THREE.Mesh(geo.dome, domeMat);
  const f = new THREE.Mesh(geo.flat, flatMat);
  d.castShadow = f.castShadow = true;
  d.receiveShadow = f.receiveShadow = true;
  group.add(d, f);
  scene.add(group);
  return { obj: group, flatUp: false, anim: null };
}

/* 贴地的柔和影子：跟着杯移动，杯飞得越高影子越淡、越大 */
const shadowTex = (function () {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(90, 30, 80, 0.55)');
  grad.addColorStop(0.55, 'rgba(90, 30, 80, 0.18)');
  grad.addColorStop(1, 'rgba(90, 30, 80, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();

function makeShadow() {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.3),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.004;
  scene.add(m);
  return m;
}

const blocks = [makeBlock(), makeBlock()];
blocks.forEach((b) => { b.shadow = makeShadow(); });

function syncShadows() {
  blocks.forEach((b) => {
    const lift = Math.max(0, b.obj.position.y - restHeight(b.flatUp));
    const k = 1 / (1 + lift * 0.9);
    b.shadow.position.x = b.obj.position.x;
    b.shadow.position.z = b.obj.position.z;
    b.shadow.scale.setScalar(1 + lift * 0.35);
    b.shadow.material.opacity = k;
  });
}

/* 两块杯的初始摆放：一左一右，凸面朝上 */
blocks.forEach((b, i) => {
  b.obj.position.set(i ? 0.8 : -0.8, 0, 0.05);
  b.obj.rotation.y = i ? -0.5 : 0.6;
});

/* ============================================================
   朝向与位置
   ============================================================ */
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);

/** 停稳时的朝向：平面朝上 = 绕中线方向翻 180°；再随机转个方向 */
function restQuaternion(flatUp, yaw, tilt) {
  const q = new THREE.Quaternion().setFromAxisAngle(AXIS_Y, yaw);
  if (flatUp) q.multiply(new THREE.Quaternion().setFromAxisAngle(AXIS_X, Math.PI));
  if (tilt) q.multiply(new THREE.Quaternion().setFromAxisAngle(AXIS_X, tilt));
  return q;
}

/** 停稳时离地高度：平面朝上时，是凸面顶着地，要抬高一个凸面高度 */
function restHeight(flatUp) {
  return flatUp ? BLOCK.height * 0.96 : 0;
}

/* ============================================================
   动画
   ============================================================ */
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

function startToss(block, flatUp, side) {
  const from = block.obj.position.clone();
  const fromQ = block.obj.quaternion.clone();
  const to = new THREE.Vector3(side * between(0.75, 1.05), restHeight(flatUp), between(-0.4, 0.4));
  const yaw = between(0, Math.PI * 2);
  const toQ = restQuaternion(flatUp, yaw, 0);

  // 空中多翻几圈：随机一个翻转轴，翻 2~4 圈
  const spinAxis = new THREE.Vector3(between(-1, 1), between(-0.3, 0.3), between(-1, 1)).normalize();
  const spins = Math.floor(between(2, 5));

  block.flatUp = flatUp;
  block.anim = {
    t0: performance.now(),
    flight: between(1050, 1250),
    settle: flatUp ? 1300 : 750,  // 凸面朝下的会多晃一会儿
    from: from,
    to: to,
    fromQ: fromQ,
    toQ: toQ,
    spinAxis: spinAxis,
    spins: spins,
    peak: between(1.5, 1.9),
    wobbleAxis: new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)),
    sounds: [false, false, false]
  };
}

const tmpQ = new THREE.Quaternion();
const spinQ = new THREE.Quaternion();

/** 每一帧更新一块杯；返回 true 表示还在动 */
function stepBlock(block, now) {
  const a = block.anim;
  if (!a) return false;
  const el = now - a.t0;

  if (el < a.flight) {
    // 抛物线飞行 + 翻转
    const p = el / a.flight;
    const e = easeOut(p);
    block.obj.position.lerpVectors(a.from, a.to, e);
    block.obj.position.y = a.from.y + (a.to.y - a.from.y) * p + a.peak * 4 * p * (1 - p);
    tmpQ.slerpQuaternions(a.fromQ, a.toQ, easeInOut(p));
    spinQ.setFromAxisAngle(a.spinAxis, Math.PI * 2 * a.spins * (1 - easeOut(p)));
    block.obj.quaternion.copy(tmpQ).multiply(spinQ);
    return true;
  }

  const s = el - a.flight;
  if (!a.sounds[0]) { a.sounds[0] = true; clack(1); }

  if (s < a.settle) {
    // 落地后弹两下，再晃几下
    const k = s / a.settle;
    let hop = 0;
    if (k < 0.32) hop = 0.22 * Math.sin(Math.PI * k / 0.32);
    else if (k < 0.5) {
      if (!a.sounds[1]) { a.sounds[1] = true; clack(0.55); }
      hop = 0.06 * Math.sin(Math.PI * (k - 0.32) / 0.18);
    } else if (!a.sounds[2]) { a.sounds[2] = true; clack(0.25); }
    block.obj.position.copy(a.to);
    block.obj.position.y += hop;

    const amp = (block.flatUp ? 0.32 : 0.14) * Math.exp(-4.2 * k);
    const wobble = amp * Math.sin(k * Math.PI * (block.flatUp ? 9 : 6));
    block.obj.quaternion.copy(a.toQ).multiply(spinQ.setFromAxisAngle(AXIS_X, wobble));
    return true;
  }

  block.obj.position.copy(a.to);
  block.obj.quaternion.copy(a.toQ);
  block.anim = null;
  return false;
}

let looping = false;

function loop() {
  const now = performance.now();
  const moving = blocks.map((b) => stepBlock(b, now)).some(Boolean);
  render();
  if (moving) {
    requestAnimationFrame(loop);
  } else {
    looping = false;
    finishToss();
  }
}

function render() {
  syncShadows();
  if (renderer) renderer.render(scene, camera);
}

/* ============================================================
   声音：程序合成的木头「咔哒」声，不需要音频文件
   ============================================================ */
let audioCtx = null;

function clack(volume) {
  if (!state.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.09);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1700 + Math.random() * 600;
    band.Q.value = 3.5;
    const gain = ctx.createGain();
    gain.gain.value = 0.9 * volume;
    src.connect(band).connect(gain).connect(ctx.destination);
    src.start(now);
  } catch (e) {
    /* 没有声音也不影响使用 */
  }
  if (navigator.vibrate) navigator.vibrate(12);
}

/* ============================================================
   掷杯
   ============================================================ */
let pending = null;

function toss() {
  if (state.busy || !renderer) return;
  state.busy = true;
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();

  // 1. 先决定结果：两块各自一半机会平面朝上
  const aFlat = rand() < 0.5;
  const bFlat = rand() < 0.5;
  pending = aFlat && bFlat ? 'xiao' : (!aFlat && !bFlat ? 'yin' : 'sheng');

  // 2. 按结果开始动画（左右各一块，落点太近就拉开，避免叠在一起）
  startToss(blocks[0], aFlat, -1);
  startToss(blocks[1], bFlat, 1);
  const A = blocks[0].anim.to;
  const B = blocks[1].anim.to;
  const gap = Math.hypot(A.x - B.x, A.z - B.z);
  if (gap < 1.7) {
    const push = (1.7 - gap) / 2;
    A.x -= push;
    B.x += push;
  }

  $('#hint').classList.add('is-hidden');
  showPending();
  if (!looping) {
    looping = true;
    requestAnimationFrame(loop);
  }
}

function finishToss() {
  if (!state.busy) return;
  state.busy = false;
  state.history = [pending].concat(state.history).slice(0, 30);
  store.set('jb:history', state.history);
  showResult(pending, true);
  renderHistory();
}

/* ============================================================
   界面
   ============================================================ */
function showPending() {
  const badge = $('#resultBadge');
  badge.className = 'jb__badge';
  badge.textContent = '…';
  $('#resultTitle').textContent = t('jb.tossing');
  $('#resultDesc').textContent = '';
  $('#streak').hidden = true;
  const btn = $('#tossBtn');
  btn.disabled = true;
  btn.querySelector('span').textContent = t('jb.tossing');
}

function showResult(key, pop) {
  const badge = $('#resultBadge');
  const btn = $('#tossBtn');
  btn.disabled = false;
  btn.querySelector('span').textContent = t(key ? 'jb.again' : 'jb.toss');

  if (!key) {
    badge.className = 'jb__badge';
    badge.textContent = '?';
    $('#resultTitle').textContent = t('jb.ready');
    $('#resultDesc').textContent = t('jb.readySub');
    $('#streak').hidden = true;
    return;
  }

  badge.className = 'jb__badge jb__badge--' + key;
  badge.textContent = t('jb.short.' + key);
  $('#resultTitle').textContent = t('jb.' + key);
  $('#resultDesc').textContent = t('jb.' + key + '.desc');
  if (pop) {
    badge.classList.add('is-pop');
    setTimeout(() => badge.classList.remove('is-pop'), 380);
  }

  // 连续圣杯
  let n = 0;
  while (state.history[n] === 'sheng') n++;
  $('#streak').hidden = !(key === 'sheng' && n >= 2);
  $('#streak').textContent = t('jb.streak', { n: n });
}

function renderHistory() {
  const list = $('#history');
  list.innerHTML = '';
  state.history.slice(0, 20).forEach((key) => {
    const li = document.createElement('li');
    li.className = key;
    li.textContent = t('jb.short.' + key);
    li.title = t('jb.' + key);
    list.appendChild(li);
  });
  $('#historyEmpty').hidden = state.history.length > 0;
}

function renderSoundBtn() {
  $('#soundBtn').setAttribute('aria-pressed', String(state.sound));
  $('#soundIcon').innerHTML = OK.icon(state.sound ? 'volume' : 'mute');
}

/* ========== 画布尺寸跟着容器变 ========== */
function resize() {
  if (!renderer) return;
  const stage = $('#stage');
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // 镜头：按场景插画里托盘的位置量出来的（手机、电脑两张插画各一套）
  // 换场景插画、托盘位置变了时，要重新量这几个数
  const mobile = window.matchMedia('(max-width: 860px)').matches;
  const cam = mobile
    ? { elev: 28, dist: 10.8, lookZ: -1.05, x: -0.14 }   // scene-mobile.png 1170 × 819
    : { elev: 30, dist: 9.8, lookZ: -0.6, x: -0.07 };    // scene-desktop.png 2000 × 1500
  const e = cam.elev * Math.PI / 180;
  camera.position.set(cam.x, cam.dist * Math.sin(e), cam.dist * Math.cos(e) + cam.lookZ);
  camera.lookAt(cam.x, 0, cam.lookZ);
  camera.updateProjectionMatrix();
  render();
}

/* ========== 事件 ========== */
$('#tossBtn').addEventListener('click', toss);
$('#stage').addEventListener('click', toss);
document.addEventListener('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'Enter') && !/input|textarea|button/i.test(document.activeElement.tagName)) {
    e.preventDefault();
    toss();
  }
});
$('#soundBtn').addEventListener('click', () => {
  state.sound = !state.sound;
  store.set('jb:sound', state.sound);
  renderSoundBtn();
});
$('#clearBtn').addEventListener('click', () => {
  state.history = [];
  store.set('jb:history', []);
  renderHistory();
  showResult(null);
});
window.addEventListener('resize', resize);
document.addEventListener('omnikit:theme', applySceneTheme);
document.addEventListener('omnikit:lang', () => {
  renderHistory();
  if (!state.busy) showResult(state.history[0] || null);
});

/* ========== 启动 ========== */
function init() {
  OK.fillIcons();
  i18n.apply();
  renderSoundBtn();
  renderHistory();
  showResult(null);
  applySceneTheme();
  initSceneArt();
  resize();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
