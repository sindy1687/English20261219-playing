/* 星語即時層（網頁端）：用 EventSource 監聽 Firebase Realtime Database 的 /pub（唯讀、不含個資）
 * 不載入 Firebase SDK；沒有設定 ZODIAC_CLOUD.rtdb 或瀏覽器不支援時什麼都不做，網站照舊用 Apps Script 輪詢。
 * 一個分頁一條連線；分頁切到背景超過 3 分鐘就先斷線（Firebase 免費方案最多 100 條同時連線），回來再接上。
 * ZRT.on(key, fn)：key＝wb（世界王快照）、ev（活動版本）、bc（GM 固定格式廣播）、bcSig（老師廣播訊號）
 */
(function () {
  'use strict';
  var C = window.ZODIAC_CLOUD || {}, URL = String(C.rtdb || '').replace(/\/+$/, '');
  var held = false, data = {}, subs = {}, es = null, live = false, first = true, hideT = 0;
  function emit(k, init) { (subs[k] || []).forEach(function (f) { try { f(data[k], init); } catch (e) { } }); }
  function setPath(p, v) { // p：['wb','hp']
    if (!p.length) return;
    var o = data; for (var i = 0; i < p.length - 1; i++) { if (!o[p[i]] || typeof o[p[i]] !== 'object') o[p[i]] = {}; o = o[p[i]]; }
    if (v === null) delete o[p[p.length - 1]]; else o[p[p.length - 1]] = v;
  }
  function apply(path, v, init) {
    var p = String(path || '/').split('/').filter(Boolean);
    if (!p.length) { var old = data; data = v && typeof v === 'object' ? v : {}; Object.keys(Object.assign({}, old, data)).forEach(function (k) { emit(k, init); }); return; }
    setPath(p, v); emit(p[0], init);
  }
  var via = null, viaF = null;
  /** 登入後已經有 Firebase 連線（js/notify.js）：公開快照改走那一條，關掉自己的，一位玩家只佔一個連線名額 */
  function useDb(db) {
    if (via) { try { via.off('value', viaF); } catch (e) { } via = viaF = null; live = false; }
    if (!db) { open(); return; }
    shut(); var one = true; via = db.ref('pub');
    viaF = function (s) { var v = s.val() || {}, old = data, init = one; one = false; live = true; data = v; Object.keys(Object.assign({}, old, v)).forEach(function (k) { if (init || JSON.stringify(old[k]) !== JSON.stringify(v[k])) emit(k, init); }); };
    via.on('value', viaF, function () { via = viaF = null; open(); });
  }
  function open() {
    if (!URL || !window.EventSource || es || held || via) return;
    first = true;
    try { es = new EventSource(URL + '/pub.json'); } catch (e) { es = null; return; }
    es.onopen = function () { live = true; };
    es.onerror = function () { live = false; }; // 瀏覽器會自己重連
    es.addEventListener('put', function (e) { var d; try { d = JSON.parse(e.data); } catch (x) { return; } var init = first && d.path === '/'; first = false; apply(d.path, d.data, init); live = true; });
    es.addEventListener('patch', function (e) { var d; try { d = JSON.parse(e.data); } catch (x) { return; } Object.keys(d.data || {}).forEach(function (k) { apply((d.path === '/' ? '' : d.path) + '/' + k, d.data[k], false); }); live = true; });
    ['cancel', 'auth_revoked'].forEach(function (n) { es.addEventListener(n, function () { shut(); }); });
  }
  function shut() { if (es) { try { es.close(); } catch (e) { } } es = null; if (!via) live = false; }
  document.addEventListener('visibilitychange', function () {
    clearTimeout(hideT);
    if (document.hidden) hideT = setTimeout(shut, 180000); else open();
  });
  window.addEventListener('pagehide', shut);
  window.addEventListener('pageshow', function (e) { if (e.persisted) open(); });

  /* ---------- 廣播：GM 固定格式的直接顯示；老師寫的只收到訊號，隨機等 0～15 秒再向 Apps Script 讀（避免 50 人同時讀） ---------- */
  var sigT = 0;
  function onBc(x, init) {
    if (init || !x || !x.id || !window.ZBroadcast || !window.ZBroadcast.feed) return; // 剛連上時收到的是舊廣播：不重播
    if (Math.abs(Date.now() - (+x.at || 0)) > 10 * 60000) return;
    window.ZBroadcast.feed({ bc: [x] }); // 不帶 bcAt：一分鐘一次的同步仍會照常補上漏掉的（同一則不會重複顯示）
  }
  function onSig(x, init) {
    if (init || !x) return;
    clearTimeout(sigT); sigT = setTimeout(function () { try { var c = window.ASTRA && ASTRA.cloud; if (c && c.sync) c.sync(); } catch (e) { } }, Math.random() * 15000);
  }

  window.ZRT = {
    on: function (k, f) { (subs[k] = subs[k] || []).push(f); if (data[k] !== undefined) try { f(data[k], true); } catch (e) { } },
    get: function (k) { return data[k]; },
    live: function () { return live; }, useDb: useDb,
    hold: function (v) { held = !!v; if (held) shut(); else open(); }, // 多人遊戲會自己連線：期間先放掉這一條，避免一個人佔兩個名額
    url: function () { return URL; }
  };
  window.ZRT.on('bc', onBc); window.ZRT.on('bcSig', onSig);
  if (URL) setTimeout(open, 800);
})();
