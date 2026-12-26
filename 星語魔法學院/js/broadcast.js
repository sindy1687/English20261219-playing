/* =====================================================================
   GM 降臨與世界廣播（玩家端）
   - index.html 的 syncCheck 每 1 分鐘問一次雲端，帶回新的廣播和在線的 GM，交給 ZBroadcast.feed()
   - 橫幅顯示在畫面上方中央，幾秒後自動關閉；答題、戰鬥中先排隊，結束後再顯示（維護通知例外，用小橫幅）
   - 同一則廣播只會顯示一次（重新整理、多個分頁都一樣：用 id 記在這台裝置）
   - 玩家可以在信箱的「🔔 系統」關掉動畫和音效
   ===================================================================== */
(function () {
  'use strict';
  var Z = {}, q = [], showing = null, waitT = 0, gms = [];
  var ICON = { gm_on: '👑', gm_off: '🌙', gm_st: '👑', maint: '🛠', msg: '📡', notice: '📢', reward: '🎁', event: '🎉', shop: '🛍️', summon: '🔮', guild: '🛡️', boss: '👹', task: '📘' };
  var ST_TXT = { public: '在線', event: '主持活動中', teach: '教學中', maint: '系統維護中' };
  var ST_DOT = { public: '🟢', event: '🟡', teach: '🔵', maint: '🔴' };
  var CROWN = '<svg class="zb-crown" viewBox="0 0 64 48" aria-hidden="true"><defs><linearGradient id="zbG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4c2"/><stop offset=".55" stop-color="#f3c64b"/><stop offset="1" stop-color="#b9831c"/></linearGradient></defs>' +
    '<path d="M6 40 L3 12 L18 24 L32 4 L46 24 L61 12 L58 40 Z" fill="url(#zbG)" stroke="#7a4a12" stroke-width="2.2" stroke-linejoin="round"/>' +
    '<rect x="6" y="38" width="52" height="7" rx="2.5" fill="url(#zbG)" stroke="#7a4a12" stroke-width="2.2"/>' +
    '<circle cx="32" cy="27" r="5" fill="#9a5cf0" stroke="#fff" stroke-width="1.6"/><circle cx="17" cy="31" r="3" fill="#6fd1ff"/><circle cx="47" cy="31" r="3" fill="#6fd1ff"/></svg>';

  function A() { return window.ASTRA; }
  function me() { try { return (A() && A().user && A().user()) || ''; } catch (e) { return ''; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lj(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function ls(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) { } }

  /* ---------- 設定（動畫、音效） ---------- */
  Z.prefs = function () { var p = lj('zodiac_bcfx_' + me()) || {}; return { anim: p.anim !== false, sound: p.sound !== false }; };
  Z.setPref = function (k, v) { var p = Z.prefs(); p[k] = !!v; ls('zodiac_bcfx_' + me(), p); };

  /* ---------- 雲端同步 ---------- */
  Z.cursor = function () { return +localStorage.getItem('zodiac_bcat_' + me()) || 0; };
  function seenSet() { var a = lj('zodiac_bcseen_' + me()); return Array.isArray(a) ? a : []; }
  Z.feed = function (j) {
    if (!j) return;
    var u = me(); if (!u) return;
    if (j.bcAt) ls('zodiac_bcat_' + u, String(j.bcAt));
    if (Array.isArray(j.gms)) { gms = j.gms; paintGm(); }
    if (!Array.isArray(j.bc) || !j.bc.length) return;
    var seen = seenSet(), add = false;
    j.bc.forEach(function (x) { if (!x || !x.id || seen.indexOf(x.id) >= 0) return; seen.push(x.id); q.push(x); add = true; });
    if (add) { ls('zodiac_bcseen_' + u, seen.slice(-300)); pump(); }
  };

  /* ---------- 排隊顯示：答題、戰鬥中先不打擾 ---------- */
  function busy() { return !!document.querySelector('.wq-study, #cgTeam'); } // 單字冒險的答題畫面、星辰守護戰
  function pump() {
    clearTimeout(waitT);
    if (showing || !q.length) return;
    if (document.visibilityState === 'hidden') return; // 回到畫面時再顯示（visibilitychange）
    var b = busy(), i = 0;
    q.some(function (x, k) { if (x.kind === 'maint') { i = k; return true; } return false; }); // 維護通知優先
    if (b && q[i].kind !== 'maint') { waitT = setTimeout(pump, 3000); return; }
    show(q.splice(i, 1)[0], b);
    if (q.length && b) waitT = setTimeout(pump, 3000);
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') pump(); });

  function show(x, compact, preview) {
    var p = Z.prefs(), anim = p.anim && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var color = /^(gold|purple|blue|green|red)$/.test(x.color) ? x.color : 'purple', gmKind = /^gm_/.test(x.kind);
    var d = document.createElement('div');
    d.className = 'zb-ban zb-' + color + (compact ? ' zb-compact' : '') + (anim ? '' : ' zb-still') + (gmKind ? ' zb-gm' : '');
    d.setAttribute('role', x.kind === 'maint' ? 'alert' : 'status'); d.setAttribute('aria-live', 'polite');
    var fx = '';
    if (anim && x.fx !== false && !compact) { for (var i = 0; i < 16; i++) fx += '<i style="left:' + (4 + Math.random() * 92).toFixed(1) + '%;animation-delay:' + (Math.random() * 1.6).toFixed(2) + 's;--s:' + (0.6 + Math.random() * 0.9).toFixed(2) + '"></i>'; }
    d.innerHTML = '<div class="zb-fx" aria-hidden="true">' + fx + '</div><div class="zb-ring" aria-hidden="true"></div>' +
      '<div class="zb-badge">' + CROWN + '<span class="zb-k" aria-hidden="true">' + (ICON[x.kind] || '📡') + '</span></div>' +
      '<div class="zb-tx"><b>' + esc(x.title) + '</b>' + (x.body ? '<span>' + esc(x.body) + '</span>' : '') +
      (x.rw ? '<em>🎁 獎勵已經送到星語信箱</em>' : '') + (x.gm && !gmKind ? '<small>— ' + esc('星辰管理者・' + x.gm) + '</small>' : '') + '</div>' +
      '<button type="button" class="zb-x" aria-label="關閉通知">✕</button>';
    document.body.appendChild(d);
    showing = d;
    var done = function () {
      if (!d.isConnected) return; clearTimeout(d._t); d.classList.add('out');
      setTimeout(function () { d.remove(); if (showing === d) showing = null; if (!preview) setTimeout(pump, 400); }, 450);
    };
    d.querySelector('.zb-x').onclick = done;
    if (x.rw) d.querySelector('em').onclick = function () { done(); if (window.ZInbox && ZInbox.open) ZInbox.open('mail'); };
    d._t = setTimeout(done, Math.max(3, Math.min(30, +x.secs || 5)) * 1000);
    if (x.sound !== false && p.sound && !compact) chime(x.kind === 'maint');
  }
  Z.preview = function (x) { if (showing) showing.remove(); showing = null; show(x, false, true); };

  /* ---------- 提示音（不用音效檔，直接合成） ---------- */
  var ac = null;
  function chime(low) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      var t = ac.currentTime + 0.02, notes = low ? [659, 523, 440] : [784, 988, 1175, 1568];
      notes.forEach(function (f, i) {
        var o = ac.createOscillator(), g = ac.createGain(), s = t + i * 0.13;
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.12, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, s + 0.9);
        o.connect(g); g.connect(ac.destination); o.start(s); o.stop(s + 0.95);
      });
    } catch (e) { /* 瀏覽器不允許就算了 */ }
  }

  /* ---------- 首頁：在線的 GM（隱身的不會出現） ---------- */
  function paintGm() {
    var c = document.getElementById('zbGm'), home = document.getElementById('homeView'), on = gms.length && home && !home.hidden && !busy();
    if (!on) { if (c) c.hidden = true; return; }
    if (!c) { c = document.createElement('div'); c.id = 'zbGm'; c.className = 'zb-gmchip'; document.body.appendChild(c); }
    c.hidden = false;
    c.innerHTML = gms.slice(0, 2).map(function (g) {
      return '<span>' + CROWN + '<b>' + esc(g.title + '・' + g.name) + '</b><small>' + (ST_DOT[g.st] || '') + ' ' + esc(ST_TXT[g.st] || '在線') + '</small></span>';
    }).join('');
  }
  setInterval(paintGm, 4000);

  Z.gms = function () { return gms.slice(); }; // GM 聯絡中心顯示「GM 線上」
  Z.icon = function (k) { return ICON[k] || '📡'; };
  Z.crown = CROWN;
  window.ZBroadcast = Z;
})();
