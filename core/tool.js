/**
 * OmniKit 工具页面公共逻辑
 * ------------------------------------------------------------
 * 负责工具页顶部栏：返回按钮、语言切换、深浅色切换。
 * 工具自己的翻译用 OMNIKIT.i18n.extend({ zh: {...}, en: {...} }) 追加，
 * 在 HTML 上用 data-i18n="key" 标记即可自动切换。
 */
(function () {
  'use strict';

  const OK = window.OMNIKIT;
  const { i18n, theme, fillIcons } = OK;

  function syncToggles() {
    document.querySelectorAll('[data-lang]').forEach(function (el) {
      el.classList.toggle('is-on', el.dataset.lang === i18n.lang);
    });
    const themeBtn = document.querySelector('[data-theme-toggle]');
    if (themeBtn) {
      themeBtn.innerHTML = OK.icon(theme.resolved() === 'dark' ? 'sun' : 'moon');
    }
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-lang-toggle]')) i18n.toggle();
    if (e.target.closest('[data-theme-toggle]')) theme.toggle();
  });

  document.addEventListener('omnikit:lang', syncToggles);
  document.addEventListener('omnikit:theme', syncToggles);

  document.addEventListener('DOMContentLoaded', function () {
    // 「返回工具箱」也带上版本号，避免回到缓存里的旧首页
    document.querySelectorAll('a[href="../../"]').forEach(function (a) {
      a.href = '../../?v=' + OK.version;
    });
    fillIcons();
    i18n.apply();
    syncToggles();
  });
})();
