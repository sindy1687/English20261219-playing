/* 星辰五子棋：畫面。規則和勝負在 rules.js（雲端用同一份重新判定），連線由 js/multi.js 負責。
   雙人經典 15×15 沿用星石圖案；2～4 人對局用四色棋子：赤焰紅、冰晶藍、森林綠、月影紫 */
ZMulti.define('gomoku', {
  imgs: ['a', 'b'],
  create: function (api) {
    var R = MP_R.gomoku, N = R.N, c = document.createElement('canvas'), g = c.getContext('2d'), size = 0, cell = 0, S = null, st = {}, cur = -1, hov = -1, drop = 0, last = -1, raf = 0, dead = false;
    var PAL = ['#e0483a', '#3a7bd5', '#2f9e5f', '#8b5cf6']; // 赤焰紅、冰晶藍、森林綠、月影紫
    c.tabIndex = 0; api.stage.appendChild(c);
    function xy(i) { return [(i % N + 1) * cell, (Math.floor(i / N) + 1) * cell]; }
    function fit() { var b = api.room(), s = Math.floor(Math.max(200, Math.min(b[0], b[1], 900))), d = Math.min(2, window.devicePixelRatio || 1); size = s; cell = s / (N + 1); c.width = c.height = Math.round(s * d); c.style.width = c.style.height = s + 'px'; g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingQuality = 'high'; paint(); }
    function stone(i, k, al, sc) { var p = xy(i), r = cell * .45 * (sc || 1); g.globalAlpha = al;
      if (S && S.colors) { var q = g.createRadialGradient(p[0] - r * .35, p[1] - r * .35, r * .2, p[0], p[1], r); q.addColorStop(0, '#fff8'); q.addColorStop(.35, PAL[k % 4]); q.addColorStop(1, PAL[k % 4]); g.fillStyle = q; g.strokeStyle = 'rgba(30,10,70,.55)'; }
      else { var im = api.img[k ? 'b' : 'a'], w = r * 1.65, h = w * im.height / im.width; if (h > r * 1.75) { w *= r * 1.75 / h; h = r * 1.75; } g.fillStyle = k ? '#3b1670' : '#fffdf2'; g.strokeStyle = k ? '#c9a2ff' : '#c98a12'; }
      g.lineWidth = Math.max(1.2, cell * .06); g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); g.stroke();
      if (!(S && S.colors)) g.drawImage(im, p[0] - w / 2, p[1] - h / 2, w, h); g.globalAlpha = 1; }
    function stars() { var a = 3, m = (N - 1) / 2, b2 = N - 4, pt = []; if (N === 19) [a, m, b2].forEach(function (y) { [a, m, b2].forEach(function (x) { pt.push(y * N + x); }); }); else [a, b2, m, a, b2].forEach(function (y, i) { pt.push(y * N + [a, a, m, b2, b2][i]); }); return pt; }
    function paint() {
      raf = 0; if (dead || !size) return; var i, p, a = cell, z = cell * N, q = g.createLinearGradient(0, 0, 0, size); q.addColorStop(0, '#f8e9c8'); q.addColorStop(1, '#e7cd98'); g.fillStyle = q; g.fillRect(0, 0, size, size); g.strokeStyle = '#d9b56a'; g.lineWidth = cell * .22; g.strokeRect(0, 0, size, size);
      g.strokeStyle = 'rgba(76, 29, 149, .55)'; g.lineWidth = 1; g.beginPath(); for (i = 1; i <= N; i++) { g.moveTo(a, i * cell); g.lineTo(z, i * cell); g.moveTo(i * cell, a); g.lineTo(i * cell, z); } g.stroke(); g.lineWidth = 2; g.strokeRect(a, a, z - a, z - a);
      g.fillStyle = '#6d28d9'; stars().forEach(function (k) { p = xy(k); g.beginPath(); g.arc(p[0], p[1], cell * .11, 0, 7); g.fill(); }); if (!S) return;
      var t = Math.min(1, (performance.now() - drop) / 160); Object.keys(S.b).forEach(function (k) { stone(+k, S.b[k], 1, +k === S.last ? 1.35 - .35 * t : 1); });
      if (S.last >= 0) { p = xy(S.last); g.strokeStyle = '#ef4444'; g.lineWidth = Math.max(2, cell * .09); g.beginPath(); g.arc(p[0], p[1], cell * .5, 0, 7); g.stroke(); }
      if (S.line) { g.strokeStyle = '#f59e0b'; g.lineWidth = Math.max(3, cell * .16); S.line.forEach(function (k) { p = xy(k); g.beginPath(); g.arc(p[0], p[1], cell * .52, 0, 7); g.stroke(); }); }
      var m = cur >= 0 ? cur : hov; if (st.can && m >= 0 && S.b[m] === undefined) { stone(m, st.my, .6); p = xy(m); g.strokeStyle = '#7c3aed'; g.lineWidth = 2.5; g.strokeRect(p[0] - cell * .5, p[1] - cell * .5, cell, cell); }
      if (t < 1) raf = requestAnimationFrame(paint);
    }
    function at(e) { var b = c.getBoundingClientRect(), x = Math.round((e.clientX - b.left) / cell) - 1, y = Math.round((e.clientY - b.top) / cell) - 1; return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x; }
    function free(i) { return i >= 0 && S && S.b[i] === undefined; }
    function put(i) { if (!st.can || !free(i)) return; cur = hov = -1; api.act(null); api.move(String(i)); }
    function choose(i) { cur = i; api.act('落子', function () { put(cur); }); paint(); }
    // 滑鼠：點了就下。觸控：第一下選位置，同一格再點一次（或按「落子」）才確定，避免點錯
    c.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse' || !st.can) return; var i = at(e); if (i !== hov) { hov = free(i) ? i : -1; paint(); } }); c.addEventListener('pointerleave', function () { if (hov >= 0) { hov = -1; paint(); } });
    c.addEventListener('click', function (e) { if (!st.can) return api.sfx('bad'); var i = at(e); if (!free(i)) return; if (e.pointerType === 'mouse' || i === cur) put(i); else { api.sfx('move'); choose(i); } });
    c.addEventListener('keydown', function (e) { var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N }[e.key]; if (d) { e.preventDefault(); if (!st.can) return; var i = cur < 0 ? S && S.last >= 0 ? S.last : (N * N - 1) / 2 : cur, x = i % N + (Math.abs(d) === 1 ? d : 0), y = Math.floor(i / N) + (Math.abs(d) === N ? d / N : 0); if (x >= 0 && y >= 0 && x < N && y < N) choose(y * N + x); } else if ((e.key === 'Enter' || e.key === ' ') && cur >= 0) { e.preventDefault(); put(cur); } });
    fit();
    return {
      fit: fit, icon: function (i) { return i ? 'b' : 'a'; }, color: function (i) { return S && S.colors ? PAL[i % 4] : null; }, info: function (i) { return S && S.colors ? R.colors[i % 4] : i ? '後手' : '先手'; },
      update: function (s, o) { S = s; st = o; var n = S.size || 15; if (n !== N) { N = n; c.setAttribute('aria-label', N + '×' + N + ' 棋盤，用方向鍵移動、Enter 落子'); fit(); } if (S.last !== last) { last = S.last; if (last >= 0) { drop = performance.now(); api.sfx('flip'); } } if (cur >= 0 && (!st.can || !free(cur))) { cur = -1; api.act(null); } if (!raf) raf = requestAnimationFrame(paint); if (document.hidden) paint(); },
      why: { five: ['連成五顆星石！', '對手連成了五顆星石'], full: ['棋盤下滿了', '棋盤下滿了'] }, destroy: function () { dead = true; cancelAnimationFrame(raf); }
    };
  }
});
