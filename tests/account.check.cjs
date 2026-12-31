// 改密碼、登入憑證測試。真正的後端程式＋模擬資料，不會連線。執行：node tests/account.check.cjs
const make = require('./save-hub.lib.cjs'); let P = 0, F = 0; const ok = (n, v, x) => { v ? P++ : F++; if (!v) console.log('❌ ' + n, x === undefined ? '' : JSON.stringify(x).slice(0, 500)); };
const PW = 'secret12', A = 'device00aa', B = 'device00bb', DAY = 864e5, dead = r => !r.success && /登入已過期/.test(r.message);
function world() {
  const h = make(); h.user('amy', 5, 100); h.user('bob', 5, 100); h.user('boss', 1, 0, 0, 'super'); const T = h.tabs[h.G('SH.user')]; h.row = n => T.find(r => r[0] === n); h.T = T;
  for (const n of ['amy', 'bob', 'boss']) { h.row(n)[1] = 'salt'; h.row(n)[2] = h.G(`hash('salt', '${PW}')`); }
  h.raw = (action, o) => JSON.parse(h.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ action }, o)) } })); h.login = (u, pw, dv) => h.raw('login', { username: u, password: pw || PW, dv: dv || A });
  h.can = (u, t) => h.raw('getWallet', { username: u, token: t }); h.chg = (u, t, old, pw, o) => h.raw('changePassword', Object.assign({ username: u, token: t, old, password: pw, dv: A, txid: 'pw' + Math.random().toString(36).slice(2, 12) + 'aa' }, o)); h.log = () => (h.tabs[h.G('SH.log')] || []).map(r => r.join('|')); h.cell = n => String(h.row(n)[3]); return h;
}
{ // 憑證保存
  const h = world(); let r = h.can('amy', 'tok-amy'); ok('更新前的登入照樣可以用', r.success, r); ok('用過一次就換成雜湊碼', /^#[0-9a-f]{32}~d\d+$/.test(h.cell('amy')), h.cell('amy')); ok('換完還是可以用（快取清掉也一樣）', (h.cache.clear(), h.can('amy', 'tok-amy').success));
  ok('表上的內容不能拿來登入', dead(h.can('amy', h.cell('amy'))) && dead(h.can('amy', h.cell('amy').split('~')[0])) && dead(h.can('amy', '')) && dead(h.can('amy', undefined)) && dead(h.can('bob', 'tok-amy')));
  r = h.login('amy', PW, B); ok('新登入：表上看不到憑證', r.success && !h.cell('amy').includes(r.token) && h.cell('amy').split(' ').length === 2, h.cell('amy')); ok('兩台都能用', h.can('amy', r.token).success && h.can('amy', 'tok-amy').success);
  for (let i = 0; i < 4; i++) h.login('amy'); ok('最多 5 台，最早的先失效', h.cell('amy').split(' ').length === 5 && (h.cache.clear(), dead(h.can('amy', 'tok-amy'))) && h.can('amy', r.token).success, h.cell('amy')); ok('最後登入時間有更新', h.row('amy')[6] && h.row('amy')[11] === h.SID.amy);
  r = h.raw('register', { username: 'newbie', password: 'abcdef1' }); ok('新註冊：憑證存雜湊碼，可以用', r.success && /^#/.test(h.cell('newbie')) && h.can('newbie', r.token).success, r);
}
{ // 太久沒用
  const h = world(), t = h.login('amy').token, g = h.login('boss').token; let w = h.cell('amy'); h.cache.clear(); h.can('amy', t); ok('同一天再用：不重複寫表', h.cell('amy') === w);
  h.tick(6 * DAY); h.cache.clear(); ok('隔幾天使用：日期更新', h.can('amy', t).success && h.cell('amy') !== w); ok('管理員 6 天：還可以', h.raw('ping', { username: 'boss', token: g }).role === 'super' && h.raw('adminPlayers', { username: 'boss', token: g }).success);
  h.tick(8 * DAY); h.cache.clear(); ok('管理員 8 天沒用：要重新登入', h.raw('ping', { username: 'boss', token: g }).role === '' && dead(h.raw('adminPlayers', { username: 'boss', token: g }))); ok('玩家 8 天沒用：還可以', h.can('amy', t).success); h.tick(30 * DAY); h.cache.clear(); ok('玩家剛好 30 天：還可以', h.can('amy', t).success);
  h.tick(31 * DAY); h.cache.clear(); ok('玩家 31 天沒用：要重新登入', dead(h.can('amy', t))); const r = h.login('amy'); ok('重新登入就好，失效的順便清掉', r.success && h.can('amy', r.token).success && h.cell('amy').split(' ').length === 1, h.cell('amy'));
}
{ // 登出
  const h = world(), a = h.login('amy', PW, A).token, b = h.login('amy', PW, B).token; let r = h.raw('logout', { username: 'amy', token: 'bad' }); ok('亂送登出：沒有作用', r.success && h.can('amy', a).success); h.raw('logout', { username: 'amy', token: a }); h.cache.clear(); ok('登出後 10 分鐘內：路上的存檔還收得到', h.can('amy', a).success); const c = h.cell('amy'); h.tick(5 * 60000); h.cache.clear(); h.can('amy', a); h.raw('logout', { username: 'amy', token: a }); ok('期間使用不會延長', h.cell('amy') === c, [c, h.cell('amy')]);
  h.tick(6 * 60000); ok('10 分鐘後失效（快取還在也一樣）', dead(h.raw('getWallet', { username: 'amy', token: a })) && !h.G(`(function(){ try { prAuth({ username: 'amy', token: '${a}' }); return true; } catch (e) { return false; } })()`)); ok('另一台不受影響', h.can('amy', b).success);
}
{ // 改密碼
  const h = world(), a = h.login('amy', PW, A).token, b = h.login('amy', PW, B).token, keep = JSON.stringify([h.row('amy').slice(4, 6), h.row('amy').slice(7, 12)]), wal = JSON.stringify(h.can('amy', a).wallet); const no = (r, re) => !r.success && re.test(r.message);
  ok('沒登入不能改', dead(h.chg('amy', 'bad', PW, 'newpass9'))); ok('目前密碼錯：不能改', no(h.chg('amy', a, 'wrong11', 'newpass9'), /目前的密碼不正確/)); for (const [p, re] of [['abc', /至少需要 6/], ['123456', /太常見/], ['aaaaaaa', /太常見/], ['QWERTY123', /太常見/], [PW, /一樣/], [' newpass9', /空格/], ['x'.repeat(65), /最多 64/]]) ok('新密碼規則：' + p.slice(0, 12), no(h.chg('amy', a, PW, p), re), h.chg('amy', a, PW, p));
  ok('被拒絕時密碼沒有變', h.login('amy', PW, A).success); const tx = { txid: 'pwaaaaaaaaaaaa' }; let r = h.chg('amy', a, PW, 'newpass9', tx); ok('改密碼成功', r.success && !r.dup, r); ok('這台維持登入，其他裝置要重新登入', h.can('amy', a).success && dead(h.can('amy', b)) && h.cell('amy').split(' ').length === 1); r = h.chg('amy', a, PW, 'newpass9', tx); ok('沒收到回覆再按一次：回報成功，不重複改', r.success && r.dup, r);
  ok('新密碼可以登入，舊密碼不行', h.login('amy', 'newpass9', B).success && !h.login('amy', PW, B).success); ok('身分、星語 ID、存檔資訊、錢包都沒變', JSON.stringify([h.row('amy').slice(4, 6), h.row('amy').slice(7, 12)]) === keep && JSON.stringify(h.can('amy', a).wallet) === wal); ok('有日誌，沒有密碼', h.log().some(x => /自己修改密碼/.test(x)) && !h.log().some(x => /newpass9|secret12/.test(x)));
  for (let i = 0; i < 5; i++) r = h.chg('amy', a, 'guess-' + i, 'another9'); ok('用改密碼來猜密碼：一樣有次數限制', no(r, /錯誤太多次/), r); ok('被限制時仍維持登入', h.can('amy', a).success);
  const g = h.login('boss').token; ok('管理員要 8 個字', no(h.chg('boss', g, PW, 'short77'), /至少需要 8/)); ok('管理員可以改自己的', h.chg('boss', g, PW, 'longer-pw-1').success && h.raw('adminPlayers', { username: 'boss', token: g }).success); r = h.raw('adminResetPassword', { username: 'boss', token: g, name: 'amy', password: 'gmset99' }); ok('GM 重設：所有裝置都要重新登入', r.success && dead(h.can('amy', a)) && h.login('amy', 'gmset99').success, r);
}
{ // 同時操作、列數改變、忙碌
  const h = world(), t = h.login('amy').token; h.ctx.__t = t; const u = h.G("findUser('amy')"); h.ctx.__u = u; h.login('amy', PW, B); h.G('lkBye(__u, __t)'); ok('用舊的內容改表：不會蓋掉剛登入的裝置', h.cell('amy').split(' ').length === 3 && /~x/.test(h.cell('amy')), h.cell('amy'));
  const h2 = world(), t2 = h2.login('bob').token; h2.ctx.__t = t2; h2.ctx.__u = h2.G("findUser('bob')"); const amy = h2.cell('amy'); h2.T.splice(h2.T.findIndex(r => r[0] === 'amy'), 1); const boss = h2.cell('boss'); h2.G("lkSetPw(__u, 'moved-99', __t)"); ok('前面有帳號被刪除：改到正確的人', h2.login('bob', 'moved-99').success && h2.cell('boss') === boss && h2.row('boss')[1] === 'salt', amy);
  const h3 = world(); h3.ctx.__ubusy = true; ok('備份占住小鎖：照樣可以登入、登出、改密碼', (r => r.success && h3.can('amy', r.token).success && h3.chg('amy', r.token, PW, 'busy-pass1').success && h3.raw('logout', { username: 'amy', token: r.token }).success)(h3.login('amy'))); const c = h3.cell('bob'); ok('忙碌時不記日期，但可以用', h3.can('bob', 'tok-bob').success && h3.cell('bob') === c);
}
console.log((F ? '❌ ' : '✅ ') + '改密碼、登入憑證：通過 ' + P + '，失敗 ' + F); process.exit(F ? 1 : 0);
