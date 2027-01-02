/* 新聞報導（社群 2，規則 49）：星辰新聞（單則報導）、星光日報（每個營業日一份）。報導由 shared/shop.js 的 C.news 在打烊時依統計產生，這裡只把代號變成文字；日報直接讀每日統計，不另外存。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, K = C.voice.kit, view = 'new', more = 10, WHO = ['記者 露娜', '記者 諾亞', '記者 米菈'];
  /* 類別、標題、內文，各用 | 分開。{n} 店名、{a} 對象、{x}{y} 數字、{d} 第幾天 */
  var T = {
    open: ['開幕消息', '{n}正式開幕！|新店登場：{n}|歡迎光臨！{n}開門了', '{n}完成第一個營業日，當天接待了 {x} 位客人。一間新店的故事，就從這一天開始。|第一天營業的{n}，迎來 {x} 位客人。未來會變成什麼樣子，令人期待。'],
    guest: ['里程碑', '{n}累計接待 {x} 位客人|第 {x} 位客人到店！{n}寫下新紀錄', '根據營業紀錄，{n}累計接待的客人已經超過 {x} 位。這個數字是一天一天慢慢累積起來的。|從第一位客人到現在，{n}已經接待超過 {x} 位客人。'],
    lv: ['店鋪成長', '{n}升上 {x} 級|更上一層樓！{n}達到 {x} 級', '{n}的店鋪等級達到 {x} 級，可以使用的設備和商品也變多了。|穩定經營的{n}，店鋪等級來到 {x} 級。'],
    land: ['擴建消息', '{n}擴建完工|空間變大了！{n}新區域啟用', '{n}的擴建工程完工，新的空間已經開放使用。|工地圍籬拆下，{n}的新空間正式亮相。'], floor: ['擴建消息', '{n}的 {x} 樓開放了|往上發展！{n}蓋好 {x} 樓', '{n}的 {x} 樓完工並開放使用，客人多了一層可以逛。|樓梯搭好了，{n}的 {x} 樓正式啟用。'],
    biz: ['新的經營', '{n}開始經營{a}|{n}跨足{a}，開始有收入', '{n}加入{a}的行列，這個營業日這部分的收入是 {x} 咖啡幣。|多了{a}的{n}，這個營業日靠{a}收入 {x} 咖啡幣。'],
    rev: ['里程碑', '{n}累積營業額突破 {x}|生意興隆！{n}營業額達到 {x}', '{n}的累積營業額已經超過 {x} 咖啡幣，到目前為止完成了 {y} 個營業日。|帳本翻到新的一頁：{n}累積營業額突破 {x} 咖啡幣。'],
    star: ['獲獎消息', '{n}的{a}獲選星級指南推薦店|星級指南推薦：{n}的{a}', '{n}的{a}最近 50 則評論平均 {x} 星，達到星級指南推薦店的標準。|憑著最近 50 則評論平均 {x} 星的成績，{n}的{a}成為星級指南推薦店。'],
    hot: ['熱門商品', '{a}熱賣，一天賣出 {x} 份|{n}的人氣商品是{a}', '{n}的{a}在這個營業日賣出 {x} 份，是當天賣得最好的商品。|當天到{n}的客人，買得最多的是{a}，總共 {x} 份。'],
    dish: ['美食報導', '{n}的餐點獲得好評|{x} 位客人稱讚！{n}的廚房表現亮眼', '這個營業日有 {x} 位客人稱讚{n}的餐點做得很好。當天賣出最多的餐點是{a}，共 {y} 份。|{n}的餐點受到 {x} 位客人肯定，當天最多人點的是{a}（{y} 份）。'],
    royal: ['貴賓到店', '皇家貴賓造訪{n}|貴賓來了！{n}留下好印象', '這個營業日有 {x} 位皇家貴賓到{n}消費，並且滿意地離開。|{n}接待了 {x} 位皇家貴賓，貴賓對這次的體驗感到滿意。'],
    miss: ['消費觀察', '{a}連續 {y} 天缺貨，客人撲空|想買{a}？{n}最近常常缺貨', '{n}的{a}連續 {y} 個營業日缺貨，客人總共 {x} 次想買卻買不到。|最近 {y} 個營業日，客人到{n}找{a}，有 {x} 次空手而回。'],
    line: ['消費觀察', '{n}結帳大排長龍|排隊排太久！{n}的收銀區塞車', '這個營業日到{n}的 {y} 位客人中，有 {x} 位覺得結帳排隊太久。|{n}當天接待 {y} 位客人，其中 {x} 位反映結帳等太久。'],
    dirt: ['消費觀察', '{n}的清潔需要加強|環境清潔引起注意：{n}', '{n}連續兩個營業日收到不少清潔方面的意見。當天 {y} 位客人中，同一項清潔問題有 {x} 位提到。|清潔問題連續兩個營業日出現在{n}，當天有 {x} 位客人提到同一項問題。'],
    fix: ['改善報導', '{n}改善{a}問題|說到做到！{n}的{a}問題明顯減少', '之前被報導過的{a}問題，在{n}已經明顯減少。最近一個營業日 {y} 位客人中，只有 {x} 位提到。|{n}連續兩個營業日的{a}抱怨都大幅下降，當天 {y} 位客人中有 {x} 位提到。']
  }, FIX = { line: '結帳排隊', dirt: '環境清潔' }, BAD = { miss: 1, line: 1, dirt: 1 };
  function esc(t) { return C.ui.esc(t); } function n(v) { return C.ui.n(v); } function ready() { return !!F.news; }
  function dice(p, i) { var h = 0, s = p[0] + p[2], j; for (j = 0; j < s.length; j++) h = (h * 31 + s.charCodeAt(j)) | 0; return C.reg.dice(p[1] * 64 + (h & 63), 200 + i); }
  function pick(p, s, i) { s = s.split('|'); return s[Math.floor(dice(p, i) * s.length)]; }
  function thing(k) { return K.thing(k) || (C.md[k] ? [A.dish[k] || A.goods(k), C.md[k].name] : null); }
  function text(s, p) {
    var c = p[0], t = T[c === 'land' && p[3] > 1 ? 'floor' : c], a = c === 'biz' || c === 'star' ? C.bizType[p[2]].name : c === 'fix' ? FIX[p[2]] : p[2] && thing(p[2]) ? thing(p[2])[1] : '', x = c === 'star' ? (p[3] / 10).toFixed(1) : n(p[3]), f = function (q) { return q.replace(/\{n\}/g, s.name).replace(/\{a\}/g, a).replace(/\{x\}/g, x).replace(/\{y\}/g, n(p[4])); };
    return { kind: t[0], t: f(pick(p, t[1], 1)), b: f(pick(p, t[2], 2)) + (c === 'royal' && a ? '其中一位買了' + a + '。' : ''), who: WHO[Math.floor(dice(p, 3) * WHO.length)] };
  }
  function reads(s, p) { var d = s.day.no - p[1] + (s.day.st === 'closed' ? 0 : Math.min(1, s.day.t / F.daySec)); return Math.floor((60 + dice(p, 4) * 240) * (C.news.big(p[0]) ? 1.6 : 1) * (1 + Math.min(s.lv, 50) / 50) * (1 - Math.exp(-(d + .15) * .9))); }
  function pic(p) { var c = p[0], t = p[2] && thing(p[2]); return c === 'biz' || c === 'star' ? A.biz[p[2]] : t && c !== 'fix' ? t[0] : { open: A.biz.cafe, guest: A.ui.friend, lv: A.ui.rank, land: A.ui.build, rev: A.ui.coin, royal: A.ui.race, dirt: A.misc['mood-bored'], line: A.misc['mood-mad'], fix: A.misc['mood-happy'] }[c] || A.ui.report; }
  function ago(s, no) { var d = s.day.no - no; return d > 0 ? d + ' 個營業日前' : '最近一個營業日'; }
  function card(s, p) { var x = text(s, p); return '<article class="nw' + (BAD[p[0]] ? ' bad' : C.news.big(p[0]) ? ' big' : '') + '"><div class="nw-p"><img src="' + pic(p) + '" alt=""><span>' + x.kind + '</span></div><div><h3>' + esc(x.t) + '</h3><small>' + x.who + '・第 ' + p[1] + ' 個營業日（' + ago(s, p[1]) + '）・閱讀 ' + n(reads(s, p)) + '</small><p>' + esc(x.b) + '</p></div></article>'; }
  function none(t) { return '<p class="hint">' + t + '</p>'; }
  function list(s) { return s.news ? s.news.p.slice().reverse() : []; }
  function news(s) { var L = list(s); return none('報導都依照店裡的營業紀錄寫成，記者是遊戲裡的 NPC。重大成就只報一次，同類的消息會隔幾天才再報。') + (L.length ? '<div class="nw-l">' + L.slice(0, more).map(function (p) { return card(s, p); }).join('') + '</div>' + (L.length > more ? '<p class="sm-mo"><button class="b go" data-a="nw-more">再看 ' + Math.min(10, L.length - more) + ' 則</button></p>' : '') : none('還沒有報導。打烊以後，記者會看看當天有沒有值得報導的事。')); }
  /* ---------- 星光日報 ---------- */
  function best(d, dish) { var w = C.want.sum([d], dish), k = Object.keys(w).filter(function (x) { return w[x][0] > 0 && thing(x); }).sort(function (a, b) { return w[b][0] - w[a][0] || (a < b ? -1 : 1); })[0]; return k ? [k, w[k][0]] : null; }
  function paper(s) {
    var H = s.hist.slice(-14).reverse(); if (!H.length) return none('還沒有日報。每個營業日打烊以後，就會出一份。');
    return none('每個營業日一份，這裡看得到最近 14 份。') + H.map(function (d, i) {
      var P = list(s).filter(function (p) { return p[1] === d.no; }), sat = d.satN ? Math.round(d.sat / d.satN) : 0, h = P[0] ? text(s, P[0]).t : !d.guests ? '安靜的一天，沒有客人上門' : sat >= 80 ? '客人心情很好，平均滿意度 ' + sat : sat && sat < 55 ? '辛苦的一天，平均滿意度 ' + sat : s.name + '接待 ' + n(d.guests) + ' 位客人', g = best(d), e = best(d, 1), bad = d.rv ? K.top(d.rv.e, 1, function (c) { return !K.good(c); })[0] : '', row = function (a, b) { return '<li><span>' + a + '</span><b>' + b + '</b></li>'; }, it = function (x) { return x ? '<img class="hbi" src="' + thing(x[0])[0] + '" alt="">' + esc(thing(x[0])[1]) + '（' + n(x[1]) + ' 份）' : '—'; };
      return '<article class="np' + (i ? '' : ' new') + '"><header><b>星光日報</b><small>第 ' + d.no + ' 號・第 ' + d.no + ' 個營業日</small></header><h3>' + esc(h) + '</h3><ul class="sheet two">' + row('客人', n(d.guests) + ' 位') + row('營業收入', n(d.inc)) + row('平均滿意度', sat ? sat + ' / 100' : '—') + row('店鋪評價', d.rate.toFixed(1) + ' 星') + row('賣最好的商品', it(g)) + row('最多人點的餐點', it(e)) + row('最常見的抱怨', bad ? K.N[bad].n + '（' + d.rv.e[bad] + ' 位）' : '沒有') + row('社群貼文', d.sc ? d.sc[0] + ' 則' : '—') + '</ul>' + (P.length > 1 ? '<p class="np-m">其他報導：' + P.slice(1).map(function (p) { return esc(text(s, p).t); }).join('；') + '</p>' : '') + '</article>'; }).join('');
  }
  function panel(s) { return '<div class="tabs s2">' + [['new', '星辰新聞'], ['day', '星光日報']].map(function (x) { return '<button data-a="nw-view" data-v="' + x[0] + '"' + (view === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>' + (view === 'day' ? paper(s) : news(s)); }
  function today(s, no) { return ready() ? list(s).filter(function (p) { return p[1] === no; }).length : 0; }
  function click(a, v) { if (a === 'nw-go') { view = 'new'; return C.ui.show('media', 'news'); } if (a === 'nw-view') view = v; else if (a === 'nw-more') more += 10; C.ui.show('media'); }
  C.press = { ready: ready, panel: panel, click: click, today: today, _: { text: text, reads: reads, T: T } };
})();
