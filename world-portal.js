/* =====================================================================
   世界傳送門（第四階段，2026/12/25）
   - 首頁右上「設定」面板多一個「🌀 世界傳送門」按鈕
   - 列出三個世界：星語魔法學院（這裡）、數學世界、英打世界
   - 數學世界：顯示有沒有綁定、綁定的角色、最後同步時間、學習摘要（雲端 xwMine，只讀自己的）
   - 英打世界（2026/12/25）：顯示有沒有綁定、最後同步時間；英打世界的星星＝金幣
   - 傳送門只是開新分頁到那個世界的網站，不會帶任何帳號資料或密碼
   ===================================================================== */
(function () {
  'use strict';
  var WORLDS = [
    { k: 'here', ic: '🔮', n: '星語魔法學院', d: '英文冒險、卡牌召喚、閱讀探索', url: '' },
    { k: 'math', ic: '🍃', n: '數學世界', d: '數學小森村：解題、過關、收集葉子幣', url: 'https://sindy1687.github.io/math-palaying/', coin: '葉子幣', how: '到數學世界點上方的葉子幣，輸入星語帳號和密碼就能綁定；綁定後葉子幣和金幣會共用。' },
    { k: 'type', ic: '⌨️', n: '英打世界', d: '英文單字、打字、卡牌和希臘神話冒險', url: 'https://sindy1687.github.io/gameplays-Engilsh/', coin: '星星', how: '到英打世界首頁按左下角的「🔗 綁定星語帳號」，輸入星語帳號和密碼就能綁定；綁定後星星和金幣會共用（每天最多從英打世界增加 5,000）。' }
  ];
  function A() { return window.ASTRA; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function tstr(iso) { var d = new Date(iso); return iso && !isNaN(d) ? (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '—'; }
  function me() { try { return (A() && A().user && A().user()) || ''; } catch (e) { return ''; } }
  function api(action, data) { if (!window.ZTeacher || !ZTeacher.call) return Promise.reject(new Error('系統還在載入，請稍後再試')); return ZTeacher.call(action, data || {}); }
  var XWC = {}; // 跨世界成就的進度（最近一次讀到的；稱號殿堂顯示進度用，真正發放由雲端判斷）
  var RWN = { starCoin: '金幣', starGem: '星鑽', wishTicket: '星願券', starShard: '星辰碎片' }, NEED = { ld: ['星語每日學習', '天'], st: ['數學星星', '顆'], cl: ['數學過關', '關'] };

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
      '.wp-q{margin-top:16px}.wp-q h4{margin:0 0 6px;font-size:18px}.wp-q h4 small{font-weight:400;color:#6a5a92;font-size:13px}' +
      '.wp-qc{background:#fff;border:2px solid #e2d5fb;border-radius:14px;padding:10px 12px;margin:8px 0;display:flex;gap:10px;align-items:center}.wp-qc.ok{border-color:#9fe0bd}.wp-qc.got{opacity:.65}' +
      '.wp-qm{flex:1;min-width:0}.wp-qm b{font-size:16px}.wp-qm p{margin:2px 0;font-size:13px;color:#5b4a86}' +
      '.wp-bar{display:inline-block;margin:3px 6px 0 0;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:700;background:#f1ebfc;color:#4a2f8a}.wp-bar.ok{background:#dff7ea;color:#1d7a4a}' +
      '.wp-qb{border:0;border-radius:999px;padding:7px 14px;font-weight:800;font-size:14px;cursor:pointer;background:#2e9d62;color:#fff;white-space:nowrap}.wp-qb[disabled]{background:#cbbfe4;cursor:default}' +
      '.wp-qmsg{font-size:13px;font-weight:700;color:#1d7a4a;margin:4px 2px}.wp-qmsg.err{color:#b3261e}' +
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
        st = '<span class="wp-st on">已綁定' + (x.wname ? '角色「' + esc(x.wname) + '」' : '') + '</span><p>最後同步 ' + tstr(x.last) + '・' + w.coin + '和金幣是同一個錢包</p>' +
          (s ? '<p>⭐ ' + fmt(s.st) + '・過關 ' + fmt(s.cl) + '・經驗 ' + fmt(s.xp) + (s.bd ? '・徽章 ' + fmt(s.bd) : '') + '</p>' : '');
      } else st = '<span class="wp-st">' + (info === 'wait' ? '讀取中…' : info === 'err' ? '暫時讀不到綁定狀態' : '還沒有綁定') + '</span>' + (info === 'err' ? '<p>原因：' + esc(why || '連不上雲端') + '</p><p><button type="button" class="wp-retry">🔄 重試</button></p>' : '') + (info === 'none' ? '<p>' + esc(w.how) + '</p>' : '');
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
      '<div class="wp-q"></div><p class="wp-tip">傳送門會在新分頁打開那個世界；不會把你的帳號或密碼傳過去。各世界的學習進度分開保存，只有綁定後的金幣（數學世界的葉子幣、英打世界的星星）是共用的。</p></div>';
    document.body.appendChild(ov);
    var close = function () { ov.remove(); document.removeEventListener('keydown', key); }, key = function (e) { if (e.key === 'Escape') close(); };
    ov.querySelector('.wp-x').onclick = close; ov.onclick = function (e) { if (e.target === ov) close(); }; document.addEventListener('keydown', key);
    if (!me()) { paint(ov, [], 'none'); return; }
    load(ov);
  }
  function load(ov) {
    paint(ov, [], 'wait');
    api('xwMine').then(function (j) {
      WORLDS.forEach(function (w) { if (j.urls && j.urls[w.k]) w.url = j.urls[w.k]; });
      paint(ov, j.list, 'none');
      var m = (j.list || []).filter(function (x) { return x.world === 'math'; })[0], s = (m && m.sum) || {};
      XWC.xwl = (j.list || []).length; XWC.xws = +s.st || 0; XWC.xwc = +s.cl || 0;
    }).catch(function (e) { paint(ov, [], 'err', e && e.message); });
    quests(ov, '');
  }
  function qCard(q, j) {
    var bars = Object.keys(q.need).map(function (k) { var h = (j.have || {})[k] || 0, n = q.need[k], N = NEED[k] || [k, '']; return '<span class="wp-bar' + (h >= n ? ' ok' : '') + '">' + N[0] + ' ' + Math.min(h, n) + '/' + n + ' ' + N[1] + '</span>'; }).join('');
    var rw = (q.rw || []).map(function (r) { return (RWN[r.k] || r.k) + ' ×' + fmt(r.n); }).join('、');
    var btn = q.got ? '<button type="button" class="wp-qb" disabled>已領取</button>' : q.done && !j.staff ? '<button type="button" class="wp-qb" data-q="' + esc(q.id) + '">領取</button>' : '<button type="button" class="wp-qb" disabled>' + (q.done ? '已完成' : '進行中') + '</button>';
    return '<div class="wp-qc' + (q.got ? ' got' : q.done ? ' ok' : '') + '"><div class="wp-qm"><b>' + esc(q.t) + '</b><p>' + esc(q.d) + '</p>' + bars + '<p>🎁 ' + esc(rw) + '</p></div>' + btn + '</div>';
  }
  function quests(ov, msg, bad) {
    var box = ov.querySelector('.wp-q'); if (!box) return;
    if (!me()) { box.innerHTML = ''; return; }
    if (!msg) box.innerHTML = '<h4>🌈 本週跨世界任務</h4><p class="wp-qmsg">讀取中…</p>';
    api('xwQuests').then(function (j) {
      XWC.xwq = +j.both || 0;
      var note = j.staff ? '<p class="wp-qmsg err">管理員帳號只能看進度，不能領獎勵。</p>' : !j.bound ? '<p class="wp-qmsg err">先綁定數學世界（到數學世界點上方的葉子幣），才能進行跨世界任務。</p>' : '';
      box.innerHTML = '<h4>🌈 本週跨世界任務' + (j.week ? ' <small>' + esc(j.week.slice(5).replace('-', '/')) + '～' + esc(String(j.end || '').slice(5).replace('-', '/')) + '・每週一重新開始</small>' : '') + '</h4>' +
        (msg ? '<p class="wp-qmsg' + (bad ? ' err' : '') + '">' + esc(msg) + '</p>' : '') + note +
        ((j.list || []).length ? j.list.map(function (q) { return qCard(q, j); }).join('') : '<p class="wp-qmsg">本機預覽模式沒有跨世界任務。</p>') +
        '<p class="wp-tip">數學世界的星星、過關數由數學世界的雲端回報（玩數學世界時大約每分鐘一次），這週的進步從本週第一次回報開始算。完成「雙世界學習週」的週數也會解鎖稱號殿堂裡的跨世界成就。</p>';
      box.querySelectorAll('[data-q]').forEach(function (b) {
        b.onclick = function () {
          b.disabled = true; b.textContent = '領取中…';
          api('xwQuestClaim', { id: b.getAttribute('data-q') }).then(function (r) {
            quests(ov, r.already ? '這個任務本週已經領過了' : '🎉 獎勵已經寄到信箱，記得去收！' + ((r.titles || []).length ? ' 另外解鎖了新的跨世界成就稱號，到稱號殿堂看看吧！' : ''));
          }).catch(function (e) { quests(ov, (e && e.message) || '領取失敗，請稍後再試', true); });
        };
      });
    }).catch(function (e) { box.innerHTML = '<h4>🌈 本週跨世界任務</h4><p class="wp-qmsg err">暫時讀不到任務：' + esc((e && e.message) || '連不上雲端') + '</p>'; });
  }
  function boot() { addBtn(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.ZWorldPortal = { open: open, xw: function () { return XWC; } };
})();
