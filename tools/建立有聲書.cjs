/* 有聲書原稿 → 網站用的資料
 * 原稿：文件/有聲書原稿/*.txt（寫法見同資料夾的「原稿寫法.md」）。改好原稿後在網站資料夾執行：node tools/建立有聲書.cjs
 * 會檢查字數、單字、答案線索，全部正確才會寫出 data/audiobooks/index.json 和 data/audiobooks/<bookId>.json。
 * 封面、插圖、音檔：放進 assets/audiobooks 之後再執行一次，就會自動接上（沒有圖就用文字封面，沒有音檔就用語音合成）。 */
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, '文件', '有聲書原稿'), OUT = path.join(ROOT, 'data', 'audiobooks'), AS = 'assets/audiobooks/';
const LV = { 1: [30, 60, 100, 20, 5], 2: [60, 120, 200, 35, 10], 3: [120, 250, 350, 50, 15], 4: [250, 400, 500, 80, 20], 5: [400, 600, 750, 120, 30], 6: [600, 1000, 1000, 180, 50] }; // 字數下限、上限、首次金幣、EXP、三星星願券（發放以 Apps Script 為準）
const err = [], books = [], has = p => fs.existsSync(path.join(ROOT, p));
const words = s => (s.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const ver = p => '?v=' + Math.round(fs.statSync(path.join(ROOT, p)).size).toString(36);
const img = (dir, name) => { for (const x of ['webp', 'jpg', 'png']) { const p = AS + dir + '/' + name + '.' + x; if (has(p)) return p + ver(p); } return ''; };
for (const f of fs.readdirSync(SRC).filter(x => /^\d.*\.txt$/.test(x)).sort()) {
  let b = null;
  fs.readFileSync(path.join(SRC, f), 'utf8').split(/\r?\n/).forEach((ln, no) => {
    ln = ln.trim(); if (!ln) return; const bad = m => err.push(`${f} 第 ${no + 1} 行（${b ? b.bookId : ''}）：${m}\n    ${ln}`);
    const P = ln.replace(/^(===|#|@\w+)\s*/, '').split('|').map(x => x.trim());
    if (ln.startsWith('===')) {
      if (!/^[a-z0-9-]{3,30}$/.test(P[0]) || P.length !== 5) return bad('書名那一行要有 5 段：編號｜英文｜中文｜主題｜簡介');
      if (books.some(x => x.bookId === P[0])) bad('書的編號重複');
      b = { bookId: P[0], titleEn: P[1], titleZh: P[2], difficulty: +f[0], category: P[3], cover: '', description: P[4], wordCount: 0, enabled: true, chapters: [], sentences: [], vocabulary: [], audio: null, shadow: [], questions: { w: [], q: [], tf: [], s: [], a: [] }, rewards: {} }; books.push(b); return;
    }
    if (!b) return bad('還沒有書名'); const ev = t => { const i = b.sentences.findIndex(x => x.en === t); if (i < 0) bad('找不到這句線索：' + t); return i; }, Q = b.questions;
    const mix = (o, k) => { const n = o.length, a = hash(b.bookId + k) % n, r = o.slice(1); r.splice(a, 0, o[0]); return { o: r, a }; }; // 正解放在固定但分散的位置
    if (ln[0] === '#') return void b.chapters.push({ en: P[0], zh: P[1] || '', from: b.sentences.length });
    if (ln[0] !== '@') { if (P.length !== 2 || !P[1]) return bad('句子要寫成「英文 | 中文」'); if (/[^\x20-\x7E]/.test(P[0])) bad('英文裡有全形或特殊符號'); return void b.sentences.push({ en: P[0], zh: P[1] }); }
    const k = ln.slice(1).split(/\s/)[0], opt = s => s.split(' / ').map(x => x.trim());
    if (k === 'v') { const i = b.sentences.findIndex(x => new RegExp('\\b' + P[0] + '\\b', 'i').test(x.en)); if (i < 0) bad('故事裡沒有這個單字'); if (b.vocabulary.some(v => v.zh === P[1] || v.en === P[0])) bad('單字或中文重複'); return void b.vocabulary.push({ en: P[0], zh: P[1], s: i }); }
    if (k === 'w') { const o = opt(P[3]); if (P.length !== 5 || o.length !== 3 || new Set(o).size !== 3) return bad('5W1H 要有 3 個選項'); return void Q.w.push({ k: P[0], q: P[1], z: P[2], ...mix(o, 'w' + Q.w.length), e: ev(P[4]) }); }
    if (k === 'q') { const o = opt(P[1]); if (P.length !== 3 || o.length !== 4 || new Set(o).size !== 4) return bad('選擇題要有 4 個選項'); return void Q.q.push({ q: P[0], ...mix(o, 'q' + Q.q.length), e: ev(P[2]) }); }
    if (k === 'tf') { if (!/^[TF]$/.test(P[1])) return bad('是非題答案要寫 T 或 F'); return void Q.tf.push({ q: P[0], a: P[1] === 'T' ? 0 : 1, e: ev(P[2]) }); }
    if (k === 's') { const L = opt(P[0]), ix = L.map(ev); if (L.length !== 4 || ix.some((x, i) => i && x <= ix[i - 1])) bad('排序要 4 句，而且照故事順序'); return void Q.s.push({ i: ix }); }
    if (k === 'a') { const kw = (P[2] || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean); if (!kw.length || !kw.some(w => P[1].toLowerCase().includes(w))) bad('簡答題要有關鍵字，而且參考答案要包含'); return void Q.a.push({ q: P[0], a: P[1], k: kw, e: ev(P[3]) }); }
    bad('看不懂這一行');
  });
}
for (const b of books) {
  const L = LV[b.difficulty], n = b.wordCount = b.sentences.reduce((a, s) => a + words(s.en), 0), Q = b.questions, say = m => err.push(`${b.bookId}《${b.titleZh}》：${m}`);
  if (n < L[0] || n > L[1]) say(`字數 ${n}，這個等級要 ${L[0]}～${L[1]} 字`);
  if (b.vocabulary.length < 5) say('重點單字至少 5 個'); if (['Who', 'What', 'When', 'Where', 'Why', 'How'].some(k => !Q.w.some(w => w.k === k))) say('5W1H 沒有出齊');
  if (Q.q.length < 3 || Q.tf.length < 2 || !Q.s.length || !Q.a.length) say('測驗題目不夠');
  if (!b.chapters.length) b.chapters.push({ en: b.titleEn, zh: b.titleZh, from: 0 });
  const ok = b.sentences.map((s, i) => i).filter(i => { const w = words(b.sentences[i].en); return w >= 3 && w <= 14; }), m = Math.min(b.difficulty < 3 ? 6 : 8, ok.length); // 指定跟讀的句子：平均分布在整個故事
  b.shadow = Array.from({ length: m }, (_, i) => ok[Math.floor(i * ok.length / m)]);
  b.cover = img('covers', b.bookId); b.chapters.forEach((c, i) => { const p = img('scenes', b.bookId + '-' + (i + 1)); if (p) c.img = p; });
  b.rewards = { coin: L[2], exp: L[3], ticket: L[4] };
  const mp3 = AS + 'audio/' + b.bookId + '/'; if (b.sentences.every((s, i) => has(mp3 + (i + 1) + '.mp3'))) b.audio = { type: 'mp3', dir: mp3, v: ver(mp3 + '1.mp3') }; // 每句一個檔：1.mp3、2.mp3…
}
if (err.length) { console.error('❌ 有 ' + err.length + ' 個地方要修正，沒有寫出任何檔案：\n' + err.join('\n')); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const secs = b => Math.max(180, Math.round(b.wordCount / 110 * 60 * 2 + b.vocabulary.length * 8 + b.shadow.length * 3 * 6 + 240)); // 預估學習時間
function local(n, s) { fs.writeFileSync(path.join(OUT, n + '.js'), '(window.ZABD=window.ZABD||{})[' + JSON.stringify(n) + ']=' + s + ';'); } // 同樣內容的 .js：直接點開 index.html（file://）時用，瀏覽器不准那種開法讀 .json
const idx = { v: 1, books: books.map(b => { const s = JSON.stringify(b), file = b.bookId + '.json'; fs.writeFileSync(path.join(OUT, file), s); local(b.bookId, s); return { id: b.bookId, t: b.titleEn, zt: b.titleZh, lv: b.difficulty, c: b.category, cv: b.cover, d: b.description, wc: b.wordCount, sn: b.sentences.length, vn: b.vocabulary.length, min: Math.round(secs(b) / 60), rw: b.rewards, on: b.enabled, v: hash(s).toString(36) }; }) };
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(idx)); local('index', JSON.stringify(idx));
books.forEach(b => console.log(`${b.bookId}　${b.wordCount} 字　${b.sentences.length} 句　單字 ${b.vocabulary.length}　跟讀 ${b.shadow.length}　題庫 ${b.questions.w.length + b.questions.q.length + b.questions.tf.length + b.questions.s.length + b.questions.a.length}　${b.cover ? '有封面' : '文字封面'}　${b.titleEn}`));
console.log('✅ 共 ' + books.length + ' 本，索引 ' + (fs.statSync(path.join(OUT, 'index.json')).size / 1024).toFixed(1) + ' KB');
