// 盤面機關瀏覽器測試：真的拖曳／觸控、固定格掉落、整場自動戰鬥、沒有獎勵。執行：PART=1（操作）、PART=2、PART=5（十一種練習打完整場）、PART=3（封印與爆炸珠）、PART=4（怪物技能） node tests/orbs-ui.check.cjs [截圖資料夾]
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), root = path.join(__dirname, '..'), pics = process.argv[2], PART = process.env.PART || '1', sleep = t => new Promise(r => setTimeout(r, t));
let pass = 0, fail = 0, ch; const ok = (n, c, x) => { c ? pass++ : (fail++, console.log('✗ ' + n, x === undefined ? '' : JSON.stringify(x).slice(0, 500))); }, errs = [], done = c => { try { ch.kill(); } catch (e) { } process.exit(c); };
const MT = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.svg': 'image/svg+xml' };
const HOOK = "\nwindow.__B={get b(){return BT},set b(v){BT=v},S,Sfx,OB,resolve,findMatches,drawBoard,canMoveOrb,BCFG};\n";
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/blank') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html>'); } if (u === '/js/cloud-config.js') { r.setHeader('content-type', 'text/javascript'); return r.end("window.ZODIAC_CLOUD={url:'',rtdb:'',firebase:null}"); }
  if (u === '/js/cardgame.js') { const s = fs.readFileSync(path.join(root, u), 'utf8'), i = s.lastIndexOf('})('); r.setHeader('content-type', 'text/javascript'); return r.end(s.slice(0, i) + HOOK + s.slice(i)); }
  fs.readFile(path.join(root, u), (e, b) => { r.writeHead(e ? 404 : 200, { 'Content-Type': MT[path.extname(u)] || 'application/octet-stream' }); r.end(e ? '' : b); }); });
