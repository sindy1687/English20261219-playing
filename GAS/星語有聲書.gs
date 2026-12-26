/* ============================================================
 * 星辰有聲書圖書館（後端）
 * 安裝：在 Apps Script 專案新增一個指令碼檔案，名稱「星語有聲書」，貼上這個檔案的全部內容，再重新部署（管理部署作業 → 編輯 → 新版本）。
 * 不用改「星語魔法學院雲端.gs」，也不需要任何金鑰。
 *
 * 做什麼：出題（亂數種子由雲端給）、批改、發獎勵、記錄成績。
 *  - 金幣、星願券的金額只看這裡的 AB_RW，不收玩家傳來的數字。
 *  - 同一本書的首次完成、首次三星各只發一次（在同一個鎖裡先寫紀錄再發獎）。
 *  - 故事內容從網站的 data/audiobooks 讀，快取 6 小時，不佔用試算表。
 * 分頁（自動建立）：有聲書進度、有聲書測驗紀錄。
 *
 * 做不到的事（老實說明）：
 *  - 故事和答案放在公開的網站上，懂程式的人看得到答案。
 *  - 「跟讀次數」由玩家的裝置回報，雲端只能檢查有沒有達到要求，不能證明真的有唸。
 *  - EXP 和其他學習活動一樣，由遊戲端加到存檔。
 * ============================================================ */
var AB_RW = { 1: [100, 20, 5], 2: [200, 35, 10], 3: [350, 50, 15], 4: [500, 80, 20], 5: [750, 120, 30], 6: [1000, 180, 50] }; // 等級：[首次完成金幣, 首次完成 EXP, 首次三星星願券]
var AB_LVN = { 1: '入門級', 2: '基礎級', 3: '成長級', 4: '進階級', 5: '挑戰級', 6: '星辰級' };
var AB_SEC = 4, AB_DAY_MAX = 40; // 每題至少要花的秒數（太快就不收）、每人每天最多交卷次數
function abInit() {
  if (SH.abp) return;
  SH.abp = '有聲書進度'; HEAD.abp = ['帳號', '書', '第一次完成', '已發金幣', 'EXP', '最高分', '星數', '三星獎勵', '測驗次數', '更新時間'];
  SH.abl = '有聲書測驗紀錄'; HEAD.abl = ['時間', '帳號', '書', '書名', '分數', '星數', '答對', '題數', '秒數', '錯題', '題型', '跟讀句數', '理解題'];
}

