/* 星語媒體中心（社群 1，規則 48）：社群動態、星級評論、社群分析。貼文由 shared/shop.js 的 C.soc 依真實來店紀錄產生，這裡只把代號變成文字和畫面。
 * 按讚、留言、閱讀數由貼文代號和經過的營業時間用公式算，會慢慢增加、有上限，不存檔也不連線。「不再顯示」只記在這台裝置，統計不變。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, D = document, K = C.voice.kit, pf = '', shop = '', sta = '', more = 20, open = '', draft = '';
  var PF = { m: ['星語映像', '用照片分享'], t: ['星語短訊', '一句話心得'], g: ['星級指南', '正式評論'], f: ['星語食記', '餐點開箱'] };
  var TAB = [['feed', '社群動態'], ['news', '新聞報導'], ['star', '星級評論'], ['sum', '社群分析']], QUICK = ['感謝您的支持！', '很高興您喜歡我們的商品。', '我們會努力改善服務。', '目前已安排增加收銀人力。', '商品已安排補貨，歡迎再次光臨。', '洗手間清潔問題已經改善。', '感謝您的寶貴建議。'];
  function cut(s) { return s.split('|'); }
  /* 每句用 | 分開；{i}＝買到的東西、{k}＝缺貨的商品、{s}＝哪種店、{n}＝店名 */
  var SAY = {
    m: { good: '今天的戰利品：{i}！|{i}入鏡，心情滿分。|把{i}帶進我的相簿。|隨手一拍{i}，就是一張明信片。|今日份的小幸福是{i}。|光線剛剛好，{i}也剛剛好。', mid: '今天帶回{i}，記錄一下。|{i}，平凡的一天。|相簿更新：{i}。|在{n}買到{i}。' },
    t: { good: '剛從{n}出來，心情很好！|{n}，可以再來。|今天去{n}去對了。|{n}讓我今天充滿電！', mid: '路過{n}，進去逛了一下。|今天去了{n}，普通的一天。|{n}，還可以。|從{n}回來了。', bad: '今天在{n}不太順利。|本來很期待{n}的…|{n}，這次有點可惜。|唉，{n}今天讓我失望了。' },
    g: { good: '整體很滿意，推薦給大家。|會再回來的{s}。|這次的體驗很好。|給{n}一個大大的肯定。', mid: '整體普通，還有進步空間。|有優點，也有可以加強的地方。|中規中矩的一次體驗。|給個參考，大家可以自己來看看。', bad: '這次的體驗不太好。|希望店家可以改進。|和期待有一段差距。|會再觀察看看。' },
    f: { good: '【食記】{i}，一口就記住的味道。|【食記】專程為了{i}來一趟。|【食記】今天的主角是{i}。|【食記】{i}開箱，值得細細品嘗。', mid: '【食記】今天吃的是{i}。|【食記】記錄一下{i}。|【食記】{i}，平實的一餐。|【食記】在{n}點了{i}。' }
  };
  /* 12 種店的語氣：好評、不滿意時各接一句 */
  var TONE = {
    cafe: ['咖啡香陪我度過一段時光。|適合慢慢坐的地方。|杯子裡裝的是好心情。', '原本想好好放鬆一下的。|希望下次能安心喝完一杯。'], store: ['想買的東西一次搞定。|忙碌的日子就靠這種店。|快速補給完成！', '趕時間的時候更希望順順利利。|便利商店就是要方便嘛。'],
    cake: ['甜點是另一個胃的事。|甜甜的，什麼煩惱都忘了。|蛋糕控報到！', '想吃甜的安慰自己一下。|對甜點的期待落空了一點。'], grocery: ['家裡的櫃子又補滿了。|過日子就是要這樣一樣一樣買。|採買清單打勾！', '採買清單只好改天再打勾。|日常用品還是希望好買一點。'],
    fashion: ['今天的穿搭有著落了。|衣櫃又有新成員。|照鏡子照了好久。', '想找的造型還沒找到。|逛街的興致少了一點。'], paper: ['文具控的心被打中了。|今天的手帳有東西可以寫了。|新的一頁，從好文具開始。', '筆記本先翻到下一頁吧。|文具控小小失落。'],
    chinese: ['熱騰騰的一桌最有家的感覺。|白飯可以多添一碗。|這就是圍著桌子吃飯的幸福。', '肚子還沒有被好好照顧到。|想吃得再順心一點。'], bake: ['剛打開袋子就聞到麵香。|麵包的香氣一路跟著我回家。|明天的早餐有了。', '麵包夢先放一邊。|想念剛出爐的幸福感。'],
    drink: ['一口下去精神都來了。|手上有飲料，走路都有風。|今天的水分補充完成。', '口還是有點渴。|想好好喝一杯的。'], flower: ['房間裡多了一點春天。|花會說話，說的是今天很好。|帶一點花香回家。', '今天少了一點花香。|春天好像遲到了。'],
    book: ['書頁翻開，世界就變大了。|今晚的床邊故事決定了。|書架又往外長了一格。', '想看的故事還沒翻開。|書蟲有點餓。'], gift: ['拆禮物的心情最棒了。|想送給重要的人。|小小一份，心意滿滿。', '禮物的事還要再想想。|驚喜變成了驚訝。']
  };
  var EV = {
    q: '餐點做得很好。', f: '上菜很快。', d: '店裡布置得很漂亮。', r: '想加點的時候馬上有人來。', v: '商品種類很多。', n: '洗手間很乾淨。', u: '自助服務很方便。', g: '包裝好漂亮。', i: '購物籃很方便。', y: '東西還可以加熱。', B: '生日蛋糕準時拿到了！', V: 'VIP 區坐起來好舒服。', G: '居然有專屬服務生幫我送餐！', H: '付了服務費，希望上菜可以再快一點。',
    w: '等餐等太久了。', p: '結帳排隊排好久。', s: '一直等不到座位。', z: '想坐下來吃，可是沒有位子。', c: '想加點，卻等不到店員。', o: '想吃的都賣完了。', k: '想買的{k}沒有貨。', b: '洗手間有點髒。', h: '洗手間很髒。', e: '洗手間沒有衛生紙。', l: '洗手間沒有洗手乳。', a: '洗手間有異味。', m: '店裡有點髒。', t: '洗手間排隊排很久。', x: '逛了一圈，沒有買東西。', j: '訂的生日蛋糕沒有做好。'
  };
  var TAG = { m: ['#今日一拍', '#生活相簿', '#收藏這一刻'], f: ['#開吃囉', '#餐桌日記', '#今天吃什麼'] };
  /* 別的 NPC 留言：只說感想，不說自己也遇到過，避免出現沒有發生的事 */
  var TALK = { good: cut('看起來好棒！|下次也想去看看！|好羨慕～|這間我記下來了。|先收藏起來。|謝謝分享！|心情也跟著變好了。|改天約一下！'), mid: cut('謝謝分享！|可以參考看看。|原來是這樣。|下次去看看好了。|感謝紀錄。'), bad: cut('辛苦了…|希望店家會改善。|下次會更好的！|拍拍你。|謝謝提醒。|店家加油！') };
  function esc(t) { return C.ui.esc(t); } function n(v) { return C.ui.n(v); } function ready() { return !!F.soc; } function num(p) { return +p[0].slice(1); } function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function dice(p, i) { return C.reg.dice(num(p), i + (p[0][0] === 'g' ? 100 : 60)); } function pick(p, L, i) { return L[Math.floor(dice(p, i) * L.length)]; }
  function mood(p) { return p[2] >= 75 ? 'good' : p[2] >= 55 ? 'mid' : 'bad'; } function who(p) { return { id: p[9] || 'g' + num(p), k: p[1] }; } function name(k) { var t = K.thing(k); return t ? t[1] : ''; }
  function list(L) { return L.length < 2 ? L[0] || '' : L.slice(0, -1).join('、') + '和' + L[L.length - 1]; }
  /* ---------- 文字 ---------- */
  function text(s, p) {
    var f = p[0][0], m = mood(p), I = list(p[6].map(name).filter(Boolean)), L, h, c = p[7].split(''), G = c.filter(function (x) { return EV[x] && K.good(x); }), B = c.filter(function (x) { return EV[x] && !K.good(x) && (x !== 'k' || p[8]); }), fill = function (t) { return t.replace(/\{i\}/g, I).replace(/\{k\}/g, name(p[8])).replace(/\{n\}/g, s.name).replace(/\{s\}/g, C.bizType[p[5]].name); }, e = m === 'bad' ? B.slice(0, 2).concat(G.slice(0, 1)) : m === 'good' ? G.slice(0, 2).concat(B.slice(0, 1)) : G.slice(0, 1).concat(B.slice(0, 1)), T = TONE[p[5]];
    L = SAY[f][m] || SAY[f].mid; h = fill(pick(p, cut(L), 1)); if (p[10] && EV[p[10]] && !K.good(p[10])) h += '上次遇到「' + K.N[p[10]].n + '」，這次沒有再發生，真的改善了！'; if (I && (f === 't' || f === 'g')) h += '這次買了' + I + '。'; h += e.map(function (x) { return fill((m === 'good') !== K.good(x) && m !== 'mid' ? (m === 'good' ? '不過' : '還好') + EV[x] : EV[x]); }).join(''); if (m !== 'mid') h += pick(p, cut(T[m === 'good' ? 0 : 1]), 2); return h;
  }
  /* ---------- 數字：隨營業時間增加，有上限 ---------- */
  function age(s, p) { return Math.max(0, (s.day.no - p[3]) * F.daySec * 1.25 + (Math.min(s.day.t, F.daySec * 1.25) - p[4])); } // 過了幾秒營業時間
  function nums(s, p) { var a = age(s, p), m = mood(p), g = 1 - Math.exp(-a / (F.daySec * .6)), top = Math.round((6 + 50 * Math.pow(dice(p, 5), 2)) * (m === 'mid' ? .6 : 1) * (p[0][0] === 'm' ? 1.4 : p[0][0] === 'g' ? .6 : 1) * (1 + Math.min(s.lv, 50) / 50)), c = Math.floor(dice(p, 6) * 5 * (m === 'mid' ? .6 : 1) + .4), k = Math.floor(c * Math.min(1, a / F.daySec) + .001); return { like: Math.floor(top * g), see: Math.floor(top * (5 + dice(p, 7) * 4) * g) + 1, say: k, top: top, max: c }; }
  function talks(p, k) { var L = TALK[mood(p)], o = [], G = Object.keys(C.guest), u = {}, i, x; for (i = 0; i < k; i++) { x = Math.floor(dice(p, 10 + i) * L.length); while (u[x]) x = (x + 1) % L.length; u[x] = 1; o.push([{ id: 'g' + (num(p) * 7 + i + 3), k: G[Math.floor(dice(p, 20 + i) * G.length)] }, L[x]]); } return o; }
  function when(s, p) { var d = s.day.no - p[3], m = Math.floor((s.day.t - p[4]) / 60); return s.day.st !== 'closed' && !d ? m < 1 ? '剛剛' : m + ' 分鐘前' : d ? d + ' 個營業日前' : '今天'; }
  /* ---------- 這台裝置的紀錄：看到哪裡、哪些不再顯示 ---------- */
  function key(s) { var u = ''; try { u = (JSON.parse(localStorage.getItem('zodiac_session') || '{}') || {}).uid || ''; } catch (e) { } return 'cafe-soc-' + (u || 'me'); }
  var M = null, mk = ''; function mem(s) { var k = key(s), o = null; if (M && mk === k) return M; try { o = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { } mk = k; M = o && Array.isArray(o.hide) && typeof o.seen === 'number' ? o : { seen: 0, hide: [] }; return M; }
  function keep(s) { var ids = {}; (s.soc ? s.soc.p : []).forEach(function (p) { ids[p[0]] = 1; }); M.hide = M.hide.filter(function (i) { return ids[i]; }); try { localStorage.setItem(mk, JSON.stringify(M)); } catch (e) { } }
  function all(s) { var H = mem(s).hide; return (s.soc ? s.soc.p : []).filter(function (p) { return H.indexOf(p[0]) < 0; }).reverse(); }
  function fresh(s) { if (!ready()) return 0; if (!s.soc) return late(s); var q = mem(s), P = s.soc.p, last = P.length ? num(P[P.length - 1]) : 0; if (q.seen > last + 1e5) q.seen = 0; return P.filter(function (p) { return num(p) > q.seen && q.hide.indexOf(p[0]) < 0; }).length + late(s); }
  function late(s) { var d = mem(s).day || 0; if (d > s.day.no) d = 0; return C.press.ready() && s.news ? s.news.p.filter(function (p) { return p[1] > d; }).length : 0; } // 還沒看過的報導
  function seen(s) { var P = s.soc && s.soc.p, v; if (!P || !P.length) return; v = Math.max.apply(null, P.map(num)); if (v !== mem(s).seen) { M.seen = v; keep(s); } }
  /* ---------- 卡片 ---------- */
  function face(g) { return C.voice.head([g.id, g.k]); } function edit() { return !(C.co.on() && C.co.role() !== 'host') && !C.app.vis(); }
  function photo(p) { return '<div class="sm-ph v' + Math.floor(dice(p, 3) * 4) + '">' + face(who(p)) + '<div>' + p[6].map(function (k) { var t = K.thing(k); return t ? '<img src="' + t[0] + '" alt="' + esc(t[1]) + '">' : ''; }).join('') + '</div><span>' + esc(C.bizType[p[5]].name) + '</span></div>'; }
  function card(s, p) {
    var f = p[0][0], g = who(p), v = nums(s, p), r = p[11], can = edit(), th = f !== 'm' && p[6].length ? '<p>' + p[6].map(function (k) { var t = K.thing(k); return t ? '<span class="ig"><img src="' + t[0] + '" alt="">' + esc(t[1]) + '</span>' : ''; }).join('') + '</p>' : '', h;
    h = '<article class="sm sm-' + f + '"><header>' + (f === 'm' ? '' : face(g)) + '<div><b>' + esc(A.guestName(g)) + (p[9] ? '・' + C.regs.name(p[9]) : '') + '</b><small>' + (p[9] ? '常客・' : '') + when(s, p) + '・' + esc(C.bizType[p[5]].name) + '</small></div><em>' + PF[f][0] + '</em></header>' + (f === 'm' ? photo(p) : '') + (f === 'g' ? '<div class="sm-st">' + K.stars(C.rev.star(p[2])) + '</div>' : '') + '<p class="sm-t">' + esc(text(s, p)) + '</p>' + th + (TAG[f] ? '<p class="sm-g">' + pick(p, TAG[f], 4) + '</p>' : '');
    h += '<p class="sm-n"><span>' + (f === 'g' ? '覺得有幫助 ' : '按讚 ') + '<b>' + n(v.like) + '</b></span><span>留言 <b>' + (v.say + (r ? 1 : 0)) + '</b></span><span>閱讀 <b>' + n(v.see) + '</b></span></p>'; h += talks(p, v.say).map(function (c) { return '<p class="sm-c"><b>' + esc(A.guestName(c[0])) + '</b>' + esc(c[1]) + '</p>'; }).join('') + (r ? '<p class="sm-c me"><b>' + esc(s.name) + '（店家）</b>' + esc(typeof r === 'string' ? r : QUICK[r - 1]) + '</p>' : '');
    if (can) h += '<footer><button class="b' + (r ? '' : ' go') + '" data-a="sm-open" data-v="' + p[0] + '">' + (open === p[0] ? '收起' : r ? '修改回覆' : '回覆') + '</button><button class="b" data-a="sm-hide" data-v="' + p[0] + '">不再顯示</button></footer>';
    if (can && open === p[0]) h += '<div class="sm-r">' + QUICK.map(function (q, i) { var w = C.soc.why(s, p, i + 1); return '<button data-a="sm-say" data-v="' + p[0] + '" data-n="' + (i + 1) + '"' + (w ? ' disabled' : '') + (r === i + 1 ? ' class="on"' : '') + '>' + q + (w ? '<small>' + esc(w) + '</small>' : '') + '</button>'; }).join('') + '<div class="sm-w"><input data-sm="1" maxlength="' + F.soc.say + '" placeholder="自己寫（最多 ' + F.soc.say + ' 個字）" aria-label="自己寫回覆" value="' + esc(draft) + '"><button class="b go" data-a="sm-own" data-v="' + p[0] + '">送出</button></div>' + (r ? '<button class="b" data-a="sm-del" data-v="' + p[0] + '">收回這則回覆</button>' : '') + '</div>'; return h + '</article>';
  }
  function none(t) { return '<p class="hint">' + t + '</p>'; }
  function cards(s, L) { return '<div class="sm-l">' + L.slice(0, more).map(function (p) { return card(s, p); }).join('') + '</div>' + (L.length > more ? '<p class="sm-mo"><button class="b go" data-a="sm-more">再看 ' + Math.min(20, L.length - more) + ' 則</button></p>' : ''); }
  function chips(a, on, L) { return '<div class="tabs s2">' + L.map(function (x) { return '<button data-a="' + a + '" data-v="' + x[0] + '"' + (on === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>'; }
  var NPC = '貼文和留言都是 <b>遊戲裡的 NPC</b> 寫的，依照店裡真的發生過的事產生，不是其他玩家。';
  function feed(s) { var P = all(s), L = P.filter(function (p) { return !pf || p[0][0] === pf; }); return chips('sm-pf', pf, [['', '全部 ' + P.length]].concat(Object.keys(PF).map(function (f) { return [f, PF[f][0] + ' ' + P.filter(function (p) { return p[0][0] === f; }).length]; }))) + none(NPC) + (L.length ? cards(s, L) : none(P.length ? '這個平台還沒有貼文。' : '還沒有貼文。開店以後，有些客人回家就會分享今天的經驗。')); }
  function types(s) { return Object.keys(C.bizType).filter(function (z) { return s.soc && s.soc.n[z]; }).sort(function (a, b) { return C.soc.rate(s, b).n - C.soc.rate(s, a).n; }); }
  function star(s) {
    var T = types(s), L, h; if (shop && T.indexOf(shop) < 0) shop = ''; L = all(s).filter(function (p) { return p[0][0] === 'g' && (!shop || p[5] === shop) && (!sta || C.rev.star(p[2]) === +sta); });
    h = T.length ? '<div class="sm-s">' + T.map(function (z) { var r = C.soc.rate(s, z), sum = r.all.reduce(function (a, b) { return a + b; }, 0), mx = Math.max.apply(null, r.all.concat(1)); return '<button data-a="sm-shop" data-v="' + z + '"' + (shop === z ? ' class="on"' : '') + '><img src="' + A.biz[z] + '" alt=""><div><b>' + C.bizType[z].name + '</b>' + (r.ok ? '<strong>' + r.v.toFixed(1) + '</strong>' + K.stars(Math.round(r.v)) + '<small>最近 ' + r.n + ' 則評論</small>' : '<small class="w">評價累積中（' + r.n + ' / ' + F.soc.min + ' 則）</small>') + '</div><ul>' + [5, 4, 3, 2, 1].map(function (i) { return '<li><span>' + i + '</span><i><u style="width:' + r.all[i - 1] / mx * 100 + '%"></u></i></li>'; }).join('') + '</ul><small class="a">累計 ' + n(sum) + ' 則</small></button>'; }).join('') + '</div>' : '';
    return h + chips('sm-star', sta, [['', '全部'], ['5', '5 星'], ['4', '4 星'], ['3', '3 星'], ['2', '2 星'], ['1', '1 星']]) + none('每種店的星級，只看最近 ' + F.soc.rate + ' 則評論。點店家卡片可以只看那一種。這是星級指南的星級，和影響來客數的「店鋪評價 ' + s.rate.toFixed(1) + '」分開計算。') + (L.length ? cards(s, L) : none(T.length ? '沒有符合的評論。' : '還沒有評論。客人付款離開以後，有些人會留下星級評論。'));
  }
  function total(s) {
    var live = s.day.st !== 'closed', H = s.hist.slice(live ? -6 : -7).concat(live ? [{ no: s.day.no, sc: s.day.s.sc }] : []).reverse(), P = s.soc ? s.soc.p : [], best = P.filter(function (p) { return p[0][0] !== 'g'; }).sort(function (a, b) { return nums(s, b).like - nums(s, a).like; })[0], c = {}, t = {}, hot, word, rep = P.filter(function (p) { return p[11]; }).length, row = function (a, b) { return '<li><span>' + a + '</span><b>' + b + '</b></li>'; };
    if (!P.length) return none('還沒有貼文，開店以後再來看。'); P.forEach(function (p) { p[6].forEach(function (k) { c[k] = (c[k] || 0) + 1; }); p[7].split('').forEach(function (x) { if (EV[x] && !K.good(x)) t[x] = (t[x] || 0) + 1; }); }); word = function (o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a] || (a < b ? -1 : 1); })[0]; }; hot = word(c);
    return '<ul class="sheet two">' + row('目前保留的貼文和評論', P.length + ' 則') + row('店家回覆過', rep + ' 則') + row('最常出現的商品或餐點', hot ? esc(name(hot)) + '（' + c[hot] + ' 則）' : '—') + row('最常提到的問題', word(t) ? K.N[word(t)].n + '（' + t[word(t)] + ' 則）' : '沒有') + '</ul><div class="tw"><table class="wtb hbt"><tr><th>營業日</th><th>貼文</th><th>開心</th><th>不開心</th><th>評論</th></tr>' + H.map(function (h) { var x = h.sc || [0, 0, 0, 0]; return '<tr><th>第 ' + h.no + ' 天</th><td>' + x[0] + '</td><td>' + x[1] + '</td><td>' + x[2] + '</td><td>' + x[3] + '</td></tr>'; }).join('') + '</table></div>' + (best ? '<h3>目前最多人按讚的貼文</h3><div class="sm-l">' + card(s, best) + '</div>' : '') + none('保留最近 ' + F.soc.keep + ' 則。較舊的貼文會收起來，各店的累計星級會一直留著。');
  }
  function book(s, sub) {
    if (!ready()) return { t: '星語媒體中心', h: none('雲端還沒更新，暫時不能使用。'), sub: '' }; if (!TAB.some(function (t) { return t[0] === sub; })) sub = 'feed'; if (sub === 'news' && !C.press.ready()) sub = 'feed'; var lt = late(s), f = { feed: feed, star: star, sum: total, news: C.press.panel }[sub], h; h = f(s); if (!C.app.vis()) { if (sub === 'news') { if (lt) { M.day = s.news.p[s.news.p.length - 1][1]; keep(s); } } else seen(s); } return { t: '星語媒體中心', c: 'wide', sub: sub, h: C.ui.tabs(TAB.filter(function (t) { return t[0] !== 'news' || C.press.ready(); }).map(function (t) { return [t[0], t[1] + (t[0] === 'news' && lt && sub !== 'news' ? ' ' + lt : '')]; }), sub) + h, f: '' };
  }
  function say(id, v, ok) { var e = C.app.act('soc', id, v); if (e) C.ui.tip(e, 1); else { open = ''; draft = ''; C.app.save(); C.ui.tip(ok); } C.ui.show('media'); }
  function click(a, v, b) {
    if (a === 'sm-pf') { pf = v; more = 20; } else if (a === 'sm-shop') { shop = shop === v ? '' : v; more = 20; } else if (a === 'sm-star') { sta = v; more = 20; } else if (a === 'sm-more') more += 20; else if (a === 'sm-open') { var p = C.soc.get(C.app.S, v); open = open === v ? '' : v; draft = open && p && typeof p[11] === 'string' ? p[11] : ''; } else if (a === 'sm-hide') { mem(C.app.S).hide.push(v); keep(C.app.S); C.ui.tip('不再顯示這則，統計不會改變'); }
    else if (a === 'sm-say') return say(v, +b.dataset.n, '回覆了'); else if (a === 'sm-del') return say(v, 0, '收回回覆了'); else if (a === 'sm-own') return say(v, D.querySelector('[data-sm]').value, '回覆了'); C.ui.show('media');
  }
  D.addEventListener('input', function (e) { if (e.target.dataset && e.target.dataset.sm) draft = e.target.value; });
  A.ui.media = A.biz.book;
  C.media = { book: book, click: click, ready: ready, fresh: fresh, _: { text: text, nums: nums, talks: talks, SAY: SAY, TONE: TONE, EV: EV, QUICK: QUICK, TALK: TALK } };
})();
