/* 星語魔法學院：星辰交易所（玩家之間用金幣買賣道具、素材和重複卡）
   買賣都由雲端後台確認（mktInfo、mktSell、mktBuy、mktCancel、mktDecline、mktWant、mktWantCancel、mktFill、mktPrice、mktClaim）：
   上架、賣給求購時連同存檔一起送，雲端從雲端存檔扣掉物品；買到的物品和賣出的金幣先放進交易信箱，領取時雲端寫進存檔再同步回遊戲。
   求購時雲端先把金幣扣下來保管；好友交易＝只有指定好友看得到的上架。收藏存在 zodiac_mktfav_<帳號>（跟著存檔上傳）。
   畫面以 1920×1080 設計，依視窗大小縮放。 */
(function () {
  'use strict';
  var A = function () { return window.ASTRA || {}; };
  var CG = function () { return window.CG || {}; };
  var CATS = [['all', '全部商品', '🌟'], ['fav', '我的收藏', '★'], ['經驗書', '經驗書', '📗'], ['強化素材', '強化素材', '💠'], ['升星道具', '升星道具', '⭐'], ['進化素材', '進化素材', '🔮'], ['屬性素材', '屬性素材', '🔥'], ['角色專屬素材', '角色專屬素材', '🎖'], ['重複卡', '重複卡', '🃏']];
  var TABS = [['market', '交易市場'], ['want', '求購委託'], ['friend', '好友交易'], ['stall', '我的攤位'], ['box', '交易信箱'], ['hist', '交易紀錄']];
  var PER = 12;
  var st = fresh();
  var ov = null, lastBadge = 0;

  function fresh() { return { tab: 'market', cat: 'all', q: '', sort: 'new', page: 0, info: null, busy: false, err: '', fav: null }; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel) { return ov ? ov.querySelector(sel) : null; }
  function toast(t) { if (A().toast) A().toast(t); }
  function fmt(n) { return (+n || 0).toLocaleString('en-US'); }
  function cloudOn() { return !!(A().cloud && A().cloud.on); }
  function api(action, data) { return A().cloud.api(action, data).then(function (j) { if (!j || !j.success) { var e = new Error((j && j.message) || '雲端沒有回應，請稍後再試'); e.changed = !!(j && j.changed); e.server = true; throw e; } return j; }); }
  function coin() { try { return A().wallet.get().starCoin || 0; } catch (e) { return 0; } }
  function item(key) { var it = CG().mktItem && CG().mktItem(key); return it || { key: key, zh: key, en: '', rar: 'N', cat: '', img: '', desc: '' }; }
  function ruleKey(key) { return /^ex:/.test(key) ? 'ex' : /^dup:/.test(key) ? 'dup_' + item(key).rar : key; }
  function rule(key) { var r = (st.info && st.info.rules) || {}; return r[ruleKey(key)] || { ok: false, ref: 0, min: 0, max: 0 }; }
  function have(key) { return CG().mktCount ? CG().mktCount(key) : 0; }
  function ago(t) { var d = (Date.now() - t) / 6e4; return d < 1 ? '剛剛' : d < 60 ? Math.floor(d) + ' 分鐘前' : d < 1440 ? Math.floor(d / 60) + ' 小時前' : Math.floor(d / 1440) + ' 天前'; }
  function when(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function pic(it, cls) { return '<span class="mk-pic rr-' + esc(it.rar) + ' ' + (cls || '') + '">' + (it.img ? '<img alt="" src="' + esc(it.img) + '"' + (it.face ? ' class="face"' : '') + '>' : '') + '</span>'; }
  function txid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  /* ----- 收藏（存在玩家自己的存檔裡） ----- */
  function favKey() { var u = A().user ? A().user() : ''; return u ? 'zodiac_mktfav_' + u : ''; }
  function favs() {
    if (!st.fav) { st.fav = []; try { var k = favKey(), v = k && JSON.parse(localStorage.getItem(k) || '[]'); if (Array.isArray(v)) st.fav = v.map(String).slice(0, 200); } catch (e) { } }
    return st.fav;
  }
  function isFav(key) { return favs().indexOf(key) >= 0; }
  function toggleFav(key) {
    var f = favs(), i = f.indexOf(key); if (i >= 0) f.splice(i, 1); else f.unshift(key);
    try { var k = favKey(); if (k) localStorage.setItem(k, JSON.stringify(f)); } catch (e) { }
    toast(i >= 0 ? '已取消收藏：' + item(key).zh : '★ 已收藏：' + item(key).zh);
  }

  /* ----- 首頁紅點：交易信箱還沒領的數量＋好友送來的交易 ----- */
  function badge(n) {
    if (n != null) lastBadge = +n || 0;
    var el = document.getElementById('marketDot'); if (!el) return;
    el.textContent = lastBadge > 99 ? '99+' : lastBadge; el.hidden = !lastBadge;
  }

  /* ----- 畫面 ----- */
  function build() {
    ov = document.createElement('div'); ov.className = 'mk-ov'; ov.id = 'mkOv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '星辰交易所');
    ov.innerHTML = '<div class="mk-stage"><div class="mk-hall">' +
      '<div class="mk-head"><img src="assets/cg/nav-shop.png" alt=""><h2>星辰交易所<small>Astral Exchange</small></h2>' +
      '<label class="mk-search"><span>🔍</span><input class="mk-q" type="search" placeholder="搜尋商品（中文或英文）" maxlength="30"></label>' +
      '<select class="mk-sort" aria-label="排序"><option value="new">最新上架</option><option value="low">價格由低到高</option><option value="high">價格由高到低</option></select>' +
      '<span class="mk-coin"><img src="assets/cg/icon-coin.png" alt="金幣"><b></b></span>' +
      '<button type="button" class="mk-x" aria-label="返回學院">✕</button></div>' +
      '<div class="mk-cats"></div><div class="mk-main"></div><div class="mk-tabs"></div></div><div class="mk-pop" hidden></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', onClick);
    ov.addEventListener('input', function (e) {
      if (e.target.classList.contains('mk-q')) { st.q = e.target.value.trim().toLowerCase(); st.page = 0; paintMain(); }
      if (e.target.classList.contains('mk-wq')) paintWantPick();
      if (e.target.classList.contains('mk-sq')) paintSellPick();
      if (e.target.closest('.mk-sellform')) paintSellCalc();
      if (e.target.closest('.mk-wantform')) paintWantCalc();
    });
    ov.addEventListener('change', function (e) {
      if (e.target.classList.contains('mk-sort')) { st.sort = e.target.value; st.page = 0; paintMain(); }
      if (e.target.classList.contains('mk-sto')) paintSellCalc();
    });
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!$('.mk-pop').hidden) closePop(); else close(); } });
    ov.addEventListener('mousemove', chartHover);
    window.addEventListener('resize', scale);
  }
  function scale() { if (ov) ov.style.setProperty('--mk-sc', Math.min(window.innerWidth / 1920, window.innerHeight / 1080, 2 / 3)); }

  function listTab() { return st.tab === 'market' || st.tab === 'want'; }
  function paint() {
    if (!ov) return;
    $('.mk-coin b').textContent = fmt(coin());
    $('.mk-cats').innerHTML = listTab() ? CATS.map(function (c) { return '<button type="button" data-cat="' + c[0] + '"' + (st.cat === c[0] ? ' class="on"' : '') + '><i>' + c[2] + '</i>' + c[1] + '</button>'; }).join('') : stallSide();
    var I = st.info;
    $('.mk-tabs').innerHTML = TABS.map(function (t) {
      var n = !I ? 0 : t[0] === 'box' ? I.box.length : t[0] === 'friend' ? I.offers.length : t[0] === 'stall' ? I.mine.length : t[0] === 'want' ? I.myWants.length : 0;
      var red = t[0] === 'box' || t[0] === 'friend';
      return '<button type="button" data-tab="' + t[0] + '"' + (st.tab === t[0] ? ' class="on"' : '') + '>' + t[1] + (n ? '<i' + (red ? '' : ' class="soft"') + '>' + n + '</i>' : '') + '</button>';
    }).join('');
    $('.mk-search').hidden = !listTab(); $('.mk-sort').hidden = st.tab !== 'market';
    paintMain();
  }
  function note() { // 交易所關閉、被停權、背包待審核時的提醒
    var c = st.info && st.info.cfg; if (!c) return '';
    var t = !c.on ? '🛠 星辰交易所目前暫停開放，只能領取交易信箱。' : c.ban ? '⛔ 老師暫停了你的交易功能，有問題請問老師。' : c.review === '待審核' ? '⏳ 你的背包最近一次增加很多道具，老師確認前暫時不能上架或賣出（還是可以購買）。' : c.review ? '⛔ 老師暫停了你的上架功能。' : '';
    return t ? '<p class="mk-note">' + t + '</p>' : '';
  }
  function paintMain() {
    var m = $('.mk-main'); if (!m) return;
    if (!st.info) { m.innerHTML = '<p class="mk-empty">' + (st.err ? '⚠️ ' + esc(st.err) + '<br><button type="button" class="mk-btn" data-act="reload">再試一次</button>' : '🔮 讀取交易所中…') + '</p>'; return; }
    m.innerHTML = note() + ({ market: marketHtml, want: wantHtml, friend: friendHtml, stall: stallHtml, box: boxHtml, hist: histHtml }[st.tab] || marketHtml)();
  }

  /* ----- 商品卡 ----- */
  function filt(L, who) {
    var q = st.q;
    return L.filter(function (x) {
      var it = item(x.key);
      if (st.cat === 'fav') { if (!isFav(x.key)) return false; } else if (st.cat !== 'all' && it.cat !== st.cat) return false;
      return !q || (it.zh + ' ' + it.en + ' ' + (x[who] || '')).toLowerCase().indexOf(q) >= 0;
    });
  }
  // mode：buy 市場、mine 我的攤位、offer 好友送來的、want 同學的求購、mywant 我的求購
  function card(x, mode) {
    var it = item(x.key), avg = st.info.avg[x.key], r = rule(x.key), isW = mode === 'want' || mode === 'mywant';
    if (mode === 'buy' && x.mine) mode = 'mymkt'; // 市場上自己上架的商品：看得到，但不能自己買
    var who = mode === 'mymkt' ? '⭐ 我上架的・' + ago(x.at) + '上架' : mode === 'mine' ? (x.to ? '🤝 給好友 ' + esc(x.to) : ago(x.at) + '上架') : mode === 'mywant' ? ago(x.at) + '發布' : (isW ? '求購：' + esc(x.buyer) : '賣家：' + esc(x.seller)) + (x.cls ? '（' + esc(x.cls) + '）' : '');
    var btn = mode === 'mine' ? '<button type="button" class="mk-btn ghost" data-act="cancel" data-id="' + esc(x.id) + '">' + (x.to ? '收回' : '取消販售') + '</button>'
      : mode === 'offer' ? '<span class="mk-two"><button type="button" class="mk-btn ghost" data-act="decline" data-id="' + esc(x.id) + '">拒絕</button><button type="button" class="mk-btn" data-act="buy" data-id="' + esc(x.id) + '">購買</button></span>'
      : mode === 'want' ? '<button type="button" class="mk-btn" data-act="fill" data-id="' + esc(x.id) + '"' + (have(x.key) ? '' : ' disabled title="背包裡沒有這個物品"') + '>' + (have(x.key) ? '賣給他（背包 ' + have(x.key) + '）' : '背包裡沒有') + '</button>'
      : mode === 'mymkt' ? '<button type="button" class="mk-btn ghost" data-act="cancel" data-id="' + esc(x.id) + '">取消販售</button>'
      : mode === 'mywant' ? '<button type="button" class="mk-btn ghost" data-act="wcancel" data-id="' + esc(x.id) + '">取消求購</button>'
      : '<button type="button" class="mk-btn" data-act="buy" data-id="' + esc(x.id) + '">購買</button>';
    return '<div class="mk-card rr-' + esc(it.rar) + (isW ? ' want' : '') + (mode === 'offer' ? ' offer' : '') + (mode === 'mymkt' ? ' mymkt' : '') + '">' + pic(it) + '<span class="mk-rar">' + esc(it.rar) + '</span>' +
      '<span class="mk-ic"><button type="button" class="mk-icb" data-act="price" data-key="' + esc(x.key) + '" title="行情" aria-label="看行情">📈</button>' +
      '<button type="button" class="mk-icb' + (isFav(x.key) ? ' on' : '') + '" data-act="fav" data-key="' + esc(x.key) + '" title="收藏" aria-label="收藏">' + (isFav(x.key) ? '★' : '☆') + '</button></span>' +
      '<b class="mk-nm" title="' + esc(it.zh) + '">' + esc(it.zh) + '</b><small class="mk-en">' + esc(it.en) + '</small>' +
      '<span class="mk-qty">' + (isW ? '還要 ×' + x.n : '剩 ×' + x.n) + (x.n0 > x.n ? '<em>（已' + (isW ? '買到 ' : '賣 ') + (x.n0 - x.n) + '）</em>' : '') + '</span>' +
      '<span class="mk-price">' + (isW ? '<small>出價</small>' : '') + '<img src="assets/cg/icon-coin.png" alt="">' + fmt(x.price) + '<small>／個</small></span>' +
      '<small class="mk-ref">' + (avg ? '近期成交 ' + fmt(avg) : '參考價 ' + fmt(r.ref)) + '・' + who + '</small>' + btn + '</div>';
  }
  function grid(L, mode) { return '<div class="mk-grid">' + L.map(function (x) { return card(x, mode); }).join('') + '</div>'; }
  function pager(pages) {
    if (pages < 2) return '';
    return '<span class="mk-pager"><button type="button" class="mk-btn ghost" data-act="page" data-d="-1"' + (st.page ? '' : ' disabled') + ' aria-label="上一頁">◀</button><span>第 ' + (st.page + 1) + ' / ' + pages + ' 頁</span><button type="button" class="mk-btn ghost" data-act="page" data-d="1"' + (st.page < pages - 1 ? '' : ' disabled') + ' aria-label="下一頁">▶</button></span>';
  }
  function paged(L) { var pages = Math.max(1, Math.ceil(L.length / PER)); st.page = Math.max(0, Math.min(st.page, pages - 1)); return { pages: pages, L: L.slice(st.page * PER, st.page * PER + PER) }; }
  function scopeTxt() { var c = st.info.cfg; return c.scope === 'class' ? '只看得到同班同學（' + esc(c.cls || '你還沒有班級') + '）' : '全校同學'; }

  /* ----- 交易市場 ----- */
  function marketHtml() {
    var L = filt(st.info.list.concat(st.info.mine.filter(function (x) { return !x.to; })), 'seller'); // 自己上架的也顯示在市場上（同學看到的就是這樣）
    if (st.sort === 'new' || !st.sort) L.sort(function (a, b) { return b.at - a.at; });
    if (st.sort === 'low') L.sort(function (a, b) { return a.price - b.price || b.at - a.at; });
    else if (st.sort === 'high') L.sort(function (a, b) { return b.price - a.price || b.at - a.at; });
    if (!L.length) return '<p class="mk-sub">' + scopeTxt() + '上架的商品</p><p class="mk-empty">' + (st.cat === 'fav' ? (favs().length ? '收藏的物品現在沒有人在賣。<br><small>可以到「求購委託」發布求購，等同學賣給你。</small>' : '還沒有收藏。<br><small>按商品右上角的 ☆ 就能收藏。</small>') : st.info.list.length ? '找不到符合的商品，換個關鍵字或分類看看。' : '市場上還沒有商品。<br>到「我的攤位」把多的道具上架，讓同學來買吧！') + '</p>';
    var p = paged(L);
    return '<p class="mk-sub">' + scopeTxt() + '上架的商品・共 ' + L.length + ' 件・成交時賣家付 ' + st.info.cfg.fee + '% 手續費<button type="button" class="mk-link" data-act="reload">🔄 重新整理</button>' + pager(p.pages) + '</p>' + grid(p.L, 'buy');
  }

  /* ----- 求購委託 ----- */
  function wantHtml() {
    var I = st.info, c = I.cfg, mine = filt(I.myWants, 'buyer'), L = filt(I.wants, 'buyer'), p = paged(L);
    var can = !c.on || c.ban ? '' : I.myWants.length >= c.wantMax ? '同時最多 ' + c.wantMax + ' 筆求購' : c.daily && c.used >= c.daily ? '今天的交易次數已經到上限' : 'ok';
    return '<div class="mk-bar2"><button type="button" class="mk-btn big" data-act="want"' + (can === 'ok' ? '' : ' disabled') + '>＋ 發布求購</button><span class="mk-sub">' + (can && can !== 'ok' ? esc(can) : '想要的東西市場上沒有？發布求購，同學賣給你時就成交。發布時先付金幣給交易所保管，取消會退回。') + '</span></div>' +
      (I.myWants.length ? '<h4 class="mk-h4">我的求購（' + I.myWants.length + ' / ' + c.wantMax + '）</h4>' + (mine.length ? grid(mine, 'mywant') : '<p class="mk-sub">這個分類沒有你的求購。</p>') : '') +
      '<h4 class="mk-h4">同學的求購<small>' + scopeTxt() + '・賣給求購要先開攤位（掌握 ' + I.stalls[1][0] + ' 個單字）</small>' + pager(p.pages) + '</h4>' +
      (L.length ? grid(p.L, 'want') : '<p class="mk-empty">' + (I.wants.length ? '這個分類沒有求購。' : '目前沒有同學在求購。') + '</p>');
  }

  /* ----- 好友交易 ----- */
  function friendHtml() {
    var I = st.info, sent = I.mine.filter(function (x) { return x.to; }), ok = canSell();
    var top = I.friends.length ? '<div class="mk-bar2"><button type="button" class="mk-btn big" data-act="sell" data-to="1"' + (ok === 'ok' ? '' : ' disabled') + '>🤝 送交易給好友</button><span class="mk-sub">' + (ok && ok !== 'ok' ? esc(ok) : '指定一位好友，只有他看得到、買得到。價格範圍和手續費跟一般交易一樣。') + '</span></div>'
      : '<p class="mk-note">還沒有好友。先到首頁的「星語通訊錄」加好友，就能和好友交易。</p>';
    return top + '<h4 class="mk-h4">好友送給我的交易</h4>' + (I.offers.length ? grid(I.offers, 'offer') : '<p class="mk-sub">目前沒有。好友送交易給你時，首頁的交易所按鈕會出現紅點。</p>') +
      '<h4 class="mk-h4">我送給好友的交易</h4>' + (sent.length ? grid(sent, 'mine') : '<p class="mk-sub">目前沒有。</p>');
  }

  /* ----- 我的攤位 ----- */
  function stallSide() {
    var s = st.info && st.info.stall; if (!s) return '';
    var pct = s.next ? Math.min(100, Math.round(s.words / s.next * 100)) : 100;
    return '<div class="mk-stall"><span class="mk-lv">Lv.' + s.lv + '</span><b>' + esc(s.name) + '</b>' +
      '<p>上架格數 <em>' + st.info.mine.length + ' / ' + s.slots + '</em></p><p>掌握單字 <em>' + s.words + '</em> 個</p>' +
      (s.next ? '<div class="mk-bar"><i style="width:' + pct + '%"></i></div><small>再掌握 ' + Math.max(0, s.next - s.words) + ' 個單字升級為「' + esc(s.nextName) + '」</small>' : '<small>已經是最高等級的攤位！</small>') +
      (s.fixed ? '<small>（老師指定的攤位等級）</small>' : '') +
      '<small class="mk-how">「掌握」＝在單字冒險裡答對過的單字（答對 1 次就算）。</small>' +
      '<small>今天交易次數 ' + st.info.cfg.used + (st.info.cfg.daily ? ' / ' + st.info.cfg.daily : '') + '</small></div>';
  }
  function canSell() {
    var c = st.info.cfg, s = st.info.stall;
    if (!c.on || c.ban || c.review) return '';
    if (!s.slots) return '掌握 ' + st.info.stalls[1][0] + ' 個單字就能開攤位，去單字冒險練習吧！';
    if (st.info.mine.length >= s.slots) return '攤位已經放滿了';
    if (c.daily && c.used >= c.daily) return '今天的交易次數已經到上限';
    return 'ok';
  }
  function stallHtml() {
    var ok = canSell();
    return '<div class="mk-bar2"><button type="button" class="mk-btn big" data-act="sell"' + (ok === 'ok' ? '' : ' disabled') + '>＋ 上架物品</button>' + (ok && ok !== 'ok' ? '<span class="mk-sub">' + esc(ok) + '</span>' : '<span class="mk-sub">上架後物品會交給交易所保管，取消販售會退回交易信箱。</span>') + '</div>' +
      (st.info.mine.length ? grid(st.info.mine, 'mine') : '<p class="mk-empty">攤位上還沒有商品。</p>');
  }

  /* ----- 交易信箱、交易紀錄 ----- */
  function boxHtml() {
    var B = st.info.box;
    if (!B.length) return '<p class="mk-empty">📭 交易信箱是空的。<br>買到的物品、賣出的金幣、退回的物品和金幣都會放在這裡。</p>';
    return '<div class="mk-bar2"><button type="button" class="mk-btn big" data-act="claim">🎁 全部領取</button><span class="mk-sub">共 ' + B.length + ' 件</span></div><div class="mk-list">' + B.map(function (m) {
      var it = item(m.key);
      return '<div class="mk-row">' + (m.kind === 'coin' ? '<span class="mk-pic coin"><img alt="" src="assets/cg/icon-coin.png"></span>' : pic(it)) +
        '<div class="mk-rt"><b>' + (m.kind === 'coin' ? '金幣 +' + fmt(m.n) : esc(it.zh) + ' ×' + m.n) + '</b><small>' + (m.kind === 'coin' ? '「' + esc(it.zh) + '」' : '') + esc(m.note) + '・' + when(m.at) + '</small></div></div>';
    }).join('') + '</div>';
  }
  function histHtml() {
    var H = st.info.hist;
    if (!H.length) return '<p class="mk-empty">還沒有交易紀錄。</p>';
    return '<table class="mk-table"><thead><tr><th>時間</th><th>買／賣</th><th>物品</th><th>數量</th><th>單價</th><th>總額</th><th>對象</th></tr></thead><tbody>' + H.map(function (t) {
      var it = item(t.key), sell = t.side === 'sell';
      return '<tr><td>' + when(t.at) + '</td><td><em class="' + t.side + '">' + (sell ? '賣出' : '買入') + '</em>' + (t.want ? '<small>求購</small>' : '') + '</td><td>' + esc(it.zh) + '</td><td>' + t.n + '</td><td>' + fmt(t.price) + '</td><td>' + (sell ? '+' + fmt(t.inc) + '<small>（手續費 ' + fmt(t.fee) + '）</small>' : '−' + fmt(t.total)) + '</td><td>' + esc(t.who) + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  /* ----- 彈出視窗 ----- */
  function pop(html) { var p = $('.mk-pop'); p.innerHTML = '<div class="mk-pbox">' + html + '</div>'; p.hidden = false; var f = p.querySelector('input, .mk-btn'); if (f) f.focus(); }
  function closePop() { $('.mk-pop').hidden = true; st.pick = null; st.wpick = null; st.back = null; }
  function find(id) { var I = st.info; return I.list.concat(I.mine, I.offers).filter(function (x) { return x.id === id; })[0]; }
  function findW(id) { var I = st.info; return I.wants.concat(I.myWants).filter(function (x) { return x.id === id; })[0]; }
  function cardState(key) { // 重複卡：說明買到後會怎樣
    if (!/^dup:/.test(key) || !CG().mktCard) return null;
    var c = CG().mktCard(key);
    return c.full ? { bad: true, t: '你的這個角色已經 10★ 滿星，用不到重複卡。' } : c.own ? { t: '你已經有這個角色（' + c.star + '★），重複卡可以用來升星（目前持有 ' + c.dup + ' 張）。' } : { t: '你還沒有這個角色：買到的第一張會變成角色卡（Lv.1），其餘的當作重複卡。' };
  }
  function buyPop(id) {
    var x = find(id); if (!x) return;
    var c = st.info.cfg; if (!c.on || c.ban) return toast(!c.on ? '星辰交易所目前暫停開放' : '老師暫停了你的交易功能');
    var it = item(x.key), cs = cardState(x.key); st.buy = { id: id, q: 1, bad: !!(cs && cs.bad) };
    pop('<h3>' + (x.to ? '好友交易' : '購買商品') + '</h3><div class="mk-pitem">' + pic(it, 'big') + '<div><b>' + esc(it.zh) + '</b><small>' + esc(it.en) + '</small><p>' + esc(it.desc) + '</p><small>賣家：' + esc(x.seller) + '・剩 ' + x.n + ' 個</small></div></div>' +
      (cs ? '<p class="mk-cs' + (cs.bad ? ' bad' : '') + '">🃏 ' + esc(cs.t) + '</p>' : '') +
      '<div class="mk-qrow">數量<button type="button" class="mk-btn ghost" data-act="bq" data-d="-1">−</button><b class="mk-bqn">1</b><button type="button" class="mk-btn ghost" data-act="bq" data-d="1">＋</button><button type="button" class="mk-btn ghost" data-act="bq" data-d="max">最多</button></div>' +
      '<p class="mk-total"></p><div class="mk-pact"><button type="button" class="mk-btn ghost mk-left" data-act="price" data-key="' + esc(x.key) + '" data-back="buy">📈 看行情</button><button type="button" class="mk-btn ghost" data-act="close-pop">取消</button><button type="button" class="mk-btn" data-act="buy-go">確認購買</button></div>');
    paintBuy();
  }
  function paintBuy() {
    var x = find(st.buy.id); if (!x) return closePop();
    var total = x.price * st.buy.q, hv = coin();
    $('.mk-bqn').textContent = st.buy.q;
    $('.mk-total').innerHTML = '總共 <b>' + fmt(total) + '</b> 金幣（你有 ' + fmt(hv) + '）' + (total > hv ? '<em>金幣不足</em>' : '');
    $('[data-act=buy-go]').disabled = total > hv || st.busy || st.buy.bad;
  }
  function sellPop(toFriend) {
    var own = (CG().mktOwned ? CG().mktOwned() : []).filter(function (o) { return rule(o.key).ok && item(o.key).zh !== o.key; });
    if (!own.length) return pop('<h3>上架物品</h3><p class="mk-empty">背包裡沒有可以交易的道具或素材。<br><small>可以交易：經驗書、強化素材、升星道具、進化素材、屬性素材、角色專屬素材、重複卡（限定道具、星願券、星鑽、改名卡、戰鬥道具和已經練過的角色卡不能交易）</small></p><div class="mk-pact"><button type="button" class="mk-btn ghost" data-act="close-pop">關閉</button></div>');
    st.pick = null; st.toFriend = !!toFriend; st.own = own; st.scat = 'all';
    var cnt = {}; own.forEach(function (o) { var c = item(o.key).cat; cnt[c] = (cnt[c] || 0) + 1; });
    var cats = CATS.filter(function (c) { return c[0] === 'all' || cnt[c[0]]; }); // 只列背包裡有的分類
    pop('<h3>' + (toFriend ? '送交易給好友' : '上架物品') + '</h3><p class="mk-sub">1. 選擇要賣的物品（共 ' + own.length + ' 種）</p>' +
      '<div class="mk-wbar">' + cats.map(function (c) { return '<button type="button" class="mk-chip' + (c[0] === 'all' ? ' on' : '') + '" data-act="scat" data-cat="' + c[0] + '">' + c[2] + ' ' + c[1] + ' <small>' + (c[0] === 'all' ? own.length : cnt[c[0]]) + '</small></button>'; }).join('') +
      '<input class="mk-sq" type="search" placeholder="🔍 搜尋名稱" maxlength="20"></div>' +
      '<div class="mk-own mk-scroll mk-sown"></div><div class="mk-sellform"><p class="mk-pickhint">👆 先在上面點一個要賣的物品</p></div>');
    paintSellPick();
  }
  function paintSellPick() {
    var q = (($('.mk-sq') || {}).value || '').trim().toLowerCase();
    var L = (st.own || []).filter(function (o) { var it = item(o.key); return (st.scat === 'all' || it.cat === st.scat) && (!q || (it.zh + ' ' + it.en).toLowerCase().indexOf(q) >= 0); });
    ov.querySelectorAll('[data-act=scat]').forEach(function (b) { b.classList.toggle('on', b.dataset.cat === st.scat); });
    $('.mk-sown').innerHTML = L.length ? L.map(function (o) {
      var it = item(o.key); return '<button type="button" class="mk-ownb rr-' + esc(it.rar) + (st.pick === o.key ? ' on' : '') + '" data-act="pick" data-key="' + esc(o.key) + '" title="' + esc(it.zh) + '">' + pic(it) + '<b>' + esc(it.zh) + '</b><i>×' + o.n + '</i></button>';
    }).join('') : '<p class="mk-sub">找不到符合的物品。</p>';
  }
  function pickItem(key) {
    st.pick = key; ov.querySelectorAll('.mk-ownb').forEach(function (b) { b.classList.toggle('on', b.dataset.key === key); });
    var it = item(key), r = rule(key), hv = have(key), avg = st.info.avg[key], def = avg && avg >= r.min && avg <= r.max ? avg : r.ref, F = st.info.friends;
    $('.mk-sellform').innerHTML = '<p class="mk-sub">2. 設定數量和單價（' + esc(it.zh) + '，背包有 ' + hv + ' 個）</p>' +
      '<div class="mk-form"><label>數量<span class="mk-nrow"><input class="mk-sn" type="number" min="1" max="' + hv + '" value="1"><button type="button" class="mk-btn ghost" data-act="sq-n" data-d="-1">−</button><button type="button" class="mk-btn ghost" data-act="sq-n" data-d="1">＋</button><button type="button" class="mk-btn ghost" data-act="sq-n" data-d="max">全部</button></span></label>' +
      '<label>單價（金幣）<input class="mk-sp" type="number" min="' + r.min + '" max="' + r.max + '" value="' + def + '"></label>' +
      '<label>賣給<select class="mk-sto">' + (st.toFriend ? '' : '<option value="">所有人（放在市場）</option>') + F.map(function (f) { return '<option value="' + esc(f.sid) + '">🤝 好友：' + esc(f.name) + '</option>'; }).join('') + '</select></label>' +
      '<small>可以設定 ' + fmt(r.min) + '～' + fmt(r.max) + '・參考價 ' + fmt(r.ref) + (avg ? '・近期成交 ' + fmt(avg) : '') + (F.length ? '' : '・加了好友就能指定賣給好友') + '</small></div>' +
      '<p class="mk-total mk-calc"></p><div class="mk-pact"><button type="button" class="mk-btn ghost mk-left" data-act="price" data-key="' + esc(key) + '" data-back="sell">📈 看行情</button><button type="button" class="mk-btn ghost" data-act="close-pop">取消</button><button type="button" class="mk-btn" data-act="sell-go">確認上架</button></div>';
    if (st.toFriend && st.preTo && $('.mk-sto')) $('.mk-sto').value = st.preTo;
    paintSellCalc();
    var sf = $('.mk-sellform'); if (sf && sf.scrollIntoView) try { sf.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { } // 選好物品：表單一定看得到
  }
  function sellVals() { return { n: Math.round(+$('.mk-sn').value || 0), p: Math.round(+$('.mk-sp').value || 0), to: $('.mk-sto') ? $('.mk-sto').value : '' }; }
  function paintSellCalc() {
    if (!st.pick || !$('.mk-calc')) return;
    var v = sellVals(), r = rule(st.pick), hv = have(st.pick), fee = Math.floor(v.n * v.p * st.info.cfg.fee / 100), bad = '';
    if (!(v.n >= 1 && v.n <= hv)) bad = '數量要在 1～' + hv + ' 之間'; else if (v.p < r.min || v.p > r.max) bad = '單價要在 ' + fmt(r.min) + '～' + fmt(r.max) + ' 之間'; else if (st.toFriend && !v.to) bad = '請選擇好友';
    $('.mk-calc').innerHTML = bad ? '<em>' + bad + '</em>' : '全部賣出：' + fmt(v.n * v.p) + ' − 手續費 ' + fmt(fee) + '（' + st.info.cfg.fee + '%）＝ 預計收入 <b>' + fmt(v.n * v.p - fee) + '</b> 金幣';
    var b = $('[data-act=sell-go]'); b.disabled = !!bad || st.busy; if (!st.busy) b.textContent = v.to ? '送給好友' : '確認上架';
  }
  /* 求購：選物品（全部可交易的物品）→ 數量、單價 */
  function wantPop() {
    st.wpick = null; st.wcat = 'all';
    pop('<h3>發布求購</h3><p class="mk-sub">1. 選擇想買的物品</p><div class="mk-wbar">' + CATS.filter(function (c) { return c[0] !== 'fav'; }).map(function (c) { return '<button type="button" class="mk-chip' + (c[0] === 'all' ? ' on' : '') + '" data-act="wcat" data-cat="' + c[0] + '">' + c[2] + ' ' + c[1] + '</button>'; }).join('') +
      '<input class="mk-wq" type="search" placeholder="🔍 搜尋" maxlength="20"></div><div class="mk-own mk-scroll mk-wown"></div><div class="mk-wantform"></div>');
    paintWantPick();
  }
  function paintWantPick() {
    var q = ($('.mk-wq') || {}).value || ''; q = q.trim().toLowerCase();
    var L = (CG().mktAll ? CG().mktAll() : []).filter(function (k) {
      var it = item(k); if (!rule(k).ok || it.zh === k) return false;
      if (st.wcat !== 'all' && it.cat !== st.wcat) return false;
      return !q || (it.zh + ' ' + it.en).toLowerCase().indexOf(q) >= 0;
    });
    ov.querySelectorAll('[data-act=wcat]').forEach(function (b) { b.classList.toggle('on', b.dataset.cat === st.wcat); });
    $('.mk-wown').innerHTML = L.length ? L.map(function (k) { var it = item(k); return '<button type="button" class="mk-ownb rr-' + esc(it.rar) + (st.wpick === k ? ' on' : '') + '" data-act="wpick" data-key="' + esc(k) + '" title="' + esc(it.zh) + '">' + pic(it) + '<b>' + esc(it.zh) + '</b>' + (isFav(k) ? '<i>★</i>' : '') + '</button>'; }).join('') : '<p class="mk-sub">找不到符合的物品。</p>';
  }
  function wantPick(key) {
    st.wpick = key; ov.querySelectorAll('.mk-wown .mk-ownb').forEach(function (b) { b.classList.toggle('on', b.dataset.key === key); });
    var it = item(key), r = rule(key), avg = st.info.avg[key], def = avg && avg >= r.min && avg <= r.max ? avg : r.ref, cs = cardState(key);
    $('.mk-wantform').innerHTML = '<p class="mk-sub">2. 設定數量和出價（' + esc(it.zh) + '）</p>' + (cs ? '<p class="mk-cs' + (cs.bad ? ' bad' : '') + '">🃏 ' + esc(cs.t) + '</p>' : '') +
      '<div class="mk-form"><label>數量<input class="mk-wn" type="number" min="1" max="99" value="1"></label>' +
      '<label>每個出價（金幣）<input class="mk-wp" type="number" min="' + r.min + '" max="' + r.max + '" value="' + def + '"></label>' +
      '<small>可以出價 ' + fmt(r.min) + '～' + fmt(r.max) + '・參考價 ' + fmt(r.ref) + (avg ? '・近期成交 ' + fmt(avg) : '') + '</small></div>' +
      '<p class="mk-total mk-wcalc"></p><div class="mk-pact"><button type="button" class="mk-btn ghost mk-left" data-act="price" data-key="' + esc(key) + '" data-back="want">📈 看行情</button><button type="button" class="mk-btn ghost" data-act="close-pop">取消</button><button type="button" class="mk-btn" data-act="want-go">確認求購</button></div>';
    paintWantCalc();
  }
  function wantVals() { return { n: Math.round(+$('.mk-wn').value || 0), p: Math.round(+$('.mk-wp').value || 0) }; }
  function paintWantCalc() {
    if (!st.wpick || !$('.mk-wcalc')) return;
    var v = wantVals(), r = rule(st.wpick), total = v.n * v.p, hv = coin(), bad = '', cs = cardState(st.wpick);
    if (!(v.n >= 1 && v.n <= 99)) bad = '數量要在 1～99 之間'; else if (v.p < r.min || v.p > r.max) bad = '出價要在 ' + fmt(r.min) + '～' + fmt(r.max) + ' 之間'; else if (total > hv) bad = '金幣不足（需要 ' + fmt(total) + '，你有 ' + fmt(hv) + '）'; else if (cs && cs.bad) bad = '這個角色已經滿星，用不到重複卡';
    $('.mk-wcalc').innerHTML = bad ? '<em>' + bad + '</em>' : '先付 <b>' + fmt(total) + '</b> 金幣給交易所保管（你有 ' + fmt(hv) + '）。沒買到的部分取消時會退回。';
    $('[data-act=want-go]').disabled = !!bad || st.busy;
  }
  /* 賣給求購 */
  function fillPop(id) {
    var x = findW(id); if (!x) return;
    var c = st.info.cfg; if (!c.on || c.ban) return toast(!c.on ? '星辰交易所目前暫停開放' : '老師暫停了你的交易功能');
    if (c.review) return toast('你的背包還在等老師審核，暫時不能賣出');
    if (!st.info.stall.slots) return toast('掌握 ' + st.info.stalls[1][0] + ' 個單字開了攤位才能賣東西，去單字冒險練習吧！');
    var it = item(x.key); st.fill = { id: id, q: 1 };
    pop('<h3>賣給求購</h3><div class="mk-pitem">' + pic(it, 'big') + '<div><b>' + esc(it.zh) + '</b><small>' + esc(it.en) + '</small><p>' + esc(x.buyer) + ' 想用每個 <b>' + fmt(x.price) + '</b> 金幣買 ' + x.n + ' 個</p><small>你的背包有 ' + have(x.key) + ' 個</small></div></div>' +
      '<div class="mk-qrow">賣出數量<button type="button" class="mk-btn ghost" data-act="fq" data-d="-1">−</button><b class="mk-fqn">1</b><button type="button" class="mk-btn ghost" data-act="fq" data-d="1">＋</button><button type="button" class="mk-btn ghost" data-act="fq" data-d="max">最多</button></div>' +
      '<p class="mk-total mk-fcalc"></p><div class="mk-pact"><button type="button" class="mk-btn ghost" data-act="close-pop">取消</button><button type="button" class="mk-btn" data-act="fill-go">確認賣出</button></div>');
    paintFill();
  }
  function fillMax(x) { return Math.max(1, Math.min(x.n, have(x.key))); }
  function paintFill() {
    var x = findW(st.fill.id); if (!x) return closePop();
    var q = st.fill.q, total = q * x.price, fee = Math.floor(total * st.info.cfg.fee / 100);
    $('.mk-fqn').textContent = q;
    $('.mk-fcalc').innerHTML = '收入 ' + fmt(total) + ' − 手續費 ' + fmt(fee) + '（' + st.info.cfg.fee + '%）＝ <b>' + fmt(total - fee) + '</b> 金幣';
    $('[data-act=fill-go]').disabled = st.busy || q > have(x.key);
  }

  /* ----- 行情圖：最近 30 天每天的平均成交價（線）＋當天最低～最高（直條） ----- */
  function pricePop(key, back) {
    st.back = back || null; st.chart = null;
    var it = item(key);
    pop('<h3>📈 行情・' + esc(it.zh) + '</h3><div class="mk-chartbox"><p class="mk-sub">讀取中…</p></div><div class="mk-pact">' +
      (back ? '<button type="button" class="mk-btn ghost" data-act="back">← 返回</button>' : '') + '<button type="button" class="mk-btn ghost" data-act="close-pop">關閉</button></div>');
    api('mktPrice', { key: key }).then(function (j) { if (!$('.mk-chartbox')) return; $('.mk-chartbox').innerHTML = chartHtml(j); })
      .catch(function (e) { if ($('.mk-chartbox')) $('.mk-chartbox').innerHTML = '<p class="mk-sub">⚠️ ' + esc(e.message) + '</p>'; });
  }
  function chartHtml(j) {
    var r = j.rule || {}, D = j.days || [];
    var head = '<p class="mk-sub">參考價 ' + fmt(r.ref) + '・可以交易的價格 ' + fmt(r.min) + '～' + fmt(r.max) + ' 金幣</p>';
    if (!D.length) return head + '<p class="mk-empty">最近 30 天還沒有成交紀錄。</p>';
    var W = 880, H = 300, L = 70, R = 20, T = 18, B = 40, pw = W - L - R, ph = H - T - B;
    var day = function (s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); };
    var end = day(D[D.length - 1].d), now = new Date(), td = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()); end = Math.max(end, td);
    var start = end - 29 * 864e5;
    var lo = Math.min(r.min || Infinity, Math.min.apply(null, D.map(function (o) { return o.lo; }))), hi = Math.max(r.max || 0, Math.max.apply(null, D.map(function (o) { return o.hi; })));
    if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
    var x = function (s) { return L + (day(s) - start) / (29 * 864e5) * pw; }, y = function (v) { return T + (1 - (v - lo) / (hi - lo)) * ph; };
    var grid = '', i;
    for (i = 0; i <= 4; i++) { var v = Math.round(lo + (hi - lo) * i / 4), gy = y(v); grid += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + gy + '" y2="' + gy + '" class="g"/><text x="' + (L - 10) + '" y="' + (gy + 5) + '" text-anchor="end">' + fmt(v) + '</text>'; }
    var md = function (t) { var d = new Date(t); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate(); };
    [start, start + 14 * 864e5, end].forEach(function (t, k) { grid += '<text x="' + (L + (t - start) / (29 * 864e5) * pw) + '" y="' + (H - 12) + '" text-anchor="' + ['start', 'middle', 'end'][k] + '">' + md(t) + '</text>'; });
    var ref = r.ref ? '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(r.ref) + '" y2="' + y(r.ref) + '" class="ref"/><text x="' + (W - R) + '" y="' + (y(r.ref) - 6) + '" text-anchor="end" class="rt">參考價</text>' : '';
    var bars = D.map(function (o) { var bx = x(o.d), y1 = y(o.hi), y2 = y(o.lo); return '<rect x="' + (bx - 5) + '" y="' + y1 + '" width="10" height="' + Math.max(4, y2 - y1) + '" rx="4" class="band"/>'; }).join('');
    var line = D.length > 1 ? '<polyline class="ln" points="' + D.map(function (o) { return x(o.d) + ',' + y(o.avg); }).join(' ') + '"/>' : '';
    var dots = D.map(function (o) { return '<circle cx="' + x(o.d) + '" cy="' + y(o.avg) + '" r="5" class="dot"/>'; }).join('');
    st.chart = { pts: D.map(function (o) { return { x: x(o.d), y: y(o.avg), o: o }; }), W: W };
    var last = D[D.length - 1];
    return head + '<p class="mk-cnow">最近一天（' + last.d.slice(5).replace('-', '/') + '）平均 <b>' + fmt(last.avg) + '</b>・最低 ' + fmt(last.lo) + '・最高 ' + fmt(last.hi) + '・成交 ' + last.n + ' 個</p>' +
      '<div class="mk-chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="最近 30 天的成交價走勢">' + grid + ref + bars + line + dots + '<line class="cross" x1="0" x2="0" y1="' + T + '" y2="' + (T + ph) + '" hidden/></svg><div class="mk-tip" hidden></div></div>' +
      '<p class="mk-legend"><i class="l"></i>每天平均成交價　<i class="b"></i>當天最低～最高價</p>' +
      '<table class="mk-table mk-rtable"><thead><tr><th>最近成交</th><th>數量</th><th>單價</th></tr></thead><tbody>' + (j.recent || []).map(function (t) { return '<tr><td>' + when(t.at) + '</td><td>' + t.n + '</td><td>' + fmt(t.price) + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function chartHover(e) {
    var svg = e.target.closest && e.target.closest('.mk-chart svg'), box = svg && svg.parentNode, tip = box && box.querySelector('.mk-tip'), cr = svg && svg.querySelector('.cross');
    var hide = function () { ov.querySelectorAll('.mk-tip').forEach(function (t) { t.hidden = true; }); ov.querySelectorAll('.mk-chart .cross').forEach(function (c) { c.setAttribute('hidden', ''); }); };
    if (!svg || !st.chart) return hide();
    var rc = svg.getBoundingClientRect(), mx = (e.clientX - rc.left) / rc.width * st.chart.W, best = null;
    st.chart.pts.forEach(function (p) { if (!best || Math.abs(p.x - mx) < Math.abs(best.x - mx)) best = p; });
    if (!best || Math.abs(best.x - mx) > 40) return hide();
    cr.setAttribute('x1', best.x); cr.setAttribute('x2', best.x); cr.removeAttribute('hidden');
    var o = best.o; tip.innerHTML = '<b>' + o.d.slice(5).replace('-', '/') + '</b>平均 ' + fmt(o.avg) + '<br>最低 ' + fmt(o.lo) + '・最高 ' + fmt(o.hi) + '<br>成交 ' + o.n + ' 個';
    tip.hidden = false; var left = best.x / st.chart.W * box.clientWidth, br = box.clientWidth;
    tip.style.left = (left + 200 <= br ? left + 16 : Math.max(0, left - 192)) + 'px'; tip.style.top = Math.max(0, best.y / 300 * box.clientHeight - 40) + 'px'; // 放在點的旁邊，不要蓋住它
  }

  /* ----- 動作 ----- */
  function load(silent) {
    if (!cloudOn()) { st.err = '星辰交易所需要連線到雲端才能使用'; st.info = null; return paint(); }
    if (!silent) { st.err = ''; }
    return api('mktInfo', withBundle({})).then(function (j) { st.info = j; st.err = ''; badge(j.box.length + j.offers.length); paint(); }) // 帶上即時存檔，掌握單字數才會同步
      .catch(function (e) { st.err = e.message; if (!st.info) paint(); else toast('⚠️ ' + e.message); });
  }
  function synced(j) { // 雲端存檔比較新（老師改過）：改用雲端版本（會重新整理畫面）
    if (j && j.conflict) { toast('老師更新了你的資料，先同步後再試一次'); A().cloud.applySave(j.data, j.rev, j); return false; }
    return true;
  }
  function withBundle(extra) { if (CG().mktSave) CG().mktSave(); var b = A().cloud.bundle(); extra.data = b.data; extra.rev = b.rev; return extra; }
  function withPush(extra) { var p = A().cloud.pending ? A().cloud.pending() : null; if (p) extra.push = p; return p; }
  function busy(on, btn, txt) { st.busy = on; if (btn) { btn.disabled = on; if (txt) btn.textContent = txt; } }
  function retry(action, d) { var send = function () { return api(action, d); }; return send().catch(function (e) { if (e.server || /過期/.test(e.message)) throw e; return send(); }); } // 網路斷掉才重送（同一個交易編號只會成交一次）
  function doSell(btn) {
    var v = sellVals(), key = st.pick; if (!key || btn.disabled) return;
    busy(true, btn, '上架中…');
    var err = $('.mk-sellerr'); if (err) err.textContent = '';
    var d = { key: key, n: v.n, price: v.p }; if (v.to) d.to = v.to;
    return Promise.resolve().then(function () { return api('mktSell', withBundle(d)); }).then(function (j) {
      if (!synced(j)) return;
      CG().mktAdjust(key, -j.n); A().cloud.setRev(j.rev); A().cloud.upload();
      closePop(); toast(j.to ? '🤝 已送給好友：' + item(key).zh + ' ×' + j.n : '🏪 已上架：' + item(key).zh + ' ×' + j.n); return load(true);
    }).catch(function (e) {
      var err = $('.mk-sellerr');
      var form = $('.mk-sellform');
      if (!err && form) { err = document.createElement('p'); err.className = 'mk-sellerr'; err.setAttribute('role', 'alert'); form.appendChild(err); }
      if (err) err.textContent = '⚠️ ' + e.message;
      toast(e.message);
    }).then(function () { busy(false); if ($('[data-act=sell-go]')) paintSellCalc(); });
  }
  function doBuy(btn) {
    var x = find(st.buy.id); if (!x || btn.disabled) return;
    busy(true, btn, '購買中…');
    var d = { id: x.id, qty: st.buy.q, price: x.price, txid: txid() }, pend = withPush(d);
    retry('mktBuy', d).then(function (j) {
      if (j.wallet) A().cloud.setWallet(j.wallet, j.at);
      closePop(); toast('🛍️ 購買成功：' + item(j.key).zh + ' ×' + j.qty + '，放進交易信箱，自動領取中…');
      return claim(true);
    }).catch(function (e) {
      if (pend && A().cloud.later) A().cloud.later();
      toast('⚠️ ' + e.message); if (e.changed) { closePop(); load(true); }
    }).then(function () { busy(false); if ($('[data-act=buy-go]')) { $('[data-act=buy-go]').textContent = '確認購買'; paintBuy(); } });
  }
  function doWant(btn) {
    var v = wantVals(), key = st.wpick; if (!key || btn.disabled) return;
    busy(true, btn, '發布中…');
    var d = { key: key, n: v.n, price: v.p, txid: txid() }, pend = withPush(d);
    retry('mktWant', d).then(function (j) {
      if (j.wallet) A().cloud.setWallet(j.wallet, j.at);
      closePop(); toast('📜 已發布求購：' + item(key).zh + ' ×' + j.n + '（保管 ' + fmt(j.total) + ' 金幣）'); return load(true);
    }).catch(function (e) { if (pend && A().cloud.later) A().cloud.later(); toast('⚠️ ' + e.message); })
      .then(function () { busy(false); if ($('[data-act=want-go]')) { $('[data-act=want-go]').textContent = '確認求購'; paintWantCalc(); } });
  }
  function doFill(btn) {
    var x = findW(st.fill.id); if (!x || btn.disabled) return;
    busy(true, btn, '賣出中…');
    api('mktFill', withBundle({ id: x.id, qty: st.fill.q, price: x.price })).then(function (j) {
      if (!synced(j)) return;
      CG().mktAdjust(j.key, -j.n); A().cloud.setRev(j.rev); A().cloud.upload();
      closePop(); toast('🤝 已賣出：' + item(j.key).zh + ' ×' + j.n + '，收入 ' + fmt(j.inc) + ' 金幣，自動領取中…'); return claim(true);
    }).catch(function (e) { toast('⚠️ ' + e.message); if (e.changed) { closePop(); load(true); } })
      .then(function () { busy(false); if ($('[data-act=fill-go]')) { $('[data-act=fill-go]').textContent = '確認賣出'; paintFill(); } });
  }
  function claim(auto) {
    var d = withBundle({}), pend = withPush(d);
    return api('mktClaim', d).then(function (j) {
      if (!synced(j)) return;
      var got = Object.keys(j.items || {});
      got.forEach(function (k) { CG().mktAdjust(k, j.items[k]); });
      if (j.rev != null) A().cloud.setRev(j.rev);
      if (j.wallet) A().cloud.setWallet(j.wallet, j.at);
      if (got.length || j.wallet) A().cloud.upload();
      var t = got.map(function (k) { return item(k).zh + ' ×' + j.items[k]; }); if (j.coin) t.push('金幣 +' + fmt(j.coin));
      if (t.length) toast('🎁 領取：' + t.join('、')); else if (!auto && !j.none) toast('背包已經滿了（每種最多 999 個），先用掉一些再領取');
      if (j.full && t.length) setTimeout(function () { toast('有些物品背包放不下，留在交易信箱裡'); }, 1500);
      return load(true);
    }).catch(function (e) { if (pend && A().cloud.later) A().cloud.later(); toast('⚠️ ' + e.message); return load(true); });
  }
  function simple(action, id, btn, ask, wait, done) { // 取消販售、拒絕好友交易、取消求購：完成後自動領取退回的東西
    if (!window.confirm(ask)) return;
    busy(true, btn, wait);
    api(action, { id: id }).then(function () { toast(done); return claim(true); })
      .catch(function (e) { toast('⚠️ ' + e.message); load(true); }).then(function () { busy(false); });
  }

  function onClick(e) {
    var t = e.target;
    if (t === ov || t.classList.contains('mk-stage')) return close();
    if (t.classList.contains('mk-pop')) return closePop();
    if (t.closest('.mk-x')) return close();
    if (t.closest('.mk-pop') === null) {
      var c = t.closest('[data-cat]'); if (c) { st.cat = c.dataset.cat; st.page = 0; return paint(); }
      var tb = t.closest('[data-tab]'); if (tb) { st.tab = tb.dataset.tab; st.page = 0; return paint(); }
    }
    var b = t.closest('[data-act]'); if (!b || b.disabled) return;
    var a = b.dataset.act, x;
    if (a === 'reload') return load();
    if (a === 'page') { st.page += +b.dataset.d; return paintMain(); }
    if (a === 'close-pop') return closePop();
    if (a === 'fav') { toggleFav(b.dataset.key); return paintMain(); }
    if (a === 'price') { // 從購買、上架、求購視窗打開行情：可以按「返回」回到原本的視窗
      var k = b.dataset.key, bk = b.dataset.back, bid = st.buy && st.buy.id, tf = st.toFriend;
      return pricePop(k, bk === 'buy' && bid ? function () { buyPop(bid); } : bk === 'sell' ? function () { sellPop(tf); pickItem(k); } : bk === 'want' ? function () { wantPop(); wantPick(k); } : null);
    }
    if (a === 'back') { var f = st.back; st.back = null; return f ? f() : closePop(); }
    if (a === 'buy') return buyPop(b.dataset.id);
    if (a === 'bq') { x = find(st.buy.id); var mx = Math.max(1, Math.min(x ? x.n : 1, Math.floor(coin() / Math.max(1, x ? x.price : 1)))); st.buy.q = b.dataset.d === 'max' ? mx : Math.max(1, Math.min(x ? x.n : 1, st.buy.q + (+b.dataset.d))); return paintBuy(); }
    if (a === 'buy-go') return doBuy(b);
    if (a === 'sell') return sellPop(!!b.dataset.to);
    if (a === 'pick') return pickItem(b.dataset.key);
    if (a === 'scat') { st.scat = b.dataset.cat; return paintSellPick(); }
    if (a === 'sq-n') { var sn = $('.mk-sn'), shv = have(st.pick); if (!sn) return; sn.value = b.dataset.d === 'max' ? shv : Math.max(1, Math.min(shv, (Math.round(+sn.value) || 0) + (+b.dataset.d))); return paintSellCalc(); }
    if (a === 'sell-go') return doSell(b);
    if (a === 'want') return wantPop();
    if (a === 'wcat') { st.wcat = b.dataset.cat; return paintWantPick(); }
    if (a === 'wpick') return wantPick(b.dataset.key);
    if (a === 'want-go') return doWant(b);
    if (a === 'fill') return fillPop(b.dataset.id);
    if (a === 'fq') { x = findW(st.fill.id); if (!x) return; st.fill.q = b.dataset.d === 'max' ? fillMax(x) : Math.max(1, Math.min(fillMax(x), st.fill.q + (+b.dataset.d))); return paintFill(); }
    if (a === 'fill-go') return doFill(b);
    if (a === 'claim') { busy(true, b, '領取中…'); return claim(false).then(function () { busy(false); }); }
    if (a === 'cancel') return simple('mktCancel', b.dataset.id, b, '確定要收回嗎？剩下的物品會退回交易信箱。', '收回中…', '已收回，物品退回交易信箱');
    if (a === 'decline') return simple('mktDecline', b.dataset.id, b, '確定要拒絕這筆好友交易嗎？物品會退回給好友。', '處理中…', '已拒絕，物品退回給好友');
    if (a === 'wcancel') return simple('mktWantCancel', b.dataset.id, b, '確定要取消求購嗎？保管的金幣會退回交易信箱。', '取消中…', '已取消求購，金幣退回交易信箱');
  }

  function open() {
    if (A().isTeacher && A().isTeacher()) return toast('管理員帳號不能使用星辰交易所，請到管理中心查看');
    if (!ov) build();
    if (window.StarAudio) window.StarAudio.enter('market','market');
    scale(); ov.hidden = false; $('.mk-pop').hidden = true; $('.mk-q').value = st.q; st.fav = null;
    paint(); load();
  }
  function close() { if (window.StarAudio) window.StarAudio.leave('market'); if (ov) ov.hidden = true; st.preTo = null; }
  function offer(sid) { // 從在線名單送交易邀請給好友：打開「送給好友」並選好對象
    open(); if (!ov || ov.hidden) return;
    st.tab = 'friend'; paint();
    return api('mktInfo', {}).then(function (j) {
      st.info = j; paint();
      if (!(j.friends || []).some(function (f) { return f.sid === sid; })) return toast('要先成為好友才能送交易邀請');
      st.preTo = sid; sellPop(true);
    }).catch(function (e) { toast('⚠️ ' + e.message); });
  }
  function reset() { st = fresh(); lastBadge = 0; badge(0); if (ov) { ov.remove(); ov = null; } }

  window.ZMarket = { open: open, close: close, badge: badge, offer: offer, reset: reset, count: function () { return lastBadge; } };
})();
