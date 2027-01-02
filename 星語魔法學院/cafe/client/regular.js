/* 常客（回饋 3）的畫面：名字、常客名單、客人資料卡的來店次數和好感度。資料在 S.reg，由 shared/shop.js 的 C.reg 記錄，這裡只讀。 */
(function () {
  'use strict';
  var C = window.CAFE, A = C.assets, F = C.cfg, by = 'l', NAME = '小春 小夏 小秋 小冬 星河 月見 小雨 晴晴 小雪 暖暖 可可 抹茶 布丁 奶昔 小糖 棉花 豆豆 米米 小桃 杏仁 小柚 橙子 青檸 藍莓 栗子 花生 芝麻 楓糖 肉桂 薄荷 茉莉 小薰 鈴蘭 紫苑 小菊 百合 小葵 向陽 小草 松果 小溪 海海 浪浪 小島 貝貝 珍珠 琥珀 小翠 水晶 瑪瑙 阿光 小影 晨晨 暮暮 小星 流星 彗彗 銀河 小月 圓圓 彎彎 天天 安安 樂樂'.split(' ');
  function ready() { return !!F.reg; }
  function of(s, g) { return ready() && g.rg && s.reg && s.reg[g.rg] || null; }
  function name(id) { var n = parseInt(String(id).slice(1), 10) || 0; return NAME[(Math.imul(n, 2654435761) >>> 8) % NAME.length]; }
  function love(l) { return l >= 85 ? '最愛這裡' : l >= 65 ? '很喜歡' : l >= 45 ? '喜歡' : l >= 30 ? '普通' : '快不想來了'; }
  function badge(v) { var t = F.vip ? C.vip.level(v) : 0; return t ? '<span class="vpb v' + t + '">' + C.vip.name(t) + '</span>' : ''; }
  function next(v) { if (!F.vip) return ''; var t = C.vip.level(v), L = F.vip.tier; return t < L.length ? '再消費 ' + C.ui.n(L[t] - v) + ' 升為' + C.vip.name(t + 1) : '最高等級'; }
  function rows(s, g) { var r = of(s, g); return r ? (F.vip ? '<dt>會員</dt><dd>' + (badge(r.v) || '還不是') + '（' + next(r.v) + '）</dd>' : '') + '<dt>來店</dt><dd>第 ' + (r.n + 1) + ' 次</dd><dt>好感度</dt><dd>' + r.l + '（' + love(r.l) + '）</dd>' : g.fr ? '<dt>來店</dt><dd>' + name(g.fr) + '的朋友</dd>' : ''; }
  function panel(s) {
    var B = s.reg || {}, K = Object.keys(B), now = {}, L = [['l', '好感度'], ['n', '來店次數'], ['v', '消費'], ['d', '最近來店']]; if (!K.length) return '<p class="hint">還沒有常客。付錢而且滿意度 ' + F.reg.join[0] + ' 以上的客人，有機會成為常客，隔天開始會再來。</p>';
    s.guests.forEach(function (g) { if (g.rg) now[g.rg] = g.id; }); K.sort(function (a, b) { return B[b][by] - B[a][by] || B[b].l - B[a].l || (a < b ? -1 : 1); });
    return '<div class="tabs s2">' + L.map(function (x) { return '<button data-a="hb-reg" data-v="' + x[0] + '"' + (by === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div><p class="hint">' + K.length + ' / ' + F.reg.max + ' 位。好感度越高越常來；低於 ' + F.reg.gone + ' 就不會再來了。</p><div class="li rvl">' + K.map(function (id) {
      var r = B[id], g = { id: id, k: r.k }, d = C.reg.fav(r, 'f'), q = C.reg.fav(r, 'g'), it = function (t, k, p) { return '<span class="ig"><img src="' + p + '" alt="">' + t + k + '</span>'; }, gap = s.day.no - r.d; return '<article class="rv">' + C.voice.head([id, r.k]) + '<div><b>' + C.ui.esc(A.guestName(g)) + '・' + name(id) + '</b>' + badge(r.v) + (now[id] ? '<span class="rvc yes">在店裡</span>' : '') + '<small>' + C.lines.type[C.talk.type(g)].n + '・來過 ' + r.n + ' 次・' + (gap > 0 ? gap + ' 天前來過' : '今天來過') + '・共消費 ' + C.ui.n(r.v) + (F.vip ? '（' + next(r.v) + '）' : '') + '</small><div class="hbl"><i class="bar"><u style="width:' + r.l + '%"></u></i><em>' + r.l + ' ' + love(r.l) + '</em></div>' + (d || q ? '<p>' + (d && C.dish[d] ? it('愛吃 ', C.dish[d].name, A.dish[d]) : '') + (q && C.goods[q] ? it('常買 ', C.goods[q].name, A.goods(q)) : '') + '</p>' : '') + '<small>上次滿意度 ' + r.s + (r.b ? '・不滿：' + C.voice.about(r.b) : '') + (r.m && C.goods[r.m] ? '・沒買到 ' + C.goods[r.m].name : '') + (r.l >= F.reg.pal[0] && r.n >= F.reg.pal[1] ? '・願意帶朋友來' : '') + '</small></div>' + (now[id] ? '<button class="b" data-a="hb-see" data-v="' + now[id] + '">看這位</button>' : '') + '</article>';
    }).join('') + '</div>';
  }
  C.regs = { ready: ready, of: of, name: name, love: love, rows: rows, panel: panel, sort: function (v) { by = v; } };
})();
