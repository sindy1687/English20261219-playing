// 從 _原始素材/盤面機關 的原圖切出遊戲用的小圖（每張原圖 1600×640，5×2 格）。執行：node tools/建立盤面機關素材.cjs
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), root = path.join(__dirname, '..'), SRC = path.join(root, '_原始素材/盤面機關');
const JOBS = [ // out 檔名、src 原圖開頭、cells 要取的格子（0～9）、cols 每列幾格、size 每格輸出像素、crop 從格子中央取多大
  { out: 'ob-cells.webp', src: 'c7d7ce9f', cells: [0, 1, 2, 3, 4, 5], cols: 6, size: 160, crop: 280 },      // 冰凍 1～3 層、鎖鏈 1～3 層
  { out: 'ob-break.webp', src: 'e81b60b7', cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], cols: 5, size: 160, crop: 316 } // 上排碎冰、下排斷鎖
];
(async () => {
  const k = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--no-first-run', '--remote-debugging-port=0', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'zcut-')), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise(r => { let s = ''; k.stderr.on('data', d => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) r(m[0]); }); }), ws = new WebSocket(url), w = {}; let id = 0, sid; await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) w[d.id](d.result || d); }; const c = (method, params = {}) => new Promise(r => { w[++id] = r; ws.send(JSON.stringify({ id, method, params, sessionId: sid })); });
  const t = (await c('Target.createTarget', { url: 'about:blank' })).targetId; sid = (await c('Target.attachToTarget', { targetId: t, flatten: true })).sessionId;
  for (const j of JOBS) {
    const f = fs.readdirSync(SRC).find(x => x.startsWith(j.src)), b = fs.readFileSync(path.join(SRC, f)).toString('base64');
    const r = await c('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async()=>{const j=${JSON.stringify(j)},m=new Image();m.src='data:image/webp;base64,${b}';await m.decode();const v=document.createElement('canvas');v.width=j.cols*j.size;v.height=Math.ceil(j.cells.length/j.cols)*j.size;const g=v.getContext('2d');g.imageSmoothingQuality='high';j.cells.forEach((n,i)=>{const o=(320-j.crop)/2;g.drawImage(m,n%5*320+o,Math.floor(n/5)*320+o,j.crop,j.crop,i%j.cols*j.size,Math.floor(i/j.cols)*j.size,j.size,j.size)});return v.toDataURL('image/webp',.88)})()` });
    for (const d of ['assets/battle', '星語魔法學院/assets/battle']) fs.writeFileSync(path.join(root, d, j.out), Buffer.from(r.result.value.split(',')[1], 'base64'));
    console.log(j.out, Math.round(fs.statSync(path.join(root, 'assets/battle', j.out)).size / 1024) + ' KB');
  }
  k.kill(); process.exit(0);
})();
