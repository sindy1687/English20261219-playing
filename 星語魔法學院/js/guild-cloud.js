/* 星辰公會：雲端連線。所有資料都由 Apps Script 驗證後才讀寫 Firestore，這裡沒有任何 Firebase 金鑰。 */
(function () {
  'use strict';
  var A = function () { return window.ASTRA || {}; };
  function on() { return !!(A().cloud && A().cloud.on && A().user && A().user()); }
  // 太忙、等鎖逾時、資料庫連線中斷：交易可能已經登記了，不能當成「被拒絕」（換新的交易編號會買兩次）
  var BUSY = /人比較多|再試一次|逾時|占用鎖定|太多同時|忙碌|lock|timed? ?out|too many/i, READ = ['me', 'badge', 'sync', 'quests', 'donates', 'shop', 'boss', 'bossRank', 'pet', 'research', 'treasure', 'ranking', 'rankIn', 'notices', 'list', 'members', 'apps', 'logs'];
  function call(op, data, safe) { // safe：重送不會重複生效的動作。全班同時按的時候會自動再送，最多 3 次
    var who = A().user && A().user(), go = function (n) { return once(op, data).catch(function (e) { if (e.server || e.stop || n >= 3 || !safe && READ.indexOf(op) < 0) throw e; return new Promise(function (r) { setTimeout(r, 900 * (n + 1) + Math.random() * 1500); }).then(function () { if (A().user() !== who) throw e; return go(n + 1); }); }); };
    return go(0);
  }
  function once(op, data) { // 錯誤有 server 標記＝伺服器明確拒絕；沒有＝連線問題，不確定有沒有成功
    if (!on()) return Promise.reject(Object.assign(new Error('要登入並連上雲端才能使用公會'), { stop: true }));
    var who = A().user();
    return A().cloud.api('guild', Object.assign({ op: op }, data || {})).then(function (j) {
      if (A().user() !== who) throw Object.assign(new Error('帳號已經切換'), { stop: true }); // 換帳號後才回來的資料不使用
      if (!j || !j.success) {
        var m = (j && j.message) || '雲端沒有回應', e = new Error(/未知的動作/.test(m) ? '公會後端還沒有安裝' : m);
        e.server = !!(j && j.message) && !BUSY.test(m); if (!e.server && j && j.message) e.message = '現在使用的人比較多'; throw e;
      }
      return j;
    });
  }
  function txid() { return 'gd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
  /** 會扣錢的動作：把還沒上傳的錢包變動一起送；成功後套用雲端回傳的錢包 */
  function pay(op, data) {
    var p = A().cloud.pending ? A().cloud.pending() : null, later = function () { if (p && A().cloud.later) A().cloud.later(); };
    if (p) data.push = p;
    return call(op, data, true).then(function (j) { if (j.wallet) A().cloud.setWallet(j.wallet, j.at); else later(); return j; }, function (e) { later(); throw e; });
  }
  window.GuildCloud = { on: on, call: call, pay: pay, txid: txid };
})();