setTimeout(() => { console.log('✗ 逾時'); done(1); }, 170000);
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const P = 'http://127.0.0.1:' + srv.address().port;
  ch = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--no-first-run', '--mute-audio', '--remote-debugging-port=0', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'zorbs-')), '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise(r => { let s = ''; ch.stderr.on('data', d => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) r(m[0]); }); }), ws = new WebSocket(url), w = {}; let id = 0; await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) w[d.id](d.result || d); else if (d.method === 'Runtime.exceptionThrown') errs.push(String((d.params.exceptionDetails.exception || {}).description || d.params.exceptionDetails.text).slice(0, 300)); };
  let sid; const c = (method, params = {}) => new Promise(r => { w[++id] = r; ws.send(JSON.stringify({ id, method, params, sessionId: sid })); });
  const t = (await c('Target.createTarget', { url: 'about:blank' })).targetId; sid = (await c('Target.attachToTarget', { targetId: t, flatten: true })).sessionId;
  const ev = async e => { const r = await c('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(e.slice(0, 160) + ' → ' + (r.exceptionDetails.exception || {}).description); return r.result.value; };
  const until = async (e, ms = 12000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { if (await ev(e)) return true; } catch (x) { } await sleep(40); } return false; };
  const shot = async n => { if (!pics) return; const r = await c('Page.captureScreenshot', { format: 'jpeg', quality: 84 }); fs.writeFileSync(path.join(pics, n + '.jpg'), Buffer.from(r.data, 'base64')); };
  const size = (wd, h, m) => c('Emulation.setDeviceMetricsOverride', { width: wd, height: h, deviceScaleFactor: m ? 2 : 1, mobile: !!m });
  await c('Runtime.enable'); await c('Page.enable'); await size(1366, 768); await c('Page.navigate', { url: P + '/blank' }); await until("location.pathname==='/blank'");
  await ev(`localStorage.setItem('zodiac_session',JSON.stringify({username:'amy',token:'t'}));localStorage.setItem('zodiac_character_amy',JSON.stringify({kind:'preset',id:'wizard',name:'艾咪'}));localStorage.setItem('zodiac_cg_cards_amy',JSON.stringify([6,16,26,36,46].map(i=>({uid:'c'+i,cid:i,stage:2,star:3,enh:0,lv:40,xp:0,asc:0,locked:false,isNew:false,acquiredAt:1}))));localStorage.setItem('zodiac_cg_teams_amy',JSON.stringify([{name:'一',slots:['c6','c16','c26','c36','c46']}]))`);
  await c('Page.navigate', { url: P + '/index.html' }); await until("document.readyState==='complete'&&!!(window.CG&&window.__B&&CG.baseData)"); await until("!!document.getElementById('ztNew')", 5000); await ev("document.getElementById('ztNew')?.remove();CG.open()");
  await ev(`(()=>{const B=__B;window.H={base(){const p=['light','dark'],q=['water','wood'];return Array.from({length:30},(_,i)=>{const r=Math.floor(i/6),c=i%6;return (r%2?q:p)[(c+(r>>1))%2]})},
    go(i,spd){B.b=null;document.getElementById('cgBattle')?.remove();B.Sfx.set('bspd',spd||0);B.Sfx.set('extraSky',false);B.startBattle?0:0;CG.drill();document.querySelector('.ob-drill button[data-i="'+i+'"]').click()},
    set(map,obs){const b=H.base();for(const k in map)map[k].forEach(i=>b[i]=k);B.b.board=b;B.b.obs={};for(const k in obs)for(const i in obs[k])B.OB.put(+i,k,obs[k][i]);B.b.opt.mech={};B.b.orbs.forEach(o=>{o.sp='';delete o.poison;delete o.curse;delete o.fog});B.drawBoard()},
    big(){B.b.foe.units.forEach(u=>{u.hp=u.max=5e7;u.cd=u.cd0=9;u.fixCd=true});B.b.foe.hp=B.b.foe.hpM=5e7*B.b.foe.units.length},
    async one(cap){const o=B.BCFG.skyCap;B.BCFG.skyCap=cap||1;await B.resolve();B.BCFG.skyCap=o}}})()`);
  const cell = i => ev(`(()=>{const r=document.querySelector('.cg-orb[data-i="${i}"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  const drag = async (list, touch) => { const p = []; for (const i of list) p.push(await cell(i)); const ms = (type, q) => touch ? c('Input.dispatchTouchEvent', { type: { mousePressed: 'touchStart', mouseMoved: 'touchMove', mouseReleased: 'touchEnd' }[type], touchPoints: type === 'mouseReleased' ? [] : [{ x: q[0], y: q[1] }] }) : c('Input.dispatchMouseEvent', { type, x: q[0], y: q[1], button: 'left', buttons: 1, clickCount: 1 }); await ms('mousePressed', p[0]); for (const q of p.slice(1)) { await ms('mouseMoved', q); await sleep(30); } await ms('mouseReleased', p[p.length - 1]); };
  if (PART === '2' || PART === '5') { await drills(); return end(); }
  if (PART === '3') { await bombs(); return end(); }
  if (PART === '4') { await foes(); return end(); }
  // 入口
  await ev("CG.go('adv')"); ok('主線頁有「機關練習場」按鈕', await ev("[...document.querySelectorAll('.story-diffs button')].some(b=>b.textContent==='機關練習場')")); await shot('adv');
  await ev("[...document.querySelectorAll('.story-diffs button')].find(b=>b.textContent==='機關練習場').click()"); ok('選單有十一種練習', await ev("document.querySelectorAll('.ob-drill button[data-i]').length") === 11); await shot('menu'); await ev("document.querySelector('.ob-drill .x').click()"); ok('可以關閉', await ev("!document.querySelector('.ob-drill')"));
  
  for (const [name, touch, i, wd, h] of [['桌機', false, 3, 1366, 768], ['手機', true, 1, 844, 390]]) {
    await size(wd, h, touch); await c('Emulation.setTouchEmulationEnabled', { enabled: touch }); await ev("window.dispatchEvent(new Event('resize'))"); await ev(`H.go(${i},1)`); await until("__B.b&&__B.b.phase==='input'"); await sleep(1500); ok(name + '：開場就有障礙圖層', await ev("document.querySelectorAll('#cgBoard .ob').length>=5"), await ev("__B.b.opt.name")); await shot(name === '桌機' ? 'pc' : 'phone');
    await ev("H.big();H.set({fire:[1,2,9]},{ice:{8:3,4:1},lock:{14:1}})"); const b0 = await ev("__B.b.board.join()");
    await drag([8, 7], touch); await sleep(150); ok(name + '：結冰的珠子拖不動', await ev(`__B.b.board.join()===${JSON.stringify(b0)}&&__B.b.turn===0`)); await drag([14, 15], touch); await sleep(150); ok(name + '：鎖住的珠子拖不動', await ev("__B.b.turn") === 0);
    await drag([7, 8], touch); await sleep(150); ok(name + '：不能把珠子換進結冰的格子', await ev(`__B.b.board.join()===${JSON.stringify(b0)}`));
    await ev("H.set({fire:[0,1,8]},{ice:{7:2,13:1}});__B.BCFG.skyCap=1"); const el = await ev("__B.b.board[7]"); await drag([8, 2], touch); ok(name + '：拖曳後結算完成', await until("__B.b.turn===1&&__B.b.phase==='input'")); const s = await ev("JSON.stringify([__B.OB.info(7),__B.OB.info(13),__B.b.board[7]])"); ok(name + '：相鄰的冰扣一層、原本的珠子還在；不相鄰的不變', JSON.parse(s)[0].statusHp === 1 && JSON.parse(s)[0].element === el && JSON.parse(s)[1].statusHp === 1, s); await ev("__B.BCFG.skyCap=20");
  }
  await size(1366, 768); await c('Emulation.setTouchEmulationEnabled', { enabled: false }); await ev("window.dispatchEvent(new Event('resize'));H.go(3,0)"); await until("__B.b&&__B.b.phase==='input'"); await ev('H.big()');
  // 掉落：固定格不動、上下都補滿
  await ev("H.set({fire:[18,19,20]},{lock:{6:3}})"); let r = await ev("(async()=>{const e=__B.b.board[6],up=__B.b.board[0];await H.one();return [e===__B.b.board[6],up===__B.b.board[0],__B.b.board.every(Boolean),new Set(__B.b.orbs.map(o=>o.id)).size]})()"); ok('掉落：鎖住的格子和它上面的珠子不動，下方空格補滿', r[0] && r[1] && r[2] && r[3] === 30, r);
  await ev("H.set({fire:[6,7,8]},{ice:{7:2}})"); r = await ev("(async()=>{const h=__B.findMatches();return Object.keys(h).length})()"); ok('結冰的珠子不算連線', r === 0, r);
  await ev("H.set({fire:[0,1,2]},{ice:{7:1,8:3}})"); r = await ev("(async()=>{const f=__B.b.foe.units.map(u=>u.hp);await H.one();return [__B.OB.fixed(7),__B.OB.at(8).ice.hp,__B.b.foe.units.filter((u,i)=>u.hp<f[i]).length]})()"); ok('破冰的同時照常攻擊（3 顆打一隻）', r[0] === false && r[1] === 2 && r[2] === 1, r);
  await ev("H.set({fire:[0,1,2,3,4]},{ice:{7:3}})"); r = await ev("(async()=>{const f=__B.b.foe.units.map(u=>u.hp);await H.one();return __B.b.foe.units.filter((u,i)=>u.hp<f[i]).length===f.length})()"); ok('5 顆照樣打全體', r);
  r = await ev("(async()=>{H.set({fire:[24,25,26]},{});CG.aim(__B.b.foe.units[1].id);const f=__B.b.foe.units.map(u=>u.hp);await H.one();return __B.b.foe.units.map((u,i)=>u.hp<f[i])})()"); ok('鎖定敵人照樣有效', r[1] && !r[0], r);
  // 無解保護：回合、生命不變
  r = await ev("(async()=>{H.set({},{});const o={};for(let i=0;i<30;i++)if(![0,1,6,7].includes(i))__B.OB.put(i,'ice',2);const s=[__B.b.turn,__B.b.hp,ASTRA.wallet.get().starCoin],m=__B.OB.turnEnd();return [m,JSON.stringify(s)===JSON.stringify([__B.b.turn,__B.b.hp,ASTRA.wallet.get().starCoin]),!!__B.OB.path(),__B.b.phase]})()"); ok('無解時自動處理：有提示、不扣回合生命金幣、可以繼續', /不扣回合/.test(r[0]) && r[1] && r[2] && r[3] === 'input', r);
  r = await ev("(()=>{H.set({},{ice:{5:3},lock:{9:2}});__B.OB.cleanse();return Object.keys(__B.b.obs).length})()"); ok('「異常狀態解除」技能可以清掉障礙', r === 0);
  // 舊關卡不啟動
  await ev("document.getElementById('cgBattle')?.remove();__B.b=null;CG.battle('aries',0)"); if (await until("__B.b&&__B.b.phase==='input'", 5000)) ok('一般關卡：沒有啟動盤面機關', await ev("!__B.OB.on()&&!document.querySelector('#cgBoard .ob')")); else ok('一般關卡可以開啟', false, await ev("document.body.innerText.slice(-200)"));
  end();
  async function drills() { // 十一種練習都自動打到結束
  const snap = () => ev("JSON.stringify([ASTRA.wallet.get(),__B.S.inv,__B.S.items,__B.S.prog])"), w0 = await snap();
  for (let i = PART === '2' ? 0 : 7; i < (PART === '2' ? 7 : 11); i++) { await ev(`H.go(${i},0)`); await until("__B.b&&__B.b.phase==='input'"); await ev('CG.battleAuto()'); const end = await until("!__B.b&&!!document.querySelector('.battle-result')", 40000); const txt = end ? await ev("document.querySelector('.battle-result').innerText.replace(/\\s+/g,' ')") : await ev("JSON.stringify([__B.b.turn,__B.b.phase,__B.b.obs])"); ok(`練習 ${i + 1}：自動戰鬥可以打完`, end && /戰鬥勝利/.test(txt) && !/金幣|水晶/.test(txt), txt); if (!i) await shot('result'); await ev("(()=>{const d=document.querySelector('.battle-result');d&&d.close()})()"); }
  const w1 = await snap(); ok('練習場打完：貨幣、背包、進度都沒有變', w1 === w0, [w0.length, w1.length]);
  }
  async function bombs() { // 真的進戰鬥，檢查封印、生成、爆炸、連鎖、群攻、鎖定
    const setSp = o => "((o)=>{for(const i in o)__B.b.orbs[i].sp=o[i];__B.drawBoard()})(" + JSON.stringify(o) + ")", idle = "__B.b&&__B.b.phase==='input'";
    for (const [name, touch, wd, h] of [['桌機', false, 1366, 768], ['手機', true, 844, 390]]) {
      await size(wd, h, touch); await c('Emulation.setTouchEmulationEnabled', { enabled: touch }); await ev("window.dispatchEvent(new Event('resize'))");
      for (const i of [4, 5, 6]) { await ev(`H.go(${i},1)`); await until(idle); await sleep(1500); await shot((touch ? 'phone' : 'pc') + (i + 1)); if (i === 4) ok(name + '：區域封印有外框，數字看得到', await ev("document.querySelectorAll('#cgBoard .ob-area').length>=1&&document.querySelectorAll('#cgBoard .ob-seal b').length>=9")); if (i === 5) ok(name + '：開場有六種特殊珠', await ev("new Set([...document.querySelectorAll('#cgBoard .sp')].map(x=>x.className)).size") === 6); }
      ok(name + '：外框沒有擋住操作', await ev("getComputedStyle(document.querySelector('#cgBoard .ob-area')||document.querySelector('#cgBoard .ob')).pointerEvents") === 'none');
      await ev("H.big();H.set({fire:[0,1,8,3]},{});__B.b.opt.mech={bombs:true};__B.BCFG.skyCap=1"); await drag([8, 2], touch); ok(name + '：拖曳 4 顆橫排 → 生成橫向爆破珠在手放開的位置', await until("__B.b.turn===1&&" + idle) && await ev("__B.b.orbs.filter(o=>o.sp==='row').length===1&&__B.OB.spAt(2)==='row'&&__B.b.board[2]==='fire'"), await ev("JSON.stringify(__B.b.orbs.map((o,i)=>o.sp&&i+o.sp).filter(Boolean))"));
      await ev("H.set({fire:[12,13,20]},{seal:{8:2,16:1}});" + setSp({ 20: 'bomb' })); const p = ev("new Promise(r=>{const t0=Date.now(),f=()=>{const n=document.querySelectorAll('.ob-boom').length;n||Date.now()-t0>4000?r(n):setTimeout(f,10)};f()})"); await drag([20, 14], touch); ok(name + '：炸彈拖過去引爆，有爆炸動畫', await p >= 1); await sleep(160); await shot((touch ? 'phone' : 'pc') + '-boom'); await until("__B.b.turn===2&&" + idle); ok(name + '：緊鄰封印扣兩次破解', await ev("!__B.OB.fixed(8)")); await ev("__B.BCFG.skyCap=20");
    }
    await size(1366, 768); await c('Emulation.setTouchEmulationEnabled', { enabled: false }); await ev("window.dispatchEvent(new Event('resize'));H.go(5,0)"); await until(idle); await ev('H.big()');
    const hits = "const f=__B.b.foe.units.map(u=>u.hp);await H.one();const h=__B.b.foe.units.map((u,i)=>f[i]-u.hp)";
    let r = await ev("(async()=>{H.set({fire:[12,13,14]},{seal:{15:3,3:2}});" + setSp({ 13: 'row' }) + ";const e=__B.b.board[15];" + hits + ";return [h.filter(x=>x>0).length,__B.OB.at(15).seal.hp,__B.OB.at(3).seal.hp,__B.b.board[15]===e,__B.b.board.every(Boolean),new Set(__B.b.orbs.map(o=>o.id)).size]})()"); ok('橫向爆破：3 顆仍打一隻、封印扣耐久不消失、盤面補滿', r[0] === 1 && r[1] === 1 && r[2] === 2 && r[3] && r[4] && r[5] === 30, r);
    const dmg = s => ev("(async()=>{const R=Math.random;let q=7;Math.random=()=>(q=q*16807%2147483647)/2147483647;H.set({fire:[12,13,14]},{});" + s + ";" + hits + ";Math.random=R;return [Math.round(h.reduce((a,b)=>a+b,0)),+__B.b.maxCombo]})()"), plain = await dmg(''), boom = await dmg(setSp({ 13: 'star' })); ok('爆炸不增加傷害', plain[0] > 0 && Math.abs(plain[0] - boom[0]) < plain[0] * .12, [plain, boom]);
    r = await ev("(async()=>{H.set({fire:[12,13,14,15,16]},{});__B.b.opt.mech={bombs:true};" + hits + ";return [h.every(x=>x>0),__B.b.orbs.filter(o=>o.sp==='rainbow').length]})()"); ok('5 顆火珠：打全體，而且生成彩虹符文', r[0] && r[1] === 1, r);
    r = await ev("(async()=>{H.set({fire:[12,13,14],water:[24,25,26]},{});CG.aim(__B.b.foe.units[1].id);" + setSp({ 13: 'bomb' }) + ";" + hits + ";return h.map(x=>x>0)})()"); ok('兩組 3 顆不會合成群攻；鎖定的敵人有效', r[1] && !r[0], r);
    r = await ev("(async()=>{H.set({fire:[0,1,2]},{});" + setSp({ 2: 'col', 26: 'row' }) + ";const b=__B.b.orbs[26].id;await H.one();return [__B.b.orbs.some(o=>o.id===b),__B.b.orbs.filter(o=>o.sp).length,__B.b.phase]})()"); ok('連鎖引爆後特殊珠都消失、可以繼續操作', !r[0] && r[1] === 0 && r[2] === 'input', r);
    r = await ev("(async()=>{H.set({fire:[24,25,26]},{});" + setSp({ 18: 'star' }) + ";await H.one();return [__B.OB.spAt(24),!!document.querySelector('.cg-orb[data-i=\"24\"] .sp-star')]})()"); ok('特殊珠會跟著掉落，圖示也在', r[0] === 'star' && r[1], r);
  }
  async function foes() { // 怪物技能：真的進戰鬥，看預告、施放、毒、詛咒、護盾、縮短時間
    const idle = "__B.b&&__B.b.phase==='input'", quiet = "__B.b.foe.units.forEach(u=>{u.obSk=[];u.skTag=''});__B.b.orbs.forEach(o=>{delete o.poison;delete o.curse;delete o.fog});";
    for (const [name, touch, wd, h] of [['桌機', false, 1366, 768], ['手機', true, 844, 390]]) {
      await size(wd, h, touch); await c('Emulation.setTouchEmulationEnabled', { enabled: touch }); await ev("window.dispatchEvent(new Event('resize'))");
      for (const i of [7, 8, 9, 10]) { await ev(`H.go(${i},1)`); await until(idle); await sleep(1000); if (i === 7) ok(name + '：開場就看得到技能預告', await ev("[...document.querySelectorAll('.foe-cd em')].filter(e=>/下回合：/.test(e.textContent)).length") === 2, await ev("document.querySelector('.foe-cd').innerText")); await ev("H.big();__B.BCFG.skyCap=1;H.set({fire:[0,1,8]},{})"); if (i === 8) await ev("__B.b.opt.mech={vine:{every:2,n:1},max:{stone:6,vine:7}}");
        await drag([8, 2], touch); await until("__B.b.turn===1&&" + idle); await sleep(350); await shot((touch ? 'phone' : 'pc') + (i + 1));
        const s = JSON.parse(await ev("JSON.stringify({m:document.getElementById('cgMsg').textContent,p:document.querySelectorAll('#cgBoard .st-poison').length,f:document.querySelectorAll('#cgBoard .st-fog').length,c:document.querySelectorAll('#cgBoard .st-curse b').length,v:document.querySelectorAll('#cgBoard .ob-vine').length,s:document.querySelectorAll('#cgBoard .ob-stone').length,sh:document.querySelectorAll('.ob-shield b').length})"));
        if (i === 7) ok(name + '：毒珠和黑暗珠出現、訊息說明是誰放的', s.p === 3 && s.f === 5 && /森林狼：毒珠/.test(s.m), s); if (i === 8) ok(name + '：藤蔓和石化出現', s.v === 2 && s.s === 2, s); if (i === 9) ok(name + '：詛咒出現並有倒數', s.c === 2, s); if (i === 10) ok(name + '：護盾標示和縮短時間', s.sh === 1 && /轉珠時間 −3 秒/.test(s.m), s); }
      await ev("H.go(7,1)"); await until(idle); await ev("H.big();" + quiet + "H.set({fire:[0,1,8]},{});__B.b.orbs[8].poison={pct:.1};__B.b.orbs[8].fog=3;__B.BCFG.skyCap=1;__B.drawBoard();window.h0=__B.b.hp"); await drag([8, 2], touch); await until("__B.b.turn===1&&" + idle); const r = await ev("[__B.b.hp===h0-Math.ceil(__B.b.hpM*.1),document.getElementById('cgMsg').textContent,h0-__B.b.hp,__B.b.hpM]"); ok(name + '：黑暗的毒珠可以拖去消，扣 10% 一次', r[0] && /毒珠 ×1/.test(r[1]), r); await ev("__B.BCFG.skyCap=20");
    }
    await size(1366, 768); await c('Emulation.setTouchEmulationEnabled', { enabled: false }); await ev("window.dispatchEvent(new Event('resize'));H.go(10,0)"); await until(idle); await ev('H.big();' + quiet);
    let r = await ev("(async()=>{H.set({fire:[24,25,26]},{});const u=__B.b.foe.units[0];CG.aim(u.id);u.obSh={hp:9e6,turns:9};const a=u.hp;await H.one();const x=[a===u.hp,u.obSh.hp<9e6];u.obSh.hp=1;H.set({fire:[24,25,26]},{});const b=u.hp;await H.one();return x.concat(b>u.hp,!u.obSh,!document.querySelector('.ob-shield'))})()"); ok('護盾先擋傷害、打破後照常受傷、標示消失', r.every(Boolean), r);
    r = await ev("(async()=>{H.set({fire:[24,25,26]},{});const s=()=>+(/限時 (\\d+) 秒/.exec(document.getElementById('cgMsg').textContent)||[])[1];await H.one();const a=s();return [a]})()"); ok('沒有技能時照常顯示操作時間', r[0] > 3, r);
    r = await ev("(async()=>{H.set({fire:[24,25,26]},{});const B=__B.b;B.party.forEach(p=>{if(p)p.hp=1});B.hp=B.party.filter(Boolean).length;B.orbs[25].poison={pct:.5};B.foe.units.forEach(u=>{u.hp=1});CG.aim(null);__B.resolve();for(let i=0;i<60&&__B.b;i++)await new Promise(r=>setTimeout(r,50));return [!__B.b||__B.b.hp<=0,(document.querySelector('.battle-result')||document.body).innerText.slice(0,60)]})()"); ok('毒珠讓全隊倒下：正常結束這場、不會卡住', r[0] && !/戰鬥勝利/.test(r[1]), r);
  }
  function end() {
  ok('沒有程式錯誤', !errs.filter(e => !/ERR_NAME|Failed to fetch/.test(e)).length, errs.slice(0, 3));
  console.log(fail ? `失敗 ${fail}（通過 ${pass}）` : `全部通過 ${pass}`); done(fail ? 1 : 0);
  }
})().catch(e => { console.log('✗ ' + e.message); done(1); });
