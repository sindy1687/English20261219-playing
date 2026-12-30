// 連不上 Firebase 時，錯誤訊息不能帶出密鑰。執行：node tests/no-key-leak.check.cjs（全部模擬，不會連線）
const assert = require('assert'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const h = require('./save-hub.lib.cjs')(), { ctx, vm, props, post, user } = h, KEY = 'TESTKEY_abc-123_XYZ';
vm.runInContext(fs.readFileSync(path.join(root, 'GAS/星語即時層.gs'), 'utf8'), ctx);
user('u1xx', 3, 500); user('boss', 1, 0, 0, 'super'); props.FB_SECRET = KEY;
ctx.UrlFetchApp = { fetch: u => { throw new Error('無法開啟網址：' + u); } };
vm.runInContext("ACTIONS.zzLeak = function () { return socFb('get', 'm'); };", ctx);
const clean = (n, o) => { const s = JSON.stringify(o); assert(!s.includes(KEY), n + ' 帶出密鑰'); return s; };
assert(clean('學生端錯誤', post('u1xx', 'zzLeak')).includes('已隱藏'));
vm.runInContext("fbMark('ping', { at: 1 }); fbFlush();", ctx);
assert(props.FB_ERR.includes('已隱藏')); clean('存下的錯誤', props.FB_ERR);
props.FB_ERR = '舊紀錄 無法開啟網址：https://x/pub.json?auth=' + KEY; // 修正前就存下的紀錄，顯示時也要遮
assert(clean('GM 畫面', post('boss', 'adminRt', { op: 'get' })).includes('已隱藏'));
clean('GM 測試推送', post('boss', 'adminRt', { op: 'test' }));
vm.runInContext("gmLog({ name: 'boss', role: 'super' }, '測試', 'x', 'https://x/?auth=" + KEY + "&a=1', '', { m: 'https://x/?auth=" + KEY + "' });", ctx);
clean('操作紀錄', post('boss', 'adminLogs'));
console.log('PASS: 學生端、GM 畫面、測試推送、操作紀錄都不會帶出密鑰');
