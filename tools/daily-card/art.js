/**
 * 吉日小签：demo 用的占位图（代码画的简单 SVG）
 * 之后换成你画的插画时，这个文件就不需要了。
 */
window.DAILY_ART = (function () {
  'use strict';

  /* ---------- 占位角色：同一个圆圆的身体，换耳朵和颜色 ---------- */
  function face(body, cheek) {
    return (
      '<ellipse cx="100" cy="122" rx="62" ry="56" fill="' + body + '"/>' +
      '<ellipse cx="100" cy="132" rx="40" ry="30" fill="#fff" opacity=".55"/>' +
      '<circle cx="80" cy="115" r="6" fill="#3b1d4a"/><circle cx="120" cy="115" r="6" fill="#3b1d4a"/>' +
      '<circle cx="82" cy="113" r="2" fill="#fff"/><circle cx="122" cy="113" r="2" fill="#fff"/>' +
      '<ellipse cx="68" cy="132" rx="9" ry="6" fill="' + cheek + '"/><ellipse cx="132" cy="132" rx="9" ry="6" fill="' + cheek + '"/>' +
      '<path d="M92 132q8 8 16 0" fill="none" stroke="#3b1d4a" stroke-width="4" stroke-linecap="round"/>'
    );
  }

  const characters = {
    cat:
      '<path d="M48 92 52 44l36 32zM152 92l-4-48-36 32z" fill="#ffb3cc"/>' +
      '<path d="M58 80l2-22 18 16zM142 80l-2-22-18 16z" fill="#ff8fb3"/>' + face('#ffc9db', '#ff8fb3'),
    bear:
      '<circle cx="54" cy="76" r="22" fill="#f5b27f"/><circle cx="146" cy="76" r="22" fill="#f5b27f"/>' +
      '<circle cx="54" cy="76" r="11" fill="#f08f5b"/><circle cx="146" cy="76" r="11" fill="#f08f5b"/>' + face('#ffc79e', '#f59a7a'),
    bunny:
      '<ellipse cx="74" cy="46" rx="15" ry="38" fill="#d9c9ff"/><ellipse cx="126" cy="46" rx="15" ry="38" fill="#d9c9ff"/>' +
      '<ellipse cx="74" cy="48" rx="7" ry="26" fill="#ffb3cc"/><ellipse cx="126" cy="48" rx="7" ry="26" fill="#ffb3cc"/>' + face('#e6dbff', '#ffa3c3'),
    chick:
      '<path d="M92 66q8-24 16 0" fill="none" stroke="#f5b400" stroke-width="7" stroke-linecap="round"/>' +
      face('#ffe27a', '#ffad7a') + '<path d="M93 124l7 8 7-8z" fill="#ff9a3d"/>'
  };

  /* ---------- 占位幸运物 ---------- */
  const items = {
    coffee: '<rect x="28" y="40" width="44" height="42" rx="10" fill="#fff"/><path d="M72 52h8a10 10 0 0 1 0 20h-8" fill="none" stroke="#fff" stroke-width="7"/><rect x="34" y="40" width="32" height="10" rx="4" fill="#c9895b"/><path d="M42 30q4-8 0-14M56 30q4-8 0-14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
    clover: '<g fill="#5fc98d"><circle cx="38" cy="38" r="14"/><circle cx="62" cy="38" r="14"/><circle cx="38" cy="62" r="14"/><circle cx="62" cy="62" r="14"/></g><path d="M50 56q6 20 18 30" fill="none" stroke="#3fa96e" stroke-width="5" stroke-linecap="round"/>',
    umbrella: '<path d="M14 54a36 32 0 0 1 72 0z" fill="#ff8fb3"/><path d="M50 54v28a7 7 0 0 1-14 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
    key: '<circle cx="34" cy="50" r="16" fill="none" stroke="#ffc94d" stroke-width="9"/><path d="M50 50h34M72 50v12M82 50v9" stroke="#ffc94d" stroke-width="8" stroke-linecap="round"/>',
    star: '<path d="M50 14l11 23 25 4-18 18 4 25-22-12-22 12 4-25-18-18 25-4z" fill="#ffd35c"/>',
    heart: '<path d="M50 84S16 62 16 38a17 17 0 0 1 34-6 17 17 0 0 1 34 6c0 24-34 46-34 46z" fill="#ff7aa2"/>',
    moon: '<path d="M64 16a34 34 0 1 0 20 52A28 28 0 0 1 64 16z" fill="#ffe08a"/>',
    flower: '<g fill="#ffb3cc"><circle cx="50" cy="30" r="14"/><circle cx="70" cy="46" r="14"/><circle cx="62" cy="68" r="14"/><circle cx="38" cy="68" r="14"/><circle cx="30" cy="46" r="14"/></g><circle cx="50" cy="50" r="11" fill="#ffd35c"/>',
    candy: '<circle cx="50" cy="50" r="20" fill="#ff8f8f"/><path d="M30 50l-16-12v24zM70 50l16-12v24z" fill="#ffb38a"/><path d="M40 40q10 10 20 20" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
    letter: '<rect x="18" y="28" width="64" height="46" rx="8" fill="#fff"/><path d="M20 32l30 22 30-22" fill="none" stroke="#f7a1c4" stroke-width="5" stroke-linejoin="round"/><circle cx="68" cy="62" r="7" fill="#ff7aa2"/>'
  };

  return {
    character: (id) => '<svg viewBox="0 0 200 190" aria-hidden="true">' + characters[id] + '</svg>',
    item: (id) => '<svg viewBox="0 0 100 100" aria-hidden="true">' + items[id] + '</svg>'
  };
})();
