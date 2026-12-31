/* 隔間牆和拱門怎麼接起來。只做計算，不畫圖；scene.js 照結果擺圖片。
 * 隔間牆立在格子中線：d=0 沿著 y、d=1 沿著 x。轉角的那一格各取半片，直角才接得起來。 */
(function (G) {
  'use strict';
  var C = G.CAFE = G.CAFE || {};
  function link(o, d) { var f = o && C.fu[o.k]; return !!f && (!!f.part || !!f.walk) && o.d === d; } // 這一格有沒有沿著 d 方向的牆
  /* get(x, y)＝那一格的家具。回傳 [{ d: 用哪個方向的圖, h: 0＝整片、1＝靠近畫面的半片、-1＝遠的半片 }] */
  function segs(it, get) {
    var has = function (d, s) { return link(d ? get(it.x + s, it.y) : get(it.x, it.y + s), d); }, a = it.d, b = 1 - a, o = [], own = [-1, 1].filter(function (s) { return has(a, s); }), oth = [-1, 1].filter(function (s) { return has(b, s); });
    if (!oth.length || !own.length && oth.length === 1 || own.length === 2) o.push({ d: a, h: 0 }); else own.forEach(function (s) { o.push({ d: a, h: s }); });
    if (oth.length === 2 && !own.length) o = [{ d: b, h: 0 }]; else oth.forEach(function (s) { o.push({ d: b, h: s }); }); return o;
  }
  C.wall = { segs: segs };
})(typeof window !== 'undefined' ? window : globalThis);
