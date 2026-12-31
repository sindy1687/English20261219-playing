// 從 _原始素材/盤面機關 的原圖切出遊戲用的小圖（每張原圖 1600×640，5×2 格）。執行：node tools/建立盤面機關素材.cjs
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), root = path.join(__dirname, '..'), SRC = path.join(root, '_原始素材/盤面機關');
const JOBS = [ // out 檔名、src 原圖開頭、cells 要取的格子（0～9）、cols 每列幾格、size 每格輸出像素、crop 從格子中央取多大
  { out: 'ob-cells.webp', src: 'c7d7ce9f', cells: [0, 1, 2, 3, 4, 5], cols: 6, size: 160, crop: 280 },      // 冰凍 1～3 層、鎖鏈 1～3 層
  { out: 'ob-break.webp', src: 'e81b60b7', cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], cols: 5, size: 160, crop: 316 }, // 上排碎冰、下排斷鎖
  { out: 'ob-orbs.webp', src: '29e18609', cells: [0, 1, 2, 3, 4, 8], cols: 6, size: 128, crop: 252 },       // 特殊珠：3×3 炸彈、橫向、縱向、十字、星辰、彩虹
  { out: 'ob-boom.webp', src: '529a0995', cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], cols: 5, size: 200, crop: 318 }, // 上排火焰爆炸、下排星辰爆炸
  { out: 'ob-seal.webp', src: 'c7d7ce9f', cells: [9], cols: 1, size: 160, crop: 280 },                       // 封印：單一格
  { out: 'ob-seal-2x2.webp', src: 'b2a98ad8', cells: [3], trim: 260 }, { out: 'ob-seal-3x3.webp', src: 'b2a98ad8', cells: [9], trim: 260 }, // 封印外框（trim：去掉透明邊，長邊縮到這個像素）
  { out: 'ob-seal-row.webp', src: 'b2a98ad8', cells: [4], trim: 300 }, { out: 'ob-seal-col.webp', src: 'b2a98ad8', cells: [5], trim: 260 }, { out: 'ob-seal-cross.webp', src: 'b2a98ad8', cells: [6], trim: 300 },
  { out: 'ob-stone.webp', src: 'c7d7ce9f', cells: [6, 7], cols: 2, size: 160, crop: 280 },                 // 石化：1 層、2～3 層
  { out: 'ob-vine.webp', src: 'd1737734', cells: [5], cols: 1, size: 160, crop: 290 },                      // 藤蔓
  { out: 'ob-break2.webp', src: 'd1737734', cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], cols: 5, size: 160, crop: 316 }, // 上排石化碎裂、下排藤蔓消散
  { out: 'ob-status.webp', src: '29e18609', cells: [5, 6, 7], cols: 3, size: 128, crop: 252 },              // 毒珠、詛咒、黑暗珠
  { out: 'ob-shields.webp', src: '84ea22de', cells: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], cols: 5, size: 96, crop: 270 } // 敵人護盾與技能圖示
];
(async () => {
  const k = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--no-first-run', '--remote-debugging-port=0', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'zcut-')), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise(r => { let s = ''; k.stderr.on('data', d => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) r(m[0]); }); }), ws = new WebSocket(url), w = {}; let id = 0, sid; await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) w[d.id](d.result || d); }; const c = (method, params = {}) => new Promise(r => { w[++id] = r; ws.send(JSON.stringify({ id, method, params, sessionId: sid })); });
  const t = (await c('Target.createTarget', { url: 'about:blank' })).targetId; sid = (await c('Target.attachToTarget', { targetId: t, flatten: true })).sessionId;
  for (const j of JOBS) {
    const f = fs.readdirSync(SRC).find(x => x.startsWith(j.src)), b = fs.readFileSync(path.join(SRC, f)).toString('base64');
    const r = await c('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async()=>{const j=${JSON.stringify(j)},m=new Image();m.src='data:image/webp;base64,${b}';await m.decode();if(j.trim){const n=j.cells[0],q=document.createElement('canvas');q.width=q.height=320;const h=q.getContext('2d');h.drawImage(m,n%5*320,Math.floor(n/5)*320,320,320,0,0,320,320);const d=h.getImageData(0,0,320,320).data;let x0=320,y0=320,x1=0,y1=0;for(let i=0;i<102400;i++)if(d[i*4+3]>60){const x=i%320,y=i/320|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}const w=x1-x0+1,e=y1-y0+1,z=j.trim/Math.max(w,e),v=document.createElement('canvas');v.width=Math.round(w*z);v.height=Math.round(e*z);const g=v.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(q,x0,y0,w,e,0,0,v.width,v.height);return v.toDataURL('image/webp',.88)}const v=document.createElement('canvas');v.width=j.cols*j.size;v.height=Math.ceil(j.cells.length/j.cols)*j.size;const g=v.getContext('2d');g.imageSmoothingQuality='high';j.cells.forEach((n,i)=>{const o=(320-j.crop)/2;g.drawImage(m,n%5*320+o,Math.floor(n/5)*320+o,j.crop,j.crop,i%j.cols*j.size,Math.floor(i/j.cols)*j.size,j.size,j.size)});return v.toDataURL('image/webp',.88)})()` });
    for (const d of ['assets/battle', '星語魔法學院/assets/battle']) fs.writeFileSync(path.join(root, d, j.out), Buffer.from(r.result.value.split(',')[1], 'base64'));
    console.log(j.out, Math.round(fs.statSync(path.join(root, 'assets/battle', j.out)).size / 1024) + ' KB');
  }
  k.kill(); process.exit(0);
})();
