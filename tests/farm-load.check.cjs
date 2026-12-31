// 農場多人用量測試：真正的 GAS 程式＋記憶體模擬的試算表和 Firestore。node tests/farm-load.check.cjs [人數] [分鐘]　不連任何正式資料。
// 每個人都一直不停地玩（只種最快成熟的胡蘿蔔），是最耗用量的情況；存檔間隔直接讀 farm/client/cloud.js，並和第 2 批的做法（停手 2 秒、最多 8 秒）比較。
const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, 'cafe-backend.check.cjs'), 'utf8').replace(/\r/g, ''), cutAt = src.indexOf("for (const f of ['config', 'ingredients'"); if (cutAt < 0) throw Error('模擬環境的位置變了');
const head = src.slice(0, cutAt).replace("'星語咖啡館.gs']", "'星語咖啡館.gs', '星語農場.gs']"); if (!head.includes('星語農場.gs')) throw Error('沒有載入農場');
for (const f of ['config', 'rules']) (0, eval)(fs.readFileSync(path.join(__dirname, '../farm/shared', f + '.js'), 'utf8'));
const cl = fs.readFileSync(path.join(__dirname, '../farm/client/cloud.js'), 'utf8'), GP = /idle: (\d+), max: (\d+), each: (\d+)/.exec(cl).slice(1).map(Number), N = +process.argv[2] || 50, MIN = +process.argv[3] || 60;
const body = String.raw`
const R = globalThis.FARM.R; props.GUILD_SA = JSON.stringify({ client_email: 'x@y', private_key: keys.privateKey, project_id: 'demo-guild', token_uri: 'https://oauth2.googleapis.com/token' }); props.FARM_MODE = 'live'; props.FARM_OPEN = '1';
let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647, api = (n, op, d) => raw(n, Object.assign({ action: 'farm', op }, d)); let hits = 0; const f0 = ctx.UrlFetchApp.fetch; ctx.UrlFetchApp.fetch = function (u, o) { hits++; return f0.call(this, u, o); };
function run(tag, idle, maxw, gap) {
  const t0 = now, h0 = hits, L = []; let sync = 0, opens = 0, bad = 0, err = 0, dup = 0; for (let i = 0; i < N; i++) { const n = tag + i; user(n, 5, 1000); L.push({ n, go: t0 + rnd() * 20000, a: [], k: 0, first: 0, last: 0, sent: 0 }); }
  const flush = p => { const x = { sid: p.sid, n: p.k + 1, a: p.a }; p.a = []; p.first = 0; p.sent = now; if (rnd() < .02) FS.lostAck = 1; let j; for (let i = 0; i < 5; i++) { sync++; j = api(p.n, 'sync', { x }); if (j.success) break; } if (!j.success) { err++; return; } if (j.dup) dup++; bad += j.bad; p.k++; if (j.state !== R.dump(p.S)) { const z = R.load(j.state); z.now = p.S.now; if (R.dump(z) !== R.dump(p.S)) err++; } };
  const pick = p => { const S = p.S; for (let i = 0; i < S.plots.length; i++) { const v = R.look(S, i, now).st; if (v === 'ripe') return ['harvest', i]; if (v === 'dry') return ['water', i]; } const b = Object.keys(S.bag)[0]; if (b) return ['sell', b, S.bag[b]]; const l = R.next(S); if (l && S.lv >= l[0] && S.coin >= l[1] + 80) return ['land']; const e = S.plots.indexOf(null); return e >= 0 && S.coin >= R.seedCost(S, 'carrot') ? ['plant', e, 'carrot'] : null; };
  for (; now < t0 + MIN * 60000; now += 500) for (const p of L) {
    if (now < p.go) continue; if (!p.S) { const j = api(p.n, 'open', { oid: 'o' + p.n, pend: [] }); opens++; if (!j.success) { err++; p.go = now + 3000; continue; } p.S = R.load(j.state); p.sid = j.sid; }
    const a = pick(p); if (a) { if (R.act(p.S, a, now)) err++; p.a.push([now, ...a]); p.first = p.first || now; p.last = now; p.go = now + 800 + rnd() * 2400; } else p.go = now + 500;
    if (p.a.length && now - p.sent >= gap && (now - p.last >= idle || now - p.first >= maxw)) flush(p);
  }
  L.forEach(p => p.a.length && flush(p)); const H = (hits - h0) * 60 / MIN; console.log((idle / 1000) + '／' + (maxw / 1000) + '／' + gap / 1000 + ' 秒：' + N + ' 人玩 ' + MIN + ' 分鐘，進入 ' + opens + '、存檔 ' + sync + ' 次；換算每小時對外連線 ' + Math.round(H) + ' 次、寫入 ' + Math.round((opens + sync) * 60 / MIN) + ' 次；重送沒重複 ' + dup); return { H, ok: !err && !bad, err, bad, wal: L.every(p => coin(p.n) === 1000) };
}
const old = run('p', 2000, 8000, 0), nw = run('q', ...GP); ok('帳目：每個人雲端和網頁算的相同，沒有被退回的動作', old.ok && nw.ok, [old, nw]); ok('學院錢包沒有變', old.wal && nw.wal); ok('一節課（40 分鐘）全班不停地玩，對外連線不超過每天額度 20,000 次的 25%', nw.H * 40 / 60 * 50 / N <= 5000, nw.H);
console.log(fail ? '✗ 失敗 ' + fail + ' 項' : '✓ 通過 ' + pass + ' 項'); process.exit(fail ? 1 : 0);`;
process.argv.length = 2; new Function('require', '__dirname', 'process', 'module', 'N', 'MIN', 'GP', head + '\n{' + body + '}')(require, __dirname, process, module, N, MIN, GP);
