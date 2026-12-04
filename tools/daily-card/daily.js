/**
 * 吉日小签
 * ------------------------------------------------------------
 * 逻辑：
 *   1. 把日期换算成「第几天」（dayIndex），名字（可选）换算成一个数字
 *   2. 每一层（背景、图案、边框、主角、幸运物、幸运色、宜、忌、祝福）
 *      都先用固定的种子把列表打乱一次，然后按 dayIndex 依次往后取
 *      → 同一层在「一轮」之内不会重复；不同层的轮长不同，整张卡很久才会完全一样
 *   3. 同一天、同一个名字，算出来永远是同一张卡（不需要保存任何东西）
 *   4. 宜和忌不会出现同一个 tag，避免互相矛盾
 */
(function () {
  'use strict';

  const OK = window.OMNIKIT;
  const { i18n } = OK;
  const D = window.DAILY;
  const ART = window.DAILY_ART;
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
  function pick(layer, n, k, nameSeed) {
    const order = shuffled(n, hash(layer) ^ nameSeed);
    const offset = nameSeed % n;
    return order[(((k + offset) % n) + n) % n];
  }

  /* ========== 状态 ========== */
  const today = new Date();
  const state = {
    date: new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    name: ''
  };

  function dayIndexOf(date) {
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  }

  /* ========== 算出当天的组合 ========== */
  function compose(date, name) {
    const day = dayIndexOf(date);
    const ns = name ? hash(name.trim()) : 0;
    const pal = pick('palette', D.palettes.length, day, ns);
    const pat = pick('pattern', D.patterns.length, day, ns);
    const frame = pick('frame', D.frames.length, day, ns);
    const ch = pick('char', D.characters.length, day, ns);
    const item = pick('item', D.items.length, day, ns);
    const color = pick('color', D.colors.length, day, ns);
    const bless = pick('bless', D.blessing.length, day, ns);

    // 宜：每天取两条（按顺序连着取，一轮内不重复）
    const g1 = pick('good', D.good.length, day * 2, ns);
    const g2 = pick('good', D.good.length, day * 2 + 1, ns);
    const goodTags = [D.good[g1].t, D.good[g2].t];

    // 忌：每天取两条，跳过跟「宜」同 tag 的
    const bad = [];
    for (let k = day * 2; bad.length < 2 && k < day * 2 + D.bad.length; k++) {
      const b = pick('bad', D.bad.length, k, ns);
      if (goodTags.indexOf(D.bad[b].t) < 0 && bad.indexOf(b) < 0) bad.push(b);
    }

    // 运势星级（3～5 星，只给好运）和幸运数字
    const r = rng(day * 7919 + ns);
    const stars = 3 + Math.floor(r() * 3);
    const number = 1 + Math.floor(r() * 99);

    return { pal, pat, frame, ch, item, color, bless, good: [g1, g2], bad, stars, number };
  }

  /* ========== 画卡片 ========== */
  function weekday(date) {
    const zh = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const en = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return (i18n.lang === 'en' ? en : zh)[date.getDay()];
  }

  function esc(s) {
    return OK.escapeHTML(s);
  }

  function renderCard() {
    const c = compose(state.date, state.name);
    const d = state.date;
    const [c1, c2] = D.palettes[c.pal];
    const color = D.colors[c.color];
    const item = D.items[c.item];
    const monthLabel = i18n.lang === 'en'
      ? d.toLocaleString('en', { month: 'short' }).toUpperCase() + ' ' + d.getFullYear()
      : d.getFullYear() + '年' + (d.getMonth() + 1) + '月';
    const starHTML = Array.from({ length: 5 }, (_, i) =>
      '<span class="dc__star' + (i < c.stars ? ' is-on' : '') + '">★</span>').join('');

    $('#card').innerHTML =
      '<article class="dc dc--' + D.patterns[c.pat] + ' dc--frame-' + D.frames[c.frame] + '" style="--c1:' + c1 + ';--c2:' + c2 + ';--lucky:' + color.hex + '">' +
        '<header class="dc__head">' +
          '<span class="dc__day">' + String(d.getDate()).padStart(2, '0') + '</span>' +
          '<span class="dc__meta"><b>' + monthLabel + '</b><span>' + weekday(d) + '</span></span>' +
          '<span class="dc__title">' + t('dc.card.title') + '</span>' +
        '</header>' +
        '<div class="dc__art">' +
          '<div class="dc__char">' + ART.character(D.characters[c.ch].id) + '</div>' +
          '<div class="dc__item">' + ART.item(item.id) + '</div>' +
          '<div class="dc__stars" aria-label="' + t('dc.card.luck') + ' ' + c.stars + '/5">' + starHTML + '</div>' +
          (state.name ? '<span class="dc__for">for ' + esc(state.name) + '</span>' : '') +
        '</div>' +
        '<div class="dc__body">' +
          '<div class="dc__row"><span class="dc__label dc__label--good">' + t('dc.card.good') + '</span>' +
            c.good.map((i) => '<span class="dc__chip">' + esc(D.good[i].zh) + '</span>').join('') + '</div>' +
          '<div class="dc__row"><span class="dc__label dc__label--bad">' + t('dc.card.bad') + '</span>' +
            c.bad.map((i) => '<span class="dc__chip">' + esc(D.bad[i].zh) + '</span>').join('') + '</div>' +
          '<div class="dc__info">' +
            '<span><small>' + t('dc.card.color') + '</small><i class="dc__swatch"></i>' + esc(color.zh) + '</span>' +
            '<span><small>' + t('dc.card.number') + '</small>' + c.number + '</span>' +
            '<span><small>' + t('dc.card.item') + '</small>' + esc(item.zh) + '</span>' +
          '</div>' +
          '<p class="dc__bless">' + esc(D.blessing[c.bless]) + '</p>' +
        '</div>' +
        '<footer class="dc__foot">OmniKit</footer>' +
      '</article>';

    renderBreakdown(c);
    $('#todayBtn').classList.toggle('is-today', dayIndexOf(state.date) === dayIndexOf(today));
  }

  /* ========== 组合拆解 ========== */
  const NAMES = {
    dots: '圆点', stars: '星星', clouds: '云朵', waves: '波浪',
    solid: '实线框', stitch: '缝线框', double: '双线框'
  };

  function renderBreakdown(c) {
    const rows = [
      ['dc.layer.bg', c.pal, D.palettes.length, '<i class="dc-mini" style="background:linear-gradient(135deg,' + D.palettes[c.pal][0] + ',' + D.palettes[c.pal][1] + ')"></i>'],
      ['dc.layer.pattern', c.pat, D.patterns.length, NAMES[D.patterns[c.pat]]],
      ['dc.layer.frame', c.frame, D.frames.length, NAMES[D.frames[c.frame]]],
      ['dc.layer.char', c.ch, D.characters.length, D.characters[c.ch].zh],
      ['dc.layer.item', c.item, D.items.length, D.items[c.item].zh],
      ['dc.layer.color', c.color, D.colors.length, D.colors[c.color].zh],
      ['dc.layer.good', c.good[0], D.good.length, D.good[c.good[0]].zh + ' / ' + D.good[c.good[1]].zh],
      ['dc.layer.bad', c.bad[0], D.bad.length, c.bad.map((i) => D.bad[i].zh).join(' / ')],
      ['dc.layer.bless', c.bless, D.blessing.length, D.blessing[c.bless]]
    ];
    $('#layers').innerHTML = rows.map((r) =>
      '<li><span class="dc-layer">' + t(r[0]) + '</span>' +
      '<span class="dc-pick">' + (r[3].indexOf('<i') === 0 ? r[3] : esc(r[3])) + '</span>' +
      '<span class="dc-count">' + (r[1] + 1) + ' / ' + r[2] + '</span></li>'
    ).join('');

    const visual = D.palettes.length * D.patterns.length * D.frames.length * D.characters.length * D.items.length;
    const text = D.good.length * D.good.length * D.bad.length * D.bad.length * D.blessing.length * D.colors.length;
    $('#total').textContent = t('dc.total', {
      visual: visual.toLocaleString(),
      text: text > 1e8 ? (text / 1e8).toFixed(0) + (i18n.lang === 'en' ? '00M' : ' 亿') : text.toLocaleString()
    });
  }

  /* ========== 事件 ========== */
  function shift(days) {
    state.date = new Date(state.date.getFullYear(), state.date.getMonth(), state.date.getDate() + days);
    renderCard();
  }

  $('#prevDay').addEventListener('click', () => shift(-1));
  $('#nextDay').addEventListener('click', () => shift(1));
  $('#todayBtn').addEventListener('click', () => {
    state.date = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    renderCard();
  });
  $('#randomBtn').addEventListener('click', () => shift(Math.floor(Math.random() * 600) - 300));
  $('#nameInput').addEventListener('input', (e) => {
    state.name = e.target.value.trim();
    renderCard();
  });
  document.addEventListener('omnikit:lang', renderCard);

  OK.fillIcons();
  i18n.apply();
  renderCard();
})();
