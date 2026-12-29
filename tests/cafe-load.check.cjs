// 咖啡館壓力測試：20 人、50 人同時玩。用真正的 GAS 程式和規則，試算表、Firestore 用記憶體模擬；不會連到任何正式資料。
// 執行：node tests/cafe-load.check.cjs 50 [分鐘，預設 24] [專案資料夾]
const fs = require('fs'), path = require('path'), N = +process.argv[2] || 50, MIN = +process.argv[3] || 24, ROOT = process.argv[4] || path.join(__dirname, '..'); process.argv[2] = ROOT;
const src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').split('/* 1. 設定與權限 */')[0].replace("process.argv[2] || path.join(__dirname, '..')", 'process.argv[2]'); if (src.length < 5000) throw Error('找不到共用的模擬環境');
module._compile(src + '\n(' + main + ')(' + N + ',' + MIN + ');', __filename);
function main(N, MIN) {
  const T0 = process.hrtime.bigint(), st = {}, stat = (k) => st[k] = st[k] || { n: 0, ms: 0, max: 0, url: 0, rd: 0, wr: 0, sheet: 0, busy: 0 }; let sheets = 0, rd = 0, wr = 0, bytesOut = 0;
  /* 計數器：讀整張試算表的次數、Firestore 實際計費的讀寫 */
  const so = sheetOf; sheetOf = n => { const o = so(n), g = o.getDataRange; o.getDataRange = () => { sheets++; return g(); }; return o; };
  const f0 = fsCall; fsCall = (u, b) => { const r = f0(u, b); if (r[0] === 200) { if (/:batchGet$/.test(u)) rd += b.documents.length; else if (/:runQuery$/.test(u)) rd += Math.max(1, r[1].filter(x => x.document).length); else if (/:commit$/.test(u)) wr += b.writes.length; } return r; };
  const log = [], meter = (k, f) => { const s = stat(k), a = [FS.calls, rd, wr, sheets], t = process.hrtime.bigint(), r = f(), ms = Number(process.hrtime.bigint() - t) / 1e6; s.n++; s.ms += ms; s.max = Math.max(s.max, ms); s.url += FS.calls - a[0]; s.rd += rd - a[1]; s.wr += wr - a[2]; s.sheet += sheets - a[3]; if (r.code === 'busy') s.busy++; log.push(now); bytesOut = Math.max(bytesOut, JSON.stringify(r).length); return r; };
  for (let i = 0; i < 300; i++) user('p' + i, 20, 100); // 全校 300 個帳號，其中 N 個在玩
  user('gmgm', 1, 0, 0, 'super'); props.GUILD_SA = JSON.stringify({ client_email: 'x@demo', private_key: keys.privateKey, project_id: 'demo-guild' }); const who = Array.from({ length: N }, (_, i) => 'p' + i); adm('gmgm', 'cfg', { cfg: { testers: who, open: true, street: true } });
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; const start = now, end = start + MIN * 6e4, every = C.cfg.net.every * 1000, P = [], bad = [], ledger = p => { const L = p.S.led; let b = L[0][3]; for (let i = 1; i < L.length; i++) { b += L[i][2]; if (b !== L[i][3]) return false; } return L[L.length - 1][3] === p.S.coin && L.every(x => Number.isInteger(x[2])); };
  /* 全班在 20 秒內一起進來；之後第一次存檔的時間錯開（和 cloud.js 相同） */
  for (const n of who) { const p = new Page(n); p.at = start + rnd() * 2e4; p.next = p.at + every * (1 - rnd() * .6); P.push(p); }
  P.sort((a, b) => a.at - b.at).forEach(p => { now = Math.round(p.at); const j = meter('進入', () => p.open()); if (!j.success) bad.push(['進入', j]); p.last = now; p.act('buy', { flour: 10, sugar: 6, tea: 6, milk: 6 }); p.act('open'); });
  let lost = 0, replays = 0, dines = 0, hooked = 0;
  for (;;) {
    P.sort((a, b) => a.next - b.next); const p = P[0]; if (p.next > end) break; const at = Math.round(p.next), sec = Math.floor((at - p.last) / 1000); p.next += every; now = p.last;
    for (let i = 0; i < sec * 10; i++) { busy(p, i); C.sim.step(p.S); p.cur.n++; if (p.S.day.st === 'closed') p.act('open'); if (i % 600 === 0) for (const k of ['flour', 'sugar', 'butter', 'milk', 'tea', 'honey', 'cocoa', 'bread', 'star']) if (C.econ.have(p.S, k) < 8) p.act('buy', { [k]: 6 }); } C.events(); now = at; p.last = at;
    /* 弱網路：每 10 次有一次「已寫入但回應遺失」；每 15 次有一次另一筆寫入剛好插隊 */
    if (rnd() < .1) { FS.lostAck = 1; lost++; } if (rnd() < .066) { hooked++; FS.hook = () => { const k = P0 + SID[p.n], d = FS.docs.get(k); if (d) d.v = ++FS.ver; }; }
    const w = p.cut(), j = meter('定時存檔', () => call(p.n, 'sync', { x: w })); FS.lostAck = 0; FS.hook = null; if (!j.success || j.reject) { bad.push(['存檔', j.code || j.reject, j.message]); continue; } if (rnd() < .1) { replays++; const c = state(p.n).coin; const r = meter('重送', () => call(p.n, 'sync', { x: w })); if (!r.dup || state(p.n).coin !== c) bad.push(['重送算了兩次']); }
    p.k++; if (j.state) { bad.push(['雲端和網頁算出來不同', p.n]); p.S = C.save.load(j.state); } p.begin();
    /* 三分之一的人順便逛街買東西 */
    if (rnd() < .34) { meter('逛街', () => call(p.n, 'street')); const q = P[1 + Math.floor(rnd() * (P.length - 1))], v = meter('參觀', () => call(p.n, 'visit', { to: SID[q.n] })); if (v.success) { const r = meter('買料理', () => call(p.n, 'dine', { sid: p.sid, oid: 'x' + crypto.randomUUID(), vid: v.vid, dish: JSON.parse(v.state).menu[0] })); if (r.success) { dines++; p.S = C.save.load(r.state); p.begin(); } else if (!/太多|今天|不夠/.test(r.message)) bad.push(['買料理', r.message]); } else bad.push(['參觀', v.message]); }
  }
  let L = 0, same = 0; for (const p of P) { const s = state(p.n); if (JSON.stringify(s.S.coin) === JSON.stringify(s.coin)) same++; if (ledger({ S: s.S })) L++; else bad.push(['帳目不連續', p.n]); }
  const sold = P.reduce((a, p) => a + state(p.n).S.tot.sold, 0), inbox = [...FS.docs.keys()].filter(k => k.includes('/inbox/')).length; ok('沒有任何錯誤', !bad.length, bad.slice(0, 5)); ok('每間店的流水帳都接得起來', L === N, L); ok('列表金額＝存檔金額', same === N, same); ok('買幾次料理，店主信箱就有幾封', inbox === dines, [inbox, dines]); ok('學院錢包完全沒動', who.every(n => coin(n) === 100)); ok('全部有營業', sold > N * 20, sold);
  const h = 60 / MIN, sum = k => Object.values(st).reduce((a, s) => a + s[k], 0), open = st['進入'], rest = k => (sum(k) - open[k]) * h, peak = d => { const E = log.flatMap(t => [[t, 1], [t + d * 1000, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); let c = 0, m = 0; const from = start + 6e4; for (const [t, x] of E) { c += x; if (t > from) m = Math.max(m, c); } let c2 = 0, m2 = 0; for (const [, x] of E) { c2 += x; m2 = Math.max(m2, c2); } return [m2, m]; };
  console.log(`== ${N} 人，${MIN} 分鐘 ==`); for (const k in st) { const s = st[k]; console.log(`${k}：${s.n} 次　平均 ${(s.ms / s.n).toFixed(1)} ms、最久 ${s.max.toFixed(0)} ms（本機計算）　每次：連線 ${(s.url / s.n).toFixed(1)}、讀 ${(s.rd / s.n).toFixed(1)}、寫 ${(s.wr / s.n).toFixed(1)}、讀整張試算表 ${(s.sheet / s.n).toFixed(1)}`); }
  console.log(`每小時：Apps Script 對外連線 ${rest('url').toFixed(0)}、Firestore 讀 ${rest('rd').toFixed(0)}、寫 ${rest('wr').toFixed(0)}　可連續玩：連線 ${(20000 / rest('url')).toFixed(1)}、讀 ${(50000 / rest('rd')).toFixed(1)}、寫 ${(20000 / rest('wr')).toFixed(1)} 小時`);
  console.log(`同時執行（進入時／平常）：每次 3 秒 ${peak(3).join('／')}、每次 6 秒 ${peak(6).join('／')}　上限 30`); const big = [...FS.docs.entries()].filter(([k]) => /^test_cafes\/[^/]+$/.test(k)).map(([, d]) => JSON.stringify(d.f).length); console.log(`存檔平均 ${(big.reduce((a, b) => a + b) / big.length / 1024).toFixed(0)} KB、最大回應 ${(bytesOut / 1024).toFixed(0)} KB　衝突重試 ${FS.conflicts}（插隊 ${hooked}）、回應遺失 ${lost}、重送 ${replays}、買料理 ${dines}、賣出 ${sold}　測試花 ${(Number(process.hrtime.bigint() - T0) / 1e9).toFixed(0)} 秒`);
  console.log((fail ? '❌' : '✅') + ` 壓力測試：通過 ${pass}，失敗 ${fail}`); process.exitCode = fail ? 1 : 0;
}
