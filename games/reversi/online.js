/* 魔法黑白棋：線上對戰畫面。規則和勝負在 rules.js（雲端用同一份重新判定），連線由 js/multi.js 負責。0 黑、1 白、-1 空。 */
ZMulti.define('reversi', {
  imgs: [],
  create: function (api) {
    var R = MP_R.reversi, c = document.createElement('canvas'), g = c.getContext('2d'), size = 0, cell = 0, S = null, st = {}, cur = -1, hov = -1, flip = 0, last = -1, raf = 0, dead = false, N = 8;
    var PAL = ['#241a3f', '#f4ead2'], HINT = ['#c9a2ff', '#8a6dc9'];
    c.tabIndex = 0; c.setAttribute('role', 'application'); c.setAttribute('aria-label', '8×8 黑白棋棋盤，用方向鍵移動、Enter 落子'); api.stage.appendChild(c);
    function xy(i) { return [(i % 8 + .5) * cell, (Math.floor(i / 8) + .5) * cell]; }
    function fit() { var b = api.room(), s = Math.floor(Math.max(200, Math.min(b[0], b[1], 900))), d = Math.min(2, window.devicePixelRatio || 1); size = s; cell = s / 8; c.width = c.height = Math.round(s * d); c.style.width = c.style.height = s + 'px'; g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingQuality = 'high'; paint(); }
    function disc(i, k, al, sc) { var p = xy(i), r = cell * .4 * (sc || 1); g.globalAlpha = al;
      var q = g.createRadialGradient(p[0] - r * .35, p[1] - r * .35, r * .15, p[0], p[1], r);
      if (k) { q.addColorStop(0, '#fffdf4'); q.addColorStop(.6, PAL[1]); q.addColorStop(1, '#c9b98f'); }
      else { q.addColorStop(0, '#6b4ea8'); q.addColorStop(.6, PAL[0]); q.addColorStop(1, '#120a24'); }
      g.fillStyle = q; g.strokeStyle = k ? 'rgba(90,60,20,.5)' : 'rgba(200,160,255,.45)'; g.lineWidth = Math.max(1.2, cell * .05);
      g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); g.stroke(); g.globalAlpha = 1; }
    function paint() {
      raf = 0; if (dead || !size) return; var i, q = g.createLinearGradient(0, 0, size, size); q.addColorStop(0, '#2f5d43'); q.addColorStop(1, '#1d3f2e'); g.fillStyle = q; g.fillRect(0, 0, size, size);
      g.strokeStyle = 'rgba(233,216,160,.4)'; g.lineWidth = 1; g.beginPath(); for (i = 1; i < 8; i++) { g.moveTo(0, i * cell); g.lineTo(size, i * cell); g.moveTo(i * cell, 0); g.lineTo(i * cell, size); } g.stroke();
      g.strokeStyle = '#c9a24b'; g.lineWidth = cell * .08; g.strokeRect(0, 0, size, size); if (!S) return;
      var my = st.can && st.my === S.n % 2;
      for (i = 0; i < 64; i++) if (S.b[i] !== -1) disc(i, S.b[i], 1, i === S.last && performance.now() - flip < 200 ? .8 + .2 * ((performance.now() - flip) / 200) : 1);
      if (S.last >= 0) { var p = xy(S.last); g.strokeStyle = '#f59e0b'; g.lineWidth = Math.max(2, cell * .07); g.beginPath(); g.arc(p[0], p[1], cell * .47, 0, 7); g.stroke(); }
      if (my) { var k = st.my; g.fillStyle = 'rgba(255,255,255,.16)'; (S.moves || []).forEach(function (m) { var p2 = xy(m); g.beginPath(); g.arc(p2[0], p2[1], cell * .14, 0, 7); g.fill(); g.strokeStyle = HINT[k]; g.lineWidth = 1.5; g.stroke(); }); }
      var m = cur >= 0 ? cur : hov; if (my && m >= 0 && (S.moves || []).indexOf(m) >= 0) { var p3 = xy(m); disc(m, st.my, .45); g.strokeStyle = '#7c3aed'; g.lineWidth = 2.5; g.strokeRect(p3[0] - cell * .5, p3[1] - cell * .5, cell, cell); }
      if (S.over || !my) return; if (S.canPass) { g.fillStyle = '#f4ead2'; g.font = 'bold ' + Math.round(cell * .32) + 'px sans-serif'; g.textAlign = 'center'; g.fillText('沒有可下的位置，幫你跳過這一手', size / 2, size / 2); }
    }
    function at(e) { var b = c.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) / cell), y = Math.floor((e.clientY - b.top) / cell); return x < 0 || y < 0 || x >= 8 || y >= 8 ? -1 : y * 8 + x; }
    function free(i) { return i >= 0 && S && (S.moves || []).indexOf(i) >= 0; }
    function put(i) { if (!st.can || !free(i)) return; cur = hov = -1; api.act(null); api.move(String(i)); }
    function choose(i) { cur = i; api.act('落子', function () { put(cur); }); paint(); }
    c.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse' || !st.can) return; var i = at(e); if (i !== hov) { hov = free(i) ? i : -1; paint(); } }); c.addEventListener('pointerleave', function () { if (hov >= 0) { hov = -1; paint(); } });
    c.addEventListener('click', function (e) { if (!st.can) return api.sfx('bad'); var i = at(e); if (!free(i)) return; if (e.pointerType === 'mouse' || i === cur) put(i); else { api.sfx('move'); choose(i); } });
    c.addEventListener('keydown', function (e) { var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key]; if (d) { e.preventDefault(); if (!st.can) return; var i = cur < 0 ? S && S.last >= 0 ? S.last : 36 : cur, x = i % 8 + (Math.abs(d) === 1 ? d : 0), y = Math.floor(i / 8) + (Math.abs(d) === 8 ? d / 8 : 0); if (x >= 0 && y >= 0 && x < 8 && y < 8) choose(y * 8 + x); } else if ((e.key === 'Enter' || e.key === ' ') && cur >= 0) { e.preventDefault(); put(cur); } });
    fit();
    return {
      fit: fit, icon: function (i) { return i ? 'b' : 'a'; }, color: function (i) { return PAL[i % 2]; }, info: function (i) { return i ? '白方棋子' : '黑方棋子'; },
      update: function (s, o) { S = s; st = o; if (S.last !== last) { last = S.last; if (last >= 0) { flip = performance.now(); api.sfx('flip'); } } if (cur >= 0 && (!st.can || !free(cur))) { cur = -1; api.act(null); } paint(); },
      why: { count: ['你的棋子比較多！', '對方的棋子比較多'], full: ['你的棋子比較多！', '對方的棋子比較多'] }, destroy: function () { dead = true; cancelAnimationFrame(raf); }
    };
  }
});
