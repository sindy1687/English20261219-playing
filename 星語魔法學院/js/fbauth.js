/* 統一 Firebase 登入層：全站玩家共用一個 Firebase app＋一條 RTDB 連線。
   通訊錄、多人遊戲、同樂會各自呼叫 ZFB.go(api) 拿 {db, uid, claims, feat}；
   api 是各功能自己的雲端呼叫函式（action→Promise<json>），ZFB 只管登入。
   憑證效期一小時，55 分鐘內重複呼叫直接回已登入的連線，不會再打後台。
   連不上丟錯：各功能自己決定怎麼退回舊模式。 */
window.ZFB = (function () {
  'use strict';
  var FB = (/\/(cafe|world)\/[^/]*$/.test(location.pathname) ? '../' : '') + 'js/vendor/firebase-', FBV = '-compat.js?v=13.5.1';
  var st = { app: null, db: null, uid: '', claims: {}, feat: {}, exp: 0, p: null, js: null, ac: false, rc: null, rcp: null, gen: 0, seed: null };
  function load(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('無法載入即時層元件')); }; document.head.appendChild(s); }); }
  function js() { if (!st.js) st.js = ['app', 'auth', 'database'].reduce(function (p, n) { return p.then(function () { return load(FB + n + FBV); }); }, Promise.resolve()); return st.js; }
  function warm() { js().catch(function () { st.js = null; }); } // 按下登入就先載入元件，不用等帳號確認完；失敗的話要用時再載一次
  function seed(j) { st.seed = j && j.token && j.uid ? { j: j, t: Date.now(), gen: st.gen } : null; } // 登入時一起拿到的憑證：下一次 go() 直接用，不必再問雲端
  function first() { var s = st.seed; st.seed = null; return s && s.gen === st.gen && Date.now() - s.t < 300000 ? s.j : null; }
  function js2(n) { return load(FB + n + FBV); }
  function cur() { return { db: st.db, uid: st.uid, claims: st.claims, feat: st.feat }; }
  function go(api, data) {
    if (st.db && st.exp > Date.now() + 60000) return Promise.resolve(cur());
    if (st.p) return st.p;
    var gen = st.gen, mine;
    mine = st.p = js().then(function () { return first() || api('fbAuth', data || {}); }).then(function (j) {
      var C = window.ZODIAC_CLOUD || {}, f = window.firebase;
      if (!C.rtdb || !C.firebase) throw new Error('Firebase 還沒有設定完成');
      if (!st.app) st.app = f.initializeApp(Object.assign({}, C.firebase, { databaseURL: C.rtdb }), 'zfb');
      var d = Promise.resolve();
      if (C.appCheck && !st.ac) d = js2('app-check').then(function () { // App Check 要在連線前啟動（reCAPTCHA v3，ZODIAC_CLOUD.appCheck 填站台金鑰）
        st.ac = true; var ac = st.app.appCheck();
        try { ac.activate(new f.appCheck.ReCaptchaV3Provider(C.appCheck), true); } catch (e) { try { ac.activate(C.appCheck, true); } catch (e2) { if (window.console) console.warn('[AppCheck]', e2); } }
      });
      return d.then(function () {
        if (!st.db) { st.db = st.app.database(); } else st.db.goOnline();
        if (C.authEmu && !st.emu) { st.emu = true; st.app.auth().useEmulator(C.authEmu, { disableWarnings: true }); } // 只有本機測試會設定
        var a = st.app.auth();
        return a.setPersistence(f.auth.Auth.Persistence.NONE).then(function () { return a.signInWithCustomToken(j.token); }).then(function (r) {
          if (gen !== st.gen) throw new Error('帳號已經切換');
          if (!r.user || r.user.uid !== j.uid) throw new Error('登入身分不一致');
          st.uid = j.uid; st.claims = j.claims || {}; st.feat = j.feat || {}; st.exp = Date.now() + 55 * 60000;
        });
      });
    }).then(function () { if (st.p === mine) st.p = null; return cur(); }, function (e) { if (st.p === mine) st.p = null; throw e; });
    return st.p;
  }
  function reset() { // 換帳號：登出後下次 go() 會重新取憑證（app 不刪，重簽即可）
    st.gen++; st.p = null; st.seed = null; st.uid = ''; st.claims = {}; st.feat = {}; st.exp = 0;
    try { if (st.app) { st.app.auth().signOut(); if (st.db) st.db.goOffline(); } } catch (e) { } // 登出後不佔連線名額
  }
  /* ----- Firestore REST：用登入後的 ID token 直接讀文件，不用再載入 firestore SDK ----- */
  function fsDec(v) {
    if (!v) return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return +v.integerValue;
    if ('doubleValue' in v) return v.doubleValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsDec);
    if ('mapValue' in v) return fsObj(v.mapValue.fields);
    return null;
  }
  function fsObj(f) { var o = {}; Object.keys(f || {}).forEach(function (k) { o[k] = fsDec(f[k]); }); return o; }
  function fsGet(path, mask) { // path 例：'players/u123'；mask＝只要的欄位名（小讀取省流量）
    if (!st.app) return Promise.reject(new Error('還沒登入 Firebase'));
    var u = st.app.auth().currentUser;
    if (!u) return Promise.reject(new Error('還沒登入 Firebase'));
    return u.getIdToken().then(function (t) {
      var C = window.ZODIAC_CLOUD || {}, pid = C.firebase && C.firebase.projectId;
      var url = 'https://firestore.googleapis.com/v1/projects/' + pid + '/databases/(default)/documents/' + path + (mask && mask.length ? '?mask.fieldPaths=' + mask.map(encodeURIComponent).join('&mask.fieldPaths=') : '');
      return fetch(url, { headers: { Authorization: 'Bearer ' + t } });
    }).then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('Firestore 讀取失敗（' + r.status + '）');
      return r.json();
    }).then(function (j) { return j && j.fields ? fsObj(j.fields) : null; });
  }
  function token() { var u = st.app && st.app.auth().currentUser; return u ? u.getIdToken() : Promise.reject(new Error('還沒登入 Firebase')); } // 給 Cloudflare 備份驗證身分用
  function fsQuery(parent, coll, by, before, n) { // 讀自己的一段清單（新到舊）；能不能讀由 Firestore 規則決定
    var u = st.app && st.app.auth().currentUser; if (!u) return Promise.reject(new Error('還沒登入 Firebase'));
    return u.getIdToken().then(function (t) {
      var C = window.ZODIAC_CLOUD || {}, host = C.fsEmu || 'https://firestore.googleapis.com';
      return fetch(host + '/v1/projects/' + C.firebase.projectId + '/databases/(default)/documents/' + parent + ':runQuery', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: by }, op: 'LESS_THAN', value: { integerValue: String(Math.floor(before)) } } }, orderBy: [{ field: { fieldPath: by }, direction: 'DESCENDING' }], limit: n } }) });
    }).then(function (r) { if (!r.ok) throw new Error('歷史通知讀取失敗（' + r.status + '）'); return r.json(); })
      .then(function (L) { return L.filter(function (x) { return x.document; }).map(function (x) { var o = fsObj(x.document.fields); o.id = x.document.name.split('/').pop(); return o; }); });
  }
  /* ----- Remote Config：非敏感活動設定（Firebase 主控台編輯；5 分鐘抓一次） ----- */
  function rc() { // 回傳 Remote Config 實體（已 fetch＋activate）；還沒登入就拒絕
    if (!st.app) return Promise.reject(new Error('還沒登入 Firebase'));
    if (st.rc) return Promise.resolve(st.rc);
    if (!st.rcp) st.rcp = js2('remote-config').then(function () {
      var rc = st.app.remoteConfig();
      rc.settings.minimumFetchIntervalMillis = 300000;
      return rc.fetchAndActivate().then(function () { st.rc = rc; return rc; });
    });
    return st.rcp;
  }
  function rcGet(key, dft) { // 拿非敏感設定值；沒這個鍵或連不上回 dft
    return rc().then(function (rc) { var v = rc.getValue(key); return v.getSource() === 'static' ? dft : v.asString(); }).catch(function () { return dft; });
  }
  return { go: go, reset: reset, warm: warm, seed: seed, db: function () { return st.db; }, uid: function () { return st.uid; }, claim: function (k) { return st.claims[k]; }, feat: function (k) { return st.feat[k] !== false; }, info: cur, fsGet: fsGet, token: token, fsQuery: fsQuery, rcGet: rcGet };
})();
