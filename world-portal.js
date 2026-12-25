/* =====================================================================
   世界傳送門（第四階段，2026/12/25）
   - 首頁右上「設定」面板多一個「🌀 世界傳送門」按鈕
   - 列出三個世界：星語魔法學院（這裡）、數學世界、英打世界（還沒開放）
   - 數學世界：顯示有沒有綁定、綁定的角色、最後同步時間、學習摘要（雲端 xwMine，只讀自己的）
   - 傳送門只是開新分頁到那個世界的網站，不會帶任何帳號資料或密碼
   ===================================================================== */
(function () {
  'use strict';
  var WORLDS = [
    { k: 'here', ic: '🔮', n: '星語魔法學院', d: '英文冒險、卡牌召喚、閱讀探索', url: '' },
    { k: 'math', ic: '🍃', n: '數學世界', d: '數學小森村：解題、過關、收集葉子幣', url: 'https://sindy1687.github.io/math-palaying/' },
    { k: 'type', ic: '⌨️', n: '英打世界', d: '英文打字練習（即將開放跨站功能）', url: 'https://sindy1687.github.io/gameplays-Engilsh/', soon: true }
  ];
  function A() { return window.ASTRA; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function tstr(iso) { var d = new Date(iso); return iso && !isNaN(d) ? (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '—'; }
  function me() { try { return (A() && A().user && A().user()) || ''; } catch (e) { return ''; } }
  function api(action) { if (!window.ZTeacher || !ZTeacher.call) return Promise.reject(new Error('系統還在載入，請稍後再試')); return ZTeacher.call(action, {}); }

  function css() {
    if (document.getElementById('wpCss')) return;
    var s = document.createElement('style'); s.id = 'wpCss';
    s.textContent = '#wpBtn{margin-top:8px}' +
      '.wp-ov{position:fixed;inset:0;z-index:9000;background:rgba(20,10,45,.62);display:flex;align-items:center;justify-content:center;padding:16px}' +
      '.wp-box{width:min(560px,100%);max-height:90vh;overflow:auto;background:linear-gradient(#fbf7ff,#f1e9ff);border-radius:20px;box-shadow:0 12px 40px rgba(0,0,0,.4);padding:20px 22px;color:#2c1a5a;font-family:inherit}' +
      '.wp-hd{display:flex;align-items:center;gap:10px;margin-bottom:12px}.wp-hd h3{margin:0;flex:1;font-size:22px}' +
      '.wp-x{border:0;background:#e6dcfb;color:#3a1f70;border-radius:999px;width:34px;height:34px;font-size:18px;cursor:pointer}' +
      '.wp-card{display:flex;gap:12px;align-items:flex-start;background:#fff;border:2px solid #e2d5fb;border-radius:16px;padding:12px 14px;margin:10px 0}' +
      '.wp-card.here{border-color:#b89af0;background:#f7f1ff}.wp-card.soon{opacity:.7}' +
      '.wp-ic{font-size:32px;line-height:1}.wp-main{flex:1;min-width:0}.wp-main b{font-size:18px}.wp-main p{margin:3px 0;font-size:14px;color:#5b4a86}' +
      '.wp-st{display:inline-block;margin-top:4px;padding:2px 10px;border-radius:999px;font-size:13px;font-weight:800;background:#eee6fb;color:#4a2f8a}' +
      '.wp-st.on{background:#dff7ea;color:#1d7a4a}' +
      '.wp-go{align-self:center;white-space:nowrap;text-decoration:none;background:#6b45c8;color:#fff;font-weight:800;border-radius:999px;padding:8px 16px;font-size:15px}' +
      '.wp-go:hover{background:#5733b0}.wp-go.dis{background:#cbbfe4;pointer-events:none}' +
      '.wp-retry{border:0;background:#6b45c8;color:#fff;font-weight:800;border-radius:999px;padding:4px 12px;cursor:pointer}' +
      '.wp-tip{font-size:13px;color:#6a5a92;margin:10px 2px 0}';
    document.head.appendChild(s);
  }
  function addBtn() {
    var p = document.getElementById('setPanel'); if (!p || document.getElementById('wpBtn')) return;
    var sec = document.createElement('div'); sec.className = 'ssec';
    sec.innerHTML = '<h4>世界傳送門</h4><button id="wpBtn" type="button">🌀 前往其他世界</button>';
    var acc = document.getElementById('cloudSaveBtn'), before = acc ? acc.closest('.ssec') : null;
    if (before) p.insertBefore(sec, before); else p.appendChild(sec);
    document.getElementById('wpBtn').onclick = function () { p.hidden = true; open(); };
  }
  function card(w, x, info, why) {
    var st = '', go = '';
    if (w.k === 'here') { st = '<span class="wp-st on">你在這裡</span>'; }
    else if (w.soon) { st = '<span class="wp-st">還沒有開放共用帳號</span>'; go = '<a class="wp-go" href="' + esc(w.url) + '" target="_blank" rel="noopener">前往 ↗</a>'; }
    else {
      if (x) {
        var s = x.sum;
        st = '<span class="wp-st on">已綁定角色「' + esc(x.wname || '—') + '」</span><p>最後同步 ' + tstr(x.last) + '・葉子幣和金幣是同一個錢包</p>' +
          (s ? '<p>⭐ ' + fmt(s.st) + '・過關 ' + fmt(s.cl) + '・經驗 ' + fmt(s.xp) + (s.bd ? '・徽章 ' + fmt(s.bd) : '') + '</p>' : '');
      } else st = '<span class="wp-st">' + (info === 'wait' ? '讀取中…' : info === 'err' ? '暫時讀不到綁定狀態' : '還沒有綁定') + '</span>' + (info === 'err' ? '<p>原因：' + esc(why || '連不上雲端') + '</p><p><button type="button" class="wp-retry">🔄 重試</button></p>' : '') + (info === 'none' ? '<p>到數學世界點上方的葉子幣，輸入星語帳號和密碼就能綁定；綁定後葉子幣和金幣會共用。</p>' : '');
      go = '<a class="wp-go" href="' + esc(w.url) + '" target="_blank" rel="noopener">前往 ↗</a>';
    }
    return '<div class="wp-card ' + w.k + (w.soon ? ' soon' : '') + '"><span class="wp-ic">' + w.ic + '</span><div class="wp-main"><b>' + esc(w.n) + '</b><p>' + esc(w.d) + '</p>' + st + '</div>' + go + '</div>';
  }
  function paint(ov, list, info, why) {
    var by = {}; (list || []).forEach(function (x) { by[x.world] = x; });
    ov.querySelector('.wp-list').innerHTML = WORLDS.map(function (w) { return card(w, by[w.k], info, why); }).join('');
    var rb = ov.querySelector('.wp-retry'); if (rb) rb.onclick = function () { load(ov); };
  }
  function open() {
    css();
    var ov = document.createElement('div'); ov.className = 'wp-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '世界傳送門');
    ov.innerHTML = '<div class="wp-box"><div class="wp-hd"><h3>🌀 世界傳送門</h3><button type="button" class="wp-x" aria-label="關閉">✕</button></div><div class="wp-list"></div>' +
      '<p class="wp-tip">傳送門會在新分頁打開那個世界；不會把你的帳號或密碼傳過去。各世界的學習進度分開保存，只有綁定後的金幣（葉子幣）是共用的。</p></div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); document.removeEventListener('keydown', key); }, key = function (e) { if (e.key === 'Escape') close(); };
    ov.querySelector('.wp-x').onclick = close; ov.onclick = function (e) { if (e.target === ov) close(); }; document.addEventListener('keydown', key);
    if (!me()) { paint(ov, [], 'none'); return; }
    load(ov);
  }
  function load(ov) {
    paint(ov, [], 'wait');
    api('xwMine').then(function (j) {
      (WORLDS.filter(function (w) { return w.k === 'math'; })[0] || {}).url = (j.urls && j.urls.math) || WORLDS[1].url;
      paint(ov, j.list, 'none');
    }).catch(function (e) { paint(ov, [], 'err', e && e.message); });
  }
  function boot() { addBtn(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.ZWorldPortal = { open: open };
})();
