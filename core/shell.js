/**
 * OmniKit 主界面逻辑
 * ------------------------------------------------------------
 * 读取 tools/registry.js 里的登记表，生成：
 *   首页（横幅 + 收藏 + 最近使用 + 全部工具）
 *   全部工具（可按分类筛选）
 *   收藏
 *   搜索结果
 * 页面切换用网址 # 后缀：#home  #all  #all/image  #favorites
 */
(function () {
  'use strict';

  const OK = window.OMNIKIT;
  const { store, i18n, theme, icon, toast, escapeHTML, fillIcons } = OK;
  // hidden: true 的工具不显示；没有工具的分类也不显示
  const TOOLS = (OK.tools || []).filter((t) => !t.hidden);
  const CATS = (OK.categories || []).filter((c) => TOOLS.some((t) => t.category === c.id));
  const CONFIG = OK.config || {};
  const RECENT_MAX = 8;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const app = $('#app');

  /* ========== 状态 ========== */
  const state = {
    view: 'home', // home / all / favorites
    cat: 'all',
    q: '',
    favs: store.get('favs', []),
    recent: store.get('recent', []),
    heroOn: store.get('heroOn', true),
    homeTab: null // 首页标签：all / favorites / recent，启动时决定
  };
  // 首页默认标签：有收藏就先显示收藏，没有就显示全部
  state.homeTab = state.favs.some((id) => TOOLS.some((t) => t.id === id)) ? 'favorites' : 'all';

  const toolById = (id) => TOOLS.find((t) => t.id === id);
  const isFav = (id) => state.favs.indexOf(id) >= 0;
  const countIn = (catId) => TOOLS.filter((t) => catId === 'all' || t.category === catId).length;

  /* ========== 路由 ========== */
  function readHash() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    const view = ['home', 'all', 'favorites'].indexOf(parts[0]) >= 0 ? parts[0] : 'home';
    state.view = view;
    if (view === 'all') {
      const cat = parts[1];
      state.cat = CATS.some((c) => c.id === cat) ? cat : 'all';
    } else {
      // 回到首页或收藏页时，分类重置为「全部」，不沿用之前选过的分类
      state.cat = 'all';
    }
  }

  /* ========== 搜索 ========== */
  function matches(tool, q) {
    const hay = [
      tool.name.zh, tool.name.en, tool.desc.zh, tool.desc.en, tool.id
    ].concat(tool.tags || []).join(' ').toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every((word) => hay.indexOf(word) >= 0);
  }

  function searchResults() {
    return TOOLS.filter((t) => matches(t, state.q));
  }

  /**
   * 工具链接带上当前版本号，比如 tools/jiaobei/?v=0.3.6
   * 这样每次打开都是「新网址」，手机不会拿缓存里的旧页面
   */
  function versioned(path) {
    return path + (path.indexOf('?') >= 0 ? '&' : '?') + 'v=' + OK.version;
  }

  /* ========== 渲染片段 ========== */
  function cardHTML(tool) {
    const name = escapeHTML(i18n.pick(tool.name));
    const desc = escapeHTML(i18n.pick(tool.desc));
    const fav = isFav(tool.id);
    const ready = tool.status === 'ready';
    const color = ['pink', 'purple', 'mint', 'peach', 'sky'].indexOf(tool.color) >= 0 ? tool.color : 'pink';

    // 两套插画：电脑用 iconWide（16:10），手机用 iconCompact（5:4）
    // 图片不存在时，自动换成 config 里的默认插画
    const defWide = CONFIG.defaultIconWide || CONFIG.defaultIconCompact;
    const defCompact = CONFIG.defaultIconCompact || CONFIG.defaultIconWide;
    const wide = tool.iconWide || tool.iconCompact || defWide;
    const compact = tool.iconCompact || tool.iconWide || defCompact;
    const img = (src, fallback, cls) =>
      '<img class="' + cls + '" src="' + escapeHTML(src) + '" alt="" loading="lazy" decoding="async"' +
      (fallback && fallback !== src ? ' data-fallback="' + escapeHTML(fallback) + '"' : '') + '>';
    const art = wide
      ? img(wide, defWide, 'art-wide') + img(compact, defCompact, 'art-compact')
      : '<span class="glyph-tile">' + icon(tool.glyph) + '</span>';

    const link = ready
      ? '<a class="card__link" href="' + escapeHTML(versioned(tool.path)) + '" data-open="' + tool.id + '" aria-label="' + name + '"></a>'
      : '<button class="card__link" type="button" data-soon="' + tool.id + '" aria-label="' + name + '"></button>';

    const go = '<span class="card__arrow">' + icon('arrow') + '</span>';
    const badge = ready ? '' : '<span class="card__badge">' + i18n.t('badge.soon') + '</span>';

    return (
      '<article class="card card--' + color + (ready ? '' : ' card--soon') + '">' +
        link +
        '<div class="card__text"><h3 class="card__title">' + name + '</h3><p class="card__desc">' + desc + '</p></div>' +
        '<div class="card__go">' + go + '</div>' +
        '<div class="card__art">' + art + '</div>' + badge +
        '<button class="card__fav" type="button" data-fav="' + tool.id + '" aria-pressed="' + fav + '" ' +
          'aria-label="' + i18n.t(fav ? 'a11y.unfav' : 'a11y.fav') + '"><span>' + icon('heart') + '</span></button>' +
      '</article>'
    );
  }

  function gridHTML(list) {
    return '<div class="tool-grid">' + list.map(cardHTML).join('') + '</div>';
  }

  function headHTML(opts) {
    const more = opts.more
      ? '<a class="section__more" href="' + opts.more + '">' + i18n.t('sec.viewAll') + icon('arrow') + '</a>'
      : '';
    const meta = opts.meta !== undefined
      ? '<span class="section__meta">' + i18n.t('result.count', { n: opts.meta }) + '</span>'
      : '';
    return (
      '<div class="section__head">' +
        '<span class="section__icon ' + (opts.tone || '') + '">' + icon(opts.icon) + '</span>' +
        '<h2 class="section__title">' + i18n.t(opts.title) + '</h2>' + meta + more +
      '</div>'
    );
  }

  function chipsHTML() {
    const all = [{ id: 'all', glyph: 'grid', name: { zh: i18n.dict.zh['cat.all'], en: i18n.dict.en['cat.all'] } }].concat(CATS);
    return (
      '<div class="chips" role="tablist">' +
      all.map((c) =>
        '<button class="chip' + (state.cat === c.id ? ' is-on' : '') + '" type="button" role="tab" ' +
          'aria-selected="' + (state.cat === c.id) + '" data-cat="' + c.id + '">' +
          icon(c.glyph) + '<span>' + escapeHTML(i18n.pick(c.name)) + '</span>' +
          '<span class="count">' + countIn(c.id) + '</span>' +
        '</button>'
      ).join('') +
      '</div>'
    );
  }

  function emptyHTML(key, iconName) {
    return '<div class="empty">' + icon(iconName) + '<p>' + i18n.t(key) + '</p></div>';
  }

  function heroHTML() {
    const desk = CONFIG.heroDesktop || CONFIG.heroMobile;
    const mobile = CONFIG.heroMobile || CONFIG.heroDesktop;
    const bg = desk
      ? '<picture class="hero__bg">' +
          '<source media="(max-width: 760px)" srcset="' + escapeHTML(mobile) + '">' +
          '<img src="' + escapeHTML(desk) + '" alt="" decoding="async">' +
        '</picture>'
      : '';
    return (
      '<section class="hero' + (desk ? ' has-bg' : '') + '" aria-labelledby="heroTitle">' + bg +
        '<svg class="hero__clouds" viewBox="0 0 1200 320" preserveAspectRatio="none" aria-hidden="true">' +
          '<g fill="#fff" opacity=".55">' +
            '<ellipse cx="80" cy="300" rx="170" ry="70"/><ellipse cx="230" cy="320" rx="150" ry="55"/>' +
            '<ellipse cx="1050" cy="70" rx="120" ry="40" opacity=".6"/><ellipse cx="1140" cy="90" rx="90" ry="34" opacity=".6"/>' +
            '<ellipse cx="820" cy="330" rx="220" ry="60"/><ellipse cx="1080" cy="320" rx="180" ry="56"/>' +
          '</g>' +
        '</svg>' +
        '<div class="hero__text">' +
          '<h1 class="hero__title" id="heroTitle">' +
            '<span>' + i18n.t('hero.title1') + '<svg class="spark" viewBox="0 0 24 24" aria-hidden="true">' +
              '<path fill="currentColor" d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z"/></svg></span>' +
            '<span>' + i18n.t('hero.title2') + '</span>' +
          '</h1>' +
          '<p class="hero__sub">' + i18n.t('hero.sub') + '</p>' +
          '<div class="hero__actions">' +
            '<a class="btn btn--primary" href="#all">' + icon('play') + i18n.t('hero.explore') + '</a>' +
            '<a class="btn btn--ghost" href="#favorites">' + icon('heart') + i18n.t('hero.favorites') + '</a>' +
          '</div>' +
        '</div>' +
        '<div class="hero__art" id="heroArt"></div>' +
        '<button class="icon-btn hero__hide" type="button" data-hide-hero aria-label="' + i18n.t('hero.hide') + '" title="' + i18n.t('hero.hide') + '">' +
          icon('close') +
        '</button>' +
      '</section>'
    );
  }

  function mountHeroArt() {
    const slot = $('#heroArt');
    if (!slot) return;
    // 没有 banner 图时显示占位插画
    if (!CONFIG.heroDesktop && !CONFIG.heroMobile) {
      slot.appendChild($('#heroArtTpl').content.cloneNode(true));
    }
  }

  /* ========== 首页工具区：全部 / 收藏 / 最近 三个标签，同一块位置只显示一组 ========== */
  function homeToolsHTML() {
    const favList = state.favs.map(toolById).filter(Boolean);
    const recentList = state.recent.map(toolById).filter(Boolean);
    const tabs = [
      { id: 'all', icon: 'grid', label: 'tab.all', n: TOOLS.length },
      { id: 'favorites', icon: 'heart', label: 'tab.favorites', n: favList.length },
      { id: 'recent', icon: 'clock', label: 'tab.recent', n: recentList.length }
    ];

    let body;
    if (state.homeTab === 'favorites') {
      body = favList.length ? gridHTML(favList) : emptyHTML('empty.favorites', 'heart');
    } else if (state.homeTab === 'recent') {
      body = recentList.length ? gridHTML(recentList) : emptyHTML('empty.recent', 'clock');
    } else {
      // 工具多于 6 个时才显示分类小标签；没显示小标签时，一律显示全部工具
      const showChips = CATS.length > 1 && TOOLS.length > 6;
      const cat = showChips ? state.cat : 'all';
      const list = TOOLS.filter((t) => cat === 'all' || t.category === cat);
      body = (showChips ? chipsHTML() : '') + gridHTML(list);
    }

    return (
      '<section class="section" id="allTools">' +
        '<div class="home-tabs" role="tablist">' +
        tabs.map((tab) =>
          '<button class="home-tab' + (state.homeTab === tab.id ? ' is-on' : '') + '" type="button" role="tab" ' +
            'aria-selected="' + (state.homeTab === tab.id) + '" data-home-tab="' + tab.id + '">' +
            icon(tab.icon) + '<span>' + i18n.t(tab.label) + '</span>' +
            '<span class="home-tab__n">' + tab.n + '</span>' +
          '</button>'
        ).join('') +
        '</div>' + body +
      '</section>'
    );
  }

  /* ========== 主渲染 ========== */
  function render() {
    let html = '';

    if (state.q) {
      const list = searchResults();
      html += '<section class="section">' +
        headHTML({ title: 'sec.results', icon: 'search', tone: 'section__icon--purple', meta: list.length }) +
        (list.length ? gridHTML(list) : emptyHTML('empty.search', 'search')) +
        '</section>';
    } else if (state.view === 'favorites') {
      const list = state.favs.map(toolById).filter(Boolean);
      html += '<section class="section">' +
        headHTML({ title: 'sec.favorites', icon: 'heart', tone: 'section__icon--pink', meta: list.length }) +
        (list.length ? gridHTML(list) : emptyHTML('empty.favorites', 'heart')) +
        '</section>';
    } else if (state.view === 'all') {
      const list = TOOLS.filter((t) => state.cat === 'all' || t.category === state.cat);
      html += '<section class="section">' +
        headHTML({ title: 'sec.all', icon: 'grid', tone: 'section__icon--purple', meta: list.length }) +
        chipsHTML() + gridHTML(list) +
        '</section>';
    } else {
      if (state.heroOn) html += heroHTML();
      html += homeToolsHTML();
    }

    app.innerHTML = html;
    mountHeroArt();
    syncChrome();
  }

  /* 只更新导航高亮、分类菜单、设置面板等外围部件 */
  function syncChrome() {
    const active = state.q ? '' : state.view;
    $$('[data-route]').forEach((el) => {
      if (el.classList.contains('brand')) return;
      el.classList.toggle('is-on', el.dataset.route === active);
      if (el.dataset.route === active) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });

    $$('[data-lang]').forEach((el) => el.classList.toggle('is-on', el.dataset.lang === i18n.lang));
    $$('[data-set-lang]').forEach((el) => el.classList.toggle('is-on', el.dataset.setLang === i18n.lang));
    $$('[data-set-theme]').forEach((el) => el.classList.toggle('is-on', el.dataset.setTheme === theme.mode));
    $('#heroSwitch').setAttribute('aria-checked', String(state.heroOn));

    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = theme.resolved() === 'dark' ? '#161126' : '#fbf2f8';

    renderCategoryLists();
  }

  function categoryItemsHTML() {
    const all = [{ id: 'all', glyph: 'grid', name: { zh: i18n.dict.zh['cat.all'], en: i18n.dict.en['cat.all'] } }].concat(CATS);
    const current = state.view === 'all' ? state.cat : '';
    return all.map((c) =>
      '<button class="menu__item' + (current === c.id ? ' is-on' : '') + '" type="button" role="menuitem" data-go-cat="' + c.id + '">' +
        '<span class="menu__icon">' + icon(c.glyph) + '</span>' +
        '<span>' + escapeHTML(i18n.pick(c.name)) + '</span>' +
        '<span class="count">' + countIn(c.id) + '</span>' +
      '</button>'
    ).join('');
  }

  function renderCategoryLists() {
    const items = categoryItemsHTML();
    $('#catMenu').innerHTML = items;
  }

  /* ========== 收藏与最近使用 ========== */
  function toggleFav(id) {
    if (isFav(id)) {
      state.favs = state.favs.filter((x) => x !== id);
      toast(i18n.t('toast.favRemove'));
    } else {
      state.favs = state.favs.concat(id);
      toast(i18n.t('toast.favAdd'));
    }
    store.set('favs', state.favs);
    render();
  }

  function addRecent(id) {
    state.recent = [id].concat(state.recent.filter((x) => x !== id)).slice(0, RECENT_MAX);
    store.set('recent', state.recent);
  }

  /* ========== 面板与菜单 ========== */
  let lastFocus = null;

  function openSheet(id) {
    closeMenu();
    lastFocus = document.activeElement;
    $$('.sheet').forEach((s) => s.classList.remove('is-open'));
    const sheet = $('#' + id);
    sheet.classList.add('is-open');
    $('#backdrop').classList.add('is-open');
    const closeBtn = $('[data-close-sheet]', sheet);
    if (closeBtn) setTimeout(() => closeBtn.focus(), 60);
  }

  function closeSheets() {
    $$('.sheet').forEach((s) => s.classList.remove('is-open'));
    $('#backdrop').classList.remove('is-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    lastFocus = null;
  }

  function openMenu() {
    $('#catMenu').classList.add('is-open');
    $('#catBtn').setAttribute('aria-expanded', 'true');
  }

  function closeMenu() {
    $('#catMenu').classList.remove('is-open');
    $('#catBtn').setAttribute('aria-expanded', 'false');
  }

  /* ========== 搜索输入 ========== */
  const inputs = [$('#searchInput'), $('#mSearchInput')];

  function setQuery(value) {
    state.q = value.trim();
    inputs.forEach((inp) => {
      if (inp.value !== value) inp.value = value;
      inp.closest('.search').classList.toggle('has-value', value.length > 0);
    });
    render();
  }

  function clearQuery() {
    if (!state.q && !inputs.some((i) => i.value)) return;
    setQuery('');
  }

  function toggleMobileSearch(force) {
    const box = $('#mobileSearch');
    const open = force !== undefined ? force : !box.classList.contains('is-open');
    box.classList.toggle('is-open', open);
    $('#mSearchBtn').setAttribute('aria-expanded', String(open));
    if (open) setTimeout(() => $('#mSearchInput').focus(), 120);
  }

  function isMobile() {
    return window.matchMedia('(max-width: 760px)').matches;
  }

  /* ========== 打开工具 ========== */
  function openTool(id) {
    const tool = toolById(id);
    if (!tool) return;
    if (tool.status !== 'ready') {
      toast(i18n.t('toast.soon'));
      return;
    }
    addRecent(id);
    location.href = versioned(tool.path);
  }

  /* ========== 事件 ========== */
  document.addEventListener('click', (e) => {
    const t = e.target;
    let el;

    if ((el = t.closest('[data-fav]'))) {
      toggleFav(el.dataset.fav);
      return;
    }
    if ((el = t.closest('[data-soon]'))) {
      openTool(el.dataset.soon);
      return;
    }
    if ((el = t.closest('[data-open]'))) {
      addRecent(el.dataset.open);
      return; // 交给链接本身跳转
    }
    if ((el = t.closest('[data-home-tab]'))) {
      state.homeTab = el.dataset.homeTab;
      render();
      return;
    }
    if ((el = t.closest('[data-cat]'))) {
      state.cat = el.dataset.cat;
      if (state.view === 'all') {
        history.replaceState(null, '', state.cat === 'all' ? '#all' : '#all/' + state.cat);
      }
      render();
      return;
    }
    if ((el = t.closest('[data-go-cat]'))) {
      const cat = el.dataset.goCat;
      closeMenu();
      closeSheets();
      state.q = '';
      setQuery('');
      location.hash = cat === 'all' ? '#all' : '#all/' + cat;
      return;
    }
    if (t.closest('#catBtn')) {
      $('#catMenu').classList.contains('is-open') ? closeMenu() : openMenu();
      return;
    }
    if (t.closest('[data-route]') || t.closest('a[href^="#"]')) {
      // 点导航时清空搜索；同一个网址也要刷新
      const a = t.closest('a');
      const href = a ? a.getAttribute('href') : null;
      if (state.q) {
        state.q = '';
        inputs.forEach((inp) => {
          inp.value = '';
          inp.closest('.search').classList.remove('has-value');
        });
      }
      if (href && href === location.hash) {
        e.preventDefault();
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      closeMenu();
      return;
    }
    if (t.closest('[data-lang-toggle]')) {
      i18n.toggle();
      return;
    }
    if ((el = t.closest('[data-set-lang]'))) {
      i18n.set(el.dataset.setLang);
      return;
    }
    if ((el = t.closest('[data-set-theme]'))) {
      theme.set(el.dataset.setTheme);
      return;
    }
    if (t.closest('#heroSwitch') || t.closest('[data-hide-hero]')) {
      state.heroOn = t.closest('[data-hide-hero]') ? false : !state.heroOn;
      store.set('heroOn', state.heroOn);
      render();
      return;
    }
    if (t.closest('#clearRecent')) {
      state.recent = [];
      store.set('recent', []);
      toast(i18n.t('toast.cleared'));
      render();
      return;
    }
    if (t.closest('[data-open-settings]')) {
      openSheet('settingsSheet');
      return;
    }
    if (t.closest('[data-close-sheet]') || t.closest('#backdrop')) {
      closeSheets();
      return;
    }
    if (t.closest('[data-clear-search]')) {
      e.preventDefault();
      clearQuery();
      return;
    }
    if (t.closest('#mSearchBtn')) {
      toggleMobileSearch();
      return;
    }
    if (t.closest('#toTop')) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!t.closest('.nav__drop')) closeMenu();
  });

  inputs.forEach((inp) => {
    inp.addEventListener('input', () => setQuery(inp.value));
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = searchResults()[0];
        if (first) openTool(first.id);
      } else if (e.key === 'Escape') {
        clearQuery();
        inp.blur();
      }
    });
  });

  // 快捷键：/ 或 Ctrl+K 聚焦搜索；Esc 关闭面板
  document.addEventListener('keydown', (e) => {
    const typing = /input|textarea|select/i.test(document.activeElement.tagName);
    if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      if (isMobile()) toggleMobileSearch(true);
      else $('#searchInput').focus();
    } else if (e.key === 'Escape') {
      closeMenu();
      closeSheets();
    }
  });

  // 插画加载失败：换成默认插画；默认插画也失败就隐藏
  document.addEventListener('error', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLImageElement) || !el.closest('.card__art')) return;
    const fallback = el.dataset.fallback;
    if (fallback) {
      el.removeAttribute('data-fallback');
      el.src = fallback;
    } else {
      el.hidden = true;
    }
  }, true);

  window.addEventListener('hashchange', () => {
    readHash();
    render();
    window.scrollTo({ top: 0 });
  });

  // 回到顶部按钮：滚动超过 300px 后出现
  const toTop = $('#toTop');
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      toTop.classList.toggle('is-show', window.scrollY > 300);
      ticking = false;
    });
  }, { passive: true });

  document.addEventListener('omnikit:lang', render);
  document.addEventListener('omnikit:theme', syncChrome);

  /* ========== 启动页：加载条走完、页面图片也加载好后淡出 ========== */
  function initSplash() {
    const splash = $('#splash');
    if (!splash) return;
    if (document.documentElement.classList.contains('no-splash')) {
      splash.remove();
      return;
    }

    const MIN_SHOW = 1500; // 加载条走完需要的时间
    const MAX_SHOW = 4000; // 网络很慢时最多等这么久
    const start = performance.now();
    let hidden = false;
    let scheduled = false;

    const hide = () => {
      if (hidden) return;
      hidden = true;
      splash.classList.add('is-done');
      try { sessionStorage.setItem('omnikit:splash', '1'); } catch (e) { /* 忽略 */ }
      setTimeout(() => splash.remove(), 700);
    };

    const finish = () => {
      if (scheduled) return;
      scheduled = true;
      setTimeout(hide, Math.max(0, MIN_SHOW - (performance.now() - start)));
    };

    if (document.readyState === 'complete') finish();
    else window.addEventListener('load', finish, { once: true });
    setTimeout(finish, MAX_SHOW);
    splash.addEventListener('click', hide); // 点一下可以跳过
  }

  /* ========== 启动 ========== */
  if (CONFIG.logoImage) $('#brandLogo').src = CONFIG.logoImage;
  $('#ver').textContent = 'v' + OK.version;
  fillIcons();
  i18n.apply();
  readHash();
  render();
  initSplash();
})();
