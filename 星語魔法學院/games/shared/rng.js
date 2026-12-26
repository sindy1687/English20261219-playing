/* 亂數：同一個種子每次結果都一樣，雲端才能重玩核對 */
var PK_R = typeof PK_R === 'object' && PK_R ? PK_R : {};
function pkRng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function pkShuffle(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
/* 用操作紀錄重玩一局；操作不合理會回傳 null */
function pkReplay(id, seed, mode, log, dur) {
  var R = PK_R[id]; if (!R || typeof log !== 'string' || log.length > 40000 || log.length % R.size) return null;
  var S = R.init(seed, mode), n = log.length / R.size; if (!S || dur < n * R.pace) return null;
  for (var i = 0; i < n; i++) if (!R.step(S, log.substr(i * R.size, R.size))) return null;
  return R.end(S, dur);
}