/* ab-plan 開始：出題與批改（js/audiobook.js 和 GAS/星語有聲書.gs 要一模一樣；tools 的測試會比對） */
var AB_REPS = 3, AB_PASS = 80, AB_THREE = 90; // 每句跟讀次數、及格分數、三星分數
function abRng(seed) { var t = seed >>> 0; return function () { t = (t + 0x6D2B79F5) >>> 0; var r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
function abMix(a, R) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function abMixNo(n, R) { var id = [], i, s; for (i = 0; i < n; i++) id.push(i); for (var k = 0; k < 9; k++) { s = abMix(id, R); if (n < 2 || s.some(function (x, y) { return x !== y; })) break; } if (n > 1 && s.every(function (x, y) { return x === y; })) s = s.slice(1).concat(s[0]); return s; }
function abPlan(b, seed, noVoice) { // 用同一個亂數種子，遊戲和雲端會排出一樣的題目；noVoice：這台裝置沒有英文語音，聽力題換成看字題
  var R = abRng(seed), S = b.sentences, V = b.vocabulary, Q = b.questions, out = [], voc = abMix(V.map(function (v, i) { return i; }), R), vn = 0, pools = {};
  var next = function () { return voc[vn++ % voc.length]; };
  var draw = function (k) { if (!pools[k]) pools[k] = abMix(Q[k].map(function (x, i) { return i; }), R); return pools[k].length ? pools[k].shift() : -1; };
  var pick = function (right, all) { var o = abMix([right].concat(abMix(all.filter(function (x) { return x !== right; }), R).slice(0, 3)), R); return { o: o, a: o.indexOf(right) }; };
  var G = {
    ez: function () { var i = next(), v = V[i], p = pick(v.zh, V.map(function (x) { return x.zh; })); return { id: 'ez' + i, t: 'ez', q: v.en, o: p.o, a: p.a, e: v.s, w: v.en }; },
    ze: function () { var i = next(), v = V[i], p = pick(v.en, V.map(function (x) { return x.en; })); return { id: 'ze' + i, t: 'ze', q: v.zh, o: p.o, a: p.a, e: v.s, w: v.en }; },
    lw: function () { if (noVoice) return G.ze(); var i = next(), v = V[i], p = pick(v.en, V.map(function (x) { return x.en; })); return { id: 'lw' + i, t: 'lw', q: v.zh, o: p.o, a: p.a, e: v.s, w: v.en, say: v.en }; },
    lf: function () {
      var i = next(), v = V[i], s = S[v.s], re = new RegExp('\\b' + v.en + '\\b', 'i'), m = re.exec(s.en)[0];
      var cap = function (w) { return /^[A-Z]/.test(m) ? w.charAt(0).toUpperCase() + w.slice(1) : w; };
      var p = pick(m, [m].concat(V.filter(function (x, k) { return k !== i && !new RegExp('\\b' + x.en + '\\b', 'i').test(s.en); }).map(function (x) { return cap(x.en); })));
      return { id: (noVoice ? 'rf' : 'lf') + i, t: noVoice ? 'rf' : 'lf', q: s.en.replace(re, '_____'), z: s.zh, o: p.o, a: p.a, e: v.s, full: s.en, say: noVoice ? '' : s.en };
    },
    q: function () { var i = draw('q'); if (i < 0) return null; var x = Q.q[i], p = pick(x.o[x.a], x.o); return { id: 'q' + i, t: 'q', q: x.q, o: p.o, a: p.a, e: x.e }; },
    w: function () { var i = draw('w'); if (i < 0) return null; var x = Q.w[i], p = pick(x.o[x.a], x.o); return { id: 'w' + i, t: 'w', k: x.k, q: x.q, z: x.z, o: p.o, a: p.a, e: x.e }; },
    tf: function () { var i = draw('tf'); if (i < 0) return null; var x = Q.tf[i]; return { id: 'tf' + i, t: 'tf', q: x.q, a: x.a, e: x.e }; },
    sq: function () { var i = draw('s'); if (i < 0) return null; var ix = Q.s[i].i; return { id: 'sq' + i, t: 'sq', q: '把事情照故事發生的順序排好', tk: ix.map(function (k) { return S[k].en; }), tiles: abMixNo(ix.length, R), e: ix[0] }; },
    od: function () {
      var L = S.map(function (s, i) { return i; }).filter(function (i) { var n = S[i].en.split(' ').length; return n >= 4 && n <= 10 && !/"/.test(S[i].en) && !out.some(function (q) { return q.id === 'od' + i; }); });
      if (!L.length) return null; var i = L[Math.floor(R() * L.length)], tk = S[i].en.split(' '); return { id: 'od' + i, t: 'od', q: S[i].zh, tk: tk, tiles: abMixNo(tk.length, R), e: i };
    },
    sa: function () { var i = draw('a'); if (i < 0) return null; var x = Q.a[i]; return { id: 'sa' + i, t: 'sa', q: x.q, ref: x.a, k: x.k, e: x.e }; }
  };
  var BASE = ['ez', 'ze', 'lw', 'lf', 'q', 'w', 'tf', 'sq', 'od', 'sa'], L = b.difficulty;
  var mix = L === 1 ? ['ez', 'lw', 'lf', 'q', 'tf', 'sq', 'od'].concat(abMix(['ze', 'w', 'sa'], R).slice(0, 1)) : BASE.concat(L >= 4 ? ['q', 'w'] : [], L >= 6 ? ['tf', 'lf'] : []);
  mix.forEach(function (k) { var q = G[k](); if (q) out.push(q); });
  return out.sort(function (x, y) { return BASE.indexOf(x.t === 'rf' ? 'lf' : x.t) - BASE.indexOf(y.t === 'rf' ? 'lf' : y.t); });
}
function abGrade(q, a) { // 一題有沒有答對。a：選項號碼；排序題是字卡號碼的順序；簡答題是文字
  if (q.t === 'sq' || q.t === 'od') return Array.isArray(a) && a.length === q.tk.length && a.slice().sort(function (x, y) { return x - y; }).every(function (x, i) { return x === i; }) && a.every(function (x, i) { return q.tk[x] === q.tk[i]; });
  if (q.t === 'sa') { var s = ' ' + String(a == null ? '' : a).toLowerCase().slice(0, 200).replace(/[^a-z0-9]+/g, ' ') + ' '; return q.k.some(function (k) { return s.indexOf(' ' + k) >= 0; }); }
  return typeof a === 'number' && a === q.a;
}
/* ab-plan 結束 */

/* ---------- 書本資料（從網站讀，存在快取） ---------- */
function abBase() { return String(PropertiesService.getScriptProperties().getProperty('WORDBANK_URL') || WB_URL).replace(/[^\/]*$/, '') + 'data/audiobooks/'; }
function abFetch(f) {
  var r = UrlFetchApp.fetch(abBase() + f + '?t=' + Date.now(), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('讀不到有聲書資料（網站回應 ' + r.getResponseCode() + '），請稍後再試');
  var o = parse(r.getContentText('UTF-8')); if (!o) throw new Error('有聲書資料格式不對'); return o;
}
function abIndex(fresh) {
  var c = txCache(), h = !fresh && c && c.get('ab_idx'); if (h) return parse(h);
  var o = {}; (abFetch('index.json').books || []).forEach(function (b) { if (b.on !== false) o[b.id] = b.v; });
  if (c) try { c.put('ab_idx', JSON.stringify(o), 1800); } catch (e) { }
  return o;
}
function abBook(id, v) { // v：玩家畫面上那本書的版本；和網站不一樣就請玩家重新整理，避免題目對不起來
  id = String(id || ''); if (!/^[a-z0-9-]{3,30}$/.test(id)) throw new Error('沒有這本書');
  var ix = abIndex(); if (ix[id] !== v) ix = abIndex(true);
  if (!ix[id]) throw new Error('沒有這本書'); if (ix[id] !== v) throw new Error('這本書剛更新過，請重新整理頁面');
  var c = txCache(), k = 'ab_b_' + id + '_' + v, h = c && c.get(k); if (h) return parse(h);
  var b = abFetch(id + '.json'); if (c) try { c.put(k, JSON.stringify(b), 21600); } catch (e) { }
  return b;
}

/* ---------- 紀錄 ---------- */
function abRows(name) {
  abInit(); return sheet('abp').getDataRange().getValues().map(function (r, i) { return { row: i + 1, name: String(r[0]), id: String(r[1]), at: r[2], coin: +r[3] || 0, xp: +r[4] || 0, best: +r[5] || 0, s: +r[6] || 0, p3: r[7] || '', n: +r[8] || 0 }; })
    .filter(function (r) { return r.row > 1 && r.name === String(name); });
}
function abInfoAct(b) { var u = auth(b), o = {}; abRows(u.name).forEach(function (r) { o[r.id] = { s: r.s, best: r.best, paid: r.at ? 1 : 0, p3: r.p3 ? 1 : 0, n: r.n }; }); return { success: true, books: o }; }

/* ---------- 開始測驗：雲端給亂數種子，記下開始時間 ---------- */
function abStartAct(b) {
  var u = auth(b), bk = abBook(b.id, b.v), c = txCache(), sid = uid(), seed = Math.floor(Math.random() * 4294967296), nv = b.nv ? 1 : 0;
  if (!c) throw new Error('雲端暫時不能出題，請稍後再試');
  c.put('ab_s_' + u.name, JSON.stringify({ sid: sid, id: bk.bookId, v: b.v, seed: seed, nv: nv, at: Date.now() }), 7200);
  return { success: true, sid: sid, seed: seed, nv: nv };
}

/* ---------- 交卷：雲端批改，第一次完成／第一次三星發獎 ---------- */
function abSubmitAct(b) {
  var u = auth(b), c = txCache(), old0 = txFind(u.name, b.txid); if (old0) { old0.dup = true; return old0; }
  var done = parse((c && c.get('ab_r_' + u.name)) || ''); if (done && done.sid === String(b.sid || '')) return abAgain(u, done.out); // 上次其實已經交成功，只是玩家沒收到回應
  var s = parse((c && c.get('ab_s_' + u.name)) || ''); if (!s || s.sid !== String(b.sid || '') || s.id !== String(b.id)) throw new Error('這份測驗已經過期，請重新開始測驗');
  var bk = abBook(s.id, s.v), qs = abPlan(bk, s.seed, s.nv), ans = b.ans, n = qs.length, gap = (Date.now() - s.at) / 1000;
  if (!Array.isArray(ans) || ans.length !== n) throw new Error('答案的題數不對，請重新開始測驗');
  if (gap < n * AB_SEC) throw new Error('作答太快了，請仔細看完題目再交卷');
  var res = qs.map(function (q, i) { return abGrade(q, ans[i]); }), ok = res.filter(Boolean).length, sc = Math.round(ok / n * 100), pass = sc >= AB_PASS;
  var sh = [].concat(b.sh || []), shn = bk.shadow.filter(function (x, i) { return (+sh[i] || 0) >= AB_REPS; }).length; // 指定跟讀的句子有幾句達到次數（玩家裝置回報）
  var cp = [].concat(b.cp || []), cpn = bk.questions.w.filter(function (w, i) { return cp[i] === w.a; }).length; // 故事理解：最後的答案由雲端核對
  var star = !pass ? 0 : sc >= AB_THREE && shn === bk.shadow.length && cpn === bk.questions.w.length ? 3 : sc >= AB_THREE ? 2 : 1;
  var ty = {}, wr = []; qs.forEach(function (q, i) { var t = ty[q.t] = ty[q.t] || [0, 0]; t[1]++; if (res[i]) t[0]++; else wr.push({ t: q.t, q: String(q.t === 'sq' || q.t === 'od' ? q.tk.join(' ') : q.t === 'lw' ? q.w : q.q).slice(0, 160) }); });
  var sec = Math.max(30, Math.min(7200, Math.round(+b.sec || 0)));
  return withLock(function () {
    var old = txFind(u.name, b.txid); if (old) { old.dup = true; return old; }
    var s2 = parse((c && c.get('ab_s_' + u.name)) || ''); if (!s2 || s2.sid !== s.sid) { var dn2 = parse((c && c.get('ab_r_' + u.name)) || ''); if (dn2 && dn2.sid === s.sid) return abAgain(u, dn2.out); throw new Error('這份測驗已經交過了'); }
    abInit(); var dk = 'ab_d_' + u.name + '_' + asgDay(), dn = +c.get(dk) || 0; if (dn >= AB_DAY_MAX) throw new Error('今天的測驗次數已經到上限，明天再來');
    c.remove('ab_s_' + u.name); c.put(dk, String(dn + 1), 90000); // 一份題目只能交一次
    if (b.push) walletPush(u, b.push.wallet, b.push.at, b.push.log);
    var r = abRows(u.name).filter(function (x) { return x.id === s.id; })[0], first = pass && !(r && r.at), three = star === 3 && !(r && r.p3), now = new Date(), rw = AB_RW[bk.difficulty];
    var out = { success: true, id: s.id, sc: sc, ok: ok, n: n, star: star, pass: pass, res: res.map(function (x) { return x ? 1 : 0; }), first: first, three: three, coin: 0, xp: 0, ticket: 0, shn: shn, cpn: cpn };
    if (first) {
      var tb = PERMS[u.role] ? 0 : ttBonus(u.name, ['readCoin', 'lcoin']); out.coin = Math.round(rw[0] * (1 + tb)); out.xp = rw[1]; // 稱號加成和閱讀探索相同
    }
    if (three) out.ticket = rw[2];
    var row = [u.name, s.id, r && r.at ? r.at : first ? now : '', (r ? r.coin : 0) + out.coin, (r ? r.xp : 0) + out.xp, Math.max(sc, r ? r.best : 0), Math.max(star, r ? r.s : 0), three ? now : (r && r.p3) || '', (r ? r.n : 0) + 1, now];
    if (r) sheet('abp').getRange(r.row, 1, 1, row.length).setValues([row]); else sheet('abp').appendRow(row); // 先記下「已發」再發獎：中途斷線也不會重複發
    if (out.coin) {
      var w = getWallet(u.name), wl = walletOf(w), at = Math.max(Date.now(), w ? w.at + 1 : 0); wl.starCoin += out.coin;
      putWallet(u.name, wl, at, w, '有聲書圖書館', b.txid, '《' + bk.titleZh + '》首次完成'); out.wallet = wl; out.at = at;
    }
    if (three) sheet('mail').appendRow([uid(), u.name, '🎧 有聲書三星獎勵', '親愛的冒險者：\n\n恭喜你第一次用三顆星讀完《' + bk.titleZh + '》（' + bk.titleEn + '）！這是圖書館送你的禮物，請收下。', JSON.stringify(cleanRw([{ k: 'wishTicket', n: rw[2] }])), '', now, '星辰有聲書圖書館']);
    var tyx = JSON.stringify(ty);
    sheet('abl').appendRow([now, u.name, s.id, safe(bk.titleZh), sc, star, ok, n, sec, JSON.stringify(wr), tyx, shn, cpn]);
    if (pass) { // 通過才算讀完一篇：接上原本的閱讀排行、每日閱讀、連續天數、閱讀稱號
      var g = function (L) { var a = [0, 0]; L.forEach(function (k) { if (ty[k]) { a[0] += ty[k][0]; a[1] += ty[k][1]; } }); return a[1] ? a : null; }, t2 = {}, m = { mc: g(['ez', 'ze', 'lw', 'q']), tf: g(['tf']), fill: g(['lf', 'rf']), order: g(['od']), seq: g(['sq']), w5: g(['w']) };
      Object.keys(m).forEach(function (k) { if (m[k]) t2[k] = m[k]; });
      sheet('rlog').appendRow([now, u.name, s.id, safe('🎧 ' + bk.titleZh), sc, star, ok, n, sec, JSON.stringify(wr), JSON.stringify(rdTy(t2))]);
      try { out.titles = rdTitles(u); } catch (e) { }
    }
    txAdd(u.name, 'audiobook', '有聲書《' + bk.titleZh + '》' + sc + ' 分' + (first ? ' 首次完成' : '') + (three ? ' 首次三星' : ''), 1, 0, '', '', b.txid, out);
    try { c.put('ab_r_' + u.name, JSON.stringify({ sid: s.sid, out: out }), 7200); } catch (e) { }
    return out;
  });
}
function abAgain(u, out) { var w = getWallet(u.name); out.dup = true; if (out.wallet && w) { out.wallet = walletOf(w); out.at = w.at; } return out; } // 重送：回傳上次的結果和現在的錢包，不會再發一次

/** 檢查：在 Apps Script 選這個函式按「執行」，看執行紀錄。只讀資料，不會發獎或改紀錄 */
function 有聲書檢查() {
  abInit(); var ix = abIndex(true), ids = Object.keys(ix), bad = [];
  ids.forEach(function (id) { try { var b = abBook(id, ix[id]), q = abPlan(b, 12345, 0); if (q.length < 8 || !AB_RW[b.difficulty]) throw new Error('題目不夠'); } catch (e) { bad.push(id + '：' + e.message); } });
  Logger.log(bad.length ? '❌ ' + bad.join('\n') : '✅ 讀到 ' + ids.length + ' 本有聲書，題目都正常'); return bad.length === 0;
}

/* ---------- 登記動作 ---------- */
(function () { try { if (typeof ACTIONS === 'object' && ACTIONS) { ACTIONS.abInfo = function (b) { return abInfoAct(b); }; ACTIONS.abStart = function (b) { return abStartAct(b); }; ACTIONS.abSubmit = function (b) { return abSubmitAct(b); }; } } catch (e) { } })();
