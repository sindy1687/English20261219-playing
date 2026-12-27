// 2/3/4 人五子棋實際連線測試：官方 RTDB 模擬器＋真正的資料庫安全規則＋真正的 GAS 後端程式。
// 每位玩家都是獨立的 REST 連線（和瀏覽器 multi.js 一樣的三路原子寫入），雲端動作走真的 GAS 程式。
// 執行：node tests/arena-live.check.cjs <java.exe> <firebase-database-emulator.jar>　不連正式專案。
const fs = require('fs'), path = require('path'), assert = require('assert'), { spawn, execFileSync } = require('child_process'), [, , JAVA, JAR] = process.argv;
const PORT = 9400 + process.pid % 300, NS = 'livelab', H = 'http://127.0.0.1:' + PORT, TS = { '.sv': 'timestamp' };
if (!JAVA || !JAR) { console.log('用法：node tests/arena-live.check.cjs <java.exe> <firebase-database-emulator.jar>'); process.exit(1); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), jwt = (uid, x) => b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ iss: 'https://securetoken.google.com/' + NS, aud: NS, sub: uid, user_id: uid, iat: Math.floor(Date.now() / 1000) - 5, exp: Math.floor(Date.now() / 1000) + 3600, auth_time: 1, firebase: { sign_in_provider: 'custom' }, ...x }) + '.';
const req = async (m, p, body, u) => { const r = await fetch(H + '/' + p + '.json?ns=' + NS + (u && u !== 'owner' ? '&auth=' + jwt(u, { mp: true }) : ''), { method: m, headers: u === 'owner' ? { Authorization: 'Bearer owner' } : {}, body: body === undefined ? undefined : JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null) }; };
const rd = (u, p) => req('GET', 'multiplayer/' + p, undefined, u).then(r => r.j), wr = (u, o) => req('PATCH', 'multiplayer', o, u).then(r => r.s === 200);
/* 一位玩家的連線：報到、準備、落子——寫法跟 js/multi.js 一模一樣 */
const cli = u => ({
  conn: id => wr(u, { ['rooms/' + id + '/players/' + u + '/conn/c1']: TS }),
  rdy: id => wr(u, { ['rooms/' + id + '/players/' + u + '/ready']: true }),
  move: async (id, m, writeBoard) => { const s = await rd(u, 'rooms/' + id + '/state'), n = s.turn.n, L = s.L || s.order.length, o = { ['rooms/' + id + '/actions/' + n]: { uid: s.turn.uid, by: u, m: String(m), at: TS }, ['rooms/' + id + '/state/turn']: { uid: s.order[(n + 1) % L], n: n + 1, at: TS } }; if (m !== 'pass' && writeBoard !== false) o['rooms/' + id + '/state/board/' + m] = n; let r = await req('PATCH', 'multiplayer', o, u); if (r.s !== 200) { const retry = await wr(u, o); console.log('  寫入被拒 n=' + n, JSON.stringify(r.j), '→ 重試', retry ? '成功' : '仍被拒'); if (retry) return true; } return r.s === 200; }
});
(async () => {
  const j = spawn(JAVA, ['-Duser.language=en', '-jar', JAR, '--host', '127.0.0.1', '--port', String(PORT)], { cwd: require('os').tmpdir(), stdio: 'ignore' }), end = c => { j.kill(); process.exit(c); }; setTimeout(() => { console.log('逾時'); end(1); }, 240000);
  for (let i = 0; i < 150; i++) { try { await fetch(H + '/.json?ns=' + NS); break; } catch (e) { await sleep(200); } }
  const pr = await fetch(H + '/.settings/rules.json?ns=' + NS, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: fs.readFileSync(path.join(__dirname, '../firebase/database.rules.json'), 'utf8') });
  assert.equal(pr.status, 200, await pr.text());

  /* ---- GAS 後端：真正的程式，Firebase 改接模擬器（owner 權限＝伺服器端不受安全規則限制） ---- */
  const source = fs.readFileSync(path.join(__dirname, 'multi-backend.check.cjs'), 'utf8').split('const duel =')[0].replace("process.argv[2] || path.join(__dirname, '..')", JSON.stringify(path.join(__dirname, '..')));
  const api = new Function('require', '__dirname', 'process', 'module', source + ';return {M,post,R,set,get};')(require, __dirname, process, { exports: {} });
  const { M, post } = api, { user, ctx, vm, props, keys, SID } = M;
  vm.runInContext(fs.readFileSync('GAS/星辰對戰競技場.gs', 'utf8'), ctx);
  const oldFetch = ctx.UrlFetchApp.fetch;
  ctx.UrlFetchApp.fetch = (url, o) => { if (!String(url).startsWith(H)) return oldFetch(url, o || {}); const u = new URL(url); u.searchParams.set('ns', NS); u.searchParams.delete('auth'); const args = ['-s', '-o', '-', '-w', '\n%{http_code}', '-X', String(o.method || 'get').toUpperCase(), '-H', 'Authorization: Bearer owner', u.toString()]; const out = execFileSync('curl', o.payload ? args.concat('--data-binary', '@-') : args, o.payload ? { input: o.payload, maxBuffer: 1 << 26 } : { maxBuffer: 1 << 26 }).toString(), i = out.lastIndexOf('\n'); return { getResponseCode: () => +out.slice(i + 1), getContentText: () => out.slice(0, i) }; };
  props.FB_SECRET = 'SEC'; props.FB_URL = H; props.GUILD_SA = JSON.stringify({ client_email: 'a@b', private_key: keys.privateKey, project_id: 'demo-guild' });
  ['amy', 'bob', 'cat', 'dan'].forEach(u => user(u));
  const MP_R = {}; new Function('MP_R', fs.readFileSync('games/gomoku/rules.js', 'utf8'))(MP_R); new Function('MP_R', fs.readFileSync('games/reversi/rules.js', 'utf8'))(MP_R);
  const names = {}; Object.keys(SID).forEach(u => names[SID[u]] = u);

  /* 一局打到結束：輪到真人就由本人下，電腦的回合由房主代為送出 AI 步、出局立刻跳過、沒有合法落點送 pass */
  async function game(tag, users, opt, hooks) {
    const gid = opt && opt.g || 'gomoku', RU = MP_R[gid], wb = !!RU.board;
    const room = post(users[0], 'mpCreate', { g: gid, arena: 1, type: 'public', ...opt });
    assert(room.success, tag + ' 建房 ' + JSON.stringify(room)); const id = room.room, C = {};
    for (const u of users) C[u] = cli(SID[u]);
    assert(await C[users[0]].conn(id) && await C[users[0]].rdy(id), tag + ' 房主報到');
    for (const u of users.slice(1)) { const jn = post(u, 'mpJoin', { room: id }); assert(jn.success, tag + ' ' + u + ' 進房'); assert(await C[u].conn(id) && await C[u].rdy(id), tag + ' ' + u + ' 報到'); }
    for (const u of users) assert.equal(await req('GET', 'multiplayer/rooms/' + id + '/meta', undefined, SID[u]).then(r => r.s), 200, tag + ' ' + u + ' 讀得到房間');
    const st = post(users[0], 'mpStart', { room: id }); assert(st.success, tag + ' 開始 ' + JSON.stringify(st));
    await sleep(4300); // 等開局倒數
    const meta = () => rd('owner', 'rooms/' + id + '/meta'), state = () => rd('owner', 'rooms/' + id + '/state'), acts = () => rd('owner', 'rooms/' + id + '/actions');
    let n = 0, endAt = 0;
    for (let i = 0; i < 500; i++) {
      const m = await meta(); if (m.status === 'finished') break;
      const s = await state(); if (!s || !s.turn) { await sleep(300); continue; }
      const A = await acts() || {}, actsL = []; for (let k = 0; k < s.turn.n; k++) actsL.push(A[k] || null);
      const rule = { size: s.size || 15, team: s.team || null, bots: s.bots || {} }, S = RU.replay(s.order, actsL, rule, { trust: 1 }), tu = s.turn.uid;
      if (S.over) { post(users[0], 'mpEnd', { room: id }); await sleep(120); continue; } // 跟 multi.js 一樣：本地判定結束就請雲端結算
      if (s.out && s.out[tu]) { assert(await C[users[0]].move(id, 'pass', wb), tag + ' 跳過出局玩家'); continue; }
      if (s.bots && s.bots[tu]) { const bm = RU.ai(S, s.order, rule, s.order.indexOf(tu)); assert(await C[users[0]].move(id, bm == null || bm < 0 ? 'pass' : bm, wb), tag + ' 電腦步'); continue; }
      const u = names[tu]; let m2 = null;
      if (hooks && hooks.plan) m2 = hooks.plan(S, s, u);
      if (m2 === null || m2 === undefined) m2 = S.canPass ? 'pass' : RU.ai(S, s.order, rule, s.order.indexOf(tu));
      const mvok = await C[u].move(id, m2, wb);
      if (!mvok) { const d = await rd('owner', 'rooms/' + id); console.log('DEBUG', JSON.stringify({ n: s.turn.n, tu, u, m2, out: d.state.out, seat: d.players[SID[u]] && d.players[SID[u]].seat, cell: (d.state.board || {})[m2], a: (d.actions || {})[s.turn.n], replayCell: S.b[m2], bad: S.bad, stones: S.stones })); }
      assert(mvok, tag + ' 第 ' + s.turn.n + ' 手 ' + u + ' 下 ' + m2);
      n = s.turn.n + 1;
      if (hooks && hooks.after) await hooks.after(S, s, n, id);
      if (Date.now() - endAt > 2000) { endAt = Date.now(); post(users[0], 'mpEnd', { room: id }); }
      await sleep(60);
    }
    const res = (await state()).result, fin = await state(), met = await meta();
    assert.equal(met.status, 'finished', tag + ' 應該已結束');
    for (const u of users) post(u, 'mpLeave', { room: id });
    console.log('  ✓', tag, '：', res.why, '勝者', (res.wins || []).map(w => names[w]).join('、'), '・共', n, '手');
    return { res, id, fin };
  }

  /* 2 人・經典 15×15 */
  let g = await game('2 人混戰 15×15', ['amy', 'bob'], { max: 2, size: 15 });
  assert(g.res.why === 'five' || g.res.why === 'full'); assert.equal(g.fin.size, 15);
  assert(g.res.wins.length === 1 && g.res.win === g.res.wins[0] && g.res.team === -1, JSON.stringify(g.res));

  /* 3 人混戰・19×19：中途一人離開，剩下照玩 */
  let left = 0;
  g = await game('3 人混戰 19×19＋中途離開', ['amy', 'bob', 'cat'], { max: 3 }, {
    after: async (S, s, n, id) => { if (n === 6 && !left) { left = 1; const r = post('cat', 'mpLeave', { room: id }); assert.equal(r.over, false, '三人局離開一人應該繼續'); } }
  });
  assert(g.res.why !== 'void' && g.res.wins.length === 1);
  assert.equal(g.fin.out[SID.cat], 'leave');

  /* 4 人混戰・19×19 */
  g = await game('4 人混戰 19×19', ['amy', 'bob', 'cat', 'dan'], { max: 4 });
  assert(g.res.why === 'five' || g.res.why === 'full'); assert(g.res.why === 'full' || g.res.wins.length === 1);

  /* 4 人 2 對 2・19×19 */
  g = await game('2 對 2 團隊戰 15×15', ['amy', 'bob', 'cat', 'dan'], { max: 4, mode: 'team', size: 15 });
  assert(g.res.why === 'five' || g.res.why === 'full');
  if (g.res.why === 'five') { assert([0, 1].includes(g.res.team), JSON.stringify(g.res)); assert.equal(g.res.wins.length, 2, '2 對 2 全隊獲勝'); }

  /* 3 人含電腦補位：雲端用同一份 AI 驗證電腦的每一手 */
  const x = post('amy', 'mpCreate', { g: 'gomoku', arena: 1, type: 'public', max: 3 }); assert(x.success);
  assert(await cli(SID.amy).conn(x.room) && await cli(SID.amy).rdy(x.room));
  let jn = post('bob', 'mpJoin', { room: x.room }); assert(jn.success); assert(await cli(SID.bob).conn(x.room) && await cli(SID.bob).rdy(x.room));
  assert(post('amy', 'mpBot', { room: x.room, add: 1 }).success, '電腦補位');
  assert(post('amy', 'mpStart', { room: x.room }).success, '人機開局');
  await sleep(4300);
  for (let i = 0; i < 500; i++) {
    const m = await rd('owner', 'rooms/' + x.room + '/meta'); if (m.status === 'finished') break;
    const s = await rd('owner', 'rooms/' + x.room + '/state'); if (!s || !s.turn) { await sleep(200); continue; }
    const A = await rd('owner', 'rooms/' + x.room + '/actions') || {}, actsL = []; for (let k = 0; k < s.turn.n; k++) actsL.push(A[k] || null);
    const rule = { size: 19, team: null, bots: s.bots || {} }, S = MP_R.gomoku.replay(s.order, actsL, rule, { trust: 1 }), tu = s.turn.uid;
    if (S.over) { post('amy', 'mpEnd', { room: x.room }); await sleep(120); continue; }
    if (s.out && s.out[tu]) { assert(await cli(SID.amy).move(x.room, 'pass')); continue; }
    const m2 = MP_R.gomoku.ai(S, s.order, rule, s.order.indexOf(tu)), driver = s.bots && s.bots[tu] ? SID.amy : tu;
    assert(await cli(driver).move(x.room, m2), (s.bots && s.bots[tu] ? '電腦' : names[tu]) + ' 第 ' + s.turn.n + ' 手');
    if (s.turn.n % 8 === 0) post('amy', 'mpEnd', { room: x.room });
    await sleep(60);
  }
  const resB = (await rd('owner', 'rooms/' + x.room + '/state')).result;
  assert(resB && resB.why !== 'void', '人機局應正常結束：' + JSON.stringify(resB));
  console.log('  ✓ 3 人含電腦補位：', resB.why);
  ['amy', 'bob'].forEach(u => post(u, 'mpLeave', { room: x.room }));

  /* 魔法黑白棋：不寫棋盤節點、被迫跳過、棋子數結算 */
  g = await game('2 人黑白棋', ['amy', 'bob'], { g: 'reversi', max: 2 });
  assert(['count', 'leave', 'gone', 'resign'].indexOf(g.res.why) >= 0, '黑白棋結束原因：' + g.res.why);

  console.log('PASS: 2/3/4 人五子棋＋黑白棋實際連線（官方模擬器＋真正安全規則＋真正 GAS 後端）：建房、進房、準備、報到、輪流落子、電腦補位、出局跳過、被迫跳過、離開續玩、雲端判定勝負');
  end(0);
})().catch(e => { console.log('❌', e.message || e); console.log(e.stack || ''); process.exit(1); });
