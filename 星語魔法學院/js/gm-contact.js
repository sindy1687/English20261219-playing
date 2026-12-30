/* =====================================================================
   GM 聯絡中心（玩家端）
   - 首頁左側「聯絡 GM」：送出問題回報、查看自己的回報和 GM 的回覆
   - 雲端模式走 GAS（tkNew / tkMine / tkReply / tkRead / tkImg），本機預覽存在這個瀏覽器（teacher.js 的 local()，由 mailbox.js 在需要時載入）
   - 未讀回覆：index.html 的 syncCheck 每 1 分鐘帶回 j.tk，交給 ZGmContact.feed()
   - 管理員帳號按這個按鈕：直接開 GM 管理中心的「客服回報」
   ===================================================================== */
(function () {
  'use strict';
  var CATS = [['game', '🎮', '遊戲異常', '畫面跑版、戰鬥卡住、技能無效'], ['card', '🃏', '卡片問題', '抽卡異常、卡片消失、進化失敗'], ['cur', '💎', '貨幣問題', '金幣、星鑽、星願券數量異常'],
    ['reward', '🎁', '獎勵問題', '任務獎勵、排行獎勵未收到'], ['learn', '📚', '學習問題', '題目錯誤、答案錯誤、學習紀錄'], ['account', '👤', '帳號問題', '登入異常、角色資料錯誤'],
    ['report', '🛡️', '玩家檢舉', '不當言論、作弊、交易糾紛'], ['idea', '💡', '遊戲建議', '新功能、新角色、活動建議'], ['other', '✉️', '其他問題', '其他需要 GM 協助的事項']];
  var STC = { '待處理': 's0', '處理中': 's1', '已回覆': 's2', '已完成': 's3' };
  var IMG = 'assets/cg/gm/';
  var ENV = '<img class="gc-env" src="' + IMG + 'icon-gm-contact.webp" alt="">';
  var OK_ENV = '<img class="gc-env gc-okenv" src="' + IMG + 'icon-ticket-success.webp" alt="">';
  var OWL = '<img class="gc-owlpic" src="' + IMG + 'mascot-gm-owl.webp" alt="">';
  var BADGE = '<img class="gc-badge" src="' + IMG + 'badge-gm.webp" alt="GM">';
  var st = { tab: 'new', list: null, cur: null, img: '', rimg: '', n: 0, gmN: 0, gms: [], busy: false };

  function A() { return window.ASTRA; }
  function me() { try { return (A() && A().user && A().user()) || ''; } catch (e) { return ''; } }
  function staff() { try { return !!(A() && A().isTeacher && A().isTeacher()); } catch (e) { return false; } }
  function cloud() { return !!(A() && A().cloud && A().cloud.on); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t) { if (A() && A().toast) A().toast(t); else alert(t); }
  function api(action, data) { if (!window.ZTeacher || !ZTeacher.call) return Promise.reject(new Error('系統還在載入，請稍後再試')); return ZTeacher.call(action, data || {}); }
  function tstr(ms) { var d = new Date(ms); return isNaN(d) ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function $(s) { var o = document.getElementById('gcOv'); return o ? o.querySelector(s) : null; }

  /* ---------- 截圖：先在手機／電腦上縮小、轉成 JPG ---------- */
  function shrink(file) {
    return new Promise(function (ok, no) {
      if (!file || !/^image\//.test(file.type)) return no(new Error('請選擇圖片檔'));
      if (file.size > 15 * 1024 * 1024) return no(new Error('圖片太大了（超過 15MB）'));
      var r = new FileReader();
      r.onload = function () {
        var im = new Image();
        im.onload = function () {
          var max = cloud() ? 1280 : 900, k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
          c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          var q = cloud() ? .75 : .6, out = c.toDataURL('image/jpeg', q);
          while (out.length > 1400000 && q > .3) { q -= .15; out = c.toDataURL('image/jpeg', q); }
          ok(out);
        };
        im.onerror = function () { no(new Error('這張圖片讀不出來，請換一張')); };
        im.src = r.result;
      };
      r.onerror = function () { no(new Error('圖片讀取失敗')); };
      r.readAsDataURL(file);
    });
  }

  /* ---------- 首頁按鈕的紅點 ---------- */
  function paintBtn() {
    var b = document.getElementById('gcSide'); if (!b) return;
    var s = staff(), n = s ? st.gmN : st.n, lab = b.querySelector('span');
    if (lab) lab.textContent = s ? '客服回報' : '聯絡 GM';
    var c = document.getElementById('gcCount');
    if (c) { c.hidden = !n; c.textContent = n > 99 ? '99+' : String(n); }
    var t = $('.gc-tab[data-t="mine"] i'); if (t) { t.hidden = !st.n; t.textContent = st.n; }
  }
  function lastN() { return +localStorage.getItem('zodiac_tkn_' + me()) || 0; }
  function feed(j) { // syncCheck 帶回來的 { tk: { n } }（玩家）或 { tk: { gm } }（管理員）
    if (!j || !j.tk || !me()) return;
    if (j.tk.gm != null) { st.gmN = +j.tk.gm || 0; return paintBtn(); }
    var n = +j.tk.n || 0, was = lastN();
    st.n = n; paintBtn();
    if (n > was && !(document.getElementById('gcOv') && !document.getElementById('gcOv').hidden)) note(n);
    try { localStorage.setItem('zodiac_tkn_' + me(), String(n)); } catch (e) { }
    if (document.getElementById('gcOv') && !document.getElementById('gcOv').hidden && st.tab === 'mine' && !st.cur && n !== was) loadMine();
  }
  function note(n) { // 私人通知：右上角的信封通知，點一下打開「我的回報」
    var old = document.getElementById('gcNote'); if (old) old.remove();
    var d = document.createElement('button'); d.type = 'button'; d.id = 'gcNote'; d.className = 'gc-note';
    d.innerHTML = ENV + '<span><b>GM 回覆了你的回報</b><small>你有 ' + n + ' 則新的回覆，點這裡查看</small></span>';
    d.onclick = function () { d.remove(); open('mine'); };
    document.body.appendChild(d);
    setTimeout(function () { if (d.isConnected) { d.classList.add('out'); setTimeout(function () { d.remove(); }, 400); } }, 9000);
  }
  function poll() { // 本機預覽沒有 syncCheck：自己問
    if (cloud() || !me() || !window.ZTeacher) return;
    api('tkBadge').then(feed).catch(function () { });
  }

  /* ---------- 視窗 ---------- */
  function ensure() {
    var o = document.getElementById('gcOv'); if (o) return o;
    o = document.createElement('div'); o.id = 'gcOv'; o.className = 'gc-ov'; o.hidden = true;
    o.innerHTML = '<div class="gc-panel" role="dialog" aria-modal="true" aria-labelledby="gcTitle">' +
      '<img class="gc-owl" src="' + IMG + 'mascot-gm-owl.webp" alt="">' +
      '<header class="gc-head">' + ENV + '<h2 id="gcTitle">GM 聯絡中心</h2><span class="gc-gm"></span></header>' +
      '<button type="button" class="gc-x" aria-label="關閉">✕</button>' +
      '<div class="gc-inner"><nav class="gc-tabs"><button type="button" class="gc-tab" data-t="new">問題回報</button><button type="button" class="gc-tab" data-t="mine">我的回報<i hidden></i></button>' +
      '<small class="gc-lock">🔒 僅本人與管理員可查看。</small></nav><div class="gc-body"></div></div></div>';
    document.body.appendChild(o);
    o.addEventListener('click', function (e) {
      if (e.target === o || e.target.closest('.gc-x')) return close();
      var t = e.target.closest('.gc-tab'); if (t) { st.cur = null; tab(t.dataset.t); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !o.hidden) { var v = document.querySelector('.gc-view'); if (v) v.remove(); else close(); } });
    return o;
  }
  function open(t) {
    if (!me()) return toast('請先登入');
    if (staff()) { if (window.ZTeacher) return ZTeacher.open('tk'); return; }
    var nt = document.getElementById('gcNote'); if (nt) nt.remove();
    var o = ensure(); o.hidden = false; document.body.classList.add('gc-open');
    st.cur = null; tab(t === 'mine' ? 'mine' : st.n ? 'mine' : 'new');
    paintGm(); paintBtn();
  }
  function close() { var o = document.getElementById('gcOv'); if (o) o.hidden = true; document.body.classList.remove('gc-open'); }
  function paintGm() {
    var g = $('.gc-gm'); if (!g) return;
    var list = st.gms.length ? st.gms : (window.ZBroadcast && ZBroadcast.gms ? ZBroadcast.gms() : []);
    g.className = 'gc-gm' + (list.length ? ' on' : '');
    g.innerHTML = list.length ? '<i></i>GM 線上' : '<i></i>GM 離線・可以先留言';
    g.title = list.length ? '在線：' + list.map(function (x) { return x.name; }).join('、') : 'GM 上線後會看到你的回報';
  }
  function tab(t) {
    st.tab = t;
    document.querySelectorAll('#gcOv .gc-tab').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
    if (t === 'new') paintNew(); else loadMine();
  }

  /* ---------- 問題回報 ---------- */
  function paintNew(done) {
    var b = $('.gc-body');
    if (done) {
      b.innerHTML = '<div class="gc-done">' + OK_ENV + '<h3>回報已送出！</h3><p>回報編號 <code>' + esc(done) + '</code></p><p class="gc-tip">GM 回覆後，首頁的「聯絡 GM」會出現紅點，也會跳出通知。<br>GM 不在線時也沒關係，上線後會依序處理。</p>' +
        '<div class="gc-row"><button type="button" class="gc-btn gold gc-go-mine">查看我的回報</button><button type="button" class="gc-btn gc-go-new">再回報一個問題</button></div></div>';
      b.querySelector('.gc-go-mine').onclick = function () { tab('mine'); };
      b.querySelector('.gc-go-new').onclick = function () { paintNew(); };
      return;
    }
    st.img = '';
    b.innerHTML = '<form class="gc-form" novalidate>' +
      '<div class="gc-f"><label class="gc-lb" for="gcCat">問題類型</label><div><select id="gcCat" class="gc-in">' + CATS.map(function (c) { return '<option value="' + c[0] + '">' + c[1] + ' ' + c[2] + '</option>'; }).join('') + '</select>' +
      '<p class="gc-hint gc-cathint"></p></div></div>' +
      '<div class="gc-f"><label class="gc-lb" for="gcTtl">問題標題</label><div><input id="gcTtl" class="gc-in" maxlength="40" placeholder="用一句話說明，例如：抽到 SSR 沒有出現卡片" autocomplete="off"></div></div>' +
      '<div class="gc-f"><label class="gc-lb" for="gcTxt">問題描述</label><div><textarea id="gcTxt" class="gc-in" rows="4" maxlength="1000" placeholder="請描述遇到的問題"></textarea></div></div>' +
      '<div class="gc-row gc-att"><label class="gc-btn gc-pick"><input type="file" accept="image/*" hidden><i class="gc-picic" aria-hidden="true"></i>附加截圖</label><span class="gc-hint">（選填）</span><span class="gc-prev"></span></div>' +
      '<p class="gc-safe">🔒 為了安全，請不要填寫密碼、電話或其他私人聯絡方式。</p>' +
      '<div class="gc-row gc-center"><button type="submit" class="gc-btn gold gc-send">送出回報</button></div></form>';
    var f = b.querySelector('form'), cat = f.querySelector('#gcCat'), hint = f.querySelector('.gc-cathint');
    var setHint = function () { var c = CATS.filter(function (x) { return x[0] === cat.value; })[0]; hint.textContent = c ? '例如：' + c[3] : ''; };
    cat.onchange = setHint; setHint();
    bindPick(f.querySelector('.gc-pick input'), f.querySelector('.gc-prev'), function (v) { st.img = v; });
    f.onsubmit = function (e) {
      e.preventDefault(); if (st.busy) return;
      var title = f.querySelector('#gcTtl').value.trim(), text = f.querySelector('#gcTxt').value.trim();
      if (title.length < 2) return toast('請填寫問題標題（至少 2 個字）');
      if (text.length < 5) return toast('請描述遇到的問題（至少 5 個字）');
      if (/密碼|password|passwd/i.test(title + text) && !confirm('回報內容裡好像有「密碼」。\nGM 不需要你的密碼，請不要把密碼寫在回報裡。\n\n確定內容沒有密碼，要送出嗎？')) return;
      var btn = f.querySelector('.gc-send'); st.busy = true; btn.disabled = true; btn.textContent = '送出中…';
      api('tkNew', { cat: cat.value, title: title, text: text, img: st.img }).then(function (j) { st.busy = false; st.list = null; paintNew(j.id); })
        .catch(function (err) { st.busy = false; btn.disabled = false; btn.textContent = '送出回報'; toast('⚠️ ' + err.message); });
    };
  }
  function bindPick(inp, prev, set) {
    inp.onchange = function () {
      var file = inp.files && inp.files[0]; inp.value = ''; if (!file) return;
      prev.innerHTML = '<span class="gc-hint">處理圖片中…</span>';
      shrink(file).then(function (u) {
        set(u);
        prev.innerHTML = '<img src="' + u + '" alt="附加的截圖"><button type="button" class="gc-rm" aria-label="移除截圖">✕</button>';
        prev.querySelector('.gc-rm').onclick = function () { set(''); prev.innerHTML = ''; };
      }).catch(function (e) { set(''); prev.innerHTML = ''; toast('⚠️ ' + e.message); });
    };
  }

  /* ---------- 我的回報 ---------- */
  function loadMine() {
    var b = $('.gc-body'); if (!st.list) b.innerHTML = '<p class="gc-wait">讀取中…</p>';
    return api('tkMine').then(function (j) {
      st.list = j.list || []; if (Array.isArray(j.gms)) { st.gms = j.gms; paintGm(); }
      st.n = st.list.reduce(function (s, x) { return s + (x.unread || 0); }, 0); paintBtn();
      if (st.tab !== 'mine') return;
      if (st.cur) { var x = st.list.filter(function (y) { return y.id === st.cur; })[0]; if (x) return thread(x); }
      paintMine();
    }).catch(function (e) { if (st.tab === 'mine') b.innerHTML = '<p class="gc-err">⚠️ ' + esc(e.message) + '</p>'; });
  }
  function paintMine() {
    var b = $('.gc-body'), L = st.list || [];
    b.innerHTML = L.length ? '<ul class="gc-list">' + L.map(function (x) {
      return '<li><button type="button" data-id="' + esc(x.id) + '" class="' + (x.unread ? 'new' : '') + '"><span class="gc-st ' + (STC[x.st] || '') + '">' + esc(x.st) + '</span>' +
        '<b>' + esc(x.title) + '</b><small>' + esc(x.catName || '') + '・' + esc(x.id) + '・' + tstr(x.up) + '</small>' + (x.unread ? '<i>' + x.unread + ' 則新回覆</i>' : '') + '</button></li>';
    }).join('') + '</ul>' : '<div class="gc-empty">' + OWL + '<p>你還沒有送出任何回報</p><button type="button" class="gc-btn gold">回報問題</button></div>';
    b.querySelectorAll('[data-id]').forEach(function (x) { x.onclick = function () { var t = st.list.filter(function (y) { return y.id === x.dataset.id; })[0]; if (t) thread(t); }; });
    var go = b.querySelector('.gc-empty .gc-btn'); if (go) go.onclick = function () { tab('new'); };
  }
  function thread(x) {
    st.cur = x.id; st.rimg = '';
    var b = $('.gc-body');
    b.innerHTML = '<div class="gc-thread"><div class="gc-row gc-thd"><button type="button" class="gc-btn gc-back">← 返回</button><span class="gc-st ' + (STC[x.st] || '') + '">' + esc(x.st) + '</span><b>' + esc(x.title) + '</b></div>' +
      '<p class="gc-hint">' + esc(x.catName || '') + '・編號 ' + esc(x.id) + '・建立 ' + tstr(x.at) + '</p>' +
      '<div class="gc-msgs">' + (x.msgs || []).map(function (m) {
        return '<div class="gc-m ' + (m.role === 'player' ? 'me' : m.role === 'gm' ? 'gm' : 'sys') + '"><small>' + (m.role === 'gm' ? BADGE : '') + esc(m.who) + '・' + tstr(m.at) + '</small><p>' + esc(m.text).replace(/\n/g, '<br>') +
          (m.img ? '<button type="button" class="gc-btn gc-see" data-mid="' + esc(m.id) + '">📷 查看截圖</button>' : '') + '</p></div>';
      }).join('') + '</div>' +
      '<form class="gc-reply"><textarea class="gc-in" rows="3" maxlength="1000" placeholder="' + (x.st === '已完成' ? '問題還沒解決？在這裡補充，GM 會再幫你看看' : '補充說明或回覆 GM') + '"></textarea>' +
      '<div class="gc-row"><label class="gc-btn gc-pick"><input type="file" accept="image/*" hidden>🖼 截圖</label><span class="gc-prev"></span><button type="submit" class="gc-btn gold gc-rsend">送出</button></div></form></div>';
    var ms = b.querySelector('.gc-msgs'); ms.scrollTop = ms.scrollHeight;
    b.querySelector('.gc-back').onclick = function () { st.cur = null; paintMine(); };
    b.querySelectorAll('.gc-see').forEach(function (s) {
      s.onclick = function () {
        s.disabled = true; s.textContent = '讀取中…';
        api('tkImg', { mid: s.dataset.mid }).then(function (j) { var im = document.createElement('img'); im.src = j.src; im.alt = '附加的截圖'; im.className = 'gc-pic'; im.onclick = function () { view(j.src); }; s.replaceWith(im); })
          .catch(function (e) { s.disabled = false; s.textContent = '📷 查看截圖'; toast('⚠️ ' + e.message); });
      };
    });
    var f = b.querySelector('.gc-reply');
    bindPick(f.querySelector('.gc-pick input'), f.querySelector('.gc-prev'), function (v) { st.rimg = v; });
    f.onsubmit = function (e) {
      e.preventDefault(); if (st.busy) return;
      var t = f.querySelector('textarea').value.trim(); if (!t) return toast('請輸入要補充的內容');
      if (/密碼|password|passwd/i.test(t) && !confirm('內容裡好像有「密碼」。GM 不需要你的密碼，確定要送出嗎？')) return;
      var btn = f.querySelector('.gc-rsend'); st.busy = true; btn.disabled = true;
      api('tkReply', { id: x.id, text: t, img: st.rimg }).then(function () { st.busy = false; toast('已送出，GM 會盡快回覆'); loadMine(); })
        .catch(function (err) { st.busy = false; btn.disabled = false; toast('⚠️ ' + err.message); });
    };
    if (x.unread) api('tkRead', { id: x.id }).then(function () {
      x.unread = 0; st.n = (st.list || []).reduce(function (s, y) { return s + (y.unread || 0); }, 0); paintBtn();
      try { localStorage.setItem('zodiac_tkn_' + me(), String(st.n)); } catch (e) { }
    }).catch(function () { });
  }
  function view(src) {
    var v = document.createElement('div'); v.className = 'gc-view'; v.innerHTML = '<img src="' + src + '" alt="截圖">';
    v.onclick = function () { v.remove(); }; document.body.appendChild(v);
  }

  /* ---------- 啟動 ---------- */
  function boot() {
    var b = document.getElementById('gcSide');
    if (b) b.addEventListener('click', function (e) { if (document.body.classList.contains('editing')) return; e.preventDefault(); e.stopImmediatePropagation(); open(); }, true);
    paintBtn(); poll();
    setInterval(function () { paintBtn(); poll(); }, 30000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.ZGmContact = { open: open, feed: feed, reset: function () { st = { tab: 'new', list: null, cur: null, img: '', rimg: '', n: 0, gmN: 0, gms: [], busy: false }; close(); paintBtn(); }, refresh: poll };
})();
