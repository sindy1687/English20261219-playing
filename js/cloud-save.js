/* 星語雲端存檔（玩家端）：本機保留份、同步排程、多裝置合併、狀態畫面、Cloudflare 備份。
   真正的上傳／下載在 index.html；這裡不決定金幣（錢包由雲端用增減量合併），也不能直接寫 Firestore。
   這個檔案要在 index.html 的主程式之前載入：重新整理後要先把雲端的新存檔套用好，遊戲才開始讀。 */
window.ZSave = (function () {
  'use strict';
  var W = window, L = W.localStorage, h = null, iv = 600, next = 0, fails = 0, st = 'idle', msg = '', busy = false, lastSnap = 0, lastErr = '', cf = '', cfAt = 0, cfErr = '', dlg = null, soon = false;
  var ASSET = /^zodiac_(cg_|items_|stats_)/; // 卡片、背包、道具、關卡、等級：互相有關，一定整組用同一邊，不能各拿一半（會重複）
  var SKIP = /^zodiac_(wallet|wlog|unsynced|walletat|syncok|saverev|savesq|role)_/; // 錢包另外合併，這些不跟著存檔還原
  function g(k) { try { return L.getItem(k); } catch (e) { return null; } } function s(k, v) { try { L.setItem(k, v); return true; } catch (e) { return false; } } function rm(k) { try { L.removeItem(k); } catch (e) { } }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function when(t) { return t ? new Date(t).toLocaleString('zh-TW', { hour12: false }) : '—'; }
  function dev() { var d = g('zsv_dev'); if (!/^[a-z0-9]{6,24}$/.test(d || '')) { d = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); s('zsv_dev', d); } return d; }
  /* 存檔序號：這台裝置看過的雲端版本。-1＝從來沒看過（新裝置），雲端不會讓它蓋掉別人 */
  function sq(u) { var v = g('zodiac_savesq_' + u); return v == null ? null : +v; } function setSq(u, n) { if (n != null && isFinite(n)) s('zodiac_savesq_' + u, String(+n)); }
  function tag(u) { var v = sq(u), o = { dv: dev() }; if (v != null) o.sq = v; else if (!g('zodiac_syncok_' + u) && !g('zodiac_saverev_' + u)) o.sq = -1; var c = cnt(); if (Object.keys(c).length) o.pc = c; if (lastErr) { o.lf = lastErr; o.pend = h ? h.pending() : 0; } return o; }

  /* 效能統計：登出、逾時、重複存檔攔截的次數，跟著下一次存檔送給 GM 看（只是統計，不影響存檔） */
  var pf = null; function cnt() { try { return JSON.parse(g('zsv_cnt') || '{}') || {}; } catch (e) { return {}; } } function count(k, n) { var c = cnt(); c[k] = k === 'lo' || k === 'rt' || k === 'li' ? Math.round(n) : (+c[k] || 0) + n; s('zsv_cnt', JSON.stringify(c)); }
  function report(url, ss, pend) { try { if (navigator.sendBeacon(url, new Blob([JSON.stringify({ action: 'savePf', username: ss.username, token: ss.token, pc: cnt(), pend: pend || 0 })], { type: 'text/plain;charset=utf-8' }))) rm('zsv_cnt'); } catch (e) { } }

  /* ---------- 三方合併：上次和雲端相同的那份（base）、這台裝置（mine）、雲端（cloud） ---------- */
  function merge(base, mine, cloud, prefer) { // prefer：'cloud'＝兩邊都改過時用雲端、'mine'＝用這台；沒給而且卡片道具兩邊都改過 → clash
    var ks = {}, k, a = { m: 0, c: 0 }, set = {}, del = [], small = 0; [base || {}, mine, cloud].forEach(function (o) { for (var x in o) if (!SKIP.test(x)) ks[x] = 1; });
    function ch(x) { var b = base ? base[x] : undefined, m = mine[x], c = cloud[x]; return m === c ? 0 : m === undefined ? 2 : base ? (m !== b ? 1 : 0) | (c !== b ? 2 : 0) : c === undefined ? 1 : 3; } // 1＝這台改過、2＝雲端改過；這台沒有的一律當成雲端比較完整
    for (k in ks) if (ASSET.test(k)) { var v = ch(k); if (v & 1) a.m = 1; if (v & 2) a.c = 1; }
    var clash = !!(a.m && a.c), side = clash ? prefer : a.c ? 'cloud' : 'mine'; if (clash && !prefer) return { clash: true };
    for (k in ks) { var w = ch(k), take = ASSET.test(k) ? side === 'cloud' && w : w === 2 || w === 3 && prefer === 'cloud'; if (w === 3) small++; if (!take) continue; if (cloud[k] === undefined) { if (clash && ASSET.test(k) || base && base[k] !== undefined) del.push(k); } else set[k] = cloud[k]; }
    return { clash: false, both: clash || small > 0, set: set, del: del, n: Object.keys(set).length + del.length };
  }
  /* 遊戲正在執行時不能直接改本機資料（會被記憶體裡的舊資料蓋回去）：先放著，重新整理後第一件事就是套用 */
  function stash(u, r) { return s('zsv_apply', JSON.stringify({ u: u, set: r.set, del: r.del })); }
  function put(r) { Object.keys(r.set).forEach(function (k) { if (!s(k, r.set[k])) throw new Error('這台裝置的儲存空間不足'); }); r.del.forEach(rm); }
  function applyPending() { var t = g('zsv_apply'); if (!t) return; try { var o = JSON.parse(t); rm('zsv_apply'); put(o); soon = true; } catch (e) { if (W.console) console.warn('[雲端存檔] 套用失敗', e); } }

  /* ---------- 本機保留份（IndexedDB）：每個帳號最近 6 份，覆蓋本機資料前一定先留 ---------- */
  var dbp = null;
  function db() { if (!dbp) dbp = new Promise(function (ok, no) { var r = indexedDB.open('zodiac-save-safe', 1); r.onupgradeneeded = function () { r.result.createObjectStore('snap', { keyPath: 'id' }).createIndex('u', 'u'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); return dbp; }
  function snaps(u) { return db().then(function (d) { return new Promise(function (ok) { var q = d.transaction('snap').objectStore('snap').index('u').getAll(u); q.onsuccess = function () { ok((q.result || []).sort(function (a, b) { return b.at - a.at; })); }; q.onerror = function () { ok([]); }; }); }).catch(function () { return []; }); }
  function snap(u, data, why) {
    if (!u || !data || !Object.keys(data).length) return Promise.resolve(false);
    return snaps(u).then(function (S) { return db().then(function (d) { return new Promise(function (ok) {
      var t = d.transaction('snap', 'readwrite'), o = t.objectStore('snap'), now = Date.now(), auto = why === '自動保留', A = S.filter(function (x) { return x.why === '自動保留'; }), B = S.filter(function (x) { return x.why !== '自動保留'; });
      o.put({ id: auto && A[0] && now - A[0].at < 6e5 && A.length > 1 ? A[0].id : u + '|' + now + '|' + Math.random().toString(36).slice(2, 6), u: u, at: now, why: why, data: data }); // 10 分鐘內的自動保留只更新同一份
      A.slice(3).concat(B.slice(5)).forEach(function (x) { o.delete(x.id); }); t.oncomplete = function () { ok(true); }; t.onerror = function () { ok(false); };
    }); }); }).catch(function () { return false; });
  }

  /* ---------- 同步排程：同一時間只有一個上傳；失敗用越來越長的間隔重試 ---------- */
  function init(x) { h = x; next = Date.now() + 20000; setInterval(tick, 10000); if (soon) kick(4000); // 剛合併完：早點把合併結果送上去
    W.addEventListener('zwallet', function () { if (iv < 600) next = Math.min(next, Date.now() + 8000); }); W.addEventListener('offline', function () { set('offline'); }); W.addEventListener('online', function () { fails = 0; next = Date.now() + 1500; set('wait'); setTimeout(tick, 1600); }); document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') keep(true); }); cf = g('zsv_cf') || ''; }
  function keep(now) { var u = h && h.user(); if (!u || (!now && Date.now() - lastSnap < 30000) || !h.changed()) return; lastSnap = Date.now(); snap(u, h.collect(), '自動保留'); }
  function tick() {
    if (!h || !h.user() || api.frozen || busy) return; if (navigator.onLine === false) { set('offline'); return keep(); }
    if (!h.changed()) { if (st !== 'ok' && st !== 'fail' && g('zodiac_syncok_' + h.user())) set('ok'); return cfTick(); }
    keep(); if (st === 'ok' || st === 'idle' || st === 'offline') set('wait'); if (Date.now() < next || dlg) return;
    busy = true; next = Date.now() + iv * 1000; Promise.resolve(h.upload()).catch(function () { }).then(function () { busy = false; });
  }
  function kick(ms) { next = Date.now() + (ms || 0); setTimeout(tick, (ms || 0) + 50); }
  function replied(u, j, t) { // 只有後端回覆成功才會進來
    rm('zsv_cnt'); if (t) { pf = Object.assign(t, { srv: j.pf || null, same: !!j.same }); count('rt', t.net); }
    if (j.sq != null) setSq(u, j.sq); if (j.iv >= 30) iv = Math.min(1800, +j.iv); if ('cf' in j) { cf = /^https:\/\//.test(j.cf || '') ? j.cf : ''; s('zsv_cf', cf); } fails = 0; lastErr = ''; next = Date.now() + iv * 1000 * (.9 + Math.random() * .2);
  }
  function failed(m) { fails++; lastErr = String(m || '').slice(0, 80); next = Date.now() + Math.min(600, 5 * Math.pow(3, Math.min(fails - 1, 5))) * 1000 * (.8 + Math.random() * .4); set(navigator.onLine === false ? 'offline' : 'fail', lastErr); if (h) snap(h.user(), h.collect(), '自動保留'); }

  /* ---------- Cloudflare 第二備份：只送登入憑證，內容由 Worker 自己去 Firestore 讀 ---------- */
  function cfCall(path, post) { return h.token().then(function (t) { var c = new AbortController(), k = setTimeout(function () { c.abort(); }, 20000); return fetch(cf + path, { method: post ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + t }, signal: c.signal }).then(function (r) { return r.json(); }).finally(function () { clearTimeout(k); }); }).then(function (j) { if (!j || !j.success) throw new Error(j && j.message || 'Cloudflare 沒有回應'); return j; }); }
  function cfTick(now) { var u = h.user(); if (!cf || !u || (!now && (document.hidden || Date.now() - cfAt < 15 * 60000))) return; var d = +g('zsv_cfsq_' + u) || -1; if (!now && sq(u) === d) return; cfAt = Date.now() + Math.random() * 6e4; return cfCall('/backup', true).then(function (j) { cfErr = ''; s('zsv_cfsq_' + u, String(j.sq)); s('zsv_cfat_' + u, String(j.bat)); draw(); }).catch(function (e) { cfErr = String(e.message || e).slice(0, 80); draw(); }); } // 失敗不影響正式存檔
  function cfGet() { cf = cf || g('zsv_cf') || ''; if (!cf || !h) return Promise.resolve(null); return cfCall('/save').then(function (j) { var d = JSON.parse(j.data); if (h.hash(d) !== j.h) throw new Error('備份內容不完整'); return { success: true, data: d, rev: j.rev, sq: j.sq, from: 'cf' }; }).catch(function () { return null; }); }

  /* ---------- 兩台裝置都有新進度：問玩家要用哪一份，另一份一定留著 ---------- */
  function info(d, u) { function o(k) { try { return JSON.parse(d['zodiac_' + k + '_' + u] || 'null') || {}; } catch (e) { return {}; } } var c = o('cg_cards'), p = o('cg_prog'), t = o('stats'); return '等級 ' + (+t.lv || 1) + '、卡片 ' + (Array.isArray(c) ? c.length : Object.keys(c).length) + ' 張、通關 ' + Object.keys(p.clear || p.stars || p.done || {}).length + ' 關'; }
  function ask(u, mine, j) {
    set('clash'); if (dlg) return dlg;
    dlg = new Promise(function (ok) {
      var d = document.createElement('div'); d.className = 'zsv-ov'; d.innerHTML = '<div class="zsv-box" role="dialog" aria-modal="true" aria-labelledby="zsvT"><h3 id="zsvT">' + (j.shrink ? '這台裝置的存檔不完整' : '兩台裝置都有新進度') + '</h3><p>' + (j.shrink ? '為了保護你的資料，這次沒有覆蓋雲端。建議使用雲端的存檔。' : '你在別的裝置玩過，這台裝置也有還沒上傳的進度。卡片和道具不能相加，請選擇要繼續使用哪一份。') + '</p>' +
        '<div class="zsv-two"><button type="button" data-p="cloud"><b>☁ 使用雲端存檔</b><span>' + esc(info(j.data || {}, u)) + '</span><small>存檔時間 ' + esc(when(Date.parse(j.at || '') || 0)) + '</small></button><button type="button" data-p="mine"><b>📱 使用這台裝置</b><span>' + esc(info(mine, u)) + '</span><small>現在正在玩的進度</small></button></div><p class="zsv-s">沒選的那一份會保留下來，需要時可以請老師幫忙復原。金幣和星鑽不受影響。</p></div>';
      d.onclick = function (e) { var b = e.target.closest('[data-p]'); if (!b) return; if (b.dataset.p === 'mine' && j.shrink && !W.confirm('確定用這台裝置不完整的存檔覆蓋雲端嗎？')) return; d.remove(); ok(b.dataset.p); }; css(); document.body.appendChild(d); d.querySelector('button').focus();
    }).then(function (p) { dlg = null; return p; }, function (e) { dlg = null; throw e; }); return dlg;
  }

  /* ---------- 登出畫面：蓋住遊戲（登出時不會再產生新進度），照實際狀態換文字 ---------- */
  function leave() {
    css(); var d = document.createElement('div'); d.className = 'zsv-ov zsv-leave'; d.innerHTML = '<div class="zsv-box" role="dialog" aria-modal="true" aria-labelledby="zsvL"><div class="zsv-go"><i class="zsv-spin" aria-hidden="true"></i><h3 id="zsvL" role="status" aria-live="polite"></h3></div><div class="zsv-pick"></div></div>'; document.body.appendChild(d);
    var h3 = d.querySelector('h3'), k = d.querySelector('.zsv-pick'), done = null, ask = function (html) { k.innerHTML = html; d.classList.add('ask'); var b = k.querySelector('button'); if (b) b.focus(); return new Promise(function (ok) { done = ok; }); };
    k.onclick = function (e) { var b = e.target.closest('button'); if (!b || !done) return; var f = done; done = null; k.innerHTML = ''; d.classList.remove('ask'); f(b.dataset.v); };
    return {
      say: function (t) { h3.textContent = t; },
      choose: function (note) { return ask('<p>你的進度還在這台裝置上，沒有遺失。' + (note ? '<br><b>' + esc(note) + '</b>' : '') + '</p><div class="zsv-list1"><button type="button" data-v="wait">繼續等待</button><button type="button" data-v="retry">重新嘗試存檔</button><button type="button" data-v="backup">下載本機備份</button><button type="button" data-v="back">返回遊戲</button><button type="button" data-v="keep">保留本機進度後登出</button></div>'); },
      warn: function () { h3.textContent = '還沒有同步到雲端'; return ask('<p>進度已經確認保留在這台裝置。</p><p><b>在同步完成之前，其他裝置可能看不到最新進度。</b>下次請用這台裝置登入，系統會自動補傳。清除瀏覽器資料會讓這份進度消失。</p><div class="zsv-list1"><button type="button" data-v="yes">確定登出</button><button type="button" data-v="">先不要登出</button></div>').then(function (v) { return v === 'yes'; }); },
      close: function () { d.remove(); draw(); }
    };
  }

  /* ---------- 畫面 ---------- */
  var T = { idle: ['☁', '尚未確認雲端存檔'], ok: ['✅', '雲端存檔成功'], sync: ['🔄', '正在同步'], wait: ['⏳', '等待同步'], offline: ['📴', '離線模式，本機資料已保留'], fail: ['⚠️', '雲端同步失敗，本機資料已保留'], clash: ['🔀', '存檔版本衝突，請選擇要用哪一份'] };
  function set(x, m) { st = x; msg = m || ''; draw(); }
  function text() { var u = h && h.user(), at = u ? +g('zodiac_syncok_' + u) : 0; return T[st][0] + ' ' + T[st][1] + (msg && st === 'fail' ? '（' + msg + '）' : '') + (at ? '｜最後成功同步：' + when(at) : ''); }
  function css() { if (document.getElementById('zsvCss')) return; var e = document.createElement('style'); e.id = 'zsvCss'; e.textContent = '.zsv-ov{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:16px;background:rgba(20,8,50,.72);font-family:inherit}.zsv-box{width:min(560px,100%);max-height:90vh;overflow:auto;box-sizing:border-box;padding:20px 22px;border:3px solid #c9a24b;border-radius:18px;background:#fffaf0;color:#48266e;font-size:16px;line-height:1.6}.zsv-box h3{margin:0 0 8px;font-size:22px}.zsv-box p{margin:8px 0}.zsv-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.zsv-box button{padding:10px 14px;min-height:46px;border:2px solid #9a79ca;border-radius:12px;background:#f4edff;color:#48266e;font:inherit;font-weight:700;cursor:pointer}.zsv-box button:disabled{opacity:.55;cursor:wait}.zsv-two button{display:flex;flex-direction:column;gap:4px;align-items:flex-start;text-align:left}.zsv-two span{font-weight:400;font-size:15px}.zsv-box small,.zsv-s{font-weight:400;font-size:14px;color:#6b583a}.zsv-box dl{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:8px 0}.zsv-box dt{font-weight:700}.zsv-box dd{margin:0;overflow-wrap:anywhere}.zsv-bar{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.zsv-snap{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #e5d6b3;font-size:15px}.zsv-pill{position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:4000;padding:7px 16px;border:2px solid #f0b429;border-radius:20px;background:#fff7e0;color:#7a4300;font:700 15px/1.4 "Microsoft JhengHei",sans-serif;cursor:pointer;max-width:90vw}.zsv-leave{z-index:99990}.zsv-go{display:flex;align-items:center;gap:14px;min-height:56px}.zsv-go h3{margin:0;font-size:20px}.zsv-spin{flex:none;width:30px;height:30px;border:4px solid #e2d3f5;border-top-color:#7a52d0;border-radius:50%;animation:zsvR .9s linear infinite}.zsv-leave.ask .zsv-spin{display:none}@keyframes zsvR{to{transform:rotate(1turn)}}@media(prefers-reduced-motion:reduce){.zsv-spin{animation-duration:3s}}.zsv-list1{display:grid;gap:9px;margin-top:10px}.zsv-list1 button:first-child{background:#6d3fc0;color:#fff;border-color:#6d3fc0}.zsv-row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}#setPanel .zsv-row button{min-height:44px;font-size:17px;margin:0}@media(max-width:520px){.zsv-two{grid-template-columns:1fr}}'; document.head.appendChild(e); }
  function draw() {
    var e = document.getElementById('cloudSaveStatus'); if (e && h && h.user()) e.textContent = text(); css();
    var p = document.querySelector('.zsv-pill'), bad = (st === 'offline' || st === 'fail' && fails > 1) && h && h.user() && !document.querySelector('.zsv-ov'); if (!bad) { if (p) p.remove(); } else { if (!p) { p = document.createElement('button'); p.type = 'button'; p.className = 'zsv-pill'; p.onclick = open; document.body.appendChild(p); } p.textContent = T[st][0] + ' ' + T[st][1]; }
    var m = document.querySelector('.zsv-ov .zsv-live'); if (m) m.innerHTML = live();
  }
  function live() { var u = h.user(), c = +g('zsv_cfat_' + u), n = h.pending(); return '<dl><dt>目前狀態</dt><dd>' + esc(T[st][0] + ' ' + T[st][1] + (msg && st === 'fail' ? '（' + msg + '）' : '')) + '</dd><dt>最後成功同步</dt><dd>' + esc(when(+g('zodiac_syncok_' + u))) + '</dd><dt>待同步資料</dt><dd>' + n + ' 項' + (n && st !== 'fail' ? '（約 ' + Math.max(1, Math.ceil((next - Date.now()) / 1000)) + ' 秒後自動上傳）' : '') + '</dd><dt>存檔序號</dt><dd>' + (sq(u) == null ? '—' : sq(u)) + '</dd><dt>上次存檔耗時</dt><dd>' + (pf ? (pf.all / 1000).toFixed(1) + ' 秒' + (pf.srv ? '（伺服器 ' + (pf.srv.t / 1000).toFixed(1) + ' 秒，其餘是網路）' : '') : '—') + '</dd><dt>第二備份</dt><dd>' + (!cf ? '尚未啟用' : cfErr ? '暫時無法備份（' + esc(cfErr) + '），不影響正式存檔' : c ? '✅ Cloudflare 備份完成，' + esc(when(c)) : '等待第一次備份') + '</dd></dl>'; }
  function open() {
    if (!h || !h.user() || document.querySelector('.zsv-ov')) return; css(); var u = h.user(), d = document.createElement('div'); d.className = 'zsv-ov'; d.innerHTML = '<div class="zsv-box" role="dialog" aria-modal="true" aria-label="雲端存檔狀態"><h3>☁ 雲端存檔狀態</h3><div class="zsv-live">' + live() + '</div><div class="zsv-bar"><button type="button" data-a="sync">🔄 手動同步</button><button type="button" data-a="full">⬆ 重新上傳全部</button><button type="button" data-a="x">關閉</button></div><b>這台裝置保留的進度</b><div class="zsv-list"><p class="zsv-s">讀取中…</p></div><p class="zsv-s">可以下載後交給老師，請老師協助復原。</p></div>';
    var S = []; snaps(u).then(function (x) { S = x; d.querySelector('.zsv-list').innerHTML = S.length ? S.map(function (y, i) { return '<div class="zsv-snap"><span>' + esc(when(y.at)) + '<br><small>' + esc(y.why) + '</small></span><button type="button" data-d="' + i + '">下載</button></div>'; }).join('') : '<p class="zsv-s">還沒有保留的進度。</p>'; });
    d.onclick = function (e) { var b = e.target.closest('button'); if (e.target === d || b && b.dataset.a === 'x') { d.remove(); clearInterval(t); return draw(); } if (!b) return; if (b.dataset.d) { var y = S[+b.dataset.d], a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: '星語魔法學院', name: u, at: y.at, data: y.data })], { type: 'application/json' })); a.download = '星語存檔_' + u + '_' + new Date(y.at).toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 9000); return; }
      b.disabled = true; fails = 0; Promise.resolve(h.now(b.dataset.a === 'full')).then(function () { return cf ? cfTick(true) : 0; }).catch(function () { }).then(function () { b.disabled = false; draw(); }); };
    var t = setInterval(function () { if (d.isConnected) draw(); else clearInterval(t); }, 1000); document.body.appendChild(d); d.querySelector('button').focus();
  }
  var api = { frozen: false, dev: dev, sq: sq, setSq: setSq, tag: tag, merge: merge, stash: stash, put: put, applyPending: applyPending, snap: snap, snaps: snaps, init: init, tick: tick, kick: kick, replied: replied, failed: failed, set: set, text: text, state: function () { return st; }, cfGet: cfGet, ask: ask, open: open, leave: leave, err: function () { return lastErr; }, count: count, report: report, pending: function () { return h ? h.pending() : 0; }, perf: function () { return pf; } };
  applyPending(); return api;
})();
