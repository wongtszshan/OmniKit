/**
 * OmniKit 公共核心
 * ------------------------------------------------------------
 * 主界面和每个工具页面都会引入这个文件。提供：
 *   - store    本地存储（带容错）
 *   - i18n     简体中文 / 英文切换
 *   - theme    浅色 / 深色 / 跟随系统
 *   - icon()   线条图标
 *   - toast()  轻提示
 */
(function () {
  'use strict';

  const OK = (window.OMNIKIT = window.OMNIKIT || {});

  /**
   * 当前版本号。每次更新上线时，这里和根目录的 version.json 要一起改成同一个新版本号。
   * 打开页面或从后台切回来时，会去读 version.json；发现不一样就说明有新版本。
   */
  OK.version = '0.4.2';

  /* 网站根目录（core.js 的上一级），工具页在子文件夹里也能找到 version.json */
  const ROOT = (function () {
    const src = (document.currentScript && document.currentScript.src) || '';
    return src ? src.replace(/core\/core\.js.*$/, '') : './';
  })();

  /* ========== 本地存储 ========== */
  const PREFIX = 'omnikit:';

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(PREFIX + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch (e) {
        /* 存储不可用时静默忽略 */
      }
    }
  };

  /* ========== 多语言 ========== */
  const DICT = {
    zh: {
      'brand': 'OmniKit',
      'nav.home': '首页',
      'nav.all': '全部工具',
      'nav.categories': '分类',
      'nav.favorites': '收藏',
      'nav.settings': '设置',
      'search.placeholder': '搜索工具（拼图、GIF…）',
      'search.short': '搜索工具…',
      'hero.title1': '你的日常',
      'hero.title2': '在线工具箱',
      'hero.sub': '打开就能用的小工具。全部在浏览器本地运行，不上传、不保存你的任何文件。',
      'hero.explore': '开始探索',
      'hero.favorites': '我的收藏',
      'hero.hide': '收起横幅',
      'sec.favorites': '我的收藏',
      'sec.recent': '最近使用',
      'sec.all': '全部工具',
      'sec.results': '搜索结果',
      'sec.viewAll': '查看全部',
      'cat.all': '全部',
      'tab.all': '全部',
      'tab.favorites': '收藏',
      'tab.recent': '最近',
      'empty.recent': '还没有用过的工具。打开一个工具后，会出现在这里。',
      'empty.favorites': '还没有收藏。点卡片右上角的 ♥ 就能收藏常用工具。',
      'empty.search': '没找到相关工具，换个关键词试试。',
      'badge.soon': '建造中',
      'toast.soon': '这个工具还在建造中',
      'toast.favAdd': '已加入收藏',
      'toast.favRemove': '已取消收藏',
      'toast.cleared': '已清除最近使用',
      'settings.title': '设置',
      'settings.lang': '语言',
      'settings.theme': '外观',
      'settings.hero': '显示首页横幅',
      'settings.clearRecent': '清除最近使用',
      'theme.light': '浅色',
      'theme.dark': '深色',
      'theme.auto': '跟随系统',
      'a11y.fav': '加入收藏',
      'a11y.unfav': '取消收藏',
      'a11y.close': '关闭',
      'a11y.top': '回到顶部',
      'a11y.lang': '切换语言',
      'a11y.search': '搜索',
      'a11y.theme': '切换深浅色',
      'footer': '所有处理都在你的浏览器本地完成',
      'tool.back': '返回工具箱',
      'splash.sub': '今天也顺手',
      'update.available': '有新版本',
      'update.now': '点这里更新',
      'result.count': '共 {n} 个'
    },
    en: {
      'brand': 'OmniKit',
      'nav.home': 'Home',
      'nav.all': 'All Tools',
      'nav.categories': 'Categories',
      'nav.favorites': 'Favorites',
      'nav.settings': 'Settings',
      'search.placeholder': 'Search tools (stitch, GIF…)',
      'search.short': 'Search tools…',
      'hero.title1': 'Your Everyday',
      'hero.title2': 'Online Toolbox',
      'hero.sub': 'Quick little tools that just work. Everything runs in your browser — your files are never uploaded or kept.',
      'hero.explore': 'Explore Tools',
      'hero.favorites': 'Favorites',
      'hero.hide': 'Hide banner',
      'sec.favorites': 'Favorites',
      'sec.recent': 'Recently Used',
      'sec.all': 'All Tools',
      'sec.results': 'Search Results',
      'sec.viewAll': 'View All',
      'cat.all': 'All',
      'tab.all': 'All',
      'tab.favorites': 'Favorites',
      'tab.recent': 'Recent',
      'empty.recent': "Tools you open will show up here.",
      'empty.favorites': 'No favorites yet. Tap the ♥ on a card to save a tool here.',
      'empty.search': 'No matching tools. Try another keyword.',
      'badge.soon': 'Soon',
      'toast.soon': 'This tool is still being built',
      'toast.favAdd': 'Added to favorites',
      'toast.favRemove': 'Removed from favorites',
      'toast.cleared': 'Recent history cleared',
      'settings.title': 'Settings',
      'settings.lang': 'Language',
      'settings.theme': 'Appearance',
      'settings.hero': 'Show home banner',
      'settings.clearRecent': 'Clear recent history',
      'theme.light': 'Light',
      'theme.dark': 'Dark',
      'theme.auto': 'System',
      'a11y.fav': 'Add to favorites',
      'a11y.unfav': 'Remove from favorites',
      'a11y.close': 'Close',
      'a11y.top': 'Back to top',
      'a11y.lang': 'Switch language',
      'a11y.search': 'Search',
      'a11y.theme': 'Toggle dark mode',
      'footer': 'Everything is processed locally in your browser',
      'tool.back': 'Back to OmniKit',
      'splash.sub': 'Handy, every day',
      'update.available': 'A new version is ready',
      'update.now': 'Update now',
      'result.count': '{n} tools'
    }
  };

  const i18n = {
    dict: DICT,
    lang: store.get('lang', 'zh'),

    /** 取翻译文字，支持 {n} 这样的占位符 */
    t(key, vars) {
      const table = DICT[this.lang] || DICT.zh;
      let text = table[key] !== undefined ? table[key] : (DICT.zh[key] || key);
      if (vars) {
        Object.keys(vars).forEach(function (k) {
          text = text.replace('{' + k + '}', vars[k]);
        });
      }
      return text;
    },

    /** 工具页面追加自己的翻译，如 extend({ zh: {...}, en: {...} }) */
    extend(more) {
      Object.keys(more).forEach(function (lang) {
        DICT[lang] = Object.assign(DICT[lang] || {}, more[lang]);
      });
    },

    /** 取对象里的当前语言文字，如 { zh: '图片', en: 'Images' } */
    pick(obj) {
      if (!obj) return '';
      return obj[this.lang] || obj.zh || '';
    },

    /** 把页面上带 data-i18n 属性的元素换成当前语言 */
    apply(root) {
      const scope = root || document;
      scope.querySelectorAll('[data-i18n]').forEach((el) => {
        el.textContent = this.t(el.dataset.i18n);
      });
      scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        el.placeholder = this.t(el.dataset.i18nPlaceholder);
      });
      scope.querySelectorAll('[data-i18n-aria]').forEach((el) => {
        el.setAttribute('aria-label', this.t(el.dataset.i18nAria));
      });
      scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
        el.title = this.t(el.dataset.i18nTitle);
      });
      document.documentElement.lang = this.lang === 'en' ? 'en' : 'zh-CN';
    },

    set(lang) {
      this.lang = lang === 'en' ? 'en' : 'zh';
      store.set('lang', this.lang);
      this.apply();
      document.dispatchEvent(new CustomEvent('omnikit:lang', { detail: this.lang }));
    },

    toggle() {
      this.set(this.lang === 'zh' ? 'en' : 'zh');
    }
  };

  /* ========== 深浅色主题 ========== */
  const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  const theme = {
    mode: store.get('theme', 'light'), // light / dark / auto

    resolved() {
      if (this.mode === 'auto') return media && media.matches ? 'dark' : 'light';
      return this.mode;
    },

    apply() {
      document.documentElement.dataset.theme = this.resolved();
    },

    set(mode) {
      this.mode = ['light', 'dark', 'auto'].indexOf(mode) >= 0 ? mode : 'light';
      store.set('theme', this.mode);
      this.apply();
      document.dispatchEvent(new CustomEvent('omnikit:theme', { detail: this.mode }));
    },

    toggle() {
      this.set(this.resolved() === 'dark' ? 'light' : 'dark');
    }
  };

  if (media && media.addEventListener) {
    media.addEventListener('change', function () {
      if (theme.mode === 'auto') theme.apply();
    });
  }

  /* ========== 线条图标（24×24） ========== */
  const ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5 16 16"/>',
    heart: '<path d="M12 20.5s-7.5-4.6-7.5-10.4A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.5c0 5.8-7.5 10.4-7.5 10.4Z"/>',
    sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h5v-5.5h3V20h5V9.5"/>',
    grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>',
    layers: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8 12 3.5Z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10Z"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.8 3 2.8 14 0 17M12 3.5c-2.8 3-2.8 14 0 17"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z"/>',
    bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-5-5-8.5 8.5"/>',
    stitch: '<rect x="3" y="6" width="9" height="12" rx="2"/><rect x="12" y="6" width="9" height="12" rx="2"/><path d="m5.5 15 2-2.5 2 2.5M14.5 15l2-2.5 2 2.5"/>',
    film: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M3.5 9.5h17M8 5l-1.5 4.5M13 5l-1.5 4.5M18 5l-1.5 4.5"/><path d="m10.5 12.5 4 2.2-4 2.3v-4.5Z"/>',
    play: '<circle cx="12" cy="12" r="8.5"/><path d="m10 8.5 6 3.5-6 3.5v-7Z"/>',
    scissors: '<circle cx="6.5" cy="7" r="2.5"/><circle cx="6.5" cy="17" r="2.5"/><path d="M8.6 8.4 20 18M8.6 15.6 20 6"/>',
    compress: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M6.5 12h4M8.5 10l2 2-2 2M17.5 12h-4M15.5 10l-2 2 2 2"/>',
    convert: '<path d="M4.5 9h14l-3.5-3.5M19.5 15h-14L9 18.5"/>',
    doc: '<path d="M6.5 3.5h7.5l4 4v13h-11.5Z"/><path d="M14 3.5v4h4M9.5 12.5h5M9.5 16h5"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><path d="M14 14h2.5v2.5H14zM18 18h2v2h-2zM18 14h2M14 19.5h1.5"/>',
    pen: '<path d="m4.5 19.5 1-4.2L16 4.8a2.1 2.1 0 0 1 3 3L8.6 18.4l-4.1 1.1Z"/><path d="m14.5 6.5 3 3"/>',
    dropper: '<path d="m14 4.5 5.5 5.5M16.8 7.2 7.5 16.5 4.5 19.5M7.5 16.5l-1 1M13.2 5.7l5.1 5.1"/><path d="m16.5 3.8a2.3 2.3 0 0 1 3.7 3.7l-2.4 2.4-3.7-3.7Z"/>',
    text: '<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>',
    copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M4.5 19.5h15"/>',
    share: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M7 11.5H6a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2h-1"/>',
    volume: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
    trash: '<path d="M4.5 7h15M9.5 7V5h5v2M6.5 7l1 12.5h9l1-12.5"/><path d="M10 11v5M14 11v5"/>',
    calc: '<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>'
  };

  function icon(name, cls) {
    const body = ICONS[name] || ICONS.star;
    return (
      '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" ' +
      'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
      body + '</svg>'
    );
  }

  /* ========== 轻提示 ========== */
  let toastTimer = null;

  function toast(message) {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-show');
    }, 2200);
  }

  /* ========== 小工具函数 ========== */
  function escapeHTML(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  /** 把页面里 data-icon="xxx" 的元素填上对应图标 */
  function fillIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
      el.innerHTML = icon(el.dataset.icon);
    });
  }

  /* ========== 自动检查更新 ==========
   * 1. 打开页面、或从后台切回来时，读一次 version.json（明确要求不用缓存）
   * 2. 版本号不同 → 首页：直接刷新；工具页：底部弹提示，由你点了再刷新（免得做到一半的东西没了）
   * 3. 刷新时网址带上新版本号，确保拿到的是新页面而不是旧缓存
   * 4. 断网或读取失败：什么都不做
   */
  let lastCheck = 0;

  function freshUrl(version) {
    const url = new URL(location.href);
    url.searchParams.set('v', version);
    return url.toString();
  }

  function showUpdateBar(version) {
    if (document.querySelector('.update-bar')) return;
    const bar = document.createElement('button');
    bar.type = 'button';
    bar.className = 'update-bar';
    bar.innerHTML = '<span>' + i18n.t('update.available') + '</span><strong>' + i18n.t('update.now') + '</strong>';
    bar.addEventListener('click', () => location.replace(freshUrl(version)));
    document.body.appendChild(bar);
    requestAnimationFrame(() => bar.classList.add('is-show'));
  }

  async function checkUpdate() {
    const now = Date.now();
    if (now - lastCheck < 30000) return; // 30 秒内不重复检查
    lastCheck = now;
    try {
      const res = await fetch(ROOT + 'version.json?t=' + now, { cache: 'no-store' });
      if (!res.ok) return;
      const latest = String((await res.json()).version || '');
      if (!latest || latest === OK.version) return;

      // 防止反复刷新：同一个新版本只自动刷新一次
      let tried = null;
      try { tried = sessionStorage.getItem('omnikit:reloadedFor'); } catch (e) { /* 忽略 */ }

      if (OK.autoUpdate && tried !== latest) {
        try { sessionStorage.setItem('omnikit:reloadedFor', latest); } catch (e) { /* 忽略 */ }
        location.replace(freshUrl(latest));
      } else {
        showUpdateBar(latest);
      }
    } catch (e) {
      /* 断网等情况：忽略 */
    }
  }

  document.addEventListener('DOMContentLoaded', checkUpdate);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkUpdate();
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted) checkUpdate(); });

  /* 立即应用主题，避免闪烁 */
  theme.apply();

  OK.store = store;
  OK.i18n = i18n;
  OK.theme = theme;
  OK.icon = icon;
  OK.toast = toast;
  OK.escapeHTML = escapeHTML;
  OK.fillIcons = fillIcons;
})();
