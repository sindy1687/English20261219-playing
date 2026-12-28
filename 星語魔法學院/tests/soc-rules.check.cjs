// 星語通訊錄即時層安全規則測試：需要 Firebase 官方的 Realtime Database 模擬器（Java）。
// 執行：node tests/soc-rules.check.cjs <java.exe> <firebase-database-emulator.jar>　不會連線到正式資料庫。
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), [, , JAVA, JAR] = process.argv, PORT = 9700 + process.pid % 200, NS = 'soctest', H = 'http://127.0.0.1:' + PORT;
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), jwt = (uid, x) => b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ iss: 'https://securetoken.google.com/' + NS, aud: NS, sub: uid, user_id: uid, iat: Math.floor(Date.now() / 1000) - 5, exp: Math.floor(Date.now() / 1000) + 3600, auth_time: 1, firebase: { sign_in_provider: 'custom' }, ...x }) + '.';
let pass = 0, fail = 0; const ok = (n, v, x) => { if (v) pass++; else { fail++; console.log('❌', n, x === undefined ? '' : JSON.stringify(x)); } };
const req = async (m, p, body, u) => { const r = await fetch(H + '/' + p + '.json?ns=' + NS + (u && u !== 'owner' ? '&auth=' + jwt(u, { soc: true }) : ''), { method: m, headers: u === 'owner' ? { Authorization: 'Bearer owner' } : {}, body: body === undefined ? undefined : JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null) }; };
const TS = { '.sv': 'timestamp' }, own = (m, p, b) => req(m, 'soc/' + p, b, 'owner'), W = async (u, o) => (await req('PATCH', 'soc', o, u)).s === 200, R = async (u, p) => (await req('GET', 'soc/' + p, undefined, u)).s === 200;
const msg = (f, x) => ({ f, k: 'text', x: x || 'hello', at: TS }), sleep = ms => new Promise(r => setTimeout(r, ms));
const reset = async x => { await own('PUT', '', Object.assign({ cfg: { free: true }, m: { 11: { 22: true } }, dm: { 11: { 22: { m1: { f: '11', k: 'text', x: 'hi', at: 1 } } } } }, x || {})); };
(async () => {
  const j = spawn(JAVA, ['-Duser.language=en', '-jar', JAR, '--host', '127.0.0.1', '--port', String(PORT)], { cwd: require('os').tmpdir(), stdio: 'ignore' }), end = c => { j.kill(); process.exit(c); }; setTimeout(() => { console.log('逾時'); end(1); }, 55000);
  for (let i = 0; i < 100; i++) { try { await fetch(H + '/.json?ns=' + NS); break; } catch (e) { await new Promise(o => setTimeout(o, 200)); } }
  const pr = await fetch(H + '/.settings/rules.json?ns=' + NS, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: fs.readFileSync(path.join(__dirname, '../firebase/database.rules.json'), 'utf8') }); ok('規則可以載入', pr.status === 200, await pr.text());
  await reset();

  /* 基本存取 */
  ok('設定可以讀不能寫', await R('11', 'cfg') && !(await W('11', { 'cfg/free': false })));
  ok('好友關係只有成員能讀', await R('11', 'm/11/22') && await R('22', 'm/11/22') && !(await R('33', 'm/11/22')) && !(await R('33', 'm')));
  ok('成員不能改好友關係', !(await W('11', { 'm/11/22': null })) && !(await W('11', { 'm/11/33': true })));
  ok('沒登入什麼都不能讀寫', !(await R(null, 'dm/11/22')) && !(await R(null, 'cfg')) && !(await W(null, { 'dm/11/22/x': msg('11') })));

  /* 訊息 */
  ok('好友能讀對話', await R('11', 'dm/11/22') && await R('22', 'dm/11/22'));
  ok('外人不能讀對話', !(await R('33', 'dm/11/22')) && !(await R('11', 'dm')) && !(await R('33', '')));
  ok('成員能送訊息', await W('11', { 'dm/11/22/n1': msg('11') }) && await W('22', { 'dm/11/22/n2': msg('22') }));
  ok('不能冒充對方或別人發言', !(await W('22', { 'dm/11/22/n3': msg('11') })) && !(await W('33', { 'dm/11/22/n4': msg('33') })));
  ok('不能改、不能刪已送出的訊息', !(await W('11', { 'dm/11/22/m1/x': '改過' })) && !(await W('11', { 'dm/11/22/m1': null })) && !(await W('11', { 'dm/11/22/n1': null })));
  ok('格式不對不行：種類、長度、時間、夾帶欄位', !(await W('11', { 'dm/11/22/n5': { f: '11', k: 'hidden', x: 'x', at: TS } })) && !(await W('11', { 'dm/11/22/n6': msg('11', 'x'.repeat(101)) })) && !(await W('11', { 'dm/11/22/n7': { f: '11', k: 'text', x: 'hi', at: 1 } })) && !(await W('11', { 'dm/11/22/n8': { ...msg('11'), extra: 1 } })));
  ok('不是好友不能送也不能讀', !(await W('33', { 'dm/33/44/k1': msg('33') })) && !(await R('33', 'dm/33/44')));
  await own('PATCH', 'm/33', { 44: true });
  ok('加了好友就可以聊', await W('33', { 'dm/33/44/k1': msg('33') }) && await R('44', 'dm/33/44'));
  await own('PATCH', 'm/33', { 44: null });
  ok('解除好友後馬上不能讀寫', !(await R('33', 'dm/33/44')) && !(await W('33', { 'dm/33/44/k2': msg('33') })));
  await own('PUT', 'ban/11', true);
  ok('被禁言不能送，對方可以', !(await W('11', { 'dm/11/22/n9': msg('11') })) && await W('22', { 'dm/11/22/na': msg('22') }));
  await own('PUT', 'ban/11', null);
  await own('PATCH', 'cfg', { free: false });
  ok('關閉自由輸入後只能送短句和表情', !(await W('11', { 'dm/11/22/nb': msg('11') })) && await W('11', { 'dm/11/22/nc': { f: '11', k: 'phrase', x: 'Hello!', at: TS } }) && await W('11', { 'dm/11/22/nd': { f: '11', k: 'emoji', x: '🦉', at: TS } }));
  await own('PATCH', 'cfg', { free: true });

  /* 未讀：收件者自己記「讀到哪裡」；傳訊者不能碰別人的節點 */
  await own('PUT', 'un/22', { 11: { n: 2, at: 1 } });
  ok('傳訊者不能寫對方的未讀數', !(await W('11', { 'un/22/11': { n: 3, at: TS } })) && !(await W('11', { 'un/22/11': null })) && !(await W('22', { 'un/22/11': { n: 0, at: TS } })));
  ok('舊的未讀數：本人能讀、能清掉', await R('22', 'un/22') && !(await R('11', 'un/22')) && await W('22', { 'un/22/11': null }));
  ok('已讀位置：本人能寫', await W('11', { 'rd/11/22': 1000 }) && await W('11', { 'rd/11/22': 2000 }) && await R('11', 'rd/11'));
  ok('已讀位置：不能倒退、不能寫未來、不能刪、不能寫文字', !(await W('11', { 'rd/11/22': 1500 })) && !(await W('11', { 'rd/11/22': Date.now() + 1e6 })) && !(await W('11', { 'rd/11/22': null })) && !(await W('11', { 'rd/11/22': 'x' })));
  ok('已讀位置：別人不能讀寫，鍵名只能是星語 ID', !(await R('22', 'rd/11')) && !(await W('22', { 'rd/11/22': 3000 })) && !(await W('11', { 'rd/11/abc': 3000 })) && await W('11', { 'rd/11/_v': TS }));

  /* 通知：只有後端能寫 */
  const NT = { t: 'sys', x: '公告', n: '系統公告', at: Date.now() }; await own('PUT', 'nt/11/nw-1', NT);
  ok('通知只有本人能讀', await R('11', 'nt/11') && !(await R('22', 'nt/11')) && !(await R('11', 'nt')) && !(await R(null, 'nt/11')));
  ok('玩家不能寫通知：自己的、別人的、修改、刪除都不行', !(await W('11', { 'nt/11/x1': NT })) && !(await W('22', { 'nt/11/x1': NT })) && !(await W('11', { 'nt/11/nw-1/x': '改' })) && !(await W('11', { 'nt/11/nw-1': null })));
  ok('已讀標記：本人只能標真的存在的通知', await W('11', { 'ntr/11/nw-1': true }) && !(await W('11', { 'ntr/11/nope': true })) && !(await W('11', { 'ntr/11/nw-1': false })) && !(await W('11', { 'ntr/11/nw-1': null })));
  ok('已讀標記：別人不能讀寫', !(await R('22', 'ntr/11')) && !(await W('22', { 'ntr/11/nw-1': true })));
  await own('PUT', 'fr/11/22', { n: '阿明', ch: 'cat', lv: 3 });
  ok('好友名單：本人唯讀', await R('11', 'fr/11') && !(await R('22', 'fr/11')) && !(await W('11', { 'fr/11/33': { n: 'x' } })) && !(await W('11', { 'fr/11/22': null })));
  ok('信箱已讀：本人能寫，格式不對或別人不行', await W('11', { 'seen/11/m/m9': true }) && await R('11', 'seen/11') && !(await W('11', { 'seen/11/z/m9': true })) && !(await W('11', { 'seen/11/m/m9': 'x' })) && !(await W('22', { 'seen/11/m/m9': true })) && !(await R('22', 'seen/11')));

  /* 即時訊號 */
  await own('PUT', 'in/11/s1', { t: 'req', s: '22', at: Date.now() });
  ok('訊號只有本人能讀、只能刪', await R('11', 'in/11') && !(await R('22', 'in/11')) && await W('11', { 'in/11/s1': null }) && !(await W('11', { 'in/11/s2': { t: 'cut' } })) && !(await W('22', { 'in/11/s3': { t: 'cut' } })));

  /* 信箱鏡像 */
  await own('PUT', 'mail/11/m9', { title: '測試信', body: '內容', rewards: [], end: '', at: '2026-01-01T00:00:00Z', fromName: '老師' });
  ok('信箱只有本人能讀', await R('11', 'mail/11') && await R('11', 'mail/11/m9') && !(await R('22', 'mail/11')) && !(await R(null, 'mail/11')) && !(await R('11', 'mail')));
  ok('信箱不能由玩家寫入', !(await W('11', { 'mail/11/m9': null })) && !(await W('11', { 'mail/11/xx': { title: 'x' } })) && !(await W('22', { 'mail/22/xx': { title: 'x' } })));

  /* 在線狀態（管理員用量頁計數用；玩家端看不到內容） */
  const P = async (m, p, b, u) => (await req(m, 'presence/' + p, b, u)).s === 200;
  ok('本人可以回報在線', await P('PUT', '11', TS, '11'));
  ok('不能假冒別人在線；只有好友看得到在線狀態', !(await P('PUT', '22', TS, '11')) && await P('GET', '11', undefined, '11') && await P('GET', '11', undefined, '22') && !(await P('GET', '11', undefined, '33')) && !(await P('GET', '', undefined, '11')));
  ok('在線值只能是現在時間', !(await P('PUT', '11', 123, '11')) && !(await P('PUT', '11', 'x', '11')));
  ok('本人可以下線', await P('DELETE', '11', undefined, '11'));

  console.log((fail ? '❌ ' : '✅ ') + '通訊錄即時層安全規則：通過 ' + pass + '，失敗 ' + fail); end(fail ? 1 : 0);
})();
