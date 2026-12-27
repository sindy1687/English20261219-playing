/* 客人：lv 幾級開始出現、w 出現比重、pat 耐心倍率、like 喜歡的料理分類（比較常點）。圖片在 assets.js 的 who。 */
(function (G) {
  var C = G.CAFE = G.CAFE || {};
  C.guest = {
    student: { name: '學生', lv: 1, w: 30, pat: 1.0, like: 'sweet' }, resident: { name: '居民', lv: 1, w: 30, pat: 1.15, like: 'bake' },
    adventurer: { name: '冒險者', lv: 2, w: 18, pat: 0.85, like: 'drink' }, professor: { name: '教授', lv: 4, w: 12, pat: 1.25, like: 'drink' },
    merchant: { name: '商人', lv: 6, w: 10, pat: 0.8, like: 'bake' }, noble: { name: '貴族', lv: 12, w: 6, pat: 0.75, like: 'sweet' },
    royal: { name: '皇家貴賓', lv: 25, w: 3, pat: 0.7, like: 'sweet' }, spirit: { name: '神秘星靈', lv: 40, w: 2, pat: 1.0, like: 'drink' }, guardian: { name: '星座守護者', lv: 60, w: 1, pat: 0.9, like: 'drink' }
  };
  C.say = {
    good: ['太好喝了！', '下次還要來！', '這裡好漂亮！', '幸福的味道～'], ok: ['還不錯喔。', '謝謝招待。', '味道剛剛好。'], bad: ['等好久…', '我先走了。', '下次再來看看…'], sold: ['想吃的賣完了…']
  };
})(typeof window !== 'undefined' ? window : globalThis);
