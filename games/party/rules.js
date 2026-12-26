/* 星語同樂會：判分（網頁和雲端共用）。ans：選擇題是選項編號、是非題 0＝是 1＝否、填空題可用 / 分開多個答案；open（自由作答）和 buzz（搶答）由主持人評分 */
function ptNorm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s'’"“”.,!?，。！？、；：;:（）()\-]/g, ''); }
function ptJudge(type, ans, a) { // true／false；需要主持人評分的回傳 null
  if (type === 'open' || type === 'buzz') return null; if (a == null || a === '') return false; if (type === 'mc' || type === 'tf') return String(a) === String(ans);
  var x = ptNorm(a); return !!x && String(ans).split('/').some(function (k) { return ptNorm(k) === x; });
}
function ptPoints(pts, sec, left, speed) { // 答對的分數：開啟速度加成時，越快越高（最低一半）
  if (!speed) return pts; var r = Math.max(0, Math.min(1, left / (sec * 1000))); return Math.round(pts * (0.5 + 0.5 * r));
}
