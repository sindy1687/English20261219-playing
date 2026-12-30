/* ===== 星辰守護戰 Astral Guardians ===== */
(function () {
'use strict';
/* 拆出去的檔案：cardgame-data（資料）、cardgame-wq（單字冒險）、cardgame-shop（星願商店）、cardgame-summon（召喚動畫）。
   取用後就從 window 收起來，不讓外部改到；舊網頁沒有載入那個檔案時，在這裡補載入 */
function cgPart(name, file, ver) {
  if (!window[name]) { var x = new XMLHttpRequest(); x.open('GET', 'js/' + file + '.js?v=' + ver, false); x.send(); (0, eval)(x.responseText); }
  var p = window[name]; delete window[name]; return p;
}
var CGD = cgPart('CG_DATA', 'cardgame-data', '1');
var $ = function (id) { return document.getElementById(id); };
var A = window.ASTRA || (function () { var w = { wishTicket: 3, starShard: 0, starCoin: 0, starGem: 0, pityCount: 0 };
  return { user: function () { return 'guest'; }, toast: function (t) { alert(t); }, coin: { get: function () { return w.starCoin; }, add: function (n) { w.starCoin = Math.max(0, w.starCoin + n); } },
    wallet: { get: function () { return Object.assign({}, w); }, set: function (k, v) { w[k] = Math.max(0, v); }, add: function (k, n) { w[k] = Math.max(0, (w[k] || 0) + n); } } }; })();
var W = function () { return A.wallet.get(); };
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }

/* ---------- 設定資料（教師可調整的數值集中在這裡） ---------- */
var ELEMENTS = CGD.ELEMENTS;
var EKEYS = CGD.EKEYS;
var ORBS = EKEYS.concat(['heal']);
var BA_DIR = 'assets/battle/';
var BA_FILES = ['battle-bg.jpg', 'boss-dragon-abyss.png', 'board-tile.png', 'slot-frame.png', 'bar-boss-name.png', 'bar-hp-boss.png', 'bar-hp-team.png', 'badge-countdown.png', 'plate-turn.png', 'combo-burst.png',
  'gem-fire.png', 'gem-water.png', 'gem-wood.png', 'gem-light.png', 'gem-heart.png', 'gem-dark.png',
  'badge-fire.png', 'badge-water.png', 'badge-wood.png', 'badge-light.png', 'badge-dark.png'];
var BA = { ok: {}, bad: {}, probed: false };
function probeBattleAssets() {
  if (BA.probed) return; BA.probed = true;
  BA_FILES.forEach(function (f) { var im = new Image(); im.onload = function () { BA.ok[f] = true; }; im.onerror = function () { BA.bad[f] = true; }; im.src = BA_DIR + f; });
}
function ba(name, fallback) { return BA.ok[name] ? BA_DIR + name : fallback; }
var ORB_ICON = { fire: '🔥', water: '💧', wood: '🌿', light: '⭐', dark: '🌙', heal: '💗' };
var ADV = { fire: 'wood', wood: 'water', water: 'fire', light: 'dark', dark: 'light' };
// 轉珠戰鬥數值（GM 管理中心「戰鬥設定」可以覆寫）
var BCFG = { combo: .25, advUp: 1.5, advDown: .75, mobHp: [330, 95], mobAtk: [28, 6], foeHp: 900, bossHp: 8000, foeAtk: [200, 120], coin: 5, isleLv: [5, 4],
  dropW: [17, 17, 17, 17, 17, 15], skyAssist: .3, skyCap: 60, skyLead: 0, skyEvent: 0,
  diffHp: [.5, 1, 2.5, 5, 10, 15], diffAtk: [.5, 1, 1.8, 3, 5, 8], diffSky: [2, 1.3, 1.1, 1, 1, 1], diffTime: [12, 8, 8, 7, 6, 5], diffCoin: [.5, 1, 1.5, 2.5, 4, 6],
  lvHpCal: 1, lvAtkCal: 1, // diff*：六難度倍率；lv*Cal：怪物等級成長曲線的全域校準（GM 調難度不必改表）
  pwrW: [.2, 2, 1.5], pwrK: [1, 1.1, 1.25, 1.5], // 戰力公式：HP・攻擊・回復權重 + 各階段（N/R/SR/SSR）技能係數
  // 元素族試煉的開放日改在 GM「星辰素材關卡管理」設定（c.matst）
  pwrGate: [1.6, 60, 350], pwrRec: 1.3, dmgScale: 3 }; // 關卡最低戰力 = a*Lv²+b*Lv+c（推薦=最低×pwrRec）；dmgScale：消珠組數倍率換算成傷害的校準係數
var DIFFS = ['新手', '普通', '困難', '地獄', '夢魘', '星空傳說'];
// 怪物等級成長曲線（高等等級依規格表的「形狀」疊加在線性公式上，低等維持原平衡；lvHpCal/lvAtkCal 為全域校準）
var LV_GROWTH_HP = [[1, 1], [20, 1], [30, 1.15], [40, 1.3], [50, 1.5], [60, 1.8], [70, 2.1], [80, 2.4], [90, 2.8], [100, 3.2], [120, 4], [150, 5.5]];
var LV_GROWTH_ATK = [[1, 1], [20, 1], [40, 1.15], [60, 1.4], [80, 1.7], [100, 2], [120, 2.5], [150, 3]];
function lvGrow(lv, table) { // 相鄰錨點線性插值，超出表尾用表尾斜率延伸
  if (lv <= table[0][0]) return table[0][1];
  for (var i = 1; i < table.length; i++) {
    if (lv <= table[i][0]) {
      var a = table[i - 1], b = table[i], t = (lv - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  var x = table[table.length - 1], y = table[table.length - 2];
  return x[1] + (x[1] - y[1]) / (x[0] - y[0]) * (lv - x[0]);
}
function elMult(a, d) { return ADV[a] === d ? BCFG.advUp : ADV[d] === a ? BCFG.advDown : 1; }
var RARITY = CGD.RARITY;
var CARD_BACK = 'assets/cg/card-back.png'; // 抽卡卡背（沒有檔案時用 CSS 畫的卡背）
var PITY_SSR = 50, GEM_PER_TICKET = 50; // 連續 49 抽沒有 SSR → 第 50 抽必定 SSR；星願券不足時每張以 50 星鑽補足
var STAR_CAP = [2, 3, 4, 5, 6];
var LV_CAP = [40, 60, 80, 100, 100];
/* 星數與稀有度分開：stage＝稀有度（0 N、1 R、2 SR、3 SSR、4 SSR+），star＝目前星數（1～10） */
var RAR_STAR_MAX = [2, 3, 4, 5, 6];               // 還能進化的卡：各稀有度的星數上限（升滿才能進化）
var STAR_TOP = 10;                                // 已到最終稀有度的卡：不管哪個稀有度都能升到 10★
var LV_BY_STAR = [0, 20, 40, 60, 80, 100, 100];   // 六星保留進化加成，上限仍為 100
var STAR_FRAG = [0, 0, 100, 200, 400, 800, 1600]; // 用星辰碎片升到該星數的價格
/* 星數加成（攻擊・生命・回復一起乘）：1～6★ 和舊版每星 +4% 相同，7★ 起加速，10★ 為 +42% */
var STAR_BONUS = [1, 1, 1.04, 1.08, 1.12, 1.16, 1.20, 1.25, 1.30, 1.36, 1.42];
function starMult(star) { return star <= STAR_TOP ? STAR_BONUS[Math.max(1, Math.round(star))] : Math.max(STAR_BONUS[STAR_TOP], 1 + (star - 1) * .04); } // 超過 10★ 的舊資料：保留原本的加成，不降
function starMaxOf(d, stage) { return d.maxStars || (stage < evoCapOf(d) ? RAR_STAR_MAX[stage] : STAR_TOP); }
/* 星級能力（轉珠戰鬥）：依角色定位（ORB_CD.jobs）各有一組。3★ 被動、6★ 星魂、8★ 星魂強化、10★ 覺醒。
   倍率以「自身攻擊／生命／回復」（已含等級、星數、進化、強化）為底，所以不會和養成重複相乘；cap＝同一種效果全隊加總的上限 */
var STAR_AB = CGD.STAR_AB;
var STAR_AB_PW = [[3, .02], [6, .03], [8, .02], [10, .03]]; // 能力算進戰力的比例（累加，10★ 共 +10%）
var STAR_AB_AT = { p: 3, s: 6, s2: 8, a: 10 };
function starAb(star) { return { p: star >= STAR_AB_AT.p, s: star >= STAR_AB_AT.s2 ? 2 : star >= STAR_AB_AT.s ? 1 : 0, a: star >= STAR_AB_AT.a }; }
function starAbPw(star) { return STAR_AB_PW.reduce(function (n, x) { return n + (star >= x[0] ? x[1] : 0); }, 1); }
function starAbList(role) { // 給玩家看的說明：和戰鬥用同一張表，改數值時文字會一起變
  var k = STAR_AB[role], pc = function (v) { return Math.round(v * 100) + '%'; }, x = function (v) { return '×' + v; }, s = k.s.v, T = {
    atk: [k.p.combo + ' Combo 以上時，自身消珠傷害 +' + pc(k.p.up || 0), function (i) { return '自身消珠攻擊後，追擊鎖定的敵人，造成自身攻擊 ' + x(s[i]) + ' 傷害（每回合 1 次，受屬性與敵人減傷影響）'; }, '每 ' + k.a.every + ' 回合一次，該回合自身消珠傷害 +' + pc(k.a.up || 0)],
    melee: ['攻擊生命低於 ' + pc(k.p.low || 0) + ' 的敵人時，自身消珠傷害 +' + pc(k.p.up || 0), function (i) { return '自身消珠攻擊後，斬向全體敵人，造成自身攻擊 ' + x(s[i]) + ' 傷害（每回合 1 次，受屬性與敵人減傷影響）'; }, '每 ' + k.a.every + ' 回合一次，該回合自身消珠傷害 +' + pc(k.a.up || 0)],
    tank: ['存活時，全隊受到的傷害 −' + pc(k.p.up || 0) + '（多位坦克相加，最多 −' + pc(k.p.cap || 0) + '）', function (i) { return '開戰時與每 ' + k.s.every + ' 回合，獲得自身生命 ' + pc(s[i]) + ' 的護盾（護盾可累積，總量最多為全隊生命 ' + pc(k.s.cap || 0) + '）'; }, '全隊生命低於 ' + pc(k.a.below || 0) + ' 時，獲得自身生命 ' + pc(k.a.v || 0) + ' 的護盾並回復自身生命 ' + pc(k.a.heal || 0) + '（每場戰鬥 1 次，計入護盾總量上限）'],
    sup: ['存活時，全隊獲得的治療 +' + pc(k.p.up || 0) + '（多位輔助相加，最多 +' + pc(k.p.cap || 0) + '）', function (i) { return '存活時，每回合攻擊後回復全隊，量為自身回復力 ' + x(s[i]) + '（多位輔助各自計算）'; }, '有隊友倒下時，在敵人行動後復活 1 位並恢復 ' + pc(k.a.v || 0) + ' 生命（每場戰鬥 1 次；全隊倒下時不會觸發）']
  }[role];
  return [{ at: 3, tag: '專屬被動', n: k.p.n, t: T[0] }, { at: 6, tag: '星魂', n: k.s.n, t: T[1](0) }, { at: 8, tag: '星魂強化', n: k.s.n + '・強化', t: T[1](1) }, { at: 10, tag: '星辰覺醒', n: k.a.n, t: T[2] }];
}
function starAbHtml(c, star) { // 角色資料、戰鬥技能說明：沒到星數的一律標示未解鎖
  var over = star > STAR_TOP ? '<p class="sab-w">⚠ 這張卡是 ' + star + '★，超過目前支援的 ' + STAR_TOP + '★。資料已完整保留、能力以 ' + STAR_TOP + '★ 計算，請告訴老師。</p>' : '';
  return '<div class="sab"><div class="sab-h">★ 星級能力<small>轉珠戰鬥中生效</small></div>' + over + starAbList(heroRole(c)).map(function (a) {
    var on = star >= a.at, old = a.at === 6 && star >= 8;
    return '<div class="sab-i' + (on ? ' on' : '') + '"><em>' + a.at + '★</em><div><b>' + a.n + '</b><small>' + a.tag + '・' + (old ? '已由 8★ 強化版取代' : on ? '已解鎖' : '未解鎖') + '</small><p>' + a.t + '</p></div></div>';
  }).join('') + '</div>';
}
var ENH_MAX = 30, LIM_MAX = 5;                    // 強化素材每個 +1%（最多 +30%）；限定強化素材每個 +5%（SSR，最多 5 個）
function curRar(inst) { return ['N', 'R', 'SR', 'SSR', 'SSR'][inst.stage] || 'N'; }
var RAR_STAGE = { N: 0, R: 1, SR: 2, SSR: 3, 'SSR+': 4 };   // 稀有度 ↔ 進化階段
var STAGE_RAR = ['N', 'R', 'SR', 'SSR', 'SSR+'];
var LV_CAP_STAGE = [20, 40, 60, 99, 100];                  // 各進化階段的等級上限
var ENH_STAGE = [10, 15, 20, 30, 30];                      // 各進化階段的強化素材上限（%）
var EVO_CAP = CGD.EVO_CAP;
function evoCapOf(d) {
  if (!d || !RARITY[d.rar]) return 0;
  var init = RARITY[d.rar].init;
  if (d.maxRar && RAR_STAGE[d.maxRar] != null) return Math.max(init, RAR_STAGE[d.maxRar]);
  var e = EVO_CAP[d.id]; if (e != null) return Math.max(init, e);
  return init >= 2 ? init : init + 1;
}
function evoCap(inst) { return evoCapOf(cardDef(inst.cid)); }
function nativeSSR(d) { return !!(d && RARITY[d.rar] && RARITY[d.rar].init >= 3); } // 原生傳說：一取得就是 SSR
function evoPathArr(d) { var r = [], i = RARITY[d.rar].init, c = evoCapOf(d); for (; i <= c; i++) r.push(i); return r; }
function enhCap(inst) { return ENH_STAGE[Math.min(4, inst.stage)] || 30; }
var COMBO_MULT = function (c) { return 1 + (c - 1) * BCFG.combo; };
var CRYSTALS = CGD.CRYSTALS;
var MATS = CGD.MATS;
var XP_NEED = function (lv) { return 80 * lv; };
/* ---------- 召喚道具（與角色共用抽卡按鈕與稀有度機率） ---------- */
var ITEMS = CGD.ITEMS;
// 改名卡：在首頁「玩家資料」改角色名稱時消耗（星鑽商店購買，不會從召喚抽到）
ITEMS.rename = { zh: '改名卡', en: 'Rename Card', rar: 'SR', w: 0, cat: '特殊道具', ic: '📜', el: 'light', desc: '在首頁「玩家資料」按「改名」時使用，可修改一次角色名稱', sen: 'Choose a new name for your hero!' };
// 戰鬥道具：只在單字冒險戰鬥的「背包」使用（不會從召喚抽到，w: 0）
ITEMS.wq_potion = { zh: '回復藥水', en: 'Healing Potion', rar: 'R', w: 0, cat: '戰鬥道具', ic: '🧪', el: 'wood', desc: '回復 30% 生命值', sen: 'Drink this and feel better!' };
ITEMS.wq_feather = { zh: '提示羽毛', en: 'Hint Feather', rar: 'R', w: 0, cat: '戰鬥道具', ic: '🪶', el: 'light', desc: '排除 2 個錯誤答案（拼字題拿掉多餘字母）', sen: 'A feather that whispers the answer.' };
ITEMS.wq_hourglass = { zh: '時光沙漏', en: 'Time Hourglass', rar: 'R', w: 0, cat: '戰鬥道具', ic: '⏳', el: 'water', desc: '敵人的攻擊延後 10 秒', sen: 'Slow down the sand, slow down the time.' };
ITEMS.wq_charm = { zh: '守護護符', en: 'Guard Charm', rar: 'R', w: 0, cat: '戰鬥道具', ic: '🛡', el: 'light', desc: '擋下 1 次攻擊，答錯 1 次也不會中斷連擊', sen: 'This charm keeps you safe.' };
var ITEM_RATIO = { SSR: .2, SR: .4, R: .5, N: .6 }; // 各稀有度抽到「道具」的比例（其餘為角色）
var SUMMON_SHARD = { p: .3, n: { N: 5, R: 5, SR: 10, SSR: 20 }, need: { N: 20, R: 30, SR: 50, SSR: 100 } }; // 抽到道具時有 30% 改成某個角色的「角色卡片碎片」（數量依稀有度），集滿 need 片自動合成那張角色卡；角色機率不變。p、n 要和雲端 GAS 的 SUMMON_SHARD 相同
function cfNeed(d) { return SUMMON_SHARD.need[d.rar] || 20; }
function cfCnt(cid) { return Math.max(0, Math.floor(+((S.inv && S.inv.cfrag) || {})[cid] || 0)); }
function cfIt(d) { return { zh: d.zh + '的碎片', en: d.en + ' Shard', cat: '角色碎片', desc: '集滿 ' + cfNeed(d) + ' 片會自動合成「' + d.zh + '」角色卡（已經有這張卡時，合成的卡會變成升星用的重複卡）。', lim: false }; }
function cfD(d) { return { id: 0, ik: 'cf:' + d.id, isItem: true, zh: d.zh + '碎片', en: d.en + ' Shard', rar: d.rar, el: d.el, race: '角色碎片', job: '角色碎片', word: 'item' }; }
var EVENT_LIMITED = true;                            // 活動期間：限定強化素材可抽到；活動結束改 false，已取得的數量保留
var ITEM_MAX = 999, ITEM_CATS = ['經驗書', '升星道具', '屬性素材', '進化素材', '強化素材', '戰鬥道具', '特殊道具'];
var ITEM_BG = CGD.ITEM_BG;
function itemFace(k) { if (k === 'shard') return 'assets/cg/ic-crystal2.png'; if (/^cf:\d+$/.test(k)) { var cd = cardDef(+k.slice(3)); return cd ? avatarOf(cd) : 'assets/cg/card-sil.png'; } if (/^es_(fire|water|wood|light|dark)$/.test(k)) return 'assets/matstage/tic-' + k.slice(3) + '.webp'; var it = ITEMS[k]; return it && it.mat ? 'assets/matstage/mic-' + it.mat + '.webp' : it && it.face ? it.face : 'assets/summon/items/' + k + '.png' + (/^wq_/.test(k) || k === 'rename' ? '?v=2' : ''); } // 道具圖示（透明背景）；face 為暫代圖
function itemD(k) { var it = ITEMS[k]; return { id: 0, ik: k, isItem: true, zh: it.zh, en: it.en, rar: it.rar, el: it.el, race: '道具', job: '道具', word: 'item' }; }
function itemCnt(k) { if (k === 'shard') return (W() || {}).starShard || 0; if (/^cf:\d+$/.test(k)) return cfCnt(k.slice(3)); var it = ITEMS[k]; if (it && it.mat) return (S.inv && S.inv.mats && S.inv.mats[it.mat]) || 0; return (S.items && S.items[k]) || 0; } // 屬性素材與素材關卡共用 S.inv.mats
function addItem(k, n) { // 不轉碎片，直接疊加，上限 999
  S.items = S.items || {}; var before = itemCnt(k), after = Math.min(ITEM_MAX, before + n);
  if (ITEMS[k] && ITEMS[k].mat) S.inv.mats[ITEMS[k].mat] = after; else S.items[k] = after; return { got: after - before, capped: before + n > ITEM_MAX };
}

var EX_SPEC = CGD.EX_SPEC;
var EX_JOB = CGD.EX_JOB;
function exMat(d) {
  if (d.race === '元素族') { // 元素族的專屬素材為同屬性共用的「X之心」道具
    var it = ITEMS['eh_' + d.el] || {};
    return { zh: it.zh || '元素之心', en: it.en || 'Elemental Heart', ic: itemFace('eh_' + d.el), boss: false, cid: d.id, src: '元素試煉・轉珠關卡・星願商店', tip: '元素族（' + ELEMENTS[d.el].name + '系）共用的高階進化素材' };
  }
  var sp = EX_SPEC[d.zh], j = EX_JOB[d.job] || ['紀念徽章', 'Keepsake Badge'];
  var m = sp ? { zh: sp[0], en: sp[1], ic: sp[2] ? 'assets/summon/mats/ex-' + sp[2] + '.png' : '', boss: !!sp[3] } : { zh: d.zh + '・' + j[0], en: d.en + ' ' + j[1], ic: '', boss: d.rar === 'SSR' };
  m.cid = d.id; m.src = ELEMENTS[d.el].name + '系' + (m.boss ? ' BOSS 掉落' : '關卡'); m.tip = '此素材只能用於 ' + d.zh + ' 的進化';
  return m;
}
function exIcon(d, cls) { var m = exMat(d); return m.ic ? '<img class="' + (cls || '') + '" src="' + m.ic + '" alt="">' : '<img class="' + (cls || '') + ' exf" src="' + faceOf(d) + '" alt="">'; }
function exCnt(cid) { var d = cardDef(+cid); if (d && d.race === '元素族') return itemCnt('eh_' + d.el); return (S.inv.ex && S.inv.ex[cid]) || 0; } // 元素族專屬素材＝共用的 X之心道具
function exAdd(cid, n) { S.inv.ex = S.inv.ex || {}; S.inv.ex[cid] = Math.min(ITEM_MAX, exCnt(cid) + n); }
/* 掉落：el 屬性中挑一個角色的專屬素材（boss=true 只挑 BOSS 掉落的；優先挑玩家擁有的角色） */
function exDrop(el, boss) {
  var pool = CARDS.filter(function (d) { return (!el || d.el === el) && d.race !== '元素族' && !d.wb && exMat(d).boss === !!boss; });
  if (!pool.length) return null;
  var own = pool.filter(function (d) { return S.cards.some(function (c) { return c.cid === d.id; }); });
  var d = rnd(own.length && Math.random() < .7 ? own : pool); exAdd(d.id, 1);
  return exMat(d).zh + '×1';
}

var CARD_TABLE = CGD.CARD_TABLE;
var RAR_BY_IDX = ['N', 'N', 'R', 'R', 'R', 'SR', 'SR', 'SR', 'SSR', 'SSR'];
var VOCAB = CGD.VOCAB;
var SKILL_NAMES = { fire: '烈焰咆哮', water: '冰晶風暴', wood: '自然之怒', light: '星光祝福', dark: '月影魅惑' };
var LEAD_NAMES = { fire: '焰之引導', water: '海之引導', wood: '森之引導', light: '光之引導', dark: '星之引導' };

/* 產生 50 張卡牌定義 */
var CARDS = [];
(function () {
  var id = 1;
  EKEYS.forEach(function (el) {
    CARD_TABLE[el].forEach(function (c, i) {
      var rar = RAR_BY_IDX[i];
      var mult = { N: .8, R: 1, SR: 1.25, SSR: 1.55 }[rar];
      var hpM = Math.round((900 + i * 260) * mult), atkM = Math.round((420 + i * 150) * mult), recM = Math.round((120 + i * 40) * mult);
      var word = VOCAB[el][i % 5];
      CARDS.push({
        id: id++, zh: c[0], en: c[1], race: c[2], job: c[3], face: c[4], el: el, rar: rar,
        hpM: hpM, atkM: atkM, recM: recM, cd: 5 + RARITY[rar].init,
        skill: { name: SKILL_NAMES[el], desc: '將最多 10 顆其他屬性魔法珠轉為' + ELEMENTS[el].name + '珠，保留回復珠。' },
        lead: { name: LEAD_NAMES[el], desc: ELEMENTS[el].name + '屬性成員攻擊力提升 ' + (1.5 + RARITY[rar].init * .5) + ' 倍。', mult: 1.5 + RARITY[rar].init * .5 },
        word: word, sentence: 'The ' + c[1] + ' guards the ' + { fire: 'Fire', water: 'Water', wood: 'Forest', light: 'Light', dark: 'Shadow' }[el] + ' realm.',
        get: rar === 'SSR' ? '星願召喚、碎片兌換' : '星願召喚、冒險掉落、碎片兌換',
        story: c[0] + '守護著' + ELEMENTS[el].name + '之星域，等待與學習者並肩作戰。'
      });
    });
  });
})();
/* 元素族（Elementals）：操控五元素的獨立種族，為轉珠戰鬥設計。
   hpM/atkM 由規格的「Lv.1 顯示數值」回推（instStats 的等級係數 f=0.3565）；recM 不吃等級，直接填規格值。
   pwrK 固定 1（規格戰力表以技能係數 1 計）；atkFx 為專屬攻擊動畫 {n:彈數, cls:樣式}。 */
var ELE_LV1 = .3565;
[
  ['烈焰精靈', 'Blaze Elemental', 'fire', 'SR', '元素使', 1200, 950, 80, 5,
    { name: '烈焰轉化', desc: '將 5 顆水珠轉為火珠', fx: { from: 'water', fromN: 5 } }, null, { n: 1, img: 'assets/cg/fx-blaze-missiles.png' },
    'inferno', 'The Blaze Elemental dances with three orbs of living flame.'],
  ['炎獄元素王', 'Inferno Elemental Lord', 'fire', 'SSR', '召喚師', 2800, 2300, 140, 8,
    { name: '炎獄降臨', desc: '將所有暗珠轉為火珠，本回合自身攻擊 ×2', fx: { from: 'dark', selfMult: 2 } },
    { name: '烈焰領域', desc: '火屬性角色攻擊 ×1.8', mult: 1.8 }, { n: 1, img: 'assets/cg/fx-inferno-pillar.png' },
    'inferno', 'The Inferno Lord crowns the battlefield with pillars of flame.'],
  ['潮汐精靈', 'Tide Elemental', 'water', 'SR', '元素使', 1500, 780, 280, 5,
    { name: '潮汐祝福', desc: '恢復隊伍最大生命值的 25%', fx: { healPct: .25 } }, null, { n: 1, img: 'assets/cg/fx-tide-orbs.png' },
    'tide', 'The Tide Elemental sings and the sea answers.'],
  ['深海元素王', 'Abyss Elemental Lord', 'water', 'SSR', '召喚師', 3600, 2050, 340, 8,
    { name: '深海風暴', desc: '延遲敵人攻擊 2 回合', fx: { delay: 2 } },
    { name: '海洋領域', desc: '水屬性角色生命 ×1.5、攻擊 ×1.4', mult: 1.4, hp: 1.5 }, { n: 1, img: 'assets/cg/fx-abyss-storm.png' },
    'abyss', 'The Abyss Lord commands dragons of the deep.'],
  ['翠葉精靈', 'Verdant Elemental', 'wood', 'SR', '元素使', 1600, 700, 340, 5,
    { name: '翠葉迴旋', desc: '將 3 顆非木珠轉為木珠、3 顆其他符石轉為回復珠', fx: { orbs: 3, healOrbs: 3 } }, null, { n: 1, img: 'assets/cg/fx-verdant-leaves.png' },
    'forest', 'The Verdant Elemental grows a path through any forest.'],
  ['蒼森元素王', 'Elderwood Elemental Lord', 'wood', 'SSR', '召喚師', 4000, 1800, 620, 8,
    { name: '森林覺醒', desc: '恢復 40% 生命值，本回合木屬性攻擊 ×2', fx: { healPct: .4, elMult: 2 } },
    { name: '萬物復甦', desc: '木屬性角色攻擊 ×1.5、回復 ×1.8', mult: 1.5, rec: 1.8 }, { n: 1, img: 'assets/cg/fx-elderwood-rise.png' },
    'guardian', 'The Elderwood Lord wakes the ancient forest.'],
  ['星輝精靈', 'Starlight Elemental', 'light', 'SR', '元素使', 1400, 860, 200, 5,
    { name: '星輝時隙', desc: '本回合延長轉珠時間 3 秒', fx: { time: 3 } }, null, { n: 1, img: 'assets/cg/fx-starlight-shots.png' },
    'radiant', 'The Starlight Elemental bends time into stardust.'],
  ['聖光元素王', 'Radiant Elemental Lord', 'light', 'SSR', '召喚師', 3800, 2100, 340, 9,
    { name: '聖光裁決', desc: '解除可解除的異常狀態，本回合全隊攻擊 ×1.5', fx: { cleanse: 1, allMult: 1.5 } },
    { name: '星辰祝福', desc: '全隊攻擊 ×1.4、轉珠時間增加 2 秒', mult: 1, all: 1.4, time: 2 }, { n: 1, img: 'assets/cg/fx-radiant-judgement.png' },
    'celestial', 'The Radiant Lord judges darkness with a pillar of holy light.'],
  ['幽影精靈', 'Umbral Elemental', 'dark', 'SR', '元素使', 1000, 1100, 20, 5,
    { name: '暗月強襲', desc: '本回合暗屬性攻擊 ×1.8', fx: { elMult: 1.8 } }, null, { n: 1, img: 'assets/cg/fx-umbral-blades.png' },
    'gloom', 'The Umbral Elemental hides inside moonshadows.'],
  ['混沌元素王', 'Chaos Elemental Lord', 'dark', 'SSR', '召喚師', 2200, 2400, 120, 9,
    { name: '混沌深淵', desc: '將所有光珠轉為暗珠，本回合自身攻擊 ×2.5', fx: { from: 'light', selfMult: 2.5 } },
    { name: '暗域支配', desc: '暗屬性角色攻擊 ×2', mult: 2 }, { n: 1, img: 'assets/cg/fx-chaos-vortex.png' },
    'abyss', 'The Chaos Lord swallows starlight into the void.']
].forEach(function (e, i) {
  var el = e[2], rar = e[3];
  var art = { // 立繪（assets/cg/）；混沌元素王待補
    '烈焰精靈': 'art-blaze-elemental-v2.png', '炎獄元素王': 'art-inferno-lord.jpg',
    '潮汐精靈': 'art-tide-elemental-v2.png', '深海元素王': 'art-abyss-lord.jpg',
    '翠葉精靈': 'art-verdant-elemental-v2.png', '蒼森元素王': 'art-elderwood-lord.jpg',
    '星輝精靈': 'art-starlight-elemental-v2.png', '聖光元素王': 'art-radiant-lord.jpg',
    '幽影精靈': 'art-umbral-elemental.png', '混沌元素王': 'art-chaos-lord.jpg'
  }[e[0]];
  var def = {
    id: 51 + i, zh: e[0], en: e[1], race: '元素族', job: e[4], face: { fire: '🔥', water: '🌊', wood: '🌿', light: '✨', dark: '🌙' }[el], el: el, rar: rar, pwrK: 1,
    hpM: Math.round(e[5] / ELE_LV1), atkM: Math.round(e[6] / ELE_LV1), recM: e[7], cd: e[8],
    skill: e[9],
    lead: e[10] || { name: LEAD_NAMES[el], desc: ELEMENTS[el].name + '屬性成員攻擊力提升 ' + (1.5 + RARITY[rar].init * .5) + ' 倍。', mult: 1.5 + RARITY[rar].init * .5 },
    atkFx: e[11], word: e[12], sentence: e[13],
    get: '星願召喚、元素試煉、碎片兌換',
    story: e[0] + '是由純粹的' + ELEMENTS[el].name + '元素凝聚而成的' + (rar === 'SSR' ? '王者' : '精靈') + '。' + e[13] + ' 如今牠來到星語魔法學院，要把元素的力量借給每一位努力的學習者。'
  };
  if (art) def.art = 'assets/cg/' + art;
  CARDS.push(def);
});
CARDS[48].art = 'assets/cg/art-fox-moon.jpg'; // 月華九尾狐立繪
CARDS[19].art = 'assets/cg/art-ocean-dragon.jpg'; // 海洋龍神立繪
CARDS[19].fx = 'water';
CARDS[19].sentence = 'The Ocean Dragon God lights the way home across the dark sea.';
CARDS[19].story = '在月光沉入海底的夜晚，他是守護潮汐的龍神。千年來，他獨自聆聽每一道浪花，卻從來聽不懂人類的語言。直到某天，一個迷路的孩子站在岸邊，用顫抖又不熟練的英文喊著：「Help… the sea is so big.」他第一次浮出海面，用三叉戟點亮整片海，為孩子照出回家的路。孩子笑著對他說了一聲「Thank you」，那是他千年來第一次覺得不再孤單。從那天起，他來到星語魔法學院，努力學會說一句完整的「You are not alone.」——好讓每個在學習路上感到害怕的人，都能聽見大海溫柔的回應。';
var STORIES = CGD.STORIES;
CARDS.forEach(function (d) { if (STORIES[d.id]) d.story = STORIES[d.id]; });
/* 單字技能（單字冒險戰鬥用，與轉珠的主動技能分開）：[技能名稱, [[效果, 數值], …], 每場可用次數]
   效果種類：提示、延時、護盾、重播、例句、補字（僅拼字題）、復原、保連、雙倍、重來、主題（僅星月獨角獸）
   技能只提供輔助，不改變題目的正確答案 */
var VOCAB_SKILLS = CGD.VOCAB_SKILLS;
var VS_DESC = {
  提示: function (n) { return '排除 ' + n + ' 個錯誤選項（拼字題、配對、排句子會標出下一步）'; },
  延時: function (n) { return '所有敵人的攻擊倒數延後 ' + n + ' 秒'; },
  護盾: function (n) { return '擋下接下來 ' + n + ' 次敵人攻擊'; },
  重播: function () { return '慢速唸出答案的英文（聽力題會顯示拼字）'; },
  例句: function () { return '顯示這個單字的例句和中文意思'; },
  補字: function (n) { return '拼字題自動補上 ' + n + ' 個字母（只能在拼字題使用）'; },
  復原: function (n) { return '回復上一次受到的傷害' + (n > 1 ? ' ×' + n : ''); },
  保連: function (n) { return '接下來答錯 ' + n + ' 次時 Combo 不歸零'; },
  雙倍: function (n) { return '接下來 ' + n + ' 次答對傷害 ×2'; },
  重來: function (n) { return '接下來答錯 ' + n + ' 次不算，可以再作答一次'; },
  主題: function () { return '顯示答案的開頭和字數'; }
};
function vocabDesc(v) { return v.effects.map(function (e) { return VS_DESC[e.type](e.value); }).join('；'); }
CARDS.forEach(function (d) {
  var v = VOCAB_SKILLS[d.zh]; if (!v) return;
  d.vocab = { name: v[0], effects: v[1].map(function (e) { return { type: e[0], value: e[1] }; }), uses: v[2] };
});
(function (d) { // 水晶騎士：光屬性
  d.el = 'light';
  d.skill = { name: SKILL_NAMES.light, desc: d.skill.desc.replace(/水/g, '光') };
  d.lead = { name: LEAD_NAMES.light, desc: d.lead.desc.replace(/水/g, '光'), mult: d.lead.mult };
  d.sentence = 'The Crystal Knight shines like a star in the darkest night.';
})(CARDS[12]);
CARDS[8].art = 'assets/cg/art-phoenix.jpg'; // 星火鳳凰立繪
CARDS[8].fx = 'fire';
CARDS[8].sentence = 'The Starfire Phoenix rises from the ashes, brighter than before.';
CARDS[20].art = 'assets/cg/art-forest-fawn.jpg'; // 森林小鹿立繪
CARDS[20].fx = 'wood';
CARDS[20].sentence = 'The Forest Fawn plants a seed of hope wherever it walks.';
CARDS[30].art = 'assets/cg/art-star-elf.jpg'; // 星光精靈立繪
CARDS[30].fx = 'light';
CARDS[30].sentence = 'The Starlight Sprite holds a tiny star in each hand.';
CARDS[11].art = 'assets/cg/art-ice-fox.jpg'; // 冰晶狐狸立繪
CARDS[11].tiers = ['assets/cg/art-ice-fox-n.jpg', 'assets/cg/art-ice-fox-r.jpg', 'assets/cg/art-ice-fox-sr.jpg', 'assets/cg/art-ice-fox-ssr.jpg']; // 冰晶狐狸 N/R/SR/SSR 階段立繪
CARDS[11].fx = 'ice';
/* 階段立繪（null = 尚未提供，會自動用最接近的階段） */
CARDS[8].tiers = ['assets/cg/art-phoenix-n.jpg', 'assets/cg/art-phoenix-r.jpg', 'assets/cg/art-phoenix-sr.jpg', 'assets/cg/art-phoenix.jpg']; // 星火鳳凰 N/R/SR/SSR 階段立繪
CARDS[19].tiers = ['assets/cg/art-ocean-dragon-n.jpg', 'assets/cg/art-ocean-dragon-r.jpg', 'assets/cg/art-ocean-dragon-sr.jpg', 'assets/cg/art-ocean-dragon.jpg']; // 海洋龍神 N/R/SR/SSR 階段立繪
CARDS[48].tiers = ['assets/cg/art-fox-moon-n.jpg', null, null, 'assets/cg/art-fox-moon.jpg'];       // 月華九尾狐
CARDS[12].art = 'assets/cg/art-crystal-knight.jpg';                                                // 水晶騎士
CARDS[12].tiers = ['assets/cg/art-crystal-knight-n.jpg', 'assets/cg/art-crystal-knight-r.jpg', 'assets/cg/art-crystal-knight-sr.jpg', 'assets/cg/art-crystal-knight.jpg']; // N/R/SR/SSR 階段立繪
CARDS[20].tiers = ['assets/cg/art-forest-fawn-n.jpg', 'assets/cg/art-forest-fawn-r.jpg', 'assets/cg/art-forest-fawn-sr.jpg', 'assets/cg/art-forest-fawn.jpg']; // 森林小鹿 N/R/SR/SSR 階段立繪
CARDS[30].tiers = ['assets/cg/art-star-elf-n.jpg', 'assets/cg/art-star-elf-r.jpg', 'assets/cg/art-star-elf-sr.jpg', 'assets/cg/art-star-elf-ssr.jpg']; // 星光精靈
CARDS[11].sentence = 'The Frost Fox melts the ice with a kind heart.';
function fxHtml(d) { return d.fx ? '<span class="fxl fx-' + d.fx + '"><i class="g1"></i><i class="g2"></i><i class="bb"></i></span>' : ''; }
CARDS[37].art = 'assets/cg/astral-priest-full.png'; // 星辰祭司立繪
CARDS[37].avatar = 'assets/cg/astral-priest-avatar.png';
CARDS[37].tiers = ['n', 'r', 'sr', 'ssr'].map(function (t) { return 'assets/cg/astral-priest-' + t + '.png'; }); // N/R/SR/SSR 階段立繪
setCardArt('暗黑幼龍', 'dark-baby');
setCardArt('深淵巨獸', 'abyss-beast');
// 小尺寸使用獨立頭像，卡面依進化階段選圖。
function setCardArt(name, key, tiers = ['n','r','sr','ssr']) {
  var d = CARDS.find(function (card) { return card.zh === name; });
  var base = 'assets/cg/' + key + '-';
  d.art = base + 'full.png';
  d.avatar = base + 'avatar.png';
  d.tiers = tiers.map(function (tier) { return base + tier + '.png'; });
}
setCardArt('蘑菇精靈', 'mushroom');
setCardArt('翡翠幼龍', 'jade-dragon');
setCardArt('赤焰龍神', 'inferno-dragon');
setCardArt('火焰小精靈', 'fire-pixie');
setCardArt('赤焰狐狸', 'fire-fox');
setCardArt('火焰騎士', 'fire-knight');
setCardArt('星光兔', 'star-bunny');
setCardArt('烈焰法師', 'flame-mage');
setCardArt('火羽鳥', 'fire-bird');
setCardArt('冰雪女王', 'ice-queen');
setCardArt('世界樹守護者', 'world-tree', ['n-v2','r-v2','sr','ssr']);
setCardArt('翡翠龍神', 'jade-deity');
setCardArt('星月獨角獸', 'starlight-unicorn');
setCardArt('星辰龍神', 'star-dragon');
setCardArt('深淵龍神', 'abyss-dragon');
setCardArt('赤焰幼龍', 'inferno-baby');
setCardArt('火山巨獸', 'volcano-behemoth');
setCardArt('太陽祭司', 'solar-priest', ['n-v2','r','sr','ssr']);
setCardArt('冰晶幼龍', 'frost-baby');
setCardArt('深海巨獸', 'deepsea-behemoth');
setCardArt('月海祭司', 'lunar-sea-priest');
setCardArt('古木巨獸', 'elderwood-behemoth');
setCardArt('森林祭司', 'forest-priest');
setCardArt('光明幼龍', 'radiant-whelp');
setCardArt('光之巨獸', 'light-beast');
setCardArt('暗影小貓', 'shadow-cat', ['stage1','stage2','stage3','stage4']);
setCardArt('花語仙子', 'flower-fairy', ['stage1','stage2','stage3','stage4']);
setCardArt('幻影狐狸', 'phantom-fox', ['stage1','stage2','stage3','stage4']);
setCardArt('森林騎士', 'forest-knight', ['stage1','stage2','stage3','stage4']);
setCardArt('暗月祭司', 'dark-moon-priest', ['n-v2','r','sr','ssr']);
setCardArt('冰霜法師', 'frost-mage');
setCardArt('海洋水母', 'jellyfish');
setCardArt('自然法師', 'nature-mage', ['stage1','stage2','stage3','stage4']);
setCardArt('聖光騎士', 'holy-knight', ['stage1','stage2','stage3-v2','stage4']);
setCardArt('星語法師', 'star-word-mage', ['stage1-v2','stage2','stage3','stage4']);
setCardArt('星塵貓頭鷹', 'stardust-owl', ['stage1','stage2','stage3','stage4']);
setCardArt('暗夜騎士', 'night-knight', ['stage1','stage2','stage3','stage4']);
setCardArt('暗月法師', 'dark-moon-mage', ['stage1','stage2','stage3','stage4']);
setCardArt('幽影蝙蝠', 'shadow-bat', ['stage1','stage2','stage3','stage4']);
setCardArt('水滴精靈', 'droplet-sprite', ['stage1','stage2','stage3','stage4']);
var ZODIAC_TABLE = CGD.ZODIAC_TABLE;
ZODIAC_TABLE.forEach(function (z) {
  var rar = 'SSR', i = 9, mult = 1.55; // 十二星座全為 SSR（z[5] 原稀有度僅供參考）
  CARDS.push({
    id: CARDS.length + 1, zh: z[0], en: z[1], race: '星座族', job: z[2], face: z[3], el: z[4], rar: rar,
    avatar: 'assets/cg/zodiac-' + z[1].toLowerCase() + '-avatar.png',
    hpM: Math.round((900 + i * 260) * mult), atkM: Math.round((420 + i * 150) * mult), recM: Math.round((120 + i * 40) * mult),
    cd: 5 + RARITY[rar].init,
    skill: { name: SKILL_NAMES[z[4]], desc: '將最多 10 顆其他屬性魔法珠轉為' + ELEMENTS[z[4]].name + '珠，保留回復珠。' },
    lead: { name: LEAD_NAMES[z[4]], desc: ELEMENTS[z[4]].name + '屬性成員攻擊力提升 ' + (1.5 + RARITY[rar].init * .5) + ' 倍。', mult: 1.5 + RARITY[rar].init * .5 },
    word: z[6], sentence: z[7],
    get: '星座召喚限定、碎片兌換',
    story: z[8]
  });
});
var ZSIDE_TABLE = CGD.ZSIDE_TABLE;
ZSIDE_TABLE.forEach(function (z, zi) {
  var rar = z[5], i = { N: 2, R: 5, SR: 7 }[rar], mult = { N: .8, R: 1, SR: 1.25 }[rar];
  var base = 'assets/cg/zside-' + ('0' + (zi + 1)).slice(-2) + '-';
  CARDS.push({
    id: CARDS.length + 1, zh: z[0], en: z[1], race: '星座族', job: z[2], face: z[3], el: z[4], rar: rar,
    tiers: ['n', 'r', 'sr'].map(function (t) { return base + t + '.png'; }),
    art: base + 'sr.png',
    hpM: Math.round((900 + i * 260) * mult), atkM: Math.round((420 + i * 150) * mult), recM: Math.round((120 + i * 40) * mult),
    cd: 5 + RARITY[rar].init,
    skill: { name: SKILL_NAMES[z[4]], desc: '將最多 10 顆其他屬性魔法珠轉為' + ELEMENTS[z[4]].name + '珠，保留回復珠。' },
    lead: { name: LEAD_NAMES[z[4]], desc: ELEMENTS[z[4]].name + '屬性成員攻擊力提升 ' + (1.5 + RARITY[rar].init * .5) + ' 倍。', mult: 1.5 + RARITY[rar].init * .5 },
    word: z[6], sentence: z[7],
    get: '星座召喚限定、碎片兌換',
    story: z[8]
  });
});
var NEWYEAR_TABLE = CGD.NEWYEAR_TABLE;
var NEWYEAR_LEADS = CGD.NEWYEAR_LEADS;
NEWYEAR_TABLE.forEach(function (z) {
  var rar = 'SSR', i = 9, mult = 1.55, el = z[4], E = ELEMENTS[el].name;
  CARDS.push({
    id: CARDS.length + 1, zh: z[0], en: z[1], race: '人族', job: z[2], face: z[3], el: el, rar: rar, fest: 'newyear', eventYear:2027, maxRar:'SSR', maxStars:10, maxLevel:100,
    art: 'assets/cg/ny-' + el + '.jpg', avatar: 'assets/cg/ny-' + el + '-avatar.jpg',
    hpM: Math.round((900 + i * 260) * mult), atkM: Math.round((420 + i * 150) * mult), recM: Math.round((120 + i * 40) * mult),
    cd: 10, cdMin: 6, skMax: 5,
    skill: { name: z[5], desc: '將全盤魔法珠（含回復珠）轉為' + E + '珠（包含心珠），不增加攻擊倍率', fx: { all: 1 } },
    lead: Object.assign({}, NEWYEAR_LEADS[el]),
    word: z[6], sentence: z[7],
    get: '節慶主題召喚限定（新年）、碎片兌換',
    story: z[8]
  });
});
var NEWYEAR_COMPANION_ART = CGD.NEWYEAR_COMPANION_ART;
NEWYEAR_COMPANION_ART.forEach(function (z) {
  var template = CARDS.find(function (d) { return d.el === z[2] && d.rar === 'N' && !d.fest; });
  var art = 'assets/cg/' + z[6] + '-';
  CARDS.push({
    id:CARDS.length + 1, zh:z[0], en:z[1], el:z[2], race:z[3], job:z[4], face:z[5],
    rar:'N', maxRar:'R', fest:'newyear-companions',
    art:art + 'n.png', tiers:[art + 'n.png', art + 'r.png'],
    hpM:template.hpM, atkM:template.atkM, recM:template.recM, cd:5,
    skill:{name:SKILL_NAMES[z[2]], desc:'將最多 10 顆其他屬性魔法珠轉為' + ELEMENTS[z[2]].name + '珠，保留回復珠。'},
    lead:{name:LEAD_NAMES[z[2]], desc:ELEMENTS[z[2]].name + '屬性成員攻擊力提升 1.5 倍。', mult:1.5},
    word:z[7], sentence:'The ' + z[1] + ' celebrates the new year.',
    get:'節慶主題召喚、碎片兌換', story:z[0] + '在魔法學院的燈籠與煙火下迎接新年。'
  });
});
/* 世界王限定角色卡：只能從世界王寶箱（傳說）或龍鱗碎片兌換取得，不進任何抽卡池、商店。
   編號固定 901～907，和雲端「星語世界王.gs」的 WB_CARD 一致（雲端寄的信是 card:901 這種格式）。
   ⚠️ 這一段必須留在所有用「CARDS.length + 1」編號的卡片之後，新增一般卡片請加在這段前面。 */
var WB_CARD_TABLE = CGD.WB_CARD_TABLE;
WB_CARD_TABLE.forEach(function (z) {
  var i = 9, mult = 1.6, E = ELEMENTS[z[4]].name;
  CARDS.push({
    id: z[0], wb: z[1], zh: z[2], en: z[3], el: z[4], race: z[5], job: z[6], face: z[7], rar: 'SSR', maxRar: 'SSR', maxStars: 10, maxLevel: 100,
    art: 'assets/worldboss/boss-' + z[1] + '.webp', avatar: 'assets/worldboss/boss-' + z[1] + '.webp',
    hpM: Math.round((900 + i * 260) * mult), atkM: Math.round((420 + i * 150) * mult), recM: Math.round((120 + i * 40) * mult),
    cd: 10, cdMin: 6, skMax: 5,
    skill: { name: z[8], desc: '將全盤魔法珠（含回復珠）轉為' + E + '珠，不增加攻擊倍率', fx: { all: 1 } },
    lead: { name: '世界王之力', desc: z[5] + '攻擊力 ×2.5，生命力 ×1.2', race: z[5], mult: 2.5, hp: 1.2 },
    word: z[9], sentence: z[10],
    get: '世界王寶箱（傳說）、龍鱗碎片兌換（全服每月限量）',
    story: z[2] + '是星辰世界王之一。只有極少數從世界王寶箱中被選中的冒險者，或是累積龍鱗碎片的勇者，才能讓牠成為夥伴。每一張都有全服序號。'
  });
});

/* 主動技能表（轉珠戰鬥）：按卡片中名指派，覆蓋原本統一的屬性轉珠技。
   fx 效果由 activateSkill 處理：orbs 轉珠數、healOrbs 轉回復珠、healPct 回復最大生命比例、
   dmg 自身攻擊倍率傷害（aoe:1 打全體）、delay 敵方延遲回合、time 轉珠加秒、
   selfMult/elMult/allMult 攻擊加倍、cleanse 解除異常 */
var CARD_SKILLS = CGD.CARD_SKILLS;
CARDS.forEach(function (d) { var sk = CARD_SKILLS[d.zh]; if (sk) d.skill = sk; });
/* 星座階段立繪：assets/cg/zodiac-<英文>-n/r/sr/ssr.png，到一隻接一隻 */
function setZodiacTiers(en) {
  var d = CARDS.find(function (c) { return c.en === en; }), base = 'assets/cg/zodiac-' + en.toLowerCase() + '-';
  d.tiers = ['n', 'r', 'sr', 'ssr'].map(function (t) { return base + t + '.png'; });
  d.art = base + 'ssr.png';
}
setZodiacTiers('Aries');
setZodiacTiers('Taurus');
setZodiacTiers('Gemini');
setZodiacTiers('Cancer');
setZodiacTiers('Leo');
setZodiacTiers('Virgo');
setZodiacTiers('Libra');
setZodiacTiers('Scorpio');
setZodiacTiers('Sagittarius');
setZodiacTiers('Capricorn');
setZodiacTiers('Aquarius');
setZodiacTiers('Pisces');
/* SSR 卡依自身屬性套用對應動態特效（fx-fire/water/wood/light/dark）；SR 以下無特效 */
CARDS.forEach(function (d) { d.fx = d.rar === 'SSR' ? d.el : null; });
/* 階段立繪：d.tiers = [N, R, SR, SSR]，依卡片進化階段（stage 0→N、1→R、2→SR、3 以上→SSR）切換 */
// Original 1248 x 832 sheet: standing pose, portrait, N, R, SR, SSR.
const cardSheets=new Map([
  ['光明幼龍',{key:'radiant-whelp',frames:[
    [95,10,470,477],[661,37,469,422],[8,519,249,302],
    [260,513,247,311],[508,488,294,337],[810,463,438,366]]}],
  ['光之巨獸',{key:'light-beast',frames:[
    [113,6,561,525],[680,0,516,402],[4,542,281,286],
    [287,538,266,290],[555,493,285,335],[843,403,405,429]]}]
]);
function sheetStore(key,tiles){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('academy-card-art',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('sheets');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction('sheets',tiles?'readwrite':'readonly');
      const store=tx.objectStore('sheets');
      const req=tiles?store.put(tiles,key):store.get(key);
      tx.oncomplete=()=>{db.close();resolve(req.result)};
      tx.onabort=()=>{db.close();reject(tx.error)};
    };
  });
}
function setSheetImages(card,tiles){
  if(!tiles||tiles.length!==6)return;
  const [art,avatar,...tiers]=tiles.map(tile=>URL.createObjectURL(tile));
  Object.assign(card,{art,avatar,tiers});
}
for(const card of CARDS){
  const sheet=cardSheets.get(card.zh);
  if(sheet)sheet.ready=sheetStore(sheet.key).then(tiles=>setSheetImages(card,tiles)).catch(()=>{});
}
async function readCardSheet(file,frames){
  const src=await createImageBitmap(file);
  try{
    if(Math.abs(src.width/src.height-1.5)>.01)throw Error('請使用完整的 3:2 六圖合輯。');
    return await Promise.all(frames.map(([x,y,w,h])=>{
      const canvas=document.createElement('canvas');
      const sx=src.width/1248,sy=src.height/832;
      canvas.width=Math.round(w*sx);canvas.height=Math.round(h*sy);
      canvas.getContext('2d').drawImage(src,-Math.round(x*sx),-Math.round(y*sy));
      return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('無法讀取圖片'))));
    }));
  }finally{src.close()}
}
function sheetPicker(ov,inst,card){
  const {key,frames}=cardSheets.get(card.zh);
  const button=document.createElement('button');
  button.className='pr-import';
  button.textContent=card.tiers?'更換原圖':'匯入原圖';
  button.title='選擇'+card.zh+'六圖合輯，或按 Ctrl+V 貼上。只儲存在此瀏覽器。';
  const input=document.createElement('input');
  input.type='file';input.accept='image/png,image/jpeg,image/webp';input.hidden=true;
  ov.querySelector('.pr-sizes').append(button,input);
  button.onclick=()=>input.click();
  async function choose(file){
    if(!file||button.disabled)return;
    button.disabled=true;
    try{
      const tiles=await readCardSheet(file,frames);
      if(!ov.isConnected)return;
      const preview=document.createElement('dialog');
      preview.className='whelp-preview';
      const urls=tiles.map(t=>URL.createObjectURL(t));
      preview.innerHTML='<h3>'+card.zh+' · 原圖預覽</h3><div>'+urls.map((url,i)=>'<figure><img src="'+url+'"><figcaption>'+['全身','頭像','N','R','SR','SSR'][i]+'</figcaption></figure>').join('')+'</div><p>僅儲存在此瀏覽器，套用後取代先前的'+card.zh+'圖片。</p><form method="dialog"><button value="cancel">取消</button><button value="ok">套用六張圖片</button></form>';
      preview.querySelectorAll('figcaption').forEach((caption,i)=>{
        const link=document.createElement('a');
        link.href=urls[i];
        link.download=key+'-'+['full','avatar','n','r','sr','ssr'][i]+'.png';
        link.textContent='下載 PNG';
        caption.append(' · ',link);
      });
      document.body.append(preview);
      const result=await new Promise(resolve=>{
        preview.onclose=()=>resolve(preview.returnValue);
        preview.showModal();
      });
      preview.remove();urls.forEach(url=>URL.revokeObjectURL(url));
      if(result!=='ok')return;
      await sheetStore(key,tiles);
      setSheetImages(card,tiles);
      if(!ov.isConnected)return;
      ov.remove();
      if(['dex','cards'].includes(S.page)&&document.getElementById('cgRoot'))render();
      CG.cardInfo(card.id,inst?.uid);
    }catch(err){alert(err.message||'無法儲存圖片，請檢查瀏覽器儲存權限。')}
    finally{button.disabled=false;input.value=''}
  }
  input.onchange=()=>choose(input.files[0]);
  ov.tabIndex=-1;
  requestAnimationFrame(()=>{if(ov.isConnected)ov.focus({preventScroll:true})});
  ov.addEventListener('paste',event=>{
    const file=event.clipboardData.files[0];
    if(file?.type.startsWith('image/')){event.preventDefault();choose(file)}
  });
}
var TIER_NAMES = ['N', 'R', 'SR', 'SSR'];
function tierOf(d, stage) { return Math.min(3, stage == null ? RARITY[d.rar].init : stage); }
function tierArt(d, stage) { // 該階段沒有立繪時，往下找最近的，再往上找
  var t = tierOf(d, stage), i;
  for (i = t; i >= 0; i--) if (d.tiers[i]) return d.tiers[i];
  for (i = t + 1; i < 4; i++) if (d.tiers[i]) return d.tiers[i];
}
function faceOf(d, stage) { if (d.tiers) return tierArt(d, stage); return d.art || (/獸/.test(d.race) ? 'assets/cg/face-cat.png' : 'assets/cg/face-' + d.el + '.png'); }
function avatarOf(d, stage) { return d.avatar || faceOf(d, stage); }
function faceImg(d, cls, stage) { return '<img class="art' + (cls ? ' ' + cls : '') + (d.art ? '' : ' baked') + '" src="' + faceOf(d, stage) + '" alt="">'; }
var STAR_PET = CGD.STAR_PET;
(function (v) { STAR_PET.vocab = { name: v[0], effects: v[1].map(function (e) { return { type: e[0], value: e[1] }; }), uses: v[2] }; })(VOCAB_SKILLS.白貓星寵);
/* 昇華對每張卡都有效：每完成一階，技能 +1 級、CD −1；最低 CD 約為原本的 60%（至少 3 回合），卡片可用 skMax／cdMin 自訂 */
function skMaxOf(d) { return d && d.cd ? (d.skMax || 5) : 0; }
function cdMinOf(d) { return d.cdMin || Math.max(3, Math.min(d.cd, Math.round(d.cd * .6))); }
function skillLv(inst) { var d = inst && cardDef(inst.cid); return skMaxOf(d) ? Math.min(skMaxOf(d), 1 + (inst.asc || 0)) : 0; }
function skillCd(inst) { var d = cardDef(inst.cid); return d && d.cd ? Math.max(cdMinOf(d), d.cd - (inst.asc || 0)) : d && d.cd; }
/* 技能等級加成（轉珠戰鬥）：Lv.1 為原本效果，每升 1 級（k = Lv − 1，最多 4）——
   轉珠數 +1 顆；回復珠 Lv.2、Lv.4 各 +1 顆；回復量、技能傷害 ×(1 + 0.08k)；攻擊倍率的加成部分 ×(1 + 0.08k)；
   轉珠時間每級 +0.5 秒；延遲敵人 Lv.5 再 +1 回合；全盤轉珠的技能（不加倍率）改為每級自身屬性攻擊 +5% */
function skillFx(d, lv) {
  var k = Math.max(0, Math.min(4, (lv || 1) - 1)), m = 1 + .08 * k, f = Object.assign({}, d.skill.fx || {}), noFx = !d.skill.fx;
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  if (noFx) return k ? { orbs: 10 + k } : null; // 沒有特殊效果的技能：原本轉 10 顆
  if (!k) return f;
  if (!f.all) { if (f.from) f.fromN = (f.fromN || 30) < 30 ? f.fromN + k : f.fromN; else if (f.orbs) f.orbs += k; }
  if (f.healOrbs) f.healOrbs += Math.ceil(k / 2);
  if (f.healPct) f.healPct = r2(f.healPct * m);
  if (f.dmg) f.dmg = r2(f.dmg * m);
  ['selfMult', 'elMult', 'allMult'].forEach(function (p) { if (f[p]) f[p] = r2(1 + (f[p] - 1) * m); });
  if (f.time) f.time = f.time + .5 * k;
  if (f.all || JSON.stringify(f) === JSON.stringify(d.skill.fx)) { f.elMult = r2(Math.max(f.elMult || 1, 1 + .05 * k)); f.lvEl = 1; } // 沒有可以加強的數值（全盤轉珠、轉光某色珠、只延遲敵人）→ 改加自身屬性攻擊
  if (f.delay && k >= 4) f.delay += 1;
  return f;
}
function skillLvTxt(d, lv) { // 技能等級帶來的加成，給玩家看的說明
  var k = Math.max(0, Math.min(4, (lv || 1) - 1)); if (!k || !d.skill) return '';
  var a = d.skill.fx || {}, b = skillFx(d, lv), out = [];
  if (!d.skill.fx) out.push('轉珠 10→' + b.orbs + ' 顆');
  if (a.fromN && b.fromN !== a.fromN) out.push('轉珠 ' + a.fromN + '→' + b.fromN + ' 顆');
  if (a.orbs && b.orbs !== a.orbs) out.push('轉珠 ' + a.orbs + '→' + b.orbs + ' 顆');
  if (a.healOrbs && b.healOrbs !== a.healOrbs) out.push('回復珠 ' + a.healOrbs + '→' + b.healOrbs + ' 顆');
  if (a.healPct) out.push('回復 ' + Math.round(a.healPct * 100) + '%→' + Math.round(b.healPct * 100) + '%');
  if (a.dmg) out.push('傷害 ×' + a.dmg + '→×' + b.dmg);
  if (a.selfMult) out.push('自身攻擊 ×' + a.selfMult + '→×' + b.selfMult);
  if (a.elMult) out.push('屬性攻擊 ×' + a.elMult + '→×' + b.elMult);
  if (a.allMult) out.push('全隊攻擊 ×' + a.allMult + '→×' + b.allMult);
  if (a.time) out.push('轉珠時間 +' + a.time + '→+' + b.time + ' 秒');
  if (a.delay && b.delay !== a.delay) out.push('延遲 ' + a.delay + '→' + b.delay + ' 回合');
  if (b.lvEl) out.push(ELEMENTS[d.el].name + '屬性攻擊 ×' + b.elMult);
  return out.join('、');
}
function cardDef(id) { if (id==='pet') return STAR_PET; return CARDS.find(function (c) { return c.id === id; }); }
function levelCapAtStar(d, star) { var lv = LV_BY_STAR[Math.max(1, Math.min(6, star))]; return d.maxLevel ? Math.min(d.maxLevel, lv) : lv; } // 6★ 以上都是 100
function starFragPrice(star) { return STAR_FRAG[star] || STAR_FRAG[6] * Math.pow(2, star - 6); }
function instStats(inst) {
  var d = cardDef(inst.cid), star = inst.star || STAR_CAP[inst.stage], cap = Math.min(levelCapAtStar(d, star), d.maxLevel || LV_CAP_STAGE[Math.min(4, inst.stage)]);
  var f = .35 + .65 * Math.min(1, inst.lv / 100), asc = 1 + (inst.asc || 0) * .05;
  var ev = 1 + (inst.stage - RARITY[d.rar].init) * .1, sm = starMult(star); // 進化、星數加成
  var v = function (n) { return Math.max(Math.round(n * sm), Math.round(n) + Math.round(star) - 1); }; // 數值很小的卡（例：回復 20）四捨五入後也保證每星至少 +1
  var en = 1 + (inst.enh || 0) * .01, lm = (inst.lim || 0) * .05;                // 強化：攻擊・生命・回復 +1%／個；限定：攻擊・生命 +5%／個
  return { hp: v(d.hpM * f * asc * ev * (en + lm)), atk: v(d.atkM * f * asc * ev * (en + lm)), rec: v(d.recM * asc * ev * en), cap: cap, stars: star, starMax: Math.max(star, starMaxOf(d, inst.stage)), stage: inst.stage };
}
/* 卡片戰力：已含等級/升星/進化/強化的數值 × 技能係數（係數看進化階段，進化會實質提高戰力） */
function cardPower(inst) {
  if (!inst) return 0;
  return powerOf(inst, 0, 0, 0);
}
function powerOf(inst, ta, th, tr) { // 單卡戰力（卡片、隊伍都用這一條）：ta／th／tr＝稱號的攻擊、生命、回復加成
  var s = instStats(inst), d = cardDef(inst.cid), k = d.pwrK != null ? d.pwrK : (BCFG.pwrK || [])[tierOf(d, inst.stage)];
  return Math.round((s.hp * (1 + th) * BCFG.pwrW[0] + s.atk * (1 + ta) * BCFG.pwrW[1] + s.rec * (1 + tr) * BCFG.pwrW[2]) * (k == null ? 1 : k) * starAbPw(s.stars));
}
function teamHasMember(t) { return t && t.slots.some(function (uid) { return uid && findInst(uid); }); }
function activeTeam() {
  var idx = S.prog && S.prog.battleTeamIdx;
  if (Number.isInteger(idx) && S.teams[idx]) return teamHasMember(S.teams[idx]) ? S.teams[idx] : null;
  return (S.teams || []).find(teamHasMember);
}
/* 稱號能力（titles.js 的 ZT）：只有佩戴中的稱號生效；沒有載入稱號系統時一律不加成 */
function ttBonus(keys, scope) { return window.ZT && ZT.bonus ? ZT.bonus(keys, scope) : 0; }
function ttBoost(n, keys, scope) { return window.ZT && ZT.boost ? ZT.boost(n, keys, scope) : n; }
function ttLock(on) { if (window.ZT && ZT.lock) ZT.lock(on); }
/* 隊伍戰力：佩戴稱號的全隊攻擊／生命／回復加成（所有關卡適用的部分）也算進戰力 */
function teamPower(t) {
  if (!t) return 0;
  var ta = ttBonus('atk'), th = ttBonus('hp'), tr = ttBonus('rec');
  return t.slots.reduce(function (n, u) {
    var c = u ? findInst(u) : null; return c ? n + powerOf(c, ta, th, tr) : n;
  }, 0);
}
/* 關卡戰力門檻：s[10] 最低戰力、s[11] 推薦戰力（0 或未填 = 依建議等級曲線自動計算；GM 可逐關覆寫） */
function diffGateMult(d) { // 難度的戰力倍率：預設取敵人生命×攻擊倍率的平方根（困難約 2.1、地獄約 3.9、夢魘約 7.1）；GM 可用 BCFG.diffGate 指定
  d = d == null ? 1 : d;
  var g = BCFG.diffGate && BCFG.diffGate[d];
  return g > 0 ? g : Math.sqrt((BCFG.diffHp[d] || 1) * (BCFG.diffAtk[d] || 1));
}
function stageGate(s, d) {
  var lv = s[1], g = BCFG.pwrGate || [1.6, 60, 350];
  var min = Math.round((s[10] || Math.round(g[0] * lv * lv + g[1] * lv + g[2])) * diffGateMult(d));
  return { min: min, rec: s[11] || Math.round(min * (BCFG.pwrRec || 1.3)) };
}

/* ---------- 玩家資料 ---------- */
var S = { cards: [], inv: null, teams: null, prog: null, page: 'menu', teamIdx: 0, slotSel: -1, support: [] };
function key(n) { return 'zodiac_cg_' + n + '_' + A.user(); }
function load() {
  S.user = A.user(); // 記住這份資料屬於哪個帳號（換帳號時要重新讀）
  try { S.cards = JSON.parse(localStorage.getItem(key('cards')) || '[]'); } catch (e) { S.cards = []; }
  try { S.inv = JSON.parse(localStorage.getItem(key('inv')) || 'null'); } catch (e) { S.inv = null; }
  if (!S.inv) S.inv = { tickets: 3, frag: 0, cry: { s: 3, m: 1, l: 0, x: 0, xx: 0 }, mats: {}, hist: [] };
  try { S.items = JSON.parse(localStorage.getItem('zodiac_items_' + A.user()) || '{}') || {}; } catch (e) { S.items = {}; }
  S.inv.dup = S.inv.dup || {}; S.inv.cfrag = S.inv.cfrag || {}; // cfrag：角色卡片碎片 { 卡號: 片數 }
  if (!Array.isArray(S.inv.hist)) S.inv.hist = []; // GM 幫還沒玩過的玩家存檔時，背包可能只有部分欄位
  S.inv.mats = S.inv.mats || {}; S.inv.cry = S.inv.cry || { s: 3, m: 1, l: 0, x: 0, xx: 0 };
  S.cards.forEach(function (c) { if (c.star == null) { c.star = STAR_CAP[c.stage]; c.enh = Math.min(ENH_MAX, (c.enh || 0) * 2); } });
  Object.keys(S.inv.dup).forEach(function (id) { // 在交易所買到還沒擁有的角色的重複卡：其中一張變成角色卡
    var cid = +id; if (!(S.inv.dup[id] > 0) || !cardDef(cid) || S.cards.some(function (c) { return c.cid === cid; })) return;
    S.cards.push(newInst(cid)); S.inv.dup[id]--;
  });
  try { S.teams = JSON.parse(localStorage.getItem(key('teams')) || 'null'); } catch (e) { S.teams = null; }
  if (!S.teams) S.teams = Array.from({ length: 10 }, function (_, i) { return { name: '隊伍 ' + (i + 1), slots: [null, null, null, null, null, null] }; });
  try { S.prog = JSON.parse(localStorage.getItem(key('prog')) || 'null'); } catch (e) { S.prog = null; }
  if (!S.prog) S.prog = { adv: {}, tower: 0, matStages: {} };
  try { S.support = JSON.parse(localStorage.getItem(key('support')) || '[]'); } catch (e) { S.support = []; }
  try { S.words = JSON.parse(localStorage.getItem(key('words')) || '{}') || {}; } catch (e) { S.words = {}; }
  bindWallet(S.inv);
}
/* 星願券、星辰碎片改由統一錢包（zodiac_wallet_<帳號>）保存；S.inv.tickets／S.inv.frag 只是錢包的捷徑 */
function bindWallet(inv) {
  W(); // 第一次會把舊的星願券／碎片搬進錢包
  [['tickets', 'wishTicket'], ['frag', 'starShard']].forEach(function (m) {
    delete inv[m[0]];
    Object.defineProperty(inv, m[0], { configurable: true, enumerable: false,
      get: function () { return W()[m[1]]; }, set: function (v) { A.wallet.set(m[1], v); } });
  });
}
function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
/* ---------- 稱號用的累計數據（存在 S.prog.ts，跟存檔一起上傳；雲端依此判斷稱號條件） ----------
   days：最近學習的日期；dn：累計學習天數；cs／ls：目前／最長連續天數；c5：5 Combo 以上的回合數；
   a20：單次 20 題以上且首答正確率 90% 以上的次數；p20：單次 20 題以上全對的次數；evo：卡片進化次數；ssr：SSR 卡種類；pw：最高隊伍戰力 */
function tsOf() { var t = S.prog.ts = S.prog.ts || {}; t.days = t.days || []; ['dn', 'cs', 'ls', 'c5', 'a20', 'p20', 'evo', 'ssr', 'pw'].forEach(function (k) { t[k] = +t[k] || 0; }); return t; }
function tsDay() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function tsStudy() { // 完成今日任務的單字任務（答對 10 題）＝這天有完成學習任務
  if (!S.prog) return; var t = tsOf(), day = tsDay(); if (t.days.indexOf(day) >= 0) return;
  var y = new Date(); y.setDate(y.getDate() - 1); var yd = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
  t.cs = t.days.indexOf(yd) >= 0 ? t.cs + 1 : 1; t.ls = Math.max(t.ls, t.cs); t.dn++;
  t.days.push(day); if (t.days.length > 40) t.days = t.days.slice(-40);
  save();
}
function tsCards() { // SSR 卡種類數、最高隊伍戰力
  if (!S.prog || !S.cards) return; var t = tsOf(), seen = {};
  S.cards.forEach(function (c) { var d = cardDef(c.cid); if (d && d.rar === 'SSR') seen[c.cid] = 1; });
  t.ssr = Object.keys(seen).length;
  (S.teams || []).forEach(function (tm) { try { t.pw = Math.max(t.pw, teamPower(tm)); } catch (e) { } });
}
function tsAdd(k, n) { if (!S.prog) return; var t = tsOf(); t[k] += n || 1; }
window.addEventListener('daily-task', function (e) { try { var st = e.detail && e.detail.state; if (st && st.word >= 10 && S.prog && S.user === A.user()) tsStudy(); } catch (x) { } });
function save(strict) {
  if (sqHold) { sqDirty = true; if (strict === true) throw new Error('抽卡結果仍在確認中，請稍後再儲存'); return; } // 召喚結果等雲端確認中：確認後再一起存
  if (S.user && S.user !== A.user()) return; // 記憶體裡是別的帳號的資料：不要寫進目前帳號
  try { tsCards(); } catch (e) { }
  ['cards', 'inv', 'teams', 'prog', 'support', 'words'].forEach(function (n) {
    try { localStorage.setItem(key(n), JSON.stringify(S[n])); } catch (e) { if (strict === true) throw new Error('卡片或遊戲進度無法寫入本機，請檢查儲存空間'); }
  });
  try { localStorage.setItem('zodiac_items_' + A.user(), JSON.stringify(S.items || {})); } catch (e) { if (strict === true) throw new Error('道具背包無法寫入本機，請檢查儲存空間'); }
  syncRes();
}
// 排行榜「連擊榜」：記下最高連擊（全部、本週、本月）；週從星期一開始算
function rankWeekKey(d) { d = new Date(d || Date.now()); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function rankMonthKey(d) { d = new Date(d || Date.now()); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
function noteCombo(n) {
  n = Math.floor(+n || 0); if (n <= 0 || !S.prog) return false;
  var c = S.prog.combo = S.prog.combo || {}, wk = rankWeekKey(), mo = rankMonthKey(), up = false;
  if (c.wk !== wk) { c.wk = wk; c.wv = 0; } if (c.mo !== mo) { c.mo = mo; c.mv = 0; }
  if (n > (c.all || 0)) { c.all = n; up = true; } if (n > c.wv) { c.wv = n; up = true; } if (n > c.mv) { c.mv = n; up = true; }
  return up;
}
function newInst(cid) { var d = cardDef(cid); return { uid: Date.now() + '_' + Math.random().toString(36).slice(2, 7), cid: cid, stage: RARITY[d.rar].init, star: RAR_STAR_MAX[RARITY[d.rar].init] - 1, enh: 0, lv: 1, xp: 0, asc: 0, locked: false, isNew: true, acquiredAt: Date.now() }; }
function findInst(uid) { if (uid==='star-pet') return {uid:uid,cid:'pet',stage:0,star:1,lv:1}; return S.cards.find(function (c) { return c.uid === uid; }); }
function addCard(cid, silent) {
  var dup = S.cards.some(function (c) { return c.cid === cid; });
  if (dup) {
    var own = S.cards.find(function (c) { return c.cid === cid; });
    if ((own.star || STAR_CAP[own.stage] || 1) < STAR_TOP) { S.inv.dup = S.inv.dup || {}; S.inv.dup[cid] = (S.inv.dup[cid] || 0) + 1; if (!silent) A.toast('重複卡片已保留，可用於升星'); return { dup: true, copy: true }; } // 重複卡留著升星
    S.inv.frag += RARITY[cardDef(cid).rar].frag; if (!silent) A.toast('重複卡片轉為星辰碎片'); return { dup: true };       // 已 10★：轉為碎片
  }
  var inst = newInst(cid); S.cards.push(inst); return { inst: inst };
}
function dupTxt(g, short) {
  if (g.dup) return short ? '重複 +1' : '重複取得 → 可用於升星（持有 ×' + ((S.inv.dup || {})[g.d.id] || 0) + '）';
  return short ? '碎片 +' + g.frag : '重複取得 → 星辰碎片 +' + g.frag;
}
function syncRes() { var r = $('cgRes'); if (r) r.innerHTML = resHtml(); var islesWallet = $('islesWallet'); if (islesWallet) islesWallet.innerHTML = islesWalletHtml(); var sm = $('smWallet'); if (sm) sm.innerHTML = summonWalletHtml(); var shard = $('smShardCount'); if (shard) shard.textContent = fmt(W().starShard); }
window.addEventListener('zwallet', syncRes);
function resHtml() {
  var w = W();
  return '<span><img class="res-ic" src="assets/cg/res2-ticket.png"> 星願券 <b>' + fmt(w.wishTicket) + '</b></span><span><img class="res-ic" src="assets/cg/res2-shard.png"> 星辰碎片 <b>' + fmt(w.starShard) + '</b></span>' +
    '<span><img class="res-ic" src="assets/cg/res2-coin.png"> 金幣 <b>' + fmt(w.starCoin) + '</b></span><span><img class="res-ic" src="assets/cg/res2-gem.png"> 星鑽 <b>' + fmt(w.starGem) + '</b></span>';
}

/* ---------- 介面骨架 ---------- */
function dailySignIn() {
  var user = A.user(); if (!user || A.signReady && !A.signReady()) return; // 雲端錢包還沒讀回來：index.html 的 signGate 讀完會再呼叫一次
  if (window.CG && window.CG.wsResume) setTimeout(window.CG.wsResume, 0); // 上次沒確認的購買：查結果、補發道具
  function claim() {
    if (A.user() !== user) return;
    if (!S.inv || S.user !== user) load();
    var d = new Date(Date.now() + 8 * 60 * 60 * 1000);
    var day = d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate();
    var stored; try { stored = JSON.parse(localStorage.getItem(key('inv')) || '{}'); } catch (e) { stored = {}; }
    if (S.inv.signDay === day || stored && stored.signDay === day) { S.inv.signDay = day; return; }
    var gem = d.getUTCDate() % 2 === 1, reward = { day:day, currency:gem ? 'starGem' : 'wishTicket', amount:gem ? 20 : 1 };
    S.inv.signDay = day; S.inv.signReward = reward;
    A.wallet.add(reward.currency, reward.amount, '每日簽到'); save();
    setTimeout(function () { if (A.user() === user) A.toast('🌟 每日簽到：獲得' + (gem ? '星鑽 ×20' : '星願召喚券 ×1')); }, 400);
    return reward;
  }
  // Serialize claims from multiple tabs; the saved signDay remains the daily guard.
  if (window.navigator && window.navigator.locks) return window.navigator.locks.request('astra-daily-signin-' + user, claim).catch(function () {});
  return claim();
}
function open(page) {
  if (!$('cgRoot')) { var r = document.createElement('div'); r.id = 'cgRoot'; document.body.appendChild(r); }
  load();
  dailySignIn();
  syncRes(); probeBattleAssets();
  $('cgRoot').classList.add('open');
  go(page || 'menu');
}
function close() { Sfx.scene('home'); $('cgRoot').classList.remove('open'); }
function go(page) { S.page = page; Sfx.scene(page); Sfx.play('navigate'); render(); }
function head(title, back) {
  return '<div class="cg-top"><button class="cg-back" onclick="' + (back === 'close' ? 'CG.close()' : 'CG.go(\'menu\')') + '">← 返回</button><h2>' + title + '</h2><div class="cg-res" id="cgRes">' + resHtml() + '</div><button class="cg-close" onclick="CG.close()">✕ 關閉</button></div>';
}
function render() {
  var r = $('cgRoot');
  var fns = { menu: pgMenu, dex: pgDex, cards: pgCards, summon: pgSummon, team: pgTeam, power: pgForge, evolve: pgForge, ascend: pgAscend, adv: pgAdv, wq: function () { return WQ.page(); }, isles: pgIsles, tower: pgTower, mats: pgMats, shop: pgShop, wish: pgWish, col: pgCol };
  r.classList.toggle('pg-summon', S.page === 'summon');
  r.classList.toggle('pg-dex', S.page === 'dex');
  r.classList.toggle('pg-menu', S.page === 'menu' || !fns[S.page]);
  r.classList.toggle('pg-team', S.page === 'team');
  r.classList.toggle('pg-isles', S.page === 'isles' && !advIsle);
  r.classList.toggle('pg-imap', S.page === 'isles' && !!advIsle);
  var wqb = S.page === 'wq' && r.querySelector('.wq2-body'), wqTop = wqb ? wqb.scrollTop : 0, wqSx = wqb && r.querySelector('.wq-scroll') ? r.querySelector('.wq-scroll').scrollLeft : -1;
  r.innerHTML = (fns[S.page] || pgMenu)();
  if (wqb && r.querySelector('.wq2-body')) { r.querySelector('.wq2-body').scrollTop = wqTop; if (wqSx >= 0 && r.querySelector('.wq-scroll')) r.querySelector('.wq-scroll').scrollLeft = wqSx; }
  if (r.classList.contains('pg-menu')) fitHub();
  if (r.classList.contains('pg-team')) fitTeam();
  if (S.page === 'summon') { fitSummon(); sqWarm(); }
  if (S.page === 'dex') fitDex();
  if (S.page === 'isles' && !advIsle) fitIsles();
  if (S.page === 'isles' && advIsle) fitIsleMap();
  if (S.page === 'tower') fitTower();
  if (S.page === 'wq') WQ.fit(); // 先算好縮放再顯示，點寶箱、選關卡時畫面不會跳
  bind();
}
function bind() { /* page-specific listeners via onclick=CG.* */ }

/* ---------- 卡片小元件 ---------- */
function starsHtml(n) { var h = ''; n = Math.min(STAR_TOP, n); for (var i = 0; i < n; i++) h += '<img src="assets/cg/star-gold.webp?v=2" alt="">'; return h; }
function cardCell(d, inst, opts) {
  opts = opts || {};
  var cls = 'cg-card fr r-' + d.rar + (opts.unowned ? ' unowned' : '');
  var lv = inst ? '<span class="lv">Lv.' + inst.lv + '</span>' : '';
  var lock = inst && inst.locked ? '<span class="lock">🔒</span>' : '';
  var st = inst ? instStats(inst) : { stars: RARITY[d.rar].init + 2 };
  var face = opts.sil ? '<img class="art" src="assets/cg/card-sil.png" alt="">' : faceImg(d, null, inst ? inst.stage : null);
  var bd = opts.sil ? '' : '<img class="elbd" src="assets/battle/badge-' + d.el + '.png" alt="">';
  return '<button class="' + cls + '" onclick="CG.cardInfo(' + d.id + (inst ? ',\'' + inst.uid + '\'' : '') + ')">' +
    '<div class="cf rf-' + d.rar + '"><div class="inner el-' + d.el + '">' + face + '</div>' + bd + lv + lock +
    '<div class="stars">' + starsHtml(st.stars) + '</div></div>' +
    '<div class="nm">' + (opts.sil ? '？？？' : esc(d.zh)) + '</div>' +
    '<div class="info">' + ELEMENTS[d.el].name + ' · ' + d.race + '</div></button>';
}
function modal(html) {
  var m = document.createElement('div');
  m.className = 'cg-modal'; m.innerHTML = '<div class="box">' + html + '</div>';
  m.addEventListener('click', function (e) { if (e.target === m) m.remove(); });
  document.body.appendChild(m); return m;
}
// Read the first deployed character without changing the active card game.
function spellingCard() {
  var teams = JSON.parse(localStorage.getItem(key('teams')) || '[]') || [];
  var cards = JSON.parse(localStorage.getItem(key('cards')) || '[]') || [];
  var pet = findInst('star-pet');
  var member = teams.flatMap(function(t){return t.slots;}).map(function(uid){
    return uid === pet.uid ? pet : cards.find(function(c){return c.uid === uid;});
  }).find(function(c){return c && cardDef(c.cid);}) || pet;
  var stats = instStats(member);
  return {name:cardDef(member.cid).zh, battle:{atk:stats.atk, hp:100+Math.min(50,Math.floor(stats.hp/100))},
    learn:{hints:1}};
}
window.CG = { spellingCard: spellingCard, open: open, close: close, go: go, dailySignIn: dailySignIn,
  flushSave: function () { if (S.user && S.user === A.user() && S.inv) save(true); } };
setTimeout(function () { var home = $('homeView'); if (home && !home.hidden) dailySignIn(); }, 0);

/* ---------- 主選單 ---------- */
function pgMenu() {
  var main = [
    ['adv', 'menu-adv.webp', '冒險關卡', '星光森林'],
    ['tower', 'menu-tower.webp', '挑戰之塔', '100 層試煉'],
    ['team', 'menu-team.webp', '隊伍編成', '6 人隊伍'],
    ['summon', 'menu-summon.webp', '召喚（抽卡）', '獲得新卡牌'],
    ['dex', 'menu-dex.webp', '卡片圖鑑', '收藏進度'],
    ['mats', 'menu-mats.webp', '素材關卡', '進化素材']
  ];
  var nav = [
    ['menu', 'hub-castle.svg', '主頁'], ['cards', 'nav2-card.png', '卡片'],
    ['power', 'nav-power.png', '強化'], ['evolve', 'hub-gold-crystal.svg', '進化'],
    ['ascend', 'nav-evolve.png', '昇華'], ['shop', 'res-scroll.png', '兌換'],
    ['col', 'ico2-chest.png', '收藏']
  ];
  return '<div class="hub-scene">' + head('星辰守護戰', 'close') +
    '<div class="cg-body hub-body"><div class="hub-hero">' +
    '<img class="hub-boy" src="assets/cg/hub-boy.png" alt="星辰學徒">' +
    '<img class="hub-cat" src="assets/cg/hub-cat.png" alt="白貓星寵"></div>' +
    '<div class="hub-main">' + main.map(function (i) {
      return '<button class="hub-big" onclick="CG.go(\'' + i[0] + '\')">' +
        '<span class="hc-art"><img src="assets/cg/' + i[1] + '" alt=""></span>' +
        '<span class="hc-bar"><b>' + i[2] + '</b><small>✦　' + i[3] + '　✦</small></span></button>';
    }).join('') + '</div><nav class="hub-nav" aria-label="卡牌功能">' +
    nav.map(function (i) {
      return '<button class="hub-nbtn' + (i[0] === 'menu' ? ' on' : '') + '"' +
        (i[0] === 'menu' ? ' aria-current="page"' : '') + ' onclick="CG.go(\'' + i[0] + '\')">' +
        '<img class="ni" src="assets/cg/' + i[1] + '" alt=""><span>' + i[2] + '</span></button>';
    }).join('') + '</nav>' + (A.isTeacher && A.isTeacher() ? '<a class="hub-gm" href="gm.html" target="_blank" rel="noopener">⚙ GM 管理中心</a>' : '') + // 只有管理員帳號看得到（真正的權限仍由雲端驗證）

    '<button type="button" class="hub-wb" onclick="window.ZWorldBoss&&ZWorldBoss.open()"><span>🐲</span><b>世界王討伐</b><small>全服共同挑戰</small></button>' +
    '</div></div>';
}
function fitHub() {
  var root = $('cgRoot');
  if (!root || !root.classList.contains('pg-menu')) return;
  root.style.setProperty('--hub-scale', Math.min(root.clientWidth / 1024, root.clientHeight / 576));
}
window.addEventListener('resize', fitHub);
function fitTeam() {
  var root = $('cgRoot');
  if (!root || !root.classList.contains('pg-team')) return;
  root.style.setProperty('--hub-scale', Math.min(root.clientWidth / 1024, root.clientHeight / 576));
}
window.addEventListener('resize', fitTeam);

/* 外框圖上印好的星星（固定為該稀有度的上限）：每個位置蓋上新的金星圖，沒拿到的變暗，讓卡片星數與實際相符。座標為外框圖的百分比 */
var FRAME_STARS = { N: {y:75.73, w:10.3, h:5.65, x:[44.85,55.99]}, R: {y:75.5, w:9.9, h:5.36, x:[38.42,49.72,61.16]},
  SR: {y:76.12, w:9.86, h:5.39, x:[33.7,44.79,55.62,66.44]}, SSR: {y:75.27, w:10, h:6.07, x:[31.25,40.75,50.13,59.63,69.25]} };
function frameStarDim(rr, stars) {
  var f = FRAME_STARS[rr], h = "";
  if (!f) return "";
  for (var i = 0; i < f.x.length; i++) h += "<i class=\"" + (i < stars ? "on" : "") + "\" style=\"left:" + f.x[i] + "%;top:" + f.y + "%;width:" + f.w + "%;height:" + f.h + "%\"></i>";
  return h ? "<span class=\"mst\">" + h + "</span>" : "";
}
/* ---------- 圖鑑 ---------- */
var dexF = {el:'',rar:'',own:'',q:'',sort:'rar',page:0};
function cardNewBadge(inst) {
  return inst && inst.isNew ? '<span class="card-new" data-new-uid="' + esc(inst.uid) + '" aria-label="新取得卡片">NEW</span>' : '';
}
function markCardSeen(inst) {
  if (!inst || !inst.isNew) return;
  inst.isNew = false; save();
  document.querySelectorAll('.card-new').forEach(function (badge) {
    if (badge.dataset.newUid === inst.uid) badge.remove();
  });
}
function myCell(d, inst) {
  var rr = inst ? curRar(inst) : d.rar, fr = '<img class="frm" src="assets/cg/frame3-' + rr.toLowerCase() + '.png" alt="">';
  var elb = '<img class="elb" src="assets/battle/badge-' + d.el + '.png" alt="' + ELEMENTS[d.el].name + '">';
  var sub = '<small class="sub">' + ELEMENTS[d.el].name + '・' + d.race + '</small>';
  if (!inst) {
    return '<button class="mc2 off r-' + d.rar + ' el-' + d.el + '" onclick="CG.dexTip(' + d.id + ')">' +
      '<div class="fw"><div class="pic"><img class="sil" src="assets/cg/card-sil.png" alt=""><b class="q">?</b></div>' + fr +
      '<span class="no">No.' + d.id + '</span>' + elb + '<span class="nm">？？？</span></div>' + sub + '</button>';
  }
  var st = instStats(inst), sup = S.support.indexOf(inst.uid) >= 0;
  return '<button class="mc2 r-' + rr + ' el-' + d.el + (d.fx ? ' has-fx fxc-' + d.fx : '') + '" onclick="CG.cardInfo(' + d.id + ',\'' + inst.uid + '\')" title="' + esc(d.zh) + '">' +
    '<div class="fw"><div class="pic"><img class="' + (d.art ? 'full' : 'baked') + '" src="' + faceOf(d, inst.stage) + '" alt="" loading="lazy">' + fxHtml(d) + '</div>' + fr +
    '<span class="lv">Lv.<b>' + inst.lv + '</b></span><span class="mstar"><b>' + st.stars + '</b><i></i></span>' +
    frameStarDim(rr, st.stars) + cardNewBadge(inst) +
    (st.stars < st.starMax ? '<span class="xs">' + st.stars + '/' + st.starMax + '★</span>' : '') +
    (inst.locked ? '<i class="lk" title="已鎖定">🔒</i>' : '') + (sup ? '<i class="sp" title="學習支援隊">📖</i>' : '') +
    elb + '<span class="nm">' + esc(d.zh) + '</span></div>' + sub + '</button>';
}
function dexAcquiredAt(inst, index) {
  if (!inst) return -1;
  var raw = inst.acquiredAt || inst.obtainedAt || inst.createdAt, time = Number(raw);
  if (!Number.isFinite(time) || time <= 0) time = raw ? Date.parse(raw) : 0;
  if (time > 1000000000 && time < 100000000000) time *= 1000;
  if (Number.isFinite(time) && time > 0) return time;
  var uidTime = /^(\d{13})(?:_|$)/.exec(String(inst.uid || ''));
  return uidTime ? Number(uidTime[1]) : index + 1;
}
function dexModel() {
  var owned = Object.create(null), RK = {N:0,R:1,SR:2,SSR:3};
  S.cards.forEach(function (inst, index) {
    var prior = owned[inst.cid], entry = {inst:inst, acquired:dexAcquiredAt(inst,index)};
    if (!prior || (inst.stage || 0) > (prior.inst.stage || 0) ||
      ((inst.stage || 0) === (prior.inst.stage || 0) && (inst.lv || 1) > (prior.inst.lv || 1)) ||
      ((inst.stage || 0) === (prior.inst.stage || 0) && (inst.lv || 1) === (prior.inst.lv || 1) && cardPower(inst) > cardPower(prior.inst))) owned[inst.cid] = entry;
  });
  var all = CARDS.map(function (d) {
    var item = owned[d.id], inst = item ? item.inst : null;
    return {d:d,inst:inst,rar:inst ? curRar(inst) : d.rar,power:inst ? cardPower(inst) : -1,lv:inst ? Number(inst.lv || 1) : -1,acquired:item ? item.acquired : -1};
  });
  var query = String(dexF.q || '').trim().toLocaleLowerCase();
  var list = all.filter(function (row) {
    return (!dexF.el || row.d.el === dexF.el) && (!dexF.rar || row.rar === dexF.rar) &&
      (!dexF.own || (dexF.own === 'y') === !!row.inst) &&
      (!query || (row.d.zh + ' ' + row.d.en).toLocaleLowerCase().indexOf(query) >= 0);
  });
  list.sort(function (a,b) {
    var diff = dexF.sort === 'power' ? b.power-a.power : dexF.sort === 'lv' ? b.lv-a.lv : dexF.sort === 'time' ? b.acquired-a.acquired : RK[b.rar]-RK[a.rar];
    return diff || a.d.id-b.d.id;
  });
  var pages = Math.max(1,Math.ceil(list.length/12)), page = Math.max(0,Math.min(pages-1,Math.floor(Number(dexF.page)||0)));
  var have = all.filter(function (row) { return !!row.inst; }).length;
  return {all:all,list:list,items:list.slice(page*12,page*12+12),page:page,pages:pages,have:have,total:all.length,pct:all.length ? Math.round(have/all.length*100) : 0};
}
function dexCell(row) {
  var d = row.d;
  if (row.inst) return myCell(d,row.inst).replace('<button ', '<button data-cid="' + d.id + '" aria-label="查看' + esc(d.zh) + '詳細資料" ').replace('class="mc2 ', 'class="mc2 dx-card ');
  return '<button class="mc2 dx-card off r-' + d.rar + ' el-' + d.el + '" data-cid="' + d.id + '" onclick="CG.cardInfo(' + d.id + ')" aria-label="' + esc(d.zh) + '，未收藏，查看詳細資料" title="' + esc(d.zh) + '・未收藏">' +
    '<div class="fw"><div class="pic"><img class="sil" src="' + faceOf(d) + '" alt="" loading="lazy"></div>' +
    '<img class="frm" src="assets/cg/frame3-' + d.rar.toLowerCase() + '.png" alt="">' +
    '<img class="dx-lock" src="assets/cg/dex-lock.svg" alt=""><span class="dx-unowned">未收藏</span></div></button>';
}
function dexPages(model) {
  var numbers = [0,1,2,model.page-1,model.page,model.page+1,model.pages-1].filter(function (n) { return n>=0 && n<model.pages; });
  numbers = Array.from(new Set(numbers)).sort(function (a,b) { return a-b; });
  var out = '<button class="dx-page-arrow" onclick="CG.dexPage(' + (model.page-1) + ')" aria-label="上一頁"' + (model.page===0 ? ' disabled' : '') + '>‹</button>', last = -1;
  numbers.forEach(function (n) {
    if (n>last+1) out += '<span class="dx-page-gap" aria-hidden="true">…</span>';
    out += '<button class="dx-page-number' + (n===model.page ? ' on' : '') + '" onclick="CG.dexPage(' + n + ')" aria-label="第' + (n+1) + '頁"' + (n===model.page ? ' aria-current="page"' : '') + '>' + (n+1) + '</button>';
    last = n;
  });
  return out + '<button class="dx-page-arrow" onclick="CG.dexPage(' + (model.page+1) + ')" aria-label="下一頁"' + (model.page===model.pages-1 ? ' disabled' : '') + '>›</button>';
}
function fitDex() {
  var root = $('cgRoot');
  if (root && root.classList.contains('pg-dex')) root.style.setProperty('--dex-scale',Math.min(root.clientWidth/1672,root.clientHeight/941));
}
window.addEventListener('resize',fitDex);
function pgDex() {
  var model = dexModel(); dexF.page = model.page;
  var chip = function (key,value,label) {
    return '<button type="button" class="dx-chip' + (dexF[key]===value ? ' on' : '') + '" aria-pressed="' + (dexF[key]===value) + '" onclick="CG.dexFilter(\'' + key + '\',\'' + value + '\')">' + label + '</button>';
  };
  var sortOptions = [['rar','稀有度排序'],['power','戰力排序'],['lv','等級排序'],['time','獲得時間排序']];
  return '<div class="dex-scene">' + head('卡牌圖鑑') + '<section class="dx-board" aria-label="卡牌圖鑑">' +
    '<div class="dx-toolbar"><div class="dx-progress"><strong>❧ 收藏進度 <b>' + model.have + ' / ' + model.total + '</b></strong><div class="dx-progress-track" role="progressbar" aria-label="角色收藏進度" aria-valuemin="0" aria-valuemax="' + model.total + '" aria-valuenow="' + model.have + '"><i style="width:' + model.pct + '%"></i></div><span>' + model.pct + '% ❧</span></div>' +
    '<label class="dx-search"><span aria-hidden="true">⌕</span><input id="dexSearch" type="search" placeholder="搜尋卡牌" aria-label="搜尋角色名稱" value="' + esc(dexF.q) + '" oninput="CG.dexSearch(this,event)" oncompositionend="CG.dexSearch(this,event)"></label>' +
    '<select class="dx-sort" aria-label="卡片排序" onchange="CG.dexFilter(\'sort\',this.value)">' + sortOptions.map(function (o) { return '<option value="' + o[0] + '"' + (dexF.sort===o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
    '<div class="dx-filters"><div class="dx-filter-group" role="group" aria-label="屬性篩選">' + chip('el','','全部') + EKEYS.map(function (el) { return chip('el',el,'<img src="assets/battle/badge-' + el + '.png" alt="">' + ELEMENTS[el].name); }).join('') + '</div>' +
    '<div class="dx-filter-group" role="group" aria-label="稀有度篩選">' + chip('rar','','全部') + ['N','R','SR','SSR'].map(function (r) { return chip('rar',r,'<span class="dx-rarity dx-rarity-' + r.toLowerCase() + '">' + r + '</span>'); }).join('') + '</div>' +
    '<div class="dx-filter-group" role="group" aria-label="收藏篩選">' + chip('own','','全部') + chip('own','y','✓ 已收藏') + chip('own','n','○ 未收藏') + '</div></div>' +
    '<div class="dx-grid" aria-label="每頁12張卡片">' + (model.items.length ? model.items.map(dexCell).join('') : '<div class="dx-empty"><p>沒有符合條件的卡牌</p><button onclick="CG.dexReset()">清除篩選</button></div>') + '</div>' +
    '<footer class="dx-pagination"><span class="dx-result-count" role="status">' + model.list.length + ' 位角色・第 ' + (model.page+1) + ' / ' + model.pages + ' 頁</span><nav aria-label="圖鑑分頁">' + dexPages(model) + '</nav></footer></section>' +
    (A.isTeacher && A.isTeacher() ? '<a class="dx-gm" href="gm.html" target="_blank" rel="noopener">⚒ GM 管理中心</a>' : '') + '</div>';
}

function sel(id, opts, cur, fn) {
  return '<select id="' + id + '" onchange="' + (fn || 'CG.dexFilter()') + '">' + opts.map(function (o) {
    return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + o[1] + '</option>';
  }).join('') + '</select>';
}
CG.dexFilter = function (key,value) {
  var allowed = {el:[''].concat(EKEYS),rar:['','N','R','SR','SSR'],own:['','y','n'],sort:['rar','power','lv','time']};
  if (!allowed[key] || allowed[key].indexOf(value)<0) return;
  dexF[key] = value; dexF.page = 0; render();
};
CG.dexSearch = function (input,event) {
  if (event && event.isComposing) return;
  if (dexF.q === input.value) return;
  dexF.q = input.value; dexF.page = 0;
  var start = input.selectionStart, end = input.selectionEnd;
  render();
  var next = $('dexSearch');
  if (next) { next.focus({preventScroll:true}); if (start!=null && end!=null) next.setSelectionRange(start,end); }
};
CG.dexPage = function (page) {
  var model = dexModel();
  dexF.page = Math.max(0,Math.min(model.pages-1,Math.floor(Number(page)||0))); render();
};
CG.dexReset = function () { dexF = {el:'',rar:'',own:'',q:'',sort:'rar',page:0}; render(); };

CG.dexTip = function (id) { var d = cardDef(id); A.toast('No.' + id + ' 尚未取得（' + d.rar + '・' + ELEMENTS[d.el].name + '屬性），可透過' + d.get + '獲得'); };

/* ---------- 我的卡牌 ---------- */
var cardF = { el: '', sort: 'rar' };
function restoreRecentNewCards() {
  var history = (S.inv && S.inv.hist) || [], last = history[history.length - 1];
  if (!last) return;
  var recent = history.slice(last.k === 'x10' ? -10 : -1), changed = false;
  recent.forEach(function (h) {
    if (h.item || h.dup) return;
    var inst = S.cards.find(function (c) { return c.cid === h.id; });
    if (inst && inst.isNew == null) { inst.isNew = true; changed = true; }
  });
  if (changed) save();
}
function pgCards() {
  restoreRecentNewCards();
  var RK = { SSR: 3, SR: 2, R: 1, N: 0 };
  var list = S.cards.slice().sort(function (a, b) {
    var da = cardDef(a.cid), db = cardDef(b.cid);
    if (cardF.sort === 'rar' && !!a.isNew !== !!b.isNew) return a.isNew ? -1 : 1;
    if (cardF.sort === 'new') return dexAcquiredAt(b, S.cards.indexOf(b)) - dexAcquiredAt(a, S.cards.indexOf(a));
    if (cardF.sort === 'atk') return instStats(b).atk - instStats(a).atk;
    if (cardF.sort === 'hp') return instStats(b).hp - instStats(a).hp;
    if (cardF.sort === 'lv') return b.lv - a.lv;
    return RK[db.rar] - RK[da.rar] || da.id - db.id;
  }).filter(function (c) { return !cardF.el || cardDef(c.cid).el === cardF.el; });
  var cnt = {}; S.cards.forEach(function (c) { var e = cardDef(c.cid).el; cnt[e] = (cnt[e] || 0) + 1; });
  var chip = function (k, v, label, on, n) { return '<button class="' + (on ? 'on' : '') + '" onclick="CG.cardFilter(\'' + k + '\',\'' + v + '\')">' + label + (n != null ? '<i>' + n + '</i>' : '') + '</button>'; };
  return head('我的卡牌（' + S.cards.length + ' 張）') + '<div class="cg-body"><div class="mc-page cards"><div class="recycle-entry"><button type="button" class="rc-btn" onclick="CG.recycleOpen()"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7.5A6.5 6.5 0 0 1 18.2 9"/><path d="M18.6 5v4.2h-4.2"/><path d="M17 16.5A6.5 6.5 0 0 1 5.8 15"/><path d="M5.4 19v-4.2h4.2"/></svg></i><b>分解重複卡</b><small>分身 → 素材／金幣</small></button></div><i class="dc dc-ring"></i><img class="dc dc-castle" src="assets/lg-castle.png" alt=""><img class="dc dc-lantern" src="assets/lg-lantern.png" alt=""><img class="dc dc-crystal" src="assets/cg/ic-crystal2.png" alt="">' +
    '<div class="mc-bar"><div class="mc-chips">' + chip('el', '', '全部', !cardF.el, S.cards.length) +
      EKEYS.map(function (e) { return chip('el', e, '<img src="assets/cg/orb-' + e + '.png" alt="">' + ELEMENTS[e].name, cardF.el === e, cnt[e] || 0); }).join('') + '</div>' +
      '<div class="mc-sort"><span>排序</span>' + [['rar', '稀有度'], ['new', '最新取得'], ['lv', '等級'], ['atk', '攻擊'], ['hp', '生命']].map(function (s) { return chip('sort', s[0], s[1], cardF.sort === s[0]); }).join('') + '</div></div>' +
    (list.length ? '<div class="mc-grid">' + list.map(function (c) { return myCell(cardDef(c.cid), c); }).join('') + '</div>'
      : '<div class="mc-empty"><img src="assets/cg/obj-cardback.png" alt=""><p>' + (S.cards.length ? '這個屬性還沒有卡牌。' : '還沒有卡牌，先去星願召喚吧！') + '</p>' +
        (S.cards.length ? '' : '<button class="ci-btn gold" onclick="CG.go(\'summon\')">前往星願召喚</button>') + '</div>') + '</div></div>';
}
CG.cardFilter = function (k, v) { cardF[k] = v; render(); };
$('cgRoot');

/* 卡片詳情 */
/* ---------- 角色主題曲（Web Audio 即時合成，每張卡依屬性、稀有度、編號產生專屬旋律） ---------- */
var CardMusic = (function () {
  var endT = null, ctx = null, master = null, verb = null, echo = null, timer = null, cur = null, ev = [], idx = 0, loopStart = 0, spb = .5, loopBeats = 32;
  var STYLE = {
    fire:  { scale: [0, 2, 4, 5, 7, 9, 11], root: 62, bpm: 124, lead: 'saw',   bass: 'drive', name: '烈焰進行曲' },
    water: { scale: [0, 2, 4, 6, 7, 9, 11], root: 65, bpm: 80,  lead: 'bell',  bass: 'wave',  name: '深海搖籃曲' },
    wood:  { scale: [0, 2, 4, 5, 7, 9, 11], root: 67, bpm: 96,  lead: 'flute', bass: 'walk',  name: '森林小調' },
    light: { scale: [0, 2, 4, 5, 7, 9, 11], root: 60, bpm: 104, lead: 'bell',  bass: 'pulse', name: '星光讚歌' },
    dark:  { scale: [0, 2, 3, 5, 7, 8, 11], root: 57, bpm: 72,  lead: 'soft',  bass: 'wave',  name: '月影夜曲' }
  };
  var PROG = [[0, 5, 3, 4], [0, 3, 4, 0], [0, 4, 5, 3], [5, 3, 0, 4], [0, 2, 3, 4], [0, 5, 1, 4]];
  var RHY = [[0, 1, 2, 3], [0, 1.5, 2, 3], [0, .5, 1, 2, 3], [0, 1, 1.5, 2.5, 3], [0, 2, 2.5, 3, 3.5], [0, .75, 1.5, 2, 3]];
  function rng(seed) { var s = seed * 9301 + 49297; return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function init() {
    if (ctx) return true;
    ctx = window.AM.ctx(); if (!ctx) return false; master = ctx.createGain(); master.gain.value = 0; master.connect(window.AM.bus('theme'));
    // 簡易殘響：衰減雜訊脈衝
    verb = ctx.createConvolver(); var len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) { var dd = ir.getChannelData(c); for (var i = 0; i < len; i++) dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    verb.buffer = ir; var vg = ctx.createGain(); vg.gain.value = .35; verb.connect(vg); vg.connect(master);
    echo = ctx.createDelay(1); var fb = ctx.createGain(); fb.gain.value = .32; var eg = ctx.createGain(); eg.gain.value = .3;
    echo.connect(fb); fb.connect(echo); echo.connect(eg); eg.connect(master);
    return true;
  }
  function voice(t, f, dur, kind, vol, wet) {
    var mix = ctx.createGain(), oscs = [], filt = null, a = .01, rel = .25;
    var mk = function (type, freq, gain) { var o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = freq; og.gain.value = gain; o.connect(og); og.connect(mix); oscs.push(o); return o; };
    var lp = function (fq) { filt = ctx.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = fq; };
    if (kind === "bell") { mk("sine", f, 1); mk("sine", f * 2.76, .25); mk("sine", f * 5.4, .08); a = .005; rel = dur * 1.6 + .6; }
    else if (kind === "pluck") { mk("triangle", f, 1); mk("sine", f * 2, .2); a = .005; rel = .5; }
    else if (kind === "flute") { var o = mk("triangle", f, 1); mk("sine", f * 2, .12); var l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.value = f * .012; l.connect(lg); lg.connect(o.frequency); oscs.push(l); a = .06; rel = .3; }
    else if (kind === "saw") { mk("sawtooth", f, .5); mk("sawtooth", f * 1.005, .5); lp(2200); a = .02; rel = .18; }
    else if (kind === "soft") { mk("square", f, .35); mk("sine", f, .6); lp(1300); a = .04; rel = .4; }
    else if (kind === "pad") { mk("sawtooth", f, .25); mk("sawtooth", f * 1.008, .25); mk("sine", f / 2, .4); lp(900); a = .5; rel = 1.2; }
    else if (kind === "bass") { mk("triangle", f, 1); mk("sine", f / 2, .5); rel = .15; }
    else mk("sine", f, 1);
    var env = ctx.createGain();
    env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vol, t + a);
    env.gain.setTargetAtTime(vol * .7, t + a, dur * .4 + .05); env.gain.setTargetAtTime(0, t + dur, rel / 4);
    if (filt) { mix.connect(filt); filt.connect(env); } else mix.connect(env);
    env.connect(master); if (wet) { env.connect(verb); if (wet > 1) env.connect(echo); }
    oscs.forEach(function (o) { o.start(t); o.stop(t + dur + rel + .2); });
  }
  function compose(d) {
    var S0 = STYLE[d.el], r = rng(d.id * 7 + 3), rk = { N: 0, R: 1, SR: 2, SSR: 3 }[d.rar];
    var root = S0.root + Math.floor(r() * 5) - 2, bpm = S0.bpm + Math.floor(r() * 13) - 6, sc = S0.scale;
    var prog = PROG[Math.floor(r() * PROG.length)], rhy = [RHY[Math.floor(r() * RHY.length)], RHY[Math.floor(r() * RHY.length)]];
    var deg = function (n, oct) { var o = Math.floor(n / 7); return root + oct * 12 + o * 12 + sc[((n % 7) + 7) % 7] - 12; };
    var out = [], pos = 2 + Math.floor(r() * 3);
    var NB = Math.max(3, Math.min(5, Math.round(10 / (4 * 60 / bpm)))); // 約 10 秒
    for (var bar = 0; bar < NB; bar++) {
      var c = bar === NB - 1 ? 0 : prog[bar % 4], t0 = bar * 4, tones = [c, c + 2, c + 4];
      // 低音
      if (S0.bass === 'drive') for (var i = 0; i < 8; i++) out.push([t0 + i * .5, .4, hz(deg(c, -1)), 'bass', .22, 0]);
      else if (S0.bass === 'walk') [0, 1, 2, 3].forEach(function (b) { out.push([t0 + b, .8, hz(deg(c + [0, 2, 4, 2][b], -1)), 'bass', .2, 0]); });
      else if (S0.bass === 'pulse') [0, 2].forEach(function (b) { out.push([t0 + b, 1.6, hz(deg(c, -1)), 'bass', .22, 0]); });
      else out.push([t0, 3.6, hz(deg(c, -1)), 'bass', .2, 1]);
      // 和聲墊（R 以上）
      if (rk >= 1) tones.forEach(function (n) { out.push([t0, 3.9, hz(deg(n, 0)), 'pad', .05, 1]); });
      // 琶音（SR 以上）
      if (rk >= 2) for (var k = 0; k < 8; k++) out.push([t0 + k * .5, .45, hz(deg(tones[k % 3] + (k > 3 ? 7 : 0), 0)), 'pluck', .07, 2]);
      // 高音鈴光（SSR）
      if (rk >= 3) { out.push([t0, 2, hz(deg(tones[Math.floor(r() * 3)], 2)), 'bell', .06, 2]); if (bar % 2) out.push([t0 + 2.5, 1.5, hz(deg(tones[2], 2)), 'bell', .045, 2]); }
      // 旋律：隨機漫步、偏好和弦音；後半段變奏
      var pat = bar === NB - 1 ? [0, 1, 2] : rhy[bar >= Math.ceil(NB / 2) ? 1 : 0];
      pat.forEach(function (b, j) {
        var step = Math.floor(r() * 5) - 2; pos += step;
        if (j === 0 || r() < .45) { var near = tones.map(function (x) { return x + 7 * Math.round((pos - x) / 7); }); pos = near.reduce(function (p, q) { return Math.abs(q - pos) < Math.abs(p - pos) ? q : p; }); }
        pos = Math.max(-1, Math.min(10, pos));
        var nb = j + 1 < pat.length ? pat[j + 1] : 4, dur = (nb - b) * .92;
        if (bar === NB - 1 && j === pat.length - 1) { pos = 7; dur = 4 - b + 1.5; }
        out.push([t0 + b, dur, hz(deg(pos, 1)), S0.lead, S0.lead === 'saw' ? .09 : .14, d.el === 'water' ? 2 : 1]);
      });
    }
    // 結尾：主和弦長音＋鈴聲
    var te = (NB - 1) * 4 + 2;
    [0, 2, 4].forEach(function (n) { out.push([te, 3.5, hz(deg(n, 0)), 'pad', .06, 1]); });
    out.push([te, 3, hz(deg(7, 1)), 'bell', .08, 2]);
    out.sort(function (a, b) { return a[0] - b[0]; });
    return { ev: out, spb: 60 / bpm, name: S0.name, bpm: bpm, beats: NB * 4, secs: Math.round(NB * 4 * 60 / bpm * 10) / 10 };
  }
  function tick() {
    var ahead = ctx.currentTime + .35;
    while (true) {
      var e = ev[idx], t = loopStart + e[0] * spb;
      if (t > ahead) break;
      if (t >= ctx.currentTime - .05) voice(t, e[2], e[1] * spb, e[3], e[4], e[5]);
      idx++;
      if (idx >= ev.length) { clearInterval(timer); timer = null; var left = loopStart + loopBeats * spb - ctx.currentTime + 2.2; endT = setTimeout(function () { api.stop(); }, left * 1000); return; }
    }
  }
  var api = {
    muted: (function () { try { return localStorage.getItem('zodiac_cg_music') === 'off'; } catch (e) { return false; } })(),
    current: function () { return cur; },
    info: function (d) { var m = compose(d); return { name: m.name, bpm: m.bpm, secs: m.secs }; },
    play: function (d) {
      if (api.muted || !init()) return;
      if (cur === d.id && (timer || endT)) return;
      api.stop(true);
      if (window.StarAudio) window.StarAudio.focus('card-theme', true);
      var m = compose(d); ev = m.ev; spb = m.spb; loopBeats = m.beats; idx = 0; cur = d.id;
      if (ctx.state === 'suspended') ctx.resume();
      echo.delayTime.value = spb * .75;
      loopStart = ctx.currentTime + .12;
      master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime); master.gain.linearRampToValueAtTime(.5, ctx.currentTime + .8);
      timer = setInterval(tick, 90); tick();
      document.querySelectorAll('.cv-music').forEach(function (b) { b.classList.add('on'); });
    },
    stop: function (quick) {
      if (timer) { clearInterval(timer); timer = null; }
      if (endT) { clearTimeout(endT); endT = null; }
      if (ctx && master) { var t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + (quick ? .08 : .6)); }
      cur = null;
      if (window.StarAudio) window.StarAudio.focus('card-theme', false);
      document.querySelectorAll('.cv-music').forEach(function (b) { b.classList.remove('on'); });
    },
    duck: function () { } // 朗讀時的音量由 AM 自動處理
  };
  return api;
})();
CG.music = function (cid) {
  if (CardMusic.current() === cid) { CardMusic.muted = true; CardMusic.stop(true); }
  else { CardMusic.muted = false; CardMusic.play(cardDef(cid)); }
  try { localStorage.setItem('zodiac_cg_music', CardMusic.muted ? 'off' : 'on'); } catch (e) { }
};
/* ---------- 角色配音（瀏覽器語音合成：英文台詞＋中英字幕） ---------- */
var CardVoice = (function () {
  var KEY = 'zodiac_cg_voice', lastGreet = { id: 0, t: 0 }, pokeN = {};
  var ELN = { fire: 'fire', water: 'water', wood: 'the forest', light: 'light', dark: 'shadow' };
  var ELZ = { fire: '火焰', water: '流水', wood: '森林', light: '星光', dark: '暗影' };
  var JOB = {
    騎士: ['I am the {en}. My shield is yours.', '我是{zh}，我的盾就是你的盾。'],
    戰士: ['{en}, ready for battle!', '{zh}，隨時準備出擊！'],
    法師: ['Words are magic. Let\'s learn together!', '文字就是魔法，我們一起學習吧！'],
    學者: ['Every new word is a little star. Let\'s collect them!', '每個新單字都是一顆小星星，一起收集吧！'],
    祭司: ['May the light guide your studies.', '願光芒指引你的學習之路。'],
    刺客: ['Quick and quiet... just like learning new words.', '又快又安靜……就像偷偷學會新單字一樣。'],
    弓箭手: ['Aim high, and never give up!', '目標放高，永不放棄！'],
    元素使: ['Feel the power of {el}!', '感受{elz}的力量吧！'],
    守護者: ['I will protect you on your journey.', '我會守護你的旅程。'],
    召喚師: ['Together, we can call the stars.', '只要在一起，我們就能召喚星辰。']
  };
  var RACE_POKE = {
    獸族: [['Hey, that tickles!', '嘿，好癢喔！'], ['Pat me again!', '再摸摸我嘛！']],
    幻獸族: [['Hehe, do you want to fly with me?', '嘻嘻，要跟我一起飛嗎？'], ['Hey, that tickles!', '嘿，好癢喔！']],
    龍族: [['Do not wake the dragon... unless you study first.', '別吵醒巨龍……除非你先念完書。'], ['A dragon never forgets a word. Can you?', '巨龍從不忘記單字，你也可以嗎？']],
    魔族: [['Ha! You are brave to touch me.', '哈！敢碰我，你膽子不小。'], ['Darkness is just a lesson you have not learned yet.', '黑暗只是你還沒學會的一課。']],
    神族: [['Patience, young one. Knowledge takes time.', '耐心點，孩子，知識需要時間。']],
    星靈族: [['Twinkle, twinkle! Did you see me shine?', '閃閃亮亮！你看到我在發光嗎？']],
    元素族: [['Whoosh! I can not stay still!', '咻！我一刻也停不下來！']],
    妖精族: [['Hehe, you found me!', '嘻嘻，被你找到了！']]
  };
  var CUSTOM = {
    49: { greet: ['Under the moon, every wish can come true.', '在月光下，每個願望都能實現。'],
          poke: [['Nine tails, one heart... do you like stories?', '九條尾巴，一顆心……你喜歡聽故事嗎？'], ['Shh... the moon is listening.', '噓……月亮正在聽呢。']],
          summon: ['The moon brought me to you. Shall we begin?', '是月亮帶我來到你身邊的，我們開始吧？'] },
    20: { greet: ['You are not alone. The sea is with you.', '你並不孤單，大海與你同在。'],
          poke: [['Listen... can you hear the waves? They say "Keep going."', '聽……你聽見海浪了嗎？它們在說「繼續前進」。'], ['Even the deepest sea has a shore. Never give up.', '再深的海也有岸，永遠別放棄。']],
          summon: ['From the deep ocean, I have come to guide you home.', '我從深海而來，引領你回家。'] },
    9: { greet: ['Even if you fall, rise again like fire!', '就算跌倒，也要像火焰一樣再次升起！'],
         poke: [['My feathers are warm, aren\'t they?', '我的羽毛很溫暖吧？'], ['Burn bright, little one!', '小傢伙，燃燒得更耀眼吧！']],
         summon: ['From the ashes, I rise for you!', '我從灰燼中為你重生！'] }
  };
  /* 各階段（N/R/SR/SSR）召喚台詞：階段越高句子越難 */
  var TIER_LINES = {
    21: [['Nice to meet you! I\'m the Forest Fawn.', '很高興認識你！我是森林小鹿。'], ['Let\'s explore the forest together!', '讓我們一起探索森林吧！'], ['I\'ll protect our forest with my magic.', '我會用魔法守護我們的森林。'], ['With the power of nature, we\'ll overcome every challenge!', '藉由大自然的力量，我們將克服每一項挑戰！']],
    12: [['Hello! I\'m your new friend.', '你好！我是你的新朋友。'], ['Let\'s make some ice magic!', '讓我們施展冰雪魔法吧！'], ['My crystal power will protect you.', '我的水晶力量將會保護你。'], ['The power of eternal frost is on our side!', '永恆冰霜的力量與我們同在！']],
    31: [['Hello! I\'m the Star Elf.', '你好！我是星光精靈。'], ['Follow the stars with me!', '跟著我一起追尋星星吧！'], ['May the starlight guide your way.', '願星光指引你的道路。'], ['Together, we\'ll illuminate the entire universe!', '讓我們一起照亮整個宇宙！']],
    49: [['Nice to meet you, adventurer.', '很高興認識你，冒險者。'], ['The moon is beautiful tonight.', '今晚的月亮真美。'], ['Let the moonlight protect your dreams.', '讓月光守護你的夢想。'], ['By the power of the moon, I shall stand beside you.', '憑藉月亮的力量，我將與你並肩同行。']]
  };
  var KIND_LINES = {
    dup: [['Hello again! I grow stronger with you.', '又見面了！和你在一起我變得更強了。'], ['We meet again! Let\'s keep learning together.', '我們又見面了！一起繼續學習吧！'], ['I\'m back, and I\'m ready for a new adventure!', '我回來了，準備好迎接新的冒險！']],
    evolve: [['I evolved! Thank you for believing in me.', '我進化了！謝謝你相信我。'], ['I feel a new power inside my heart!', '我感覺到心中湧出新的力量！'], ['Look! I\'m stronger than ever!', '你看！我比以前更強了！']],
    win: [['We did it! Great teamwork!', '我們成功了！合作得真好！'], ['Victory! Your English is getting better!', '勝利！你的英文越來越好了！'], ['Well done! Let\'s learn a new word next time.', '做得好！下次一起學新單字吧！']]
  };
  var LOW = /龍族|魔族/, HIGH = /星靈族|元素族|妖精族|星座族/;
  function fill(p, d) {
    var r = function (s) { return s.replace(/\{en\}/g, d.en).replace(/\{zh\}/g, d.zh).replace(/\{el\}/g, ELN[d.el]).replace(/\{elz\}/g, ELZ[d.el]).replace(/\{word\}/g, d.word); };
    return [r(p[0]), r(p[1])];
  }
  function lines(d, kind, tier) {
    var c = CUSTOM[d.id] || {};
    if (kind === 'summon' && tier != null && TIER_LINES[d.id]) return TIER_LINES[d.id][Math.max(0, Math.min(3, tier))];
    if (KIND_LINES[kind]) return fill(KIND_LINES[kind][d.id % KIND_LINES[kind].length], d);
    if (kind === 'greet') return fill(c.greet || JOB[d.job] || ['Hello! I am the {en}.', '你好！我是{zh}。'], d);
    if (kind === 'summon') return fill(c.summon || (d.rar === 'SSR' ? ['Finally, we meet! I am the {en}.', '終於見面了！我是{zh}。'] : d.rar === 'SR' ? ['The {en} has arrived!', '{zh}登場！'] : ['Nice to meet you! I\'m the {en}.', '很高興認識你！我是{zh}。']), d);
    var pool = (c.poke || RACE_POKE[d.race] || []).concat([['Today\'s word is {word}. Say it with me: {word}!', '今天的單字是 {word}，跟我一起念：{word}！']]);
    var n = pokeN[d.id] = ((pokeN[d.id] || 0) + 1) % pool.length;
    return fill(pool[n], d);
  }
  /* 角色聲線分類：child 童聲／male 男聲／female 女聲 */
  function cat(d) {
    if (d.id === 49 || d.id === 9) return 'female';
    if (d.id === 20) return 'male';
    if (HIGH.test(d.race) || (/獸族/.test(d.race) && (d.rar === 'N' || d.rar === 'R'))) return 'child';
    return (/騎士|戰士|守護者/.test(d.job) || LOW.test(d.race)) ? 'male' : 'female';
  }
  function params(d) {
    var p = 1, r = 1, c = cat(d);
    if (LOW.test(d.race)) { p = 0.7; r = 0.9; }
    else if (d.race === '神族') { p = 0.92; r = 0.88; }
    else if (c === 'child') { p = 1.25; r = 1.05; }
    else if (/獸族/.test(d.race)) { p = 1.15; r = 1.05; }
    if (d.id === 49) { p = 1.05; r = 0.9; }
    if (d.id === 20) { p = 0.7; r = 0.85; }
    if (d.id === 9) { p = 1.08; r = 1; }
    p += ((d.id * 37) % 7 - 3) * 0.025; r += ((d.id * 13) % 5 - 2) * 0.03; // 同類角色也略有不同（音高＋語速）
    return { pitch: Math.max(0.1, Math.min(2, p)), rate: r, cat: c };
  }
  var FEM = /female|aria|jenny|\bana\b|michelle|emma|ava|sonia|libby|maisie|natasha|clara|neerja|molly|emily|leah|luna|\byan\b|rosa|zira|susan|hazel|samantha|karen|victoria|elizabeth|nancy|sara|jane|amber|ashley|cora|monica|aoife|catherine|imani|ezinne/i;
  var MAL = /male|guy|christopher|eric|roger|steffan|andrew|brian|ryan|thomas|william|liam|connor|mitchell|prabhat|\bsam\b|wayne|davis|tony|jason|mark|david|george|james|ken|chilemba|abeo|elimu|luke|duncan|kenneth/i;
  var KID = /\bana\b|maisie/i, NAT = /natural|neural|online/i;
  var rankCache = null;
  function rankOf(d) { // 同類角色依序分配不同聲音
    if (!rankCache) { rankCache = {}; var cnt = {}; CARDS.slice().sort(function (a, b) { return ({ SSR: 0, SR: 1, R: 2, N: 3 })[a.rar] - ({ SSR: 0, SR: 1, R: 2, N: 3 })[b.rar] || a.id - b.id; }).forEach(function (x) { var c = cat(x); cnt[c] = cnt[c] || 0; rankCache[x.id] = cnt[c]++; }); }
    return rankCache[d.id] || 0;
  }
  function voicePool(c) {
    var vs = (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter(function (v) { return /^en/i.test(v.lang); });
    var gen = function (v) { return KID.test(v.name) ? 'child' : FEM.test(v.name) ? 'female' : MAL.test(v.name) ? 'male' : ''; };
    var nat = vs.filter(function (v) { return NAT.test(v.name); }), base = nat.length >= 4 ? nat : vs;
    var pool = base.filter(function (v) { return gen(v) === c; });
    if (c === 'child') pool = pool.concat(base.filter(function (v) { return gen(v) === 'female'; })); // 童聲不足時用女聲＋高音
    if (!pool.length) pool = base.filter(function (v) { return gen(v) === (c === 'male' ? 'male' : 'female'); });
    if (!pool.length) pool = vs;
    pool.sort(function (a, b) { return (/en-US/i.test(b.lang) - /en-US/i.test(a.lang)) || (a.name < b.name ? -1 : 1); });
    return { pool: pool, natural: base === nat };
  }
  function pickVoice(d, pr) {
    var vp = voicePool(pr.cat); if (!vp.pool.length) return null;
    var v = vp.pool[rankOf(d) % vp.pool.length];
    if (vp.natural) pr.pitch = 1 + (pr.pitch - 1) * 0.5; // AI 自然語音音高微調即可，保持好聽
    return v;
  }
  if (window.speechSynthesis) try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = function () { }; } catch (e) { }
  function bubble(host, ln) {
    if (!host) return null;
    if (host.matches('.cv-art')) host = host.parentElement;
    var quote=host.querySelector('.pr-quote');
    if(quote){quote.dataset.length=ln[0].length>90?'xl':ln[0].length>58?'long':'normal';quote.querySelector('b').textContent=ln[0];quote.querySelector('small').textContent=ln[1]||'';return null;}
    var old = host.querySelector('.cv-bubble'); if (old) old.remove();
    var b = document.createElement('div'); b.className = 'cv-bubble';
    b.innerHTML = '<b>' + esc(ln[0]) + '</b><small>' + esc(ln[1]) + '</small>';
    host.appendChild(b);
    return b;
  }
  var api = {
    muted: (function () { try { return localStorage.getItem(KEY) === '0'; } catch (e) { return false; } })(),
    lines: lines,
    speak: function (d, text, o) { // 任意英文句子用角色聲音唸：可慢速、逐字標示
      o = o || {}; if (api.muted && !o.force) return;
      try {
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text), pr = params(d), v = pickVoice(d, pr);
        u.lang = 'en-US'; if (v) u.voice = v; u.pitch = pr.pitch; u.rate = pr.rate * (o.slow ? .62 : 1);
        CardMusic.duck(true); Sfx.duck(true);
        u.onstart = function () { if (o.onstart) o.onstart(); };
        u.onboundary = function (e) { if (e.name === 'word' && o.onword) o.onword(e.charIndex); };
        u.onend = u.onerror = function () { CardMusic.duck(false); Sfx.duck(false); if (o.onend) o.onend(); };
        speechSynthesis.speak(u);
      } catch (e) { if (o.onend) o.onend(); }
    },
    say: function (d, kind, host, force, tier) {
      var ln = lines(d, kind, tier), b = bubble(host, ln), done = false;
      var end = function () { if (done) return; done = true; CardMusic.duck(false); Sfx.duck(false); if (b) { b.classList.add('out'); setTimeout(function () { b.remove(); }, 600); } };
      if (api.muted && !force) { setTimeout(end, 3200); return; }
      try {
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(ln[0]), pr = params(d), v = pickVoice(d, pr);
        u.lang = 'en-US'; if (v) u.voice = v; u.pitch = pr.pitch; u.rate = pr.rate;
        CardMusic.duck(true); Sfx.duck(true);
        u.onend = u.onerror = function () { setTimeout(end, 900); };
        speechSynthesis.speak(u);
        setTimeout(end, 9000); // 保險：語音沒回應時字幕也會消失
      } catch (e) { setTimeout(end, 3200); }
    },
    greet: function (d, host) {
      var now = Date.now();
      if (lastGreet.id === d.id && now - lastGreet.t < 60000) return; // 鎖定／支援隊重新開啟時不重複打招呼
      lastGreet = { id: d.id, t: now };
      setTimeout(function () { if (host && host.isConnected) api.say(d, 'greet', host); }, 900);
    }
  };
  return api;
})();
CG.voiceToggle = function (btn) {
  CardVoice.muted = !CardVoice.muted;
  try { localStorage.setItem('zodiac_cg_voice', CardVoice.muted ? '0' : '1'); } catch (e) { }
  if (CardVoice.muted) try { speechSynthesis.cancel(); } catch (e) { }
  if (btn) { btn.classList.toggle('off', CardVoice.muted); btn.textContent = CardVoice.muted ? '🔇' : '🗣️'; }
};
CG.talk = function (cid, kind) {
  var host = document.querySelector('.cv-ov .cv-art');
  CardVoice.say(cardDef(cid), kind || 'poke', host, true);
};
// Keep the original art, voice, tier and inventory controls live in the profile.
function applyProfileArt(ov,d,st){
  const one=s=>ov.querySelector(s);
  const stars=one('.pr-level>div>div');
  stars.className='pr-stars';
  stars.innerHTML=starsHtml(st.stars);
  one('.pr-sk .row').style.setProperty('--skill',cssUrl('assets/battle/badge-'+d.el+'.png'));
}
function layoutProfile(ov,d,inst,st){
  const find=selector=>ov.querySelector(selector);
  const side=find('.cv-side'), skills=find('.cv-skills'), tiers=find('.cv-tiers');
  const music=find('.cv-music'), details=find('.cv-box'), actions=find('.cv-acts');
  const rarity=inst?curRar(inst):d.rar;
  const level=inst?.lv||1, xp=inst?.xp||0, need=XP_NEED(level);
  const bonus=(inst?.enh||0)+(inst?.lim||0)*5;
  const keys=['exp_s','exp_m','exp_l','enh'].concat(d.rar==='SSR'?['lim']:[]);
  const selected={};
  find('.cv').insertAdjacentHTML('beforeend','<img class="profile-frame" alt="" src="assets/cg/frame3-'+rarity.toLowerCase()+'.png">');
  const quote=document.createElement('div');
  quote.className='pr-quote';
  const say=document.createElement('button');say.textContent='🔊';say.setAttribute('aria-label','朗讀角色例句');say.onclick=()=>CG.talk(d.id);
  const words=document.createElement('div');const english=document.createElement('b');const line=CardVoice.lines(d,'greet');english.textContent=line[0];quote.dataset.length=line[0].length>90?'xl':line[0].length>58?'long':'normal';words.append(english);
  const meaning=document.createElement('small');meaning.textContent=line[1]||'';words.append(meaning);quote.append(say,words);
  find('.cv').append(quote);
  find('.cv').insertAdjacentHTML('beforeend','<div class="pr-portrait-stars">'+starsHtml(st.stars)+'</div>');
  const crown=find('.profile-frame').cloneNode();
  crown.classList.add('profile-crown');
  if(/^ssr/i.test(rarity))crown.src='assets/cg/frame3-ssr-crest.png?v=2'; // SSR 徽章：拿掉上方的大紫鑽
  find('.profile-frame').src='assets/forge/frame-gold.png';
  find('.cv').append(crown);
  find('.cv-code').prepend('編號　');
  find('.cv-power .ico').textContent='⚔';
  find('.cv-rar').textContent=rarity;
  find('.cv-chips').remove();
  side.insertAdjacentHTML('beforeend',`
    <nav class="pr-tabs">${['ⓘ 基本資料','♨ 技能','★ 昇華','♢ 進化'].map(t=>'<button>'+t+'</button>').join('')}</nav>
    <div class="pr-identity">
      <div class="pr-tiers"></div>
      <div class="pr-type"><span>類型</span>${d.job}<span>種族</span>${d.race}<span>屬性</span>${ELEMENTS[d.el].name}屬性</div>
    </div>
    <div class="pr-body">
      <section class="pr-base">
        <div class="pr-level"><div>Lv.${level} <small>/ ${st.cap}</small><div>${'★'.repeat(Math.min(STAR_TOP, st.stars))}</div></div>
          <div>${inst?'':'圖鑑預覽　'}EXP ${xp} / ${need}<div class="pr-track"><i style="width:${Math.min(100,xp/need*100)}%"></i></div></div>
        </div>
        <div class="pr-numbers">
          <div><strong>基礎屬性</strong><div>💗 生命 HP <b>${fmt(st.hp)}</b></div><div>⚔ 攻擊 ATK <b>${fmt(st.atk)}</b></div><div>✚ 回復 REC <b>${fmt(st.rec)}</b></div></div>
          <div><strong>強化加成</strong><em>+${bonus}%</em>攻擊・生命・回復</div>
        </div>
      </section>
      <section class="pr-sk"><strong>技能資訊</strong></section>
      <section class="pr-mat"><strong>強化素材</strong><div>${keys.map(k=>`<button data-mat="${k}" title="${ITEMS[k].zh} · ${ITEMS[k].desc}" aria-pressed="false" ${inst&&itemCnt(k)?'':'disabled'}><img src="${itemFace(k)}" alt="${ITEMS[k].zh}">×${itemCnt(k)}</button>`).join('')}</div></section>
      <section class="pr-extra"></section>
      <section class="pr-path"><strong>昇華挑戰<button type="button" class="pr-asc-help" aria-label="昇華說明" title="昇華說明">？</button></strong>${['單字','拼字','朗讀','文法'].map((t,i)=>'<p>'+('ⅠⅡⅢⅣ'[i])+'　'+t+'　'+(i<(inst?.asc||0)?'已完成':'◇')+'</p>').join('')}<button class="pr-asc-go" ${!inst||inst.asc>=4?'disabled':''}>開始昇華</button></section>
      <section class="pr-path"><strong>進化路線</strong><p>${evoPathArr(d).map(i=>i===st.stage?'<b>★ '+STAGE_RAR[i]+'</b>':STAGE_RAR[i]).join(' → ')||'無'}</p>
        <p>目前稀有度：${STAGE_RAR[st.stage]}　最高稀有度：${STAGE_RAR[evoCapOf(d)]}</p>
        <p>${nativeSSR(d)?'原生傳說角色・已達最高稀有度，星數最高可升到 '+st.starMax+' 星':st.stage>=evoCapOf(d)?'已達最終進化階段，星數最高可升到 '+st.starMax+' 星':'升滿 '+st.starMax+' 星後，可前往進化頁查看所需素材。'}</p><p>取得方式　${d.get}</p></section>
    </div>
    <div class="pr-footer"><button ${!inst||st.stage>=evoCapOf(d)?'disabled':''}>前往進化</button><button ${inst?'':'disabled'}>強化</button><button>重置</button></div>`);
  find('.pr-tiers').append(tiers||Object.assign(document.createElement('img'),{src:faceOf(d,st.stage)}));
  find('.pr-sk').append(skills);
  find('.pr-sk').insertAdjacentHTML('beforeend',starAbHtml(inst||{cid:d.id},st.stars));
  find('.pr-extra').append(music,details,actions);
  if(d.id===47)find('.cv-art').classList.add('abyss-beast');
  applyProfileArt(ov,d,st);
  const reader=document.createElement('div');
  reader.className='pr-reader';
  reader.tabIndex=0;
  reader.setAttribute('aria-label','角色資料內容');
  find('.pr-footer').before(reader);
  reader.append(find('.pr-identity'),find('.pr-body'));
  const sizes=document.createElement('div');
  sizes.className='pr-sizes';
  sizes.setAttribute('role','group');
  sizes.setAttribute('aria-label','文字大小');
  sizes.innerHTML='<span>字級</span>'+['標準','大字','特大'].map(label=>'<button type="button">'+label+'</button>').join('');
  reader.before(sizes);
  if(cardSheets.has(d.zh)){
    find('.cv-art').classList.add(cardSheets.get(d.zh).key);
    sheetPicker(ov,inst,d);
  }
  const sizeButtons=Array.from(sizes.querySelectorAll('button'));
  function setSize(i){
    side.dataset.size=['normal','large','xl'][i];
    sizeButtons.forEach((button,j)=>button.setAttribute('aria-pressed',i===j));
  }
  let size=0;
  try{
    const saved=localStorage.getItem('cg.profile.font');
    if(['0','1','2'].includes(saved))size=Number(saved);
  }catch{}
  setSize(size);
  sizeButtons.forEach((button,i)=>button.onclick=()=>{
    const anchor=Array.from(reader.querySelectorAll('.pr-identity, .pr-base, .pr-sk .row, .pr-mat, .pr-extra, .pr-path')).find(el=>el.getBoundingClientRect().bottom>reader.getBoundingClientRect().top);
    const top=anchor?.getBoundingClientRect().top;
    setSize(i);
    if(anchor)reader.scrollTop+=anchor.getBoundingClientRect().top-top;
    try{localStorage.setItem('cg.profile.font',String(i))}catch{}
  });
  const tabs=Array.from(ov.querySelectorAll('.pr-tabs button'));
  function show(i){
    tabs.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    const body=find('.pr-body');
    const visible=[[0],[1,2,3],[4],[5]][i];
    Array.from(body.children).forEach((el,j)=>el.hidden=!visible.includes(j));
    find('.pr-identity').hidden=i!==0;
    reader.scrollTop=0;
  }
  tabs.forEach((b,i)=>b.onclick=()=>show(i));
  show(0);
  const mats=ov.querySelectorAll('[data-mat]');
  mats.forEach(b=>b.onclick=()=>{
    const k=b.dataset.mat;
    selected[k]=!selected[k];
    b.setAttribute('aria-pressed',selected[k]);
  });
  function leave(){CardMusic.stop();closeInfo()}
  const fit=()=>{const scale=Math.min(innerWidth/1672,innerHeight/941);find('.cv-wrap').style.transform='translate(-50%,-50%) scale('+scale+')'};
  fit();const observer=new ResizeObserver(fit);observer.observe(document.documentElement);
  const cleanup=new MutationObserver(()=>{if(!ov.isConnected){observer.disconnect();cleanup.disconnect()}});cleanup.observe(document.body,{childList:true});
  reader.scrollTop=0;
  const [evolve,enhance,reset]=find('.pr-footer').children;
  evolve.onclick=()=>{leave();fgSel={};CG.evoView(inst.uid)};
  enhance.onclick=()=>{
    leave();pwUid=inst.uid;fgSel={};CG.go('power');
    keys.filter(k=>selected[k]).forEach(k=>CG.fgAdd(k,1));
  };
  reset.title='清除素材選擇並還原立繪';
  reset.onclick=()=>{
    mats.forEach(b=>{selected[b.dataset.mat]=false;b.setAttribute('aria-pressed','false')});
    find('.cv-art > img').src=faceOf(d,st.stage);
    if(tiers)tiers.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.querySelector('img').getAttribute('src')===faceOf(d,st.stage)));
    show(0);
  };
  find('.pr-asc-go').onclick=()=>{leave();CG.ascQuiz(inst.uid)};
  find('.pr-asc-help').onclick=e=>{e.stopPropagation();CG.ascHelp(inst?inst.uid:null,d.id)};
}

CG.cardInfo = function (cid, uid) {
  var d = cardDef(cid), inst = uid ? findInst(uid) : null;
  markCardSeen(inst);
  var st = instStats(inst || { cid: d.id, stage: RARITY[d.rar].init, lv: 1, asc: 0 });
  var power = cardPower(inst || { cid: d.id, stage: RARITY[d.rar].init, lv: 1 });
  var code = d.rar + '-' + ('00' + d.id).slice(-3), mi = CardMusic.info(d);
  var q = function (s) { return esc(String(s).replace(/'/g, "\\'")); };
  var xpNeed = inst ? XP_NEED(inst.lv) : 0;
  var ov = document.createElement('div');
  ov.className = 'ci-ov cv-ov';
  ov.innerHTML = '<div class="cv-wrap" role="dialog" aria-label="' + esc(d.zh) + '">' +
    '<button class="ci-x" aria-label="關閉">✕</button>' +
    '<article class="cv r-' + d.rar + ' el-' + d.el + (d.fx ? ' has-fx fxc-' + d.fx : '') + '">' +
      '<div class="cv-art" onclick="if(!event.target.closest(\'.cv-vt\'))CG.talk(' + d.id + ')" title="點我說話"><button class="cv-vt' + (CardVoice.muted ? ' off' : '') + '" onclick="CG.voiceToggle(this)" title="角色配音 開／關" aria-label="角色配音開關">' + (CardVoice.muted ? '🔇' : '🗣️') + '</button><img class="' + (d.art ? 'full' : 'baked') + '" src="' + faceOf(d, st.stage) + '" alt="">' +
        '<i class="sp s1">✦</i><i class="sp s2">✧</i><i class="sp s3">✦</i>' + fxHtml(d) + '</div>' +
      '<div class="cv-rar">' + d.rar + '</div>' +
      '<div class="cv-cost"><b>' + st.stars + '</b><small>★</small></div>' +
      '<img class="cv-el" src="assets/battle/badge-' + d.el + '.png" alt="' + ELEMENTS[d.el].name + '屬性">' +
      '<div class="cv-name"><i>✦</i><span><b>' + esc(d.zh) + '</b><small>' + esc(d.en) + '</small></span><i>✦</i></div>' +
      '<div class="cv-skills">' +
        '<div class="row"><em class="tag a">主動</em><span class="cd">' + (inst ? skillCd(inst) : d.cd) + '</span><b>' + d.skill.name + '</b><p>' + d.skill.desc + (skMaxOf(d) ? '<br><small>技能 Lv.' + (inst ? skillLv(inst) : 1) + '／' + skMaxOf(d) + '：每完成一次昇華技能 +1 級、CD −1（CD ' + d.cd + ' → ' + cdMinOf(d) + '），技能效果也會變強' + (inst && skillLvTxt(d, skillLv(inst)) ? '<br>目前加成：' + skillLvTxt(d, skillLv(inst)) : '<br>Lv.5 時：' + skillLvTxt(d, 5)) + '</small>' : '') + '</p></div>' +
        (d.vocab ? '<div class="row"><em class="tag v">單字</em><span class="cd">' + d.vocab.uses + '</span><b>' + esc(d.vocab.name) + '</b><p>' + esc(vocabDesc(d.vocab)) + '（單字冒險每場 ' + d.vocab.uses + ' 次）</p></div>' : '') +
        '<div class="row"><em class="tag l">隊長</em><span class="ic">★</span><b>' + d.lead.name + '</b><p>' + d.lead.desc + '</p></div>' +
        '<div class="row"><em class="tag e">英文</em><button class="ic cv-say" onclick="CG.speak(\'' + q(d.word) + '\')" aria-label="唸單字">🔊</button><b class="en">' + esc(d.word) + '</b>' +
          '<p class="sen">' + esc(d.sentence) + ' <button class="cv-say2" onclick="CG.speak(\'' + q(d.sentence) + '\')" aria-label="唸例句">🔊</button></p></div>' +
      '</div>' +
      '<div class="cv-power"><span class="ico">✦</span><b>' + fmt(power) + '</b><small>戰力</small></div>' +
      '<div class="cv-stats"><span><i>❤</i>HP<b>' + fmt(st.hp) + '</b></span><span><i>⚔</i>ATK<b>' + fmt(st.atk) + '</b></span><span><i>✚</i>REC<b>' + fmt(st.rec) + '</b></span></div>' +
      '<div class="cv-code">' + code + '</div>' +
    '</article>' +
    '<aside class="cv-side">' +
      '<div class="cv-sh">角色資料</div>' +
      '<button class="cv-music" onclick="CG.music(' + d.id + ')" title="播放／暫停主題曲"><span class="eq"><i></i><i></i><i></i><i></i></span><span class="tx"><small>♪ 角色主題曲</small><b>' + esc(d.zh) + '・' + mi.name + '</b></span><span class="len">' + Math.round(mi.secs) + ' 秒</span><span class="pp"></span></button>' +
      '<div class="cv-tiers" aria-label="進化階段">' + ['N','R','SR','SSR'].map(function(t,i){
        var available=i>=RARITY[d.rar].init&&i<=evoCapOf(d), open=available&&i<=st.stage, peek=!available&&!!(d.tiers&&d.tiers[i]); // peek：不在進化路線但有專屬立繪，照樣顯示可欣賞
        var see=open||peek; return '<button type="button" class="'+(i===st.stage?'on':'')+(see?'':' lock')+(peek?' peek':'')+'" '+(see?'':'disabled')+' onclick="CG.tierView(this,'+d.id+','+i+',1)" title="'+t+(available?(open?' 已解鎖':' 尚未解鎖'):' 不在此角色進化路線'+(peek?'（立繪可欣賞）':''))+'"><img src="'+faceOf(d,i)+'" alt=""><b>'+t+'</b>'+(see?'':'<i>🔒</i>')+'</button>';
      }).join('')+'</div>' +
      '<div class="cv-chips"><span class="el">' + ELEMENTS[d.el].orb + ' ' + ELEMENTS[d.el].name + '屬性</span><span>' + d.race + '</span><span>' + d.job + '</span></div>' +
      '<div class="cv-box grow" style="--emb:' + cssUrl('assets/battle/badge-' + d.el + '.png') + '">' +
        (inst ? '<div class="kv"><span>等級</span><b>Lv.' + inst.lv + '<small> / ' + st.cap + '</small></b></div>' +
            '<div class="xp"><i style="width:' + Math.min(100, inst.xp / xpNeed * 100) + '%"></i></div><small class="xpt">經驗 ' + fmt(inst.xp) + ' / ' + fmt(xpNeed) + '</small>'
          : '<div class="kv"><span>狀態</span><b class="no">尚未取得</b></div><small class="xpt">卡面數值為 Lv.1 基礎數值</small>') +
        '<div class="kv"><span>昇華</span><b class="asc">' + [1, 2, 3, 4].map(function (n) { return '<i class="' + (inst && inst.asc >= n ? 'on' : '') + '">◆</i>'; }).join('') + '<small>' + (inst ? inst.asc : 0) + ' / 4</small></b></div>' +
        (inst ? '<div class="kv"><span>強化</span><b class="asc">+' + ((inst.enh || 0) + (inst.lim || 0) * 5) + '%<small> 攻擊・生命・回復</small></b></div>' + itemUseHtml(inst, d) : '') +
        '<hr><div class="kv top"><span>取得</span><p>' + d.get + '</p></div>' +
        '<hr><div class="story"><span>📜 故事</span><p>' + d.story + '</p></div>' +
      '</div>' +
      '<div class="cv-acts' + (inst ? '' : ' one') + '"><button class="ci-btn" onclick="CG.talk(' + d.id + ')">🗣️ 說話</button>' +
        (inst ? '<button class="ci-btn" onclick="CG.lock(\'' + uid + '\')">' + (inst.locked ? '🔓 解鎖' : '🔒 鎖定') + '</button>' +
          '<button class="ci-btn" onclick="CG.toggleSupport(\'' + uid + '\')">' + (S.support.indexOf(uid) >= 0 ? '📖 移出支援隊' : '📖 加入支援隊') + '</button>' : '') +
        '<button class="ci-btn gold ci-close">關閉</button></div>' +
    '</aside></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.ci-x, .ci-close')) { ov.remove(); try { speechSynthesis.cancel(); } catch (x) { } if (!document.querySelector('.cv-ov')) CardMusic.stop(); } });
  layoutProfile(ov,d,inst,st);
  document.body.appendChild(ov);
  // Opening a card keeps the continuous background track; its theme is opt-in.
  CardVoice.greet(d, ov.querySelector('.cv-art'));
  if (CardMusic.current() === d.id) ov.querySelector('.cv-music').classList.add('on');
};
function itemUseHtml(inst, d) {
  var ks = ['exp_s', 'exp_m', 'exp_l', 'enh'].concat(inst && inst.stage >= 3 ? ['lim'] : []);
  return '<div class="cv-items"><span>使用道具</span><div>' + ks.map(function (k) {
    var it = ITEMS[k], n = itemCnt(k);
    return '<button class="' + (n ? '' : 'off') + '" ' + (n ? '' : 'disabled ') + 'onclick="CG.useItem(\'' + inst.uid + '\',\'' + k + '\')" title="' + esc(it.desc) + '"><img src="' + itemFace(k) + '" alt=""><b>' + it.zh + '</b><small>×' + n + '</small></button>';
  }).join('') + '</div><small class="hint">升星道具在「強化」頁升星時使用；屬性、專屬素材在「進化」時使用</small></div>';
}
CG.useItem = function (uid, k) {
  var c = findInst(uid), d = cardDef(c.cid), it = ITEMS[k];
  if (!c || itemCnt(k) <= 0) return;
  if (it.exp) {
    var st = instStats(c); if (c.lv >= st.cap) return A.toast('已達等級上限，請先升星');
    c.xp += it.exp; while (c.lv < st.cap && c.xp >= XP_NEED(c.lv)) { c.xp -= XP_NEED(c.lv); c.lv++; }
    if (c.lv >= st.cap) c.xp = Math.min(c.xp, XP_NEED(c.lv));
    A.toast(d.zh + ' 獲得 ' + fmt(it.exp) + ' 經驗值，目前 Lv.' + c.lv);
  } else if (k === 'enh') { if ((c.enh || 0) >= enhCap(c)) return A.toast('強化加成已達上限 +' + enhCap(c) + '%'); c.enh = (c.enh || 0) + 1; A.toast('強化成功！攻擊・生命・回復 +1%'); }
  else if (k === 'lim') { if (c.stage < 3) return A.toast('限定強化素材只能用於 SSR 階段的卡片'); if ((c.lim || 0) >= 5) return A.toast('限定強化素材已用滿 5 次'); c.lim = (c.lim || 0) + 1; A.toast('限定強化成功！攻擊・生命 +5%'); }
  else return;
  S.items[k]--; save(); closeInfo(); render(); CG.cardInfo(c.cid, uid);
};
CG.itemBag = function () {
  var old = document.querySelector('.ib-ov'); if (old) old.remove();
  var ov = document.createElement('div'); ov.className = 'ci-ov ib-ov';
  if (!document.getElementById('ib-redesign-css')) { var st = document.createElement('style'); st.id = 'ib-redesign-css'; st.textContent = '.ib-redesign{width:min(1100px,94vw)}.ib-main{display:grid;grid-template-columns:170px 1fr 260px;gap:14px}.ib-tabs,.ib-grid,.ib-detail{background:rgba(35,12,78,.5);padding:10px;border-radius:12px}.ib-tab{display:block;width:100%;margin:4px 0;padding:9px;color:#fff;background:#32106b;border:1px solid #9b6bff;border-radius:8px}.ib-tab.on{background:#d88b25}.ib-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:9px}.ib-slot{min-height:88px;position:relative;background:#24104f;border:2px solid #7452bc;border-radius:10px}.ib-slot.on{border-color:#ffd34d}.ib-slot img{width:54px;height:54px;object-fit:contain}.ib-slot b{position:absolute;right:4px;bottom:3px;color:#ffe9a0}.ib-detail{text-align:center;color:#fff}.ib-detail>img{width:130px;height:130px;object-fit:contain}.ib-use,.ib-sort{padding:8px 16px;border-radius:8px;background:#e4a52e;color:#32104f;border:0;margin:5px}.ib-redesign footer{margin-top:12px;text-align:right;color:#ffe9a0}@media(max-width:800px){.ib-main{grid-template-columns:1fr}}'; document.head.appendChild(st); }
  ov.innerHTML = '<div class="pb ib" role="dialog" aria-label="道具背包"><button class="ci-x" aria-label="關閉">✕</button><header><b>🎒 道具背包</b><small>經驗書、強化素材可在卡片詳細資訊中使用；屬性、專屬素材與升星道具在「卡牌進化」中使用；戰鬥道具在單字冒險戰鬥的「背包」使用・同一道具最多 ' + ITEM_MAX + ' 個</small></header><div class="pb-list">' +
    ITEM_CATS.map(function (cat) {
      return '<h4>' + cat + '</h4>' + Object.keys(ITEMS).filter(function (k) { return ITEMS[k].cat === cat && (ITEMS[k].w > 0 || itemCnt(k) > 0); }).map(function (k) {
        var it = ITEMS[k];
        return '<div class="pb-row rr-' + it.rar + (itemCnt(k) ? '' : ' none') + '"><img src="' + itemFace(k) + '" alt=""><div class="tx"><b>' + it.zh + (it.lim ? ' <em class="lm">限定</em>' : '') + '</b><small>' + it.desc + (it.lim ? '・限定道具，活動期間限定取得' : '') + '</small><em>' + it.rar + '・' + it.en + '</em></div><span class="ib-n">×' + itemCnt(k) + '</span></div>';
      }).join('');
    }).join('') + '<h4>角色專屬素材</h4>' + (function () {
      var ids = Object.keys(S.inv.ex || {}).filter(function (id) { return exCnt(id) > 0; });
      if (!ids.length) return '<p class="ib-none">還沒有專屬素材。到各屬性關卡、素材關卡或 BOSS 關挑戰就有機會取得！</p>';
      return ids.map(function (id) {
        var d = cardDef(+id), m = exMat(d);
        return '<div class="pb-row rr-' + (m.boss ? 'SSR' : 'SR') + '">' + exIcon(d) + '<div class="tx"><b>' + m.zh + (m.boss ? ' <em class="lm">BOSS</em>' : '') + '</b><small>' + m.tip + '・來源：' + m.src + '</small><em>' + esc(m.en) + '</em></div><span class="ib-n">×' + exCnt(id) + '</span></div>';
      }).join('');
    })() + '</div></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.classList.contains('ci-x')) ov.remove(); });
  document.body.appendChild(ov);
};
// Redesigned backpack UI: mockup layout — left category tabs, floating icon grid, ornate detail panel.
CG.itemBag = function () {
  if (!S.inv || S.user !== A.user()) load();
  var style = document.getElementById('bag-reference-style');
  if (!style) { style = document.createElement('style'); style.id = 'bag-reference-style'; document.head.appendChild(style); }
  style.textContent = `.ib-ov{background:linear-gradient(#24113399,#24113399),url('assets/library-hall.jpg') center/cover!important;padding:3vh 3vw;box-sizing:border-box}
.ib-redesign{width:min(1500px,96vw)!important;max-height:95vh;overflow:auto;background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important;color:#381347}
.ib-top{display:flex;align-items:center;gap:16px;padding:2px 60px 16px 8px;position:relative}
.ib-back{padding:10px 20px;border-radius:99px;border:2px solid #8a5ab8;background:linear-gradient(#5a2a90,#3d145c);color:#fff;font-size:18px;font-weight:900;cursor:pointer;font-family:inherit}
.ib-title{margin:0;display:flex;align-items:center;gap:10px;color:#fff;font-size:34px;font-weight:900;text-shadow:0 2px 0 #5c2a8a,0 3px 10px #1a0630;flex:none}
.ib-title img{width:52px;height:52px;object-fit:contain;filter:drop-shadow(0 3px 6px #00000066)}
.ib-res{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;margin-left:auto}
.ib-res span{display:flex;align-items:center;gap:7px;padding:7px 14px;border-radius:99px;background:linear-gradient(#4a1a72,#2a0a4a);border:2px solid #c9a4ff;color:#fff;font-size:14px;font-weight:800}
.ib-res img{width:24px;height:24px;object-fit:contain}
.ib-res b{color:#ffe9a0;font-size:17px}
.ib-redesign .ci-x{position:absolute;top:50%;right:2px;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;border:3px solid #c9a4ff;background:#3d145c;color:#fff;font-size:20px;cursor:pointer;z-index:3}
.ib-body{position:relative;display:grid;grid-template-columns:190px minmax(0,1fr) 330px;gap:20px;padding:20px 22px;border-radius:22px;border:5px double #c9a35b;background:linear-gradient(120deg,#fffaf0,#f3e4ee);box-shadow:0 0 0 3px #fff3c8,0 20px 60px #180725}
.ib-body::before{content:'✦';position:absolute;top:-16px;left:50%;transform:translateX(-50%);padding:0 10px;background:#fff9eb;color:#d9a437;font-size:22px}
.ib-tabs{display:flex;flex-direction:column;gap:12px;align-content:start}
.ib-tab{display:flex;align-items:center;gap:12px;padding:14px 10px 14px 18px;border:2px solid #d8c3e8;border-radius:12px;background:linear-gradient(#fdf6ff,#e8d6f2);color:#351044;font-size:18px;font-weight:900;cursor:pointer;font-family:inherit;text-align:left}
.ib-tab i{font-style:normal;width:26px;text-align:center;color:#d9a437;font-size:20px}
.ib-tab img{width:26px;height:26px;object-fit:contain}
.ib-tab.on{background:linear-gradient(#ffe995,#efb439);border-color:#b97b22;box-shadow:0 3px 10px #b8841f66}
.ib-bar{display:flex;align-items:center;gap:14px;margin-bottom:14px}
.ib-count{color:#5a2a80;font-size:16px;font-weight:900;white-space:nowrap}
.ib-sortsel{padding:9px 14px;border-radius:10px;border:2px solid #d8c3e8;background:#fff;color:#4a2410;font-size:14px;font-weight:800;font-family:inherit;cursor:pointer}
.ib-search{flex:1;padding:10px 16px;border:2px solid #8a5ab8;border-radius:99px;background:#2a0a4a;color:#fff;font-size:14px;font-family:inherit}
.ib-search::placeholder{color:#b99ad8}
.ib-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));grid-auto-rows:104px;gap:10px;align-content:start}
.ib-slot{position:relative;border:1px solid #e8d9c8;border-radius:14px;background:linear-gradient(#fffdf8,#f4e9dd);cursor:pointer;min-width:0;padding:6px}
.ib-slot img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 3px 5px #6b3a8c33)}
.ib-slot b{position:absolute;right:3px;bottom:3px;padding:2px 9px;border-radius:99px;background:linear-gradient(#5a2a90,#3d145c);border:2px solid #c9a4ff;color:#fff;font-size:14px;font-weight:900}
.ib-slot.on{border-color:#f0b02e;box-shadow:0 0 0 2px #ffd34d,0 0 14px #ffc92988;background:linear-gradient(#fff8e0,#fdeec8)}
.ib-slot.empty{cursor:default;background:linear-gradient(#faf3ea,#f0e5da)}
.ib-slot.empty span{opacity:.15;font-size:30px;color:#8a5ab8;display:block;text-align:center;line-height:90px}
.ib-pager{display:flex;align-items:center;justify-content:center;gap:14px;margin-top:14px}
.ib-page{font-weight:900;color:#6b3a8c}
.ib-pg{padding:7px 18px;border-radius:99px;border:2px solid #b990ba;background:linear-gradient(#fff9ff,#e3cdee);color:#351044;font-size:15px;font-weight:900;cursor:pointer;font-family:inherit}
.ib-pg:disabled{opacity:.4;cursor:default}
.ib-detail{display:flex;flex-direction:column;gap:10px;padding:16px;border-radius:16px;border:3px double #bd945c;background:linear-gradient(165deg,#fffdf6,#f3e4ec);text-align:center;color:#391447}
.ib-dimg{position:relative;height:190px;display:flex;align-items:center;justify-content:center}
.ib-medal{position:absolute;left:50%;top:50%;width:150px;height:150px;transform:translate(-50%,-52%);border-radius:50%;background:radial-gradient(circle at 50% 38%,#fffdf4,#f3dcae 70%,#e3ba78);border:4px solid #d9a437;box-shadow:0 4px 14px #a8874f55,inset 0 0 0 3px #fff3c8;z-index:0}
.ib-dimg .lr{position:absolute;left:50%;bottom:4px;width:96%;transform:translateX(-50%);z-index:1}
.ib-dimg .it{position:relative;z-index:2;max-width:130px;max-height:140px;object-fit:contain;filter:drop-shadow(0 6px 10px #6b3a8c55)}
.ib-dname{position:relative;margin:-16px -4px 0;padding:12px 10px 16px;background:transparent url(assets/forge/name-bar.png) center/100% 100% no-repeat;color:#fff;font-size:25px;font-weight:900;text-shadow:0 2px 0 #4a1a72,0 2px 6px #2a0a4a;z-index:2}
.ib-drow{display:flex;align-items:center;justify-content:space-between;padding:9px 14px;border:2px solid #d1b2c5;border-radius:12px;background:#fdf3ec;font-size:15px;font-weight:800}
.ib-drow span{color:#8a5a7c}.ib-drow b{font-size:18px;color:#4a1a72}
.ib-ddesc{margin:0;padding:11px 14px;border:2px solid #d1b2c5;border-radius:12px;background:#fdf3ec;font-size:14px;line-height:1.55;text-align:left}
.ib-ddesc small{display:block;margin-top:5px;color:#8a5a7c;font-style:italic}
.ib-qty{display:flex;align-items:center;gap:8px;width:100%}
.ib-qty button{width:44px;height:44px;flex:none;border-radius:12px;border:2px solid #c9a4ff;background:linear-gradient(#5a2a90,#3d145c);color:#fff;font-size:21px;font-weight:900;cursor:pointer;font-family:inherit}
.ib-qty b{flex:1;padding:8px;border-radius:12px;border:2px solid #d1b2c5;background:#fff;font-size:19px;color:#4a1a72}
.ib-use,.ib-src{display:block;width:100%;border:0;background:transparent center/100% 100% no-repeat;cursor:pointer;font-family:inherit;color:#fff;font-weight:900}
.ib-use{background-image:url(assets/forge/btn-gold.png);padding:14px;font-size:21px;text-shadow:0 2px 0 #7a3a10,0 2px 6px #4a1a02}
.ib-src{background-image:url(assets/forge/btn-purple.png);padding:13px;font-size:19px;text-shadow:0 2px 0 #3d145c,0 2px 6px #1a0630}
.ib-use:disabled{filter:grayscale(.7) brightness(.8);cursor:default}
.ib-detail .pb-empty{padding:40px 10px;color:#8a5a7c}
@media(max-width:980px){.ib-body{grid-template-columns:1fr}.ib-tabs{flex-direction:row;flex-wrap:wrap}.ib-tab{flex:1;min-width:120px}.ib-top{flex-wrap:wrap}}`;
  var old = document.querySelector('.ib-ov'); if (old) old.remove();
  var CAT_IMG = { '經驗書': 'exp_m', '升星道具': 'star_s', '屬性素材': 'mat_water', '進化素材': 'evo', '強化素材': 'enh', '戰鬥道具': 'wq_potion', '特殊道具': 'rename' };
  var CATS = ['全部道具'].concat(ITEM_CATS, ['角色碎片']), keys = Object.keys(ITEMS), active = '全部道具';
  function cfKeys() { var o = (S.inv && S.inv.cfrag) || {}; return Object.keys(o).filter(function (id) { return cfCnt(id) > 0 && cardDef(+id); }).map(function (id) { return 'cf:' + id; }); } // 角色卡片碎片（召喚抽到，集滿自動合成角色卡）
  function IT(k) { if (/^cf:\d+$/.test(k)) { var d = cardDef(+k.slice(3)), o = cfIt(d); o.rar = d.rar; o.need = cfNeed(d); o.sen = '從星願召喚取得'; o.cf = true; return o; } return ITEMS[k] || {}; }
  var selected = keys.find(function (k) { return itemCnt(k) > 0; }) || cfKeys()[0] || keys[0];
  var ov = document.createElement('div'); ov.className = 'ci-ov ib-ov';
  var query = '', page = 0, sort = 'qdesc', useQty = 1;
  function filtered() {
    var ks = active === '全部道具' ? keys.concat(cfKeys()) : active === '角色碎片' ? cfKeys() : keys.filter(function (k) { return ITEMS[k].cat === active; });
    var ks2 = ks.filter(function (k) { return itemCnt(k) > 0; });
    if (query) ks2 = ks2.filter(function (k) { return (IT(k).zh + IT(k).en).toLowerCase().indexOf(query) > -1; });
    if (sort === 'name') ks2 = ks2.slice().sort(function (a, b) { return IT(a).zh.localeCompare(IT(b).zh, 'zh-Hant'); });
    else if (sort === 'qasc') ks2 = ks2.slice().sort(function (a, b) { return itemCnt(a) - itemCnt(b); });
    else ks2 = ks2.slice().sort(function (a, b) { return itemCnt(b) - itemCnt(a); });
    return { list: ks2, total: ks.length, owned: ks.filter(function (k) { return itemCnt(k) > 0; }).length };
  }
  function list() { var F = filtered(), PER = 20; var pages = Math.max(1, Math.ceil(F.list.length / PER)); page = Math.min(page, pages - 1); return { meta: F, page: F.list.slice(page * PER, page * PER + PER), pages: pages }; }
  function srcOf(it) {
    if (it.cf) return '星願召喚抽到（同一個角色的碎片集滿 ' + it.need + ' 片會自動合成角色卡）';
    if (it.lim) return '限定活動取得，活動期間限定';
    if (it.cat === '戰鬥道具') return '單字冒險戰鬥獎勵、每日任務與學習任務';
    if (it.cat === '特殊道具') return '星鑽商店購買';
    if (it.w > 0) return '星願召喚、冒險關卡或素材關卡掉落';
    return '冒險關卡、素材關卡或 BOSS 關挑戰掉落';
  }
  function useTip(it) {
    if (it.cf) return '角色碎片不用手動使用：集滿 ' + it.need + ' 片會自動合成角色卡';
    if (it.cat === '戰鬥道具') return '此道具請至單字冒險戰鬥的背包使用';
    if (it.cat === '特殊道具') return '此道具請至首頁的「玩家資料」使用';
    return '此道具請至卡片詳細資訊或卡牌進化時使用';
  }
  function draw() {
    if (selected && !itemCnt(selected) && /^cf:/.test(selected)) selected = keys.find(function (k) { return itemCnt(k) > 0; }) || keys[0];
    var F = list(), it = IT(selected), n = selected ? itemCnt(selected) : 0;
    useQty = Math.max(1, Math.min(useQty, Math.max(1, n)));
    ov.querySelector('.ib-tabs').innerHTML = CATS.map(function (c) { var ic = c === '全部道具' ? '<i>✦</i>' : c === '角色碎片' ? '<img src="assets/cg/card-sil.png" alt="">' : '<img src="' + itemFace(CAT_IMG[c] || 'enh') + '" alt="">'; return '<button class="ib-tab' + (active === c ? ' on' : '') + '" data-cat="' + c + '">' + ic + c + '</button>'; }).join('');
    var cells = F.page.map(function (k) {
      var cnt = itemCnt(k);
      return '<button class="ib-slot' + (selected === k ? ' on' : '') + '" data-key="' + k + '" title="' + IT(k).zh + '"><img src="' + itemFace(k) + '" alt="' + IT(k).zh + '"><b>' + (/^cf:/.test(k) ? cnt + '/' + IT(k).need : '×' + cnt) + '</b></button>';
    });
    while (cells.length < 20) cells.push('<span class="ib-slot empty"><span>✦</span></span>');
    ov.querySelector('.ib-grid').innerHTML = cells.join('');
    ov.querySelector('.ib-count').textContent = active === '角色碎片' ? F.meta.owned + ' 種角色碎片' : F.meta.owned + '/' + F.meta.total + ' 種道具';
    ov.querySelector('.ib-page').textContent = (page + 1) + ' / ' + F.pages;
    ov.querySelector('.ib-pager .prev').disabled = page <= 0;
    ov.querySelector('.ib-pager .next').disabled = page >= F.pages - 1;
    ov.querySelector('.ib-detail').innerHTML = selected ? '<div class="ib-dimg"><div class="ib-medal"></div><img class="lr" src="assets/forge/laurel.png" alt=""><img class="it" src="' + itemFace(selected) + '" alt=""></div><h2 class="ib-dname">' + it.zh + '</h2><div class="ib-drow"><span>類型</span><b>' + it.cat + '</b></div><p class="ib-ddesc">' + it.desc + '<small>' + it.sen + '</small></p>' + (it.cf ? '<div class="ib-drow"><span>碎片進度</span><b>' + n + ' / ' + it.need + '</b></div><div class="ib-drow"><span>還差</span><b>' + Math.max(0, it.need - n) + ' 片</b></div>' : '<div class="ib-drow"><span>持有數量</span><b>' + n + ' / ' + ITEM_MAX + '</b></div><div class="ib-qty"><button type="button" class="qm">−</button><b>' + useQty + '</b><button type="button" class="qp">＋</button></div><button type="button" class="ib-use"' + (n <= 0 ? ' disabled' : '') + '>使 用</button>') + '<button type="button" class="ib-src">查看取得方式</button>' : '<div class="pb-empty">請先選擇道具</div>';
    ov.querySelectorAll('.ib-tab').forEach(function (b) { b.onclick = function () { active = b.dataset.cat; page = 0; draw(); }; });
    ov.querySelectorAll('.ib-slot[data-key]').forEach(function (s) { s.onclick = function () { if (s.dataset.key !== selected) { selected = s.dataset.key; useQty = 1; } draw(); }; });
    var qm = ov.querySelector('.ib-qty .qm'), qp = ov.querySelector('.ib-qty .qp');
    if (qm) qm.onclick = function () { useQty--; draw(); };
    if (qp) qp.onclick = function () { useQty++; draw(); };
    var useBtn = ov.querySelector('.ib-use');
    if (useBtn) useBtn.onclick = function () { A.toast(useTip(IT(selected))); };
    var srcBtn = ov.querySelector('.ib-src');
    if (srcBtn) srcBtn.onclick = function () { A.toast('取得方式：' + srcOf(IT(selected))); };
  }
  ov.innerHTML = '<div class="pb ib ib-redesign" role="dialog"><header class="ib-top"><button type="button" class="ib-back">◀ 返回</button><h1 class="ib-title"><img src="assets/wq/bag.png" alt="">星語背包</h1><div class="ib-res"><span><img src="assets/cg/icon-coin.png" alt="">金幣 <b>' + fmt(A.coin.get()) + '</b></span><span><img src="assets/cg/icon-diamond.png" alt="">星鑽 <b>' + fmt(A.wallet.get().starGem) + '</b></span><span><img src="assets/cg/icon-ticket.png" alt="">星願券 <b>' + fmt(A.wallet.get().wishTicket) + '</b></span></div><button class="ci-x">✕</button></header><div class="ib-body"><aside class="ib-tabs"></aside><section class="ib-mid"><div class="ib-bar"><span class="ib-count"></span><select class="ib-sortsel"><option value="qdesc">數量：從多到少</option><option value="qasc">數量：從小到大</option><option value="name">名稱排序</option></select><input class="ib-search" placeholder="🔍 搜尋道具名稱"></div><div class="ib-grid"></div><div class="ib-pager"><button type="button" class="ib-pg prev">‹ 上一頁</button><span class="ib-page"></span><button type="button" class="ib-pg next">下一頁 ›</button></div></section><section class="ib-detail"></section></div></div>';
  ov.querySelector('.ci-x').onclick = ov.querySelector('.ib-back').onclick = function () { ov.remove(); };
  ov.querySelector('.ib-search').oninput = function (e) { query = e.target.value.trim().toLowerCase(); page = 0; draw(); };
  ov.querySelector('.ib-sortsel').onchange = function (e) { sort = e.target.value; page = 0; draw(); };
  ov.querySelector('.ib-pager .prev').onclick = function () { page--; draw(); };
  ov.querySelector('.ib-pager .next').onclick = function () { page++; draw(); };
  ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov); draw();
};
CG.tierView = function (btn, cid, i, open) {
  var d = cardDef(cid), ov = btn.closest('.cv-ov');
  if (!open) return A.toast('進化到 ' + TIER_NAMES[i] + ' 階段即可解鎖這張立繪');
  ov.querySelector('.cv-art > img').src = faceOf(d, i);
  ov.querySelectorAll('.cv-tiers button').forEach(function (b) { b.classList.toggle('on', b === btn); });
};
CG.speak = function (t) { try { var u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; if (window.ZVoice) ZVoice.apply(u); CardMusic.duck(true); Sfx.duck(true); u.onend = u.onerror = function () { CardMusic.duck(false); Sfx.duck(false); }; speechSynthesis.speak(u); } catch (e) { } };
function closeInfo() { document.querySelectorAll('.ci-ov, .cg-modal').forEach(function (e) { e.remove(); }); }
CG.lock = function (uid) { var c = findInst(uid); c.locked = !c.locked; save(); closeInfo(); render(); CG.cardInfo(c.cid, uid); };
CG.toggleSupport = function (uid) {
  var i = S.support.indexOf(uid);
  if (i >= 0) S.support.splice(i, 1);
  else if (S.support.length >= 3) return A.toast('學習支援隊最多 3 張');
  else S.support.push(uid);
  save(); closeInfo(); render(); CG.cardInfo(findInst(uid).cid, uid);
};

/* ---------- 星願召喚 ---------- */
var POOLS = [['常駐召喚', '所有角色皆可獲得', '經典角色集合！', '隨時都能召喚的標準卡池！'], ['星座召喚', '十二星座限定角色', '僅能召喚星座族！', '每期輪換星座主題！'], ['元素召喚', '特定屬性角色提升', '元素族機率提升！', '蒐集屬性夥伴的好機會！'], ['寵物召喚', '可愛夥伴與寵物', '獸族・幻獸族機率提升！', '把可愛夥伴帶回家！'], ['神獸召喚', '傳說神獸角色', '神族・龍族機率提升！', '傳說神獸在此降臨！'], ['節慶主題召喚', '新年限定角色', '新春限定・福星降臨！', '全卡池角色皆可獲得！']];
/* 節慶主題召喚的新年裝飾：紅燈籠、煙火、飄落的金光與梅花（純裝飾，不擋點擊） */
function nyDecor() {
  var h = '<div class="sm-ny-deco" aria-hidden="true">';
  [[398, 34, 1, '福', 0], [458, 6, .8, '春', .6], [1112, 6, .8, '喜', .3], [1166, 34, 1, '福', .9]].forEach(function (l) {
    h += '<i class="lt" style="left:' + l[0] + 'px;--len:' + l[1] + 'px;--s:' + l[2] + ';animation-delay:-' + l[4] + 's"><b>' + l[3] + '</b></i>';
  });
  [[560, 250, 0, '#ff5a4f'], [1060, 225, .9, '#ffd36a'], [700, 170, 1.7, '#ff9de0'], [930, 300, 2.4, '#ffb347'], [470, 380, 3.1, '#ffe27a'], [1150, 390, 3.8, '#ff6f6f']].forEach(function (f) {
    h += '<i class="fw" style="left:' + f[0] + 'px;top:' + f[1] + 'px;--c:' + f[3] + ';animation-delay:' + f[2] + 's"></i>';
  });
  for (var k = 0; k < 16; k++) h += '<i class="pt' + (k % 3 ? '' : ' gold') + '" style="left:' + (400 + (k * 53) % 820) + 'px;animation-delay:-' + (k * .83).toFixed(2) + 's;animation-duration:' + (7 + k % 5) + 's"></i>';
  return h + '</div>';
}
var poolIdx = 5, featPg = {}; // 初次開啟顯示節慶主題，與設計圖一致
function histTxt(h) { return typeof h === 'string' ? h : h.n + '（' + h.r + '）'; }
function histRar(h) { return ((typeof h === 'string' ? (h.match(/（(.+)）/) || [])[1] : h.r) || 'N').toLowerCase(); }
function ago(t) {
  if (!t) return '';
  var m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return '剛剛';
  if (m < 60) return m + '分鐘前';
  var h = Math.floor(m / 60);
  return h < 24 ? h + '小時前' : Math.floor(h / 24) + '天前';
}
var POOL_ICONS = ['pool2-0', 'pool2-1', 'ic-orbs4b', 'pool2-3', 'pool2-4', 'pool2-5'];
var RATE_ROWS = [['ssr', '傳說', 5, '3.00%'], ['sr', '史詩', 4, '12.00%'], ['r', '稀有', 3, '35.00%'], ['n', '普通', 2, '50.00%']];
function histFace(h) {
  if (h && h.item && (ITEMS[h.item] || h.item === 'shard' || /^cf:\d+$/.test(h.item))) return itemFace(h.item);
  var n = typeof h === 'string' ? h.replace(/（.*$/, '') : h.n;
  var d = CARDS.find(function (c) { return c.zh === n; });
  return d ? faceOf(d) : 'assets/cg/card-sil.png';
}
function summonWalletHtml() {
  var w = W();
  return [['coin', 'res2-coin.png', w.starCoin, '金幣'], ['gem', 'res2-gem.png', w.starGem, '星鑽'], ['ticket', 'res2-ticket.png', w.wishTicket, '星願券']].map(function (r) {
    return '<div class="sm-wallet-chip"><img src="assets/cg/' + r[1] + '" alt="' + r[3] + '"><b>' + fmt(r[2]) + '</b><button onclick="CG.summonNav(\'' + r[0] + '\')" aria-label="取得' + r[3] + '">＋</button></div>';
  }).join('');
}
function summonHeader() {
  var nav = [['home', 'hub-castle.svg', '首頁'], ['tasks', 'nav-quest.png', '任務'], ['bag', 'nav-bag.png', '背包'], ['cards', 'nav2-card.png', '卡牌'], ['shop', 'nav2-shop.png', '商店']];
  return '<header class="sm-top"><button class="sm-logo" onclick="CG.close()" aria-label="返回星語魔法學院"><strong>★ 星語魔法學院</strong><small>Astra English Academy</small></button>' +
    '<nav class="sm-top-nav" aria-label="學院功能">' + nav.map(function (n) { return '<button onclick="CG.summonNav(\'' + n[0] + '\')"><img src="assets/cg/' + n[1] + '" alt=""><span>' + n[2] + '</span></button>'; }).join('') + '</nav>' +
    '<div class="sm-wallet" id="smWallet">' + summonWalletHtml() + '</div><button class="sm-settings" onclick="CG.summonTools()" aria-label="設定與召喚工具"><img src="assets/cg/icon-settings-gear.png" alt=""></button></header>';
}
function fitSummon() {
  var root = $('cgRoot');
  if (!root || !root.classList.contains('pg-summon')) return;
  root.style.setProperty('--summon-scale', Math.min(root.clientWidth / 1672, root.clientHeight / 941));
}
window.addEventListener('resize', fitSummon);
CG.summonNav = function (target) {
  var exchangeTab = {coin:'gold',gem:'gems',ticket:'tickets'}[target];
  if (exchangeTab && window.CurrencyExchange) return window.CurrencyExchange.open(exchangeTab);
  if (target === 'bag') return CG.itemBag();
  if (target === 'cards') return CG.go('cards');
  if (target === 'shop' || target === 'coin' || target === 'gem') return CG.go('wish');
  if (target === 'ticket') return CG.ticketHelp();
  if (target === 'home') return CG.close();
  var button = document.querySelector(target === 'settings' ? '.gogear' : '.gonav[data-todo="任務"]');
  if (button) { CG.close(); button.click(); }
  else A.toast(target === 'settings' ? '請從學院首頁開啟設定' : '請從學院首頁查看任務');
};
CG.summonTools = function () {
  modal('<button class="sm-tools-close" onclick="this.closest(\'.cg-modal\').remove()" aria-label="關閉召喚工具">✕</button><h3>召喚工具與設定</h3><div class="sm-tools-list">' +
    '<button class="cg-btn" onclick="CG.phraseBook()">英文圖鑑</button>' +
    '<button class="cg-btn" onclick="CG.itemBag()">道具背包</button>' +
    '<button class="cg-btn" onclick="CG.rateHelp()">詳細機率</button>' +
    '<button class="cg-btn" onclick="CG.moreHist()">完整召喚紀錄</button>' +
    '<button class="cg-btn" onclick="this.closest(\'.cg-modal\').remove();CG.summonNav(\'settings\')">學院設定</button></div>');
};
function pgSummon() {
  if (cloudOn() && A.cloud.api && (!pgSummon._warm || Date.now() - pgSummon._warm > 20000)) {
    pgSummon._warm = Date.now(); try { A.cloud.api('ping', {}); } catch (e) { }
  }
  try { smPreload(); } catch (e) { }
  var h3 = S.inv.hist.slice(-3).reverse(), p = POOLS[poolIdx];
  var poolIcons = ['crystal-emblem', 'zodiac', 'element', 'pet', 'beast', 'festival-ny.svg']; // 節慶召喚：新年燈籠圖示
  var poolArtwork = [
    ['sm-standard-cast', 'standard-cast.webp'],
    ['sm-zodiac-cast', 'zodiac-cast.png'],
    ['sm-element-cast', 'element-cast.png']
  ][poolIdx];
  var FRACE = {1:['星座族'],2:['元素族'],3:['獸族','幻獸族'],4:['神族','龍族']};
  var feat = CARDS.filter(function (d) {
    if (d.rar !== 'SSR' || d.off) return false;
    if (poolIdx === 1) return d.race === '星座族';
    if (poolIdx === 5) return !!d.fest;
    return d.race !== '星座族' && !d.fest && !d.wb && (!FRACE[poolIdx] || FRACE[poolIdx].indexOf(d.race) >= 0);
  });
  var fp = featPg[poolIdx] || 0, fpages = Math.max(1, Math.ceil(feat.length / 3));
  fp = ((fp % fpages) + fpages) % fpages; featPg[poolIdx] = fp;
  feat = feat.slice(fp * 3, fp * 3 + 3);
  var tk = '<img src="assets/cg/res2-ticket.png" alt="星願券">';
  return '<div class="hub-scene sm-scene' + (poolIdx === 5 ? ' sm-ny' : '') + '">' + summonHeader() + '<div class="cg-body sm-body">' + (poolIdx === 5 ? nyDecor() : '') +
    '<aside class="sm-left"><h2>星願召喚</h2><div class="sm-pool-list">' + POOLS.map(function (pl, i) {
      return '<button class="sm-pool' + (i === poolIdx ? ' on' : '') + '" aria-pressed="' + (i === poolIdx) + '" onclick="CG.pool(' + i + ')"><img src="assets/cg/summon-reference/' + poolIcons[i] + (/\./.test(poolIcons[i]) ? '' : '.webp') + '" alt=""><b>' + pl[0] + '</b></button>';
    }).join('') + '</div></aside>' +
    '<main class="sm-mid"><div class="sm-theme"><h1>' + p[0] + '</h1><p>✦ ' + p[2] + ' ✦</p></div>' +
    '<div class="sm-stage" aria-hidden="true">' +
    (poolArtwork ? '<div class="sm-magic-ring"></div><img class="' + poolArtwork[0] + '" src="assets/cg/summon-reference/' + poolArtwork[1] + '" alt="' + p[0] + '角色群像">' :
      (poolIdx === 5 ? '<img class="sm-ch knight ny" src="assets/cg/summon-reference/ny-light.webp" alt=""><img class="sm-ch fairy ny" src="assets/cg/summon-reference/ny-wood.webp" alt=""><img class="sm-ch witch ny" src="assets/cg/summon-reference/ny-dark.webp" alt="">' : '<img class="sm-ch knight" src="assets/cg/summon-reference/knight.webp" alt=""><img class="sm-ch fairy" src="assets/cg/summon-reference/fairy.webp" alt=""><img class="sm-ch witch" src="assets/cg/summon-reference/witch.webp" alt="">') +
      '<div class="sm-magic-ring"></div>' + (poolIdx === 5 ? '<img class="sm-ny-crystal" src="assets/cg/summon-reference/ny-crystal.webp" alt="">' : '<div class="sm-crystal"><img src="assets/cg/summon-altar-crystal.png" alt=""></div><div class="sm-focus-orbit"></div>')) + '</div>' +
    '<div class="sm-pity">十連第 10 抽必得 <b>SR</b> 以上・再 <b>' + Math.max(1, PITY_SSR - W().pityCount) + '</b> 抽內必得 <b>SSR</b></div>' +
    '<div class="sm-pulls"><button class="sm-pull one" onclick="CG.pull(1)" aria-label="單次召喚，消耗1張星願券"></button>' +
    '<button class="sm-pull ten" onclick="CG.pull(10)" aria-label="十次召喚，消耗10張星願券"></button></div></main>' +
    '<aside class="sm-right"><section class="sm-panel feat"><h2 class="sm-h">精選角色</h2>' +
    (fpages > 1 ? '<button class="sm-feat-prev" onclick="CG.featPage(-1)" aria-label="上一組精選角色">‹</button><button class="sm-feat-next" onclick="CG.featPage(1)" aria-label="下一組精選角色">›</button>' : '') +
    '<div class="cards">' + feat.map(function (d) {
      return '<button onclick="CG.cardInfo(' + d.id + ')" aria-label="查看' + esc(d.zh) + '"><img class="pt" src="' + faceOf(d,3) + '" alt=""><em class="sm-ssr">SSR</em><span>' + esc(d.zh) + '</span></button>';
    }).join('') + '</div></section>' +
    '<section class="sm-panel rates"><button class="sm-h sm-rate-help" onclick="CG.rateHelp()" aria-label="查看詳細召喚機率">召喚機率</button><img class="sm-rate-crystal" src="assets/cg/summon-reference/crystal-emblem.webp" alt="">' +
    '<div class="sm-rate-rows">' + ['SSR','SR','R','N'].map(function (r) {
      return '<div class="rr"><em class="rb ' + r.toLowerCase() + '">' + r + '</em><b>' + (RARITY[r].rate * 100).toFixed(2) + '%</b></div>';
    }).join('') + '</div></section>' +
    '<section class="sm-panel hist"><button class="sm-h" onclick="CG.moreHist()" aria-label="查看完整召喚紀錄">召喚紀錄</button><div class="sm-history-rows">' +
    (h3.length ? h3.map(function (h) { return '<div class="row"><img src="' + histFace(h) + '" alt=""><span>' + esc(histTxt(h)) + '</span><small>' + ago(h.t) + '</small></div>'; }).join('') : '<p class="empty">還沒有召喚紀錄，試試單次召喚吧！</p>') + '</div></section></aside>' +
    '<footer class="sm-foot"><button onclick="CG.go(\'dex\')"><img src="assets/cg/nav-quest.png" alt="">卡池圖鑑</button><button onclick="CG.go(\'shop\')"><img src="assets/cg/pool-ico-1.png" alt="">指定兌換</button><button onclick="CG.go(\'shop\')"><img src="assets/cg/summon-reference/crystal-emblem.webp" alt="">碎片商店</button>' +
    '<span class="sm-shard"><img src="assets/cg/res2-shard.png" alt="">星辰碎片：<b id="smShardCount">' + fmt(W().starShard) + '</b></span></footer>' +
    (A.isTeacher && A.isTeacher() ? '<a class="sm-gm" href="gm.html" target="_blank" rel="noopener">⚒ GM管理中心</a>' : '') + '</div></div>';
}

CG.pool = function (i) { poolIdx = i; if (S.page === 'summon') Sfx.scene('summon'); render(); }; // 切換卡池時一起換音樂（節慶召喚有專屬音樂）
CG.featPage = function (dir, to) { var p = featPg[poolIdx] || 0; featPg[poolIdx] = (to != null) ? to : p + dir; render(); };
CG.moreHist = function () {
  var hist = S.inv.hist, all = hist.slice(-50).reverse();
  var cnt = { SSR: 0, SR: 0, R: 0, N: 0 };
  hist.forEach(function (h) { var r = histRar(h).toUpperCase(); if (cnt[r] != null) cnt[r]++; });
  var ov = document.createElement('div');
  ov.className = 'ci-ov';
  ov.innerHTML = '<div class="ci hx" role="dialog" aria-label="召喚紀錄">' +
    '<button class="ci-x" aria-label="關閉">✕</button>' +
    '<header class="ci-head"><b>召喚紀錄</b><small>Summon History</small></header>' +
    '<div class="hx-sum"><div class="tot"><small>累計召喚</small><b>' + hist.length + '</b><small>次</small></div>' +
      ['SSR', 'SR', 'R', 'N'].map(function (r) { return '<div class="c"><em class="rb ' + r.toLowerCase() + '">' + r + '</em><b>' + cnt[r] + '</b></div>'; }).join('') + '</div>' +
    '<div class="hx-list">' + (all.length ? all.map(function (h) {
      var n = typeof h === 'string' ? h.replace(/（.*$/, '') : h.n, r = histRar(h);
      var d = CARDS.find(function (c) { return c.zh === n; });
      return '<button class="hx-row r-' + r + '"' + (d ? ' onclick="CG.cardInfo(' + d.id + ')"' : '') + '><img src="' + histFace(h) + '" alt=""><span class="nm"><b>' + esc(n) + '</b>' +
        (d ? '<small>' + esc(d.en) + '</small>' : '') + '</span><em class="rb ' + r + '">' + r.toUpperCase() + '</em><small class="t">' + (ago(h.t) || '—') + '</small></button>';
    }).join('') : '<div class="hx-empty">還沒有召喚紀錄，去試試單次召喚吧！</div>') + '</div>' +
    '<footer class="ci-acts"><small class="hx-note">' + (hist.length > 50 ? '只顯示最近 50 筆・' : '') + '點選角色可查看卡片詳情</small><button class="ci-btn gold ci-close">關閉</button></footer></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.ci-x, .ci-close')) ov.remove(); });
  document.body.appendChild(ov);
};
// 各道具的實際機率（依 RARITY、ITEM_RATIO、權重即時計算；活動結束後限定道具自動排除）
function itemRates() {
  var out = [];
  ['SSR', 'SR', 'R', 'N'].forEach(function (r) {
    var ks = Object.keys(ITEMS).filter(function (k) { return ITEMS[k].rar === r && ITEMS[k].w > 0 && (!ITEMS[k].lim || EVENT_LIMITED); });
    var tw = ks.reduce(function (t, k) { return t + ITEMS[k].w; }, 0);
    var ip = RARITY[r].rate * ITEM_RATIO[r];
    out.push({ k: 'cf', sh: SUMMON_SHARD.n[r], r: r, p: ip * SUMMON_SHARD.p });
    ks.forEach(function (k) { out.push({ k: k, p: ip * (1 - SUMMON_SHARD.p) * ITEMS[k].w / tw }); });
  });
  return out.sort(function (x, y) { return y.p - x.p; });
}
CG.rateHelp = function () {
  var pc = function (v) { return (v * 100).toFixed(2) + '%'; }, rs = ['SSR', 'SR', 'R', 'N'];
  var cT = 0, iT = 0;
  var rows = rs.map(function (r) {
    var c = RARITY[r].rate * (1 - ITEM_RATIO[r]), it = RARITY[r].rate * ITEM_RATIO[r]; cT += c; iT += it;
    return '<tr><td><em class="rb ' + r.toLowerCase() + '">' + r + '</em></td><td>' + pc(RARITY[r].rate) + '</td><td>' + Math.round((1 - ITEM_RATIO[r]) * 100) + '%</td><td>' + Math.round(ITEM_RATIO[r] * 100) + '%</td><td>' + pc(c) + '</td><td>' + pc(it) + '</td></tr>';
  }).join('');
  var ov = document.createElement('div');
  ov.className = 'sx-rateov';
  ov.innerHTML = '<div class="box" role="dialog" aria-label="召喚機率">' +
    '<img src="assets/cg/rate-panel.png" alt="召喚機率：SSR 3.00%、SR 12.00%、R 35.00%、N 50.00%">' +
    '<button class="x" aria-label="關閉"></button>' +
    '<p class="note rt-line">' + rs.map(function (r) { return r + ' ' + Math.round(RARITY[r].rate * 1000) / 10 + '%'; }).concat(['第 ' + PITY_SSR + ' 抽必出 SSR', '十連必含 SR 以上']).map(function (t) { return '<span>' + t + '</span>'; }).join('<i>｜</i>') + '</p>' +
    '<details class="rt-more"><summary>詳細機率（角色合計 ' + Math.round(cT * 1000) / 10 + '%，道具合計 ' + Math.round(iT * 1000) / 10 + '%）</summary>' +
      '<h4>角色與道具的實際機率</h4><table><tr><th>稀有度</th><th>機率</th><th>角色比例</th><th>道具比例</th><th>角色實際</th><th>道具實際</th></tr>' + rows +
      '<tr class="sum"><td>合計</td><td>100%</td><td>—</td><td>—</td><td>' + pc(cT) + '</td><td>' + pc(iT) + '</td></tr></table>' +
      '<h4>道具細項機率</h4><table class="it">' + itemRates().map(function (x) {
        var it = x.sh ? { zh: x.r + ' 角色卡片碎片 ×' + x.sh + '（集滿 ' + SUMMON_SHARD.need[x.r] + ' 片換角色）', rar: x.r } : ITEMS[x.k];
        return '<tr><td><span class="nm"><img src="' + (x.sh ? 'assets/cg/card-sil.png' : itemFace(x.k)) + '" alt="">' + it.zh + (it.lim ? '<small>活動限定</small>' : '') + '</span></td><td><em class="rb ' + it.rar.toLowerCase() + '">' + it.rar + '</em></td><td>' + pc(x.p) + '</td></tr>';
      }).join('') + '</table>' +
      '<h4>保底規則</h4><ul><li><b>第 ' + PITY_SSR + ' 抽保底</b>：連續 ' + (PITY_SSR - 1) + ' 抽未出 SSR，第 ' + PITY_SSR + ' 抽必定為 SSR（角色或道具皆算）</li>' +
      '<li><b>十連保底</b>：十連中至少一個 SR 以上</li><li><b>保底重置</b>：抽到 SSR 後計數歸零（目前已累積 ' + W().pityCount + ' 抽）</li></ul>' +
      '<p class="fine">每次召喚獨立計算。限定卡池中，抽到 SSR 角色必定是該卡池系列的 SSR，其他稀有度則有 50% 機會優先出現主題角色；抽到道具時有 ' + Math.round(SUMMON_SHARD.p * 100) + '% 會是同稀有度某個角色的卡片碎片，集滿就自動合成那張角色卡；重複獲得的角色會轉為星辰碎片，道具則直接放入背包（最多 999 個）。</p>' +
    '</details></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.classList.contains('x')) ov.remove(); });
  document.body.appendChild(ov);
};
/* 雲端模式：稀有度、道具或角色、保底都由雲端決定，這裡只依雲端給的亂數挑出是哪一張 */
function pickPull(x) {
  var rar = RARITY[x.rar] ? x.rar : 'N', fr = function (v, n) { return Math.min(n - 1, Math.max(0, Math.floor((+v || 0) * n))); };
  if (+x.sh > 0) { var cp = pickPull({ rar: rar, item: false, a: x.a, b: x.b, c: x.c }); return { cf: cp.card, n: Math.round(+x.sh) }; } // 角色卡片碎片：雲端決定片數，用同一套亂數挑是哪個角色
  if (x.item) {
    var ip = Object.keys(ITEMS).filter(function (k) { return ITEMS[k].rar === rar && ITEMS[k].w > 0 && (!ITEMS[k].lim || EVENT_LIMITED); });
    if (ip.length) { var tw = ip.reduce(function (a, k) { return a + ITEMS[k].w; }, 0), v = (+x.a || 0) * tw; for (var i = 0; i < ip.length; i++) { v -= ITEMS[ip[i]].w; if (v <= 0) return { item: ip[i] }; } return { item: ip[ip.length - 1] }; }
  }
  var raceBoost = { 1: [], 2: ['元素族'], 3: ['獸族', '幻獸族'], 4: ['神族', '龍族'], 5: [] }[poolIdx] || [];
  var pool;
  if (poolIdx === 1) { // 星座召喚：只出星座族，稀有度池沒卡時從全星座挑
    pool = CARDS.filter(function (d) { return d.race === '星座族' && !d.off && d.rar === rar; });
    if (!pool.length) pool = CARDS.filter(function (d) { return d.race === '星座族' && !d.off; });
  } else {
    pool = CARDS.filter(function (d) { return d.rar === rar && !d.off && d.race !== '星座族' && !d.wb && (!d.fest || poolIdx === 5); }); // 星座族為星座召喚限定；新年卡為節慶召喚限定
  }
  if (!pool.length) pool = CARDS.filter(function (d) { return d.rar === rar && !d.wb; });
  var boost = pool.filter(function (d) { return poolIdx === 5 ? !!d.fest : raceBoost.indexOf(d.race) >= 0; }), list = boost.length && (rar === 'SSR' || +x.b < .5) ? boost : pool; // 限定卡池抽到 SSR 角色必為該系列
  return { card: list[fr(x.c, list.length)] };
}
/* 雲端交易：先把本機錢包送上去，再請雲端檢查並扣款；網路斷掉時用同一個交易編號重送一次（不會重複扣款） */
function cloudOn() { return !!(A.cloud && A.cloud.on && A.cloud.api); }
var txLast = {}; // 每個帳號最近一次交易的錢包時間：好幾筆交易同時進行時，比較晚到的舊餘額不會蓋掉新的
function cloudTx(action, data) {
  var user = A.user();
  data.txid = data.txid || Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  var send = function () { if (A.user() !== user) return Promise.reject(new Error('帳號已變更')); return A.cloud.api(action, data); };
  var pend = A.cloud.pending ? A.cloud.pending() : null; // 還沒上傳的錢包變動：跟這次交易一起送，不用多等一趟
  if (pend) data.push = pend;
  return Promise.resolve(pend ? null : A.cloud.flush && A.cloud.flush()).catch(function () { }).then(function () { return send().catch(send); })
    .then(function (j) {
      if (!j || !j.success) { var e = new Error((j && j.message) || '雲端沒有回應，請稍後再試'); e.changed = !!(j && j.changed); throw e; }
      if (j.wallet && A.user() === user && !(j.at < txLast[user])) { txLast[user] = j.at; A.cloud.setWallet(j.wallet, j.at); }
      return j;
    }, function (e) { if (pend && A.cloud.later) A.cloud.later(); var x = new Error(/過期/.test(String(e && e.message)) ? e.message : '連不上雲端，請確認網路後再試一次'); x.net = !/過期/.test(String(e && e.message)); throw x; });
}
/* 召喚素材預載：進召喚頁時用閒置時間在背景載入動畫素材和卡池立繪，之後翻牌零等待；瀏覽器快取，檔案沒變就不會重抓 */
var smPre = { at: 0 };
function smPreload() {
  if (smPre.at && Date.now() - smPre.at < 300000) return; // 5 分鐘內只跑一次
  smPre.at = Date.now();
  var src = ['assets/summon/backgrounds/summon-bg.jpg', 'assets/summon/circles/circle-glow.png', 'assets/summon/cards/card-back.png',
    'assets/summon/summon-01.jpg', 'assets/summon/summon-02.jpg', 'assets/summon/summon-03.jpg', 'assets/summon/summon-04.jpg'];
  // 稀有度光環、光芒特效目前用 SVG／CSS 畫（circle-*.webp、glow-*.webp 圖檔沒有做），不預載以免主控台出現找不到檔案
  ['reveal_bg', 'reveal_card_frame', 'reveal_card_frame_full', 'reveal_magic_circle', 'reveal_mascot_fox', 'reveal_name_plate', 'reveal_side_emblem', 'reveal_top_emblem', 'reveal_title_ribbon', 'reveal_star', 'reveal_stars_row', 'reveal_feather', 'reveal_feather_gold', 'reveal_feather_pink', 'reveal_feather_purple', 'reveal_sparkle_gold', 'reveal_sparkle_purple', 'reveal_btn_close', 'reveal_btn_gold', 'reveal_btn_purple', 'reveal_btn_replay'].forEach(function (f) { src.push('assets/summon/reveal/' + f + '.png'); });
  ['dark', 'fire', 'light', 'water', 'wood'].forEach(function (e) { src.push('assets/summon/reveal/reveal_element_' + e + '.png', 'assets/summon/elements/icon-' + e + '.png'); });
  src.push('assets/summon/elements/leaves.png');
  ['title-frame', 'name-panel', 'bar-cream', 'dialogue-panel', 'dialog-plate', 'btn-speaker', 'btn-replay', 'btn-play', 'bubble', 'witch', 'ribbon-new', 'plate-n', 'plate-r', 'plate-sr', 'plate-ssr', 'stars', 'info-frame', 'crystal', 'badge-butterfly', 'badge-leaf'].forEach(function (f) { src.push('assets/summon/ui/' + f + '.png'); });
  Object.keys(ITEMS).forEach(function (k) { if (ITEMS[k].w > 0) src.push(itemFace(k)); }); // 卡池裡會抽到的道具圖
  CARDS.forEach(function (d) { // 目前卡池的角色立繪＋頭像（各階段都載）
    if (d.off) return;
    if (poolIdx === 1 ? d.race !== '星座族' : d.race === '星座族') return;
    var seen = {}, keys = d.tiers ? Object.keys(d.tiers) : [null];
    keys.forEach(function (st) { var u = faceOf(d, st); if (u && !seen[u]) { seen[u] = 1; src.push(u); } });
    if (d.avatar && !seen[d.avatar]) { seen[d.avatar] = 1; src.push(d.avatar); }
  });
  var i = 0;
  (function next() { // 閒置時分批載入，不搶動畫和抽卡請求的資源
    src.slice(i, i + 4).forEach(function (u) { var im = new Image(); im.src = u; }); i += 4;
    if (i < src.length) { if (window.requestIdleCallback) requestIdleCallback(next, { timeout: 1600 }); else setTimeout(next, 45); }
  })();
}
function summonWait(n) { // 等雲端結果時直接演出召喚開場（同背景＋魔法陣＋卡背升起），結果一到無縫接正式動畫
  var o = document.createElement('div'); o.className = 'sms-wait';
  var cards = '';
  for (var i = 0; i < (n || 1); i++) cards += '<img class="sw-card" style="--x:' + (i - ((n || 1) - 1) / 2) + ';--i:' + i + '" src="assets/summon/cards/card-back.png" alt="">';
  o.innerHTML = '<i class="sw-bg"></i><div class="sw-altar"><div class="sw-cards">' + cards + '</div></div>';
  document.body.appendChild(o);
  try { Sfx.play('summon-start'); } catch (e) { }
  return { done: function (now) { setTimeout(function () { o.remove(); }, now ? 0 : 120); } };
}
function rollCard(force) {
  var r = Math.random(), cum = 0, rar = 'N';
  ['SSR', 'SR', 'R', 'N'].forEach(function (k) { cum += RARITY[k].rate; if (r <= cum && rar === 'N') rar = k; });
  if (force) rar = force;
  var raceBoost = { 1: [], 2: ['元素族'], 3: ['獸族', '幻獸族'], 4: ['神族', '龍族'], 5: [] }[poolIdx] || [];
  var pool;
  if (poolIdx === 1) { // 星座召喚：只出星座族，稀有度池沒卡時從全星座挑
    pool = CARDS.filter(function (d) { return d.race === '星座族' && !d.off && d.rar === rar; });
    if (!pool.length) pool = CARDS.filter(function (d) { return d.race === '星座族' && !d.off; });
  } else {
    pool = CARDS.filter(function (d) { return d.rar === rar && !d.off && d.race !== '星座族' && !d.wb && (!d.fest || poolIdx === 5); }); // GM 停用的卡不會抽到；星座族為星座召喚限定；新年卡為節慶召喚限定
  }
  if (!pool.length) pool = CARDS.filter(function (d) { return d.rar === rar && !d.wb; });
  var boost = pool.filter(function (d) { return poolIdx === 5 ? !!d.fest : raceBoost.indexOf(d.race) >= 0; });
  return rnd(boost.length && (rar === 'SSR' || Math.random() < .5) ? boost : pool); // 限定卡池抽到 SSR 角色必為該系列
}
function rollPull(force) {
  var r = Math.random(), cum = 0, rar = 'N';
  ['SSR', 'SR', 'R', 'N'].forEach(function (k) { cum += RARITY[k].rate; if (r <= cum && rar === 'N') rar = k; });
  if (force) rar = force;
  if (Math.random() < ITEM_RATIO[rar]) {
    if (Math.random() < SUMMON_SHARD.p) return { cf: rollCard(rar), n: SUMMON_SHARD.n[rar] };
    var pool = Object.keys(ITEMS).filter(function (k) { return ITEMS[k].rar === rar && ITEMS[k].w > 0 && (!ITEMS[k].lim || EVENT_LIMITED); });
    if (pool.length) { var tw = pool.reduce(function (a, k) { return a + ITEMS[k].w; }, 0), x = Math.random() * tw; for (var i = 0; i < pool.length; i++) { x -= ITEMS[pool[i]].w; if (x <= 0) return { item: pool[i] }; } return { item: pool[pool.length - 1] }; }
  }
  return { card: rollCard(rar) };
}
/* ---------- 抽卡音效（Web Audio 即時合成，不需音檔；開關存在 zodiac_sound） ---------- */
var Sfx = (function () {
  /* 音樂盒・夢幻風格：所有聲音即時合成（音樂盒鈴聲＋豎琴刮奏＋星光閃爍＋殘響），不需要音檔。
     音量、開關、背景音樂、場景切換都在 js/audio.js（window.AM）；這裡只負責「怎麼響」，以及戰鬥要用哪個場景。
     zodiac_sound 只留下動畫、戰鬥速度等非音量設定。 */
  var AM = window.AM || (window.AM = new Proxy({}, { get: function (t, k) { return k === 'state' || k === 'prefs' ? function () { return {}; } : function () { }; } })); // audio.js 沒有載入：整個網站照常，只是沒有聲音
  var KEY = 'zodiac_sound', ctx = null, out = null, st = { calm: false }, VOL = { vSfx: 'sfx', vMusic: 'bgm', vVoice: 'voice' };
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } }
  function C() { ctx = AM.ctx(); out = ctx && AM.bus('sfx'); return ctx; } // 全站共用同一個 AudioContext
  var NOTE = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  /* 音樂盒鈴聲：基音＋泛音（高泛音衰減較快），起音極快 */
  var PARTS = [[1, 1, 1], [2, .32, .55], [3, .12, .3], [4.2, .06, .18]];
  function bell(m, at, dur, vol, dest, abs) {
    var c = C(); if (!c) return; var t = abs ? at : c.currentTime + at, f = NOTE(m);
    PARTS.forEach(function (p) {
      if (f * p[0] > 16000) return;
      var o = c.createOscillator(), g = c.createGain(), d = dur * p[2];
      o.type = 'sine'; o.frequency.value = f * p[0];
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * p[1], t + .004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(dest || out); o.start(t); o.stop(t + d + .05);
    });
  }
  /* 柔和鋪底（慢起音的正弦和弦） */
  function pad(ms, at, dur, vol, dest, abs) {
    var c = C(); if (!c) return; var t = abs ? at : c.currentTime + at;
    ms.forEach(function (m) {
      var o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = NOTE(m);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || out); o.start(t); o.stop(t + dur + .05);
    });
  }
  /* 空氣感閃光（高頻濾波雜訊，很輕） */
  function air(at, dur, f0, f1, vol) {
    var c = C(); if (!c) return; var t = c.currentTime + at, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    src.buffer = b; bp.type = 'bandpass'; bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(out); src.start(t); src.stop(t + dur + .05);
  }
  var PENTA = [0, 2, 4, 7, 9];
  function pent(i, base) { return (base || 72) + 12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5]; }
  /* 豎琴／音樂盒刮奏：五聲音階上行 */
  function gliss(at, from, n, gap, vol, base) { for (var i = 0; i < n; i++) bell(pent(from + i, base), at + i * gap, 1.2, vol * (1 - i / (n * 1.6))); }
  /* 星光閃爍：隨機高音鈴 */
  function sparkle(at, n, vol) { for (var i = 0; i < n; i++) bell(pent(10 + Math.floor(Math.random() * 7)), at + i * (.05 + Math.random() * .05), .5, vol * (.6 + Math.random() * .4)); }

  function chime(rar, at, soft) {
    var v = soft ? .55 : 1;
    if (rar === 'N') { bell(84, at, 1, .09 * v); bell(91, at + .12, 1.2, .08 * v); }
    else if (rar === 'R') { [79, 84, 88, 91].forEach(function (m, i) { bell(m, at + i * .08, 1.4, .085 * v); }); sparkle(at + .35, 3, .03 * v); }
    else if (rar === 'SR') {
      gliss(at, 0, 8, .045, .08 * v);
      [72, 76, 79, 83].forEach(function (m) { bell(m, at + .42, 2.2, .07 * v); }); pad([60, 67, 71], at + .3, 2.4, .025 * v);
      sparkle(at + .6, 5, .035 * v); air(at + .3, 1.2, 5000, 9000, .025 * v);
    } else { // SSR：兩個八度刮奏 → 大九和弦鈴聲 → 星光灑落
      gliss(at, -3, 12, .04, .09 * v);
      [72, 76, 79, 83, 86].forEach(function (m, i) { bell(m, at + .52 + i * .02, 2.8, .075 * v); });
      bell(48, at + .5, 3, .1 * v); pad([48, 55, 64, 71], at + .4, 3.4, .03 * v);
      sparkle(at + .9, 9, .04 * v); air(at + .5, 2, 4000, 11000, .04 * v);
    }
  }

  /* ===== 場景：每個頁面、每種戰鬥各有自己的音樂（對照表在 audio-manifest.json） ===== */
  var special = '', attr = 'battle-star', variant = '';
  function battleAttr(opt) { // 關卡的背景、屬性、島嶼 → 七種場景
    var k = [opt.bg, opt.el, opt.isle].join(' ');
    if (/snow|ice|capricorn/.test(k)) return 'battle-ice';
    if (/island|ocean|sea|water|aquarius|pisces|cancer/.test(k)) return 'battle-water';
    if (/desert|fire|aries|leo|sagittarius/.test(k)) return 'battle-fire';
    if (/castle|throne|abyss|dark|scorpio/.test(k)) return 'battle-dark';
    if (/forest|garden|meadow|wood/.test(k)) return 'battle-forest';
    if (/light|virgo|libra|gemini|taurus/.test(k)) return 'battle-light';
    return 'battle-star';
  }
  function pageMusic(page) {
    AM.battle(null); AM.hold('battle-pause', false);
    AM.base(page === 'home' ? 'home' : page === 'summon' && typeof poolIdx !== 'undefined' && poolIdx === 5 ? 'card-summon-ny' : 'card-' + page); // 節慶主題召喚有專屬音樂
  }
  var noiseBuf = null;
  function hit(t, dur, freq, vol, dest, type) { // 鼓：濾波雜訊（小鼓、鈸）
    var c = C(); if (!c) return;
    if (!noiseBuf) { var len = Math.floor(c.sampleRate * .5); noiseBuf = c.createBuffer(1, len, c.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
    var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = noiseBuf; f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest); src.start(t); src.stop(t + dur + .02);
  }
  function kick(t, vol, dest) { // 大鼓：快速下滑的正弦
    var c = C(); if (!c) return; var o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + .16);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .28);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + .3);
  }
  function pluck(m, t, dur, vol, dest, type) { // 貝斯／撥弦：三角波＋低通
    var c = C(); if (!c) return; var o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = type || 'triangle'; o.frequency.value = NOTE(m); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = .8;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .05);
  }
  document.addEventListener('click', function (e) { if (AM.state().scene === 'card-shop' && e.target.closest && e.target.closest('.cg-btn')) api.play('navigate'); });
  /* ===== 轉珠戰鬥：依屬性與場景自動套用的音效 =====
     攻擊命中、消珠、施放技能都依屬性換音色；打到弱點多一層爆擊聲；頭目戰與大傷害的打擊更重。 */
  var lastElSfx = {};
  function elTone(kind, el, at, opt) {
    var c = C(); if (!c || !sfxOn()) return;
    opt = opt || {};
    var key = kind + el, now = c.currentTime; if (lastElSfx[key] && now - lastElSfx[key] < .04) return; lastElSfx[key] = now; // 同一瞬間的重複聲音合併
    var t = now + (at || 0), v = kind === 'match' ? .55 : 1;
    switch (el) {
      case 'fire': // 爆裂：悶響＋火花劈啪
        hit(t, .2, 700, .2 * v, out, 'lowpass'); if (kind !== 'match') kick(t, .1, out);
        for (var i = 0; i < 3; i++) hit(t + .03 + i * .045 + Math.random() * .02, .035, 5000 + Math.random() * 3000, .05 * v, out, 'highpass');
        break;
      case 'water': // 水花：下滑的沖刷聲＋冒泡
        air(at || 0, .32, 3200, 350, .11 * v);
        for (var j = 0; j < 3; j++) bell(84 + j * 5 + Math.floor(Math.random() * 3), (at || 0) + .05 + j * .055, .14, .03 * v);
        break;
      case 'wood': // 木質撥弦＋葉片沙沙
        pluck(55, t, .22, .13 * v, out); pluck(62, t + .035, .2, .09 * v, out);
        hit(t + .02, .12, 2600, .05 * v, out);
        break;
      case 'light': // 清亮鐘聲＋星光
        bell(88, at || 0, .6, .055 * v); bell(95, (at || 0) + .03, .7, .045 * v); sparkle((at || 0) + .05, 3, .028 * v);
        break;
      case 'dark': // 低沉嗡鳴＋暗影湧起
        pluck(40, t, .5, .12 * v, out, 'sawtooth'); pluck(47, t + .02, .45, .06 * v, out, 'sawtooth');
        air(at || 0, .42, 380, 1600, .09 * v);
        break;
      case 'heal': // 回復珠：柔和和弦
        bell(79, at || 0, .5, .035 * v); bell(84, (at || 0) + .05, .55, .03 * v);
        break;
    }
    if (opt.weak) { bell(100, (at || 0) + .04, .35, .04); hit(t + .02, .06, 7000, .05, out, 'highpass'); } // 打到弱點：清脆爆擊
  }
  function sfxOn() { return AM.get('on.sfx') && !AM.get('mute'); }
  var foeN = 0, revAt = 0, revK = -1, RK = { N: 0, R: 1, SR: 2, SSR: 3 };
  var api = {
    on: sfxOn,
    get: function (k) { if (k === 'sfx') return sfxOn(); if (VOL[k]) return AM.get('on.' + VOL[k]) && !AM.get('mute') ? AM.get(VOL[k]) : 0; return st[k]; },
    set: function (k, v) {
      if (k === 'sfx') return AM.set('on.sfx', !!v);
      if (VOL[k]) { v = Math.max(0, Math.min(1, Number(v) || 0)); if (v && AM.get('mute')) AM.set('mute', false); if (v) AM.set(VOL[k], v); return AM.set('on.' + VOL[k], v > 0); } // 拉到 0＝關掉那個聲道
      st[k] = v; persist();
    },
    toggle: function () { if (AM.get('mute')) { AM.set('mute', false); AM.set('on.sfx', true); } else AM.set('on.sfx', !AM.get('on.sfx')); return sfxOn(); },
    scene: pageMusic,
    focus: function (k, on) { var id = { 'chest-game': 'wq-chest', 'review-game': 'wq-review', 'ascend-question': 'ascend-question' }[k]; if (id) return on ? AM.enter(k, id) : AM.leave(k); if (k === 'card-theme') AM.hold(k, on); }, // 朗讀、錄音由 AM 自動處理
    enter: AM.enter,
    leave: AM.leave,
    stop: AM.clear,
    /* 戰鬥開始／結束：依屬性、精英、魔王、世界王、公會魔王選音樂 */
    battle: function (on, opt) {
      AM.hold('battle-pause', false); if (!on) { special = ''; return AM.battle(null); } opt = opt || {};
      attr = battleAttr(opt); variant = opt.bg || opt.isle || opt.el || ''; special = opt.squad === '公會魔王' ? 'battle-guild-boss' : opt.wb ? 'battle-world-boss' : ''; // 公會魔王也帶 wb，要先判斷
      AM.battle(special || attr, special ? '' : variant, true); if (!special && !opt.waves) api.wave(opt.boss ? 'boss' : opt.elite ? 'elite' : 'mob');
    },
    wave: function (kind) { if (!special) AM.phase(kind === 'boss' ? 'battle-boss' : kind === 'elite' ? 'battle-elite' : null); }, // 換波：精英、魔王波換成專屬音樂
    rage: function () { if (special !== 'battle-world-boss') AM.phase(special ? 'battle-guild-rage' : 'battle-rage'); AM.fx('foe-rage'); },
    pause: function (on) { AM.hold('battle-pause', !!on); },
    end: function (win) { api.battle(false); AM.sting(win ? 'victory' : 'loss', 3); },
    foe: function (u, i, kind) { if (!u) return; var id = u._au || (u._au = ++foeN); AM.foe((u.name || 'foe') + '#' + id, i, u.el, kind || (u.boss || u.kind === 'boss' ? 'big' : '')); }, // 每隻怪物自己的攻擊聲、自己的計時
    /* 揭曉：只在卡片翻到正面的瞬間呼叫。連續翻開時，同級或較低的只留一聲輕響，不會十聲疊在一起 */
    reveal: function (rar, soft) { var n = Date.now(), k = RK[rar] || 0; if (n - revAt < 700 && k <= revK) { if (AM.can('reveal-tick', .3)) bell(pent(8 + k), 0, .3, .025); return; } revAt = n; revK = k; api.play('reveal-' + rar.toLowerCase(), 0, soft); },
    bgm: function () { }, duck: function () { }, // 召喚動畫有自己的音樂；朗讀時的音量由 AM 自動處理
    whoosh: function () { api.play('summon-start'); },
    flip: function (at) { if (AM.can('flip', .2)) { air(at, .14, 2500, 6000, .05); bell(91, at + .03, .5, .05); } },
    chime: function (rar, at, soft) { if (AM.can('chime', 1)) chime(rar, at, soft); },
    /* 消珠：保留 Combo 越高音越高的刮奏，再疊上該屬性的音色 */
    match: function (el, combo) { if (!sfxOn()) return; api.play('match', 0, false, combo); elTone('match', el); },
    /* 角色攻擊命中：屬性音色；weak＝打到弱點 */
    atk: function (el, weak) { elTone('atk', el, 0, { weak: weak }); },
    aoe: function (el, weak) { if (!sfxOn()) return; elTone('atk', el, 0, { weak: weak }); api.play('aoe'); }, // 全體攻擊：多一層掃過全場的風聲和餘響
    /* 施放技能：魔法陣＋施放者屬性；轉珠時配合翻轉動畫逐顆往上爬音 */
    skill: function (el, conv) {
      if (!sfxOn()) return; api.play('magic-circle'); elTone('skill', el, .05);
      for (var i = 0; i < Math.min(conv || 0, 12); i++) bell(pent(5 + i), .12 + i * .035, .35, .03);
    },
    /* 總傷害打擊：頭目戰更重；大傷害多一聲低音轟鳴 */
    impact: function (big, boss) {
      if (!sfxOn()) return; api.play('hit');
      var c = C(); if (!c) return; var t = c.currentTime;
      if (boss) { kick(t, .22, out); bell(31, .03, .9, .12); }
      if (big) { kick(t + .05, .18, out); hit(t + .05, .5, 160, .16, out, 'lowpass'); }
    },
    play: function (name, at, soft, k) {
      if (!AM.can(name, /reveal|victory|loss|complete/.test(name) ? 1.5 : .4, /reveal|victory|loss|hurt/.test(name))) return; at = at || 0; C();
      switch (name) {
        case 'navigate': bell(79,0,.22,.025); bell(84,.06,.3,.02); break;
        case 'victory': [72,76,79,84].forEach(function (n,i) { bell(n,i*.16,1.5,.065); }); pad([48,55,60],.45,2,.025); break;
        case 'swap': bell(72, 0, .15, .035); break;
        case 'match': gliss(0, Math.min(k || 0, 7), 3, .055, .065, 67); break;
        case 'hit': air(0, .23, 1800, 110, .23); bell(40, .04, .38, .12); break;
        case 'aoe': air(0, .5, 420, 5200, .12); [55, 62, 67].forEach(function (m, i) { bell(m, .05 + i * .05, .6, .05); }); break;
        case 'aim': bell(88, 0, .16, .05); bell(95, .07, .3, .05); break;
        case 'aim-off': bell(83, 0, .18, .035); break;
        case 'hurt': air(0, .4, 680, 90, .25); bell(35, .08, .7, .14); break;
        case 'miss': bell(62, 0, .4, .065); bell(57, .14, .46, .06); break;
        case 'loss': [64,60,57,52].forEach(function (n,i) { bell(n,i*.22,1.6,.09); }); break;
        case 'summon-start': air(at, 1.2, 1500, 8000, .05); gliss(at + .1, 0, 6, .09, .07); break;
        case 'magic-circle': gliss(at, -5, 10, .06, .065, 72); pad([48, 55, 64], at, 2, .025); break;
        case 'card-rise': [79, 84, 88, 91, 96].forEach(function (m, i) { bell(m, at + i * .11, 1, .06); }); air(at, .9, 3000, 9000, .03); break;
        case 'card-deal': bell(pent(8 + Math.floor(Math.random() * 5)), at, .45, .035); air(at, .08, 3000, 5000, .025); break;
        case 'card-hover': bell(96, at, .5, .025); bell(100, at + .09, .5, .02); break;
        case 'card-flip': api.flip(at); break;
        case 'reveal-n': case 'reveal-r': case 'reveal-sr': case 'reveal-ssr': chime(name.slice(7).toUpperCase(), at, soft); break;
        case 'star-appear': bell(pent(7 + (k || 0)), at, .8, .06); break;
        case 'summon-complete': [[84, 0], [79, .16], [81, .32], [84, .48]].forEach(function (n) { bell(n[0], at + n[1], 1.4, .07); }); pad([60, 64, 67], at + .48, 2, .02); sparkle(at + .6, 4, .025); break;
      }
    }
  };
  AM.game = api;
  ['navigate', 'victory', 'swap', 'hit', 'hurt', 'miss', 'loss', 'summon-start', 'magic-circle', 'card-rise', 'card-flip', 'summon-complete'].forEach(function (n) { AM.reg(n, function () { api.play(n); }); });
  if (document.getElementById) { var home = document.getElementById('homeView'); if (home && !home.hidden) AM.base('home'); }
  return api;
})();
CG.sfxToggle = function (btn) { var on = Sfx.toggle(); document.querySelectorAll('.rv-snd').forEach(function (b) { b.textContent = on ? '🔊' : '🔇'; b.classList.toggle('off', !on); }); };
function sndBtn() { return '<button class="rv-snd' + (Sfx.on() ? '' : ' off') + '" onclick="event.stopPropagation();CG.sfxToggle(this)" title="音效 開／關" aria-label="音效開關">' + (Sfx.on() ? '🔊' : '🔇') + '</button>'; }
CG.pull = async function (n) {
  var w = W(), useGem = false;
  if (CG._pulling) return;
  if (w.wishTicket < n) { // 星願券不足：每張用 50 星鑽補足
    var lack = n - w.wishTicket, gems = lack * GEM_PER_TICKET;
    if (w.starGem < gems) return A.toast('星鑽不足，需要 ' + fmt(gems) + ' 星鑽');
    if (!confirm('星願券不足，可用星鑽補足（每張 ' + GEM_PER_TICKET + ' 星鑽）\n這次需要 ' + lack + ' 張 → 使用 ' + fmt(gems) + ' 星鑽，確定嗎？')) return;
    useGem = true;
  }
  var got = [];
  if (cloudOn()) { // 雲端模式：由雲端扣券、決定稀有度與保底
    if (sqPendGet()) { await sqResume(true); return; } // 上次召喚還沒確認（網路中斷或關掉網頁）：先完成那一次
    var Q = sqGet();
    if (Q && Q.q.length >= n) return sqFast(n, useGem, Q); // 預抽：馬上翻牌，背景向雲端確認
    CG._pulling = true; var w = Summon.start(n); // 還沒有預抽亂數：進場動畫先跑，雲端結果回來才發牌
    var j; try { j = await cloudTx('summon', { n: n, useGem: useGem }); } catch (e) { CG._pulling = false; w.abort(); return A.toast('⚠️ ' + e.message); }
    CG._pulling = false; sqTake(j);
    j.pulls.forEach(function (x) { takePull(pickPull(x), n, got); });
    save();
    got.forEach(function (g) { if (!g.inst && !g.it) g.inst = S.cards.find(function (c) { return c.cid === g.d.id; }); });
    w.deal(got); return;
  }
  if (useGem) { A.wallet.add('starGem', -gems); A.wallet.add('wishTicket', lack); }
  S.inv.tickets -= n;
  var pity = W().pityCount, hiGot = false;
  for (var i = 0; i < n; i++) {
    var force = null;
    if (pity >= PITY_SSR - 1) force = 'SSR'; // 保底：前 49 抽沒有 SSR → 第 50 抽必定 SSR
    else if (n === 10 && i === 9 && !hiGot) force = Math.random() < RARITY.SSR.rate / (RARITY.SSR.rate + RARITY.SR.rate) ? 'SSR' : 'SR'; // 十連第 10 抽 SR 以上
    var d = takePull(rollPull(force), n, got);
    pity = d.rar === 'SSR' ? 0 : pity + 1; // 角色、道具共用保底計數
    if (d.rar === 'SR' || d.rar === 'SSR') hiGot = true;
  }
  A.wallet.set('pityCount', pity);
  save(); // 結果在動畫開始前就已決定並存檔：中途離開、重新整理、跳過都不會改變結果
  got.forEach(function (g) { if (!g.inst && !g.it) g.inst = S.cards.find(function (c) { return c.cid === g.d.id; }); });
  Summon.run(got);
};
CG.pullOnce = CG.pull;
/* ---------- 召喚預抽：雲端先給「接下來 10 抽」的亂數，按下去用同一套算法馬上算出結果翻牌；
 * 同時送出召喚，雲端用同一串亂數計算、扣券、存檔。雲端確認前不寫入存檔；結果不同（例如 GM 剛改機率）以雲端為準修正。 */
var sqHold = false, sqDirty = false, sqWarmAt = 0;
function sqLsKey(k) { return 'zodiac_' + k + '_' + A.user(); }
function sqGet() { try { var o = JSON.parse(localStorage.getItem(sqLsKey('sq')) || 'null'); return o && Array.isArray(o.q) ? o : null; } catch (e) { return null; } }
function sqSet(o) { try { if (o) localStorage.setItem(sqLsKey('sq'), JSON.stringify(o)); else localStorage.removeItem(sqLsKey('sq')); } catch (e) { } }
function sqTake(j) { if (j && Array.isArray(j.next) && !j.dup) sqSet({ k: j.k, q: j.next }); else sqSet(null); }
function sqPendGet() { try { return JSON.parse(localStorage.getItem(sqLsKey('sqpend')) || 'null'); } catch (e) { return null; } }
function sqPendSet(o) { try { if (o) localStorage.setItem(sqLsKey('sqpend'), JSON.stringify(o)); else localStorage.removeItem(sqLsKey('sqpend')); } catch (e) { } }
function sqRoll(q, n, p) { // 和雲端 sumRoll 一模一樣的算法
  var rate = {}, hi = false, pulls = [];
  ['N', 'R', 'SR', 'SSR'].forEach(function (k) { rate[k] = RARITY[k].rate; });
  for (var i = 0; i < n; i++) {
    var t = q[i], r = t[0], cum = 0, rar = 'N';
    ['SSR', 'SR', 'R', 'N'].forEach(function (k) { cum += rate[k]; if (r <= cum && rar === 'N') rar = k; });
    if (p >= PITY_SSR - 1) rar = 'SSR';
    else if (n === 10 && i === 9 && !hi) rar = t[1] < rate.SSR / (rate.SSR + rate.SR) ? 'SSR' : 'SR';
    var isIt = t[2] < ITEM_RATIO[rar], sh = isIt && t[3] < SUMMON_SHARD.p ? SUMMON_SHARD.n[rar] : 0;
    if (sh) isIt = false;
    pulls.push({ rar: rar, item: isIt, sh: sh, a: t[4], b: t[5], c: t[6] });
    p = rar === 'SSR' ? 0 : p + 1; if (rar === 'SR' || rar === 'SSR') hi = true;
  }
  return pulls;
}
function sqSame(a, b) { return a.length === b.length && a.every(function (x, i) { var y = b[i]; return x.rar === y.rar && !!x.item === !!y.item && (+x.sh || 0) === (+y.sh || 0) && x.a === y.a && x.b === y.b && x.c === y.c; }); }
var SQ_KEYS = ['cards', 'inv', 'teams', 'prog', 'support', 'words', 'items'];
function sqSnap() { var o = {}; SQ_KEYS.forEach(function (k) { o[k] = S[k] === undefined ? undefined : JSON.stringify(S[k]); }); return o; }
function sqRestore(o) { SQ_KEYS.forEach(function (k) { if (o[k] !== undefined) S[k] = JSON.parse(o[k]); }); }
function sqApply(pulls, n) { var got = []; pulls.forEach(function (x) { takePull(pickPull(x), n, got); }); got.forEach(function (g) { if (!g.inst && !g.it) g.inst = S.cards.find(function (c) { return c.cid === g.d.id; }); }); return got; }
function sqRelease() { sqHold = false; sqDirty = false; save(); }
function sqFast(n, useGem, Q) {
  if (CG._pulling) return A.toast('上一次召喚正在跟雲端確認，請稍等一下');
  CG._pulling = true;
  var data = { n: n, useGem: useGem, k: Q.k, txid: 'sq' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
  var pred = sqRoll(Q.q, n, W().pityCount), snap = sqSnap();
  sqPendSet({ n: n, useGem: useGem, k: Q.k, txid: data.txid, at: Date.now() }); sqSet(null); // 這串亂數用掉了；雲端回來會給下一串
  var req = cloudTx('summon', data); // 先送出，再翻牌
  sqHold = true;
  var got = sqApply(pred, n);
  Summon.run(got);
  req.then(function (j) {
    CG._pulling = false; sqPendSet(null); sqTake(j); window.dispatchEvent(new Event('zsqready'));
    if (sqSame(j.pulls, pred)) { sqRelease(); return; }
    sqRestore(snap); var got2 = sqApply(j.pulls, n); sqRelease(); // 雲端結果不同：以雲端為準
    Summon.close(); A.toast('卡池設定剛更新，召喚結果以雲端為準'); Summon.run(got2);
  }, function (e) {
    CG._pulling = false; window.dispatchEvent(new Event('zsqready')); sqRestore(snap); sqRelease(); Summon.close();
    if (e && e.net) A.toast('⚠️ 連線中斷，這次召喚還沒確認；下次打開召喚會自動向雲端確認，不會重複扣星願券');
    else { sqPendSet(null); A.toast('⚠️ ' + ((e && e.message) || '召喚失敗') + '（這次召喚已取消，沒有扣星願券）'); }
    if (S.page === 'summon') render();
  });
}
function sqResume(show) { // 續傳上次沒確認的召喚（同一個交易編號：雲端已處理過就直接拿回結果，不會重複扣）
  var pd = sqPendGet(); if (!pd || !cloudOn() || CG._pulling) return Promise.resolve();
  CG._pulling = true;
  return cloudTx('summon', { n: pd.n, useGem: pd.useGem, k: pd.k, txid: pd.txid }).then(function (j) {
    CG._pulling = false; sqPendSet(null); sqSet(null);
    var got = sqApply(j.pulls, pd.n); save();
    A.toast('✨ 上次的召喚已完成確認');
    if (show) Summon.run(got); else if (S.page === 'summon') render();
  }, function (e) {
    CG._pulling = false;
    if (!(e && e.net)) { sqPendSet(null); A.toast('⚠️ 上次的召喚沒有成功：' + ((e && e.message) || '') + '（沒有扣星願券）'); }
    else if (show) A.toast('⚠️ 還是連不上雲端，請確認網路後再試一次');
  });
}
function sqWarm() { // 進召喚頁：先拿好預抽亂數，之後按召喚就能馬上翻牌
  if (!cloudOn() || !A.user()) return;
  if (sqPendGet()) { sqResume(false); return; }
  if (sqGet() || Date.now() - sqWarmAt < 30000) return;
  sqWarmAt = Date.now();
  A.cloud.api('summonQ', {}).then(function (j) { if (j && j.success && Array.isArray(j.next)) sqSet({ k: j.k, q: j.next }); }).catch(function () { });
}
function takePull(pr, n, got) { // 把一抽的結果放進背包或卡冊，並記在召喚紀錄
  var d;
  if (pr.cf) { // 角色卡片碎片：放進背包，集滿就合成那張角色卡
    var cd = pr.cf, cf = S.inv.cfrag = S.inv.cfrag || {}, need = cfNeed(cd), mg = 0, mres = null;
    cf[cd.id] = cfCnt(cd.id) + pr.n;
    while (cf[cd.id] >= need) { cf[cd.id] -= need; mres = addCard(cd.id, true); mg++; }
    if (!cf[cd.id]) delete cf[cd.id];
    d = cfD(cd);
    got.push({ d: d, it: cfIt(cd), ik: 'cf:' + cd.id, qty: pr.n, capped: false, frag: 0, cf: pr.n, cd: cd, mg: mg, mdup: !!(mres && mres.dup) });
    S.inv.hist.push({ n: cd.zh + '碎片 ×' + pr.n + (mg ? '（合成角色卡）' : ''), r: cd.rar, t: Date.now(), item: 'cf:' + cd.id, k: n === 10 ? 'x10' : 'x1' });
  } else if (pr.item) { // 道具：不轉碎片，直接疊加
    var ir = addItem(pr.item, 1); d = itemD(pr.item);
    got.push({ d: d, it: ITEMS[pr.item], ik: pr.item, qty: 1, capped: ir.capped, frag: 0 });
    S.inv.hist.push({ n: d.zh, r: d.rar, t: Date.now(), item: pr.item, k: n === 10 ? 'x10' : 'x1' });
  } else {
    d = pr.card; var res = addCard(d.id, true);
    got.push({ d: d, inst: res.inst, frag: res.dup && !res.copy ? RARITY[d.rar].frag : 0, dup: res.copy ? 1 : 0 });
    S.inv.hist.push({ n: d.zh, r: d.rar, t: Date.now(), id: d.id, k: n === 10 ? 'x10' : 'x1', dup: res.dup ? 1 : 0 });
  }
  return d;
}
/* 星願券收集說明＋給券介面（每日任務／學習任務完成時呼叫 CG.rewardTickets(1)） */
CG.rewardTickets = function (n) { n = Math.max(1, Math.round(n || 1)); A.wallet.add('wishTicket', n); save(); A.toast('🌟 獲得星願券 ×' + n); if (S.page === 'summon') render(); };
CG.ticketHelp = function () {
  var ov = document.createElement('div'); ov.className = 'ci-ov tk-ov';
  ov.innerHTML = '<div class="tk-box" role="dialog" aria-label="收集星願券"><button class="ci-x" aria-label="關閉">✕</button><b class="tk-h">收集星願券</b><ul>' +
    '<li><i>📅</i>每日簽到：單日星鑽 ×20，雙日星願召喚券 ×1（台灣時間）</li><li><i>✅</i>完成今日任務，獲得星願券 ×1</li><li><i>📚</i>完成學習任務，獲得星願券 ×1</li>' +
    '<li><i>💠</i>用星辰碎片到碎片商店兌換星願券 ×5</li><li><i>💎</i>星願券不足，可用星鑽補足（每張 ' + GEM_PER_TICKET + ' 星鑽）</li></ul>' +
    '<button class="tk-go" onclick="this.closest(\'.tk-ov\').remove();CG.go(\'shop\')">前往碎片商店</button></div>';
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.classList.contains('ci-x')) ov.remove(); });
  document.body.appendChild(ov);
};

/*@summon*/ var Summon = cgPart('CG_SUMMON', 'cardgame-summon', '1')({
  S: S, save: save, cardDef: cardDef, avatarOf: avatarOf, esc: esc, CardVoice: CardVoice, itemFace: itemFace, faceOf: faceOf, fxHtml: fxHtml, dupTxt: dupTxt, Sfx: Sfx, W: W, ELEMENTS: ELEMENTS, fmt: fmt,
  A: A, render: render, tierOf: tierOf, itemCnt: itemCnt, cfCnt: cfCnt, cfNeed: cfNeed,
  get GEM_PER_TICKET() { return GEM_PER_TICKET; }
});

/* ---------- 碎片兌換 ---------- */
/* 碎片商店：指定角色每週輪換（SR ×3、SSR ×2），每日商品每天 0 點刷新、各限購 1 次 */
var SHOP_PRICE = { SR: 400, SSR: 1200, mat: 150, tix: 300, rename: 500 }; // rename 用星鑽
function weekNo() { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return Math.floor(d.getTime() / 6048e5); } // 每週一換
function seeded(list, seed, n) {
  return list.map(function (x) { var h = Math.sin((x.id + 1) * 9301 + seed * 49297) * 233280; return { x: x, k: h - Math.floor(h) }; })
    .sort(function (p, q) { return p.k - q.k; }).slice(0, n).map(function (o) { return o.x; });
}
function shopWeek() { var w = weekNo(); return seeded(CARDS.filter(function (d) { return d.rar === 'SR'; }), w, 3).concat(seeded(CARDS.filter(function (d) { return d.rar === 'SSR' && !d.fest && !d.wb; }), w, 2)); }
function shopDay() {
  if (!S.inv.shop || S.inv.shop.day !== today()) S.inv.shop = { day: today(), tix: 0, mat: 0 };
  var n = new Date(); n = Math.floor((n.getTime() - n.getTimezoneOffset() * 6e4) / 864e5);
  return { s: S.inv.shop, el: EKEYS[n % EKEYS.length] }; // 今日進化素材屬性每天輪替
}
function pgShop() {
  var shard = S.inv.frag, day = shopDay(), mat = MATS[day.el];
  var weekCards = shopWeek().map(function (d) {
    var owned = S.cards.some(function (c) { return c.cid === d.id; }), price = SHOP_PRICE[d.rar], can = !owned && shard >= price;
    return '<div class="sh-item ch r-' + d.rar + '"><button class="sh-face" onclick="CG.cardInfo(' + d.id + ')" title="查看角色">' + faceImg(d) +
      '<span class="rb">' + d.rar + '</span><img class="elb" src="assets/battle/badge-' + d.el + '.png" alt=""></button>' +
      '<b>' + esc(d.zh) + '</b><small>' + ELEMENTS[d.el].name + '・' + d.race + '</small>' +
      '<button class="sh-buy"' + (owned ? ' disabled>已擁有' : (can ? '' : ' disabled') + ' onclick="CG.buy(\'ch\',' + d.id + ')"><img src="assets/cg/ic-crystal2.png" alt="">' + fmt(price)) + '</button></div>';
  }).join('');
  var daily = [
    ['tix', '<img src="assets/cg/icon-ticket.png" alt="">', '星願券 ×5', '可進行 5 次單抽', SHOP_PRICE.tix, day.s.tix],
    ['mat', '<span class="emo">' + ELEMENTS[day.el].orb + '</span>', mat + ' ×2', '今日素材・R 進化到 SR 所需', SHOP_PRICE.mat, day.s.mat]
  ].map(function (it) {
    var sold = it[5] >= 1, can = !sold && shard >= it[4];
    return '<div class="sh-item dl"><div class="sh-ico">' + it[1] + '</div><b>' + it[2] + '</b><small>' + it[3] + '</small>' +
      '<button class="sh-buy"' + (sold ? ' disabled>今日已購買' : (can ? '' : ' disabled') + ' onclick="CG.buy(\'' + it[0] + '\')"><img src="assets/cg/ic-crystal2.png" alt="">' + fmt(it[4])) + '</button><em>每日限購 1</em></div>';
  }).join('');
  return head('碎片兌換商店') + '<div class="cg-body"><div class="cg-panel sh-page">' +
    '<div class="sh-top"><span class="sh-bal"><img src="assets/cg/ic-crystal2.png" alt="">星辰碎片 <b>' + fmt(shard) + '</b></span>' +
      '<small>重複抽到的角色會自動轉成碎片：N 5・R 15・SR 40・SSR 120</small></div>' +
    '<h3 class="sh-h">⭐ 本週指定角色<small>每週一輪換</small></h3><div class="sh-row">' + weekCards + '</div>' +
    '<h3 class="sh-h">🕛 每日商品<small>每天 0 點刷新</small></h3><div class="sh-row">' + daily + '</div>' +
    '<h3 class="sh-h">💎 星鑽商品<small>持有星鑽 ' + fmt(W().starGem) + '</small></h3><div class="sh-row"><div class="sh-item dl"><div class="sh-ico"><img src="' + itemFace('rename') + '" alt=""></div><b>改名卡 ×1</b><small>修改角色名稱用・目前持有 ' + itemCnt('rename') + ' 張</small>' +
      '<button class="sh-buy"' + (W().starGem >= SHOP_PRICE.rename ? '' : ' disabled') + ' onclick="CG.buy(\'rename\')"><img src="assets/cg/icon-diamond.png" alt="">' + fmt(SHOP_PRICE.rename) + '</button><em>不限購買次數</em></div></div>' +
  '</div></div>';
}
CG.buy = function (kind, cid) {
  var day = shopDay(), price, label;
  if (kind === 'ch') {
    var d = cardDef(cid); price = SHOP_PRICE[d.rar]; label = '「' + d.zh + '」（' + d.rar + '）';
    if (shopWeek().indexOf(d) < 0) return A.toast('這個角色不在本週商店');
    if (S.cards.some(function (c) { return c.cid === cid; })) return A.toast('已經擁有這個角色');
  } else if (kind === 'tix' || kind === 'mat') {
    if (day.s[kind] >= 1) return A.toast('今天已經買過了，明天再來吧！');
    price = SHOP_PRICE[kind]; label = kind === 'tix' ? '星願券 ×5' : MATS[day.el] + ' ×2';
  } else if (kind === 'rename') {
    price = SHOP_PRICE.rename;
    if (W().starGem < price) return A.toast('星鑽不足（需要 ' + fmt(price) + '）');
    if (!confirm('用 ' + fmt(price) + ' 星鑽購買 改名卡 ×1？')) return;
    A.wallet.add('starGem', -price); addItem('rename', 1); save(); A.toast('購買成功：改名卡 ×1'); render(); return;
  } else return;
  if (S.inv.frag < price) return A.toast('星辰碎片不足（需要 ' + fmt(price) + '）');
  if (!confirm('用 ' + fmt(price) + ' 星辰碎片兌換 ' + label + '？')) return;
  S.inv.frag -= price;
  if (kind === 'ch') S.cards.push(newInst(cid));
  else if (kind === 'tix') { S.inv.tickets += 5; day.s.tix++; }
  else { S.inv.mats[day.el] = (S.inv.mats[day.el] || 0) + 2; day.s.mat++; }
  save(); A.toast('兌換成功：' + label); render();
};

/*@shop*/ var pgWish = cgPart('CG_SHOP', 'cardgame-shop', '2')({
  ITEMS: ITEMS, S: S, $: $, render: render, today: today, weekNo: weekNo, W: W, itemCnt: itemCnt, itemFace: itemFace, esc: esc, fmt: fmt, ITEM_CATS: ITEM_CATS, head: head, open: open,
  ITEM_MAX: ITEM_MAX, modal: modal, cloudOn: cloudOn, cloudTx: cloudTx, addItem: addItem, save: save, A: A, CARDS: CARDS, avatarOf: avatarOf, cardDef: cardDef, newInst: newInst, load: load, cfNeed: cfNeed, cfCnt: cfCnt,
  addCard: addCard, exMat: exMat, faceOf: faceOf, exCnt: exCnt, STAR_TOP: STAR_TOP, CGD: CGD, ELEMENTS: ELEMENTS,
  get WQ() { return WQ; }
});

/* ---------- 隊伍編成 ---------- */
function teamPortrait(d, stage) {
  var src = avatarOf(d, stage);
  var crop = (!d.art || src === 'assets/cg/ic-dragon2.png') ? 'portrait-square' : src.indexOf('assets/cg/card-') === 0 ? 'portrait-card' : 'portrait-art';
  return '<img class="team-portrait ' + crop + '" src="' + src + '" alt="">';
}
function teamElement(d) { return '<img class="team-element" src="assets/battle/badge-' + d.el + '.png" alt="' + ELEMENTS[d.el].name + '屬性" title="' + ELEMENTS[d.el].name + '屬性">'; }
function otherTeamFor(uid) {
  return S.teams.find(function (tm, i) { return i !== S.teamIdx && tm.slots.indexOf(uid) >= 0; });
}
var tmF = { el: '', desc: true };
function pgTeam() {
  var t = S.teams[S.teamIdx];
  var used = {};
  S.teams.forEach(function (tm, i) { if (i !== S.teamIdx) tm.slots.forEach(function (u) { if (u) used[u] = tm.name; }); });
  var stats = teamStats(t);
  var combos = teamCombos(t);
  var slots = t.slots.map(function (u, i) {
    var c = u ? findInst(u) : null, d = c ? cardDef(c.cid) : null;
    return '<div class="tm-slot' + (i === 0 ? ' lead' : i === 5 ? ' sup' : '') + (c ? ' fill' : '') + (i === S.slotSel ? ' sel' : '') + '" onclick="CG.slot(' + i + ')">' +
      '<i class="tm-tag">' + (i === 0 ? '隊長' : i === 5 ? '支援' : '隊員 ' + i) + '</i>' +
      (c ? '<img class="tm-img" src="' + faceOf(d, c.stage) + '" alt="">' + teamElement(d) +
        '<button class="tm-info" onclick="event.stopPropagation();CG.cardInfo(' + d.id + ',\'' + c.uid + '\')" title="查看詳細資料" aria-label="查看' + esc(d.zh) + '的詳細資料">i</button>' +
        '<b>' + esc(d.zh) + '</b><small>Lv.' + c.lv + ' ⚔' + fmt(cardPower(c)) + '</small>' : '<i class="tm-plus">＋</i>') + '</div>';
  }).join('');
  var list = S.cards.slice();
  if (tmF.el) list = list.filter(function (c) { return cardDef(c.cid).el === tmF.el; });
  list.sort(function (a, b) { return tmF.desc ? cardPower(b) - cardPower(a) : cardPower(a) - cardPower(b); });
  var filter = '<button class="tm-f' + (!tmF.el ? ' on' : '') + '" onclick="CG.tmEl(\'\')">全部</button>' +
    ['fire', 'water', 'wood', 'light', 'dark'].map(function (e) {
      return '<button class="tm-f' + (tmF.el === e ? ' on' : '') + '" onclick="CG.tmEl(\'' + e + '\')" title="' + ELEMENTS[e].name + '屬性"><img src="assets/cg/orb-' + e + '.png" alt="' + ELEMENTS[e].name + '屬性"></button>';
    }).join('') + '<button class="tm-f sort" onclick="CG.tmSort()">⚔ 戰力 ' + (tmF.desc ? '↓' : '↑') + '</button>';
  return '<div class="hub-scene tm-scene">' + head('隊伍編成') + '<div class="cg-body tm-body">' +
    '<div class="tm-tabs">' + S.teams.map(function (tm, i) {
      return '<button class="' + (i === S.teamIdx ? 'on' : '') + '" onclick="CG.team(' + i + ')">' + esc(tm.name) + (tm === activeTeam() ? ' · 出戰' : '') + '</button>';
    }).join('') + '</div>' +
    '<div class="tm-acts"><input id="tName" value="' + esc(t.name) + '" onchange="CG.rename(this.value)">' +
    '<button onclick="CG.auto()">✦ 自動編成</button><button class="cat' + (t.slots[5] === 'star-pet' ? ' on' : '') + '" onclick="CG.starPet()"><img src="assets/cg/tm-cat.webp" alt="">白貓星寵</button>' +
    '<button onclick="CG.clearTeam()">清空</button><button class="save" onclick="CG.saveTeam()">儲存隊伍</button></div>' +
    '<div class="tm-slots">' + slots + '</div>' +
    '<div class="tm-side"><button class="tm-deploy" onclick="CG.deployTeam()"' + (t === activeTeam() ? ' disabled' : '') + '>' + (t === activeTeam() ? '✓ 目前出戰隊伍' : '設為出戰隊伍') + '</button><div class="tm-pw"><small>隊伍戰力</small><b>' + fmt(teamPower(t)) + '</b></div>' +
    '<div class="tm-st"><span>生命 <b>' + fmt(stats.hp) + '</b></span><span>攻擊 <b>' + fmt(stats.atk) + '</b></span><span>回復 <b>' + fmt(stats.rec) + '</b></span></div>' +
    (stats.lead ? '<div class="tm-lead"><small>隊長技能</small>' + esc(stats.lead) + '</div>' : '') +
    (combos.length ? '<div class="tm-cb">' + combos.map(function (c) { return '<span>✦ ' + c + '</span>'; }).join('') + '</div>' : '') + '</div>' +
    '<div class="tm-pick"><div class="tm-fr">' + filter + '</div><div class="tm-grid">' +
    (list.length ? list.map(function (c) {
      var dd = cardDef(c.cid);
      return '<div class="tm-cw"><button class="tm-cd r-' + dd.rar + (used[c.uid] ? ' use' : '') + '"' + (used[c.uid] ? ' disabled' : '') + ' onclick="CG.pick(\'' + c.uid + '\')">' + teamElement(dd) +
        '<img class="tm-img" src="' + faceOf(dd, c.stage) + '" alt=""><b>' + esc(dd.zh) + '</b><small>Lv.' + c.lv + ' ⚔' + fmt(cardPower(c)) + '</small>' +
        (used[c.uid] ? '<i class="tm-use">' + esc(used[c.uid]) + ' 編成中</i>' : '') + '</button>' +
        '<button class="tm-info" onclick="CG.cardInfo(' + dd.id + ',\'' + c.uid + '\')" title="查看詳細資料" aria-label="查看' + esc(dd.zh) + '的詳細資料">i</button></div>';
    }).join('') : '<p class="tm-none">沒有符合條件的卡片</p>') + '</div></div></div></div>';
}
CG.tmEl = function (el) { tmF.el = tmF.el === el ? '' : el; render(); };
CG.tmSort = function () { tmF.desc = !tmF.desc; render(); };
CG.deployTeam = function () {
  if (!teamHasMember(S.teams[S.teamIdx])) return A.toast('請先加入隊員，再設為出戰隊伍');
  S.prog.battleTeamIdx = S.teamIdx; save(); render();
  A.toast('已將「' + S.teams[S.teamIdx].name + '」設為出戰隊伍');
};
CG.saveTeam = function () { save(); A.toast('✅ 隊伍已儲存！'); };
function teamStats(t) {
  var hp = 0, atk = 0, rec = 0, lead = '';
  t.slots.forEach(function (u, i) {
    var c = u ? findInst(u) : null; if (!c) return;
    var st = instStats(c), d = cardDef(c.cid);
    hp += st.hp; rec += st.rec;
    atk += Math.round(st.atk * (i === 0 ? 1 : 1));
    if (i === 0) lead = d.lead.name + '（' + d.lead.desc + (curRar(c) === 'SSR' && !d.fest ? '轉珠時間 +1 秒' : '') + '）';
  });
  return { hp: hp, atk: atk, rec: rec, lead: lead };
}
var ELE_BOND = CGD.ELE_BOND;
function elementalBond(t) {
  var n = 0;
  t.slots.forEach(function (u) { var c = u ? findInst(u) : null; if (c && cardDef(c.cid).race === '元素族') n++; });
  var b = null;
  ELE_BOND.forEach(function (x) { if (n >= x[0]) b = x; });
  return b ? { n: n, name: b[1], atk: b[2], hp: b[3], rec: b[4], time: b[5], desc: b[6] } : null;
}
function newYearSet(t) {
  var ids = new Set();
  (t && t.slots || []).forEach(function (uid) {
    var c = uid && findInst(uid), d = c && cardDef(c.cid);
    if (d && d.fest === 'newyear' && d.eventYear === 2027) ids.add(d.id);
  });
  return ids.size === 5 ? 1.25 : 1;
}
function leaderMatches(d) { return BT.leadRace ? d.race === BT.leadRace : d.el === BT.leadEl; }
function leaderAttack(d, combo) {
  if (!live(0)) return 1;
  var match = leaderMatches(d), m = match ? BT.leadMult : 1;
  if (match && BT.leadComboMin && combo >= BT.leadComboMin) m *= BT.leadComboMult;
  return m * (BT.leadAll || 1);
}
function teamCombos(t) {
  var els = {}, races = {}, out = [];
  if (newYearSet(t) > 1) out.push('五星啟元・新年祝福：整場全隊攻擊力 ×1.25（不重複疊加）');
  t.slots.forEach(function (u) { var c = u ? findInst(u) : null; if (!c) return; var d = cardDef(c.cid); els[d.el] = 1; races[d.race] = (races[d.race] || 0) + 1; });
  var n = t.slots.filter(Boolean).length;
  var eb = elementalBond(t);
  if (eb) out.push(eb.name + '（元素族 ×' + eb.n + '）：' + eb.desc);
  if (n >= 3) {
    var keys = Object.keys(els);
    if (keys.length === 1) {
      var e = keys[0];
      out.push(ELEMENTS[e].name === '木' ? '全木屬性：回復力 +30%' : ELEMENTS[e].name === '光' ? '全光屬性：護盾效果 +30%' : ELEMENTS[e].name === '暗' ? '全暗屬性：暴擊 +15%' : '全' + ELEMENTS[e].name + '屬性：攻擊力 +30%');
    } else if (keys.length === 5) out.push('五屬性齊全：全隊能力 +20%');
    ['龍族', '妖精族', '神族', '星靈族'].forEach(function (r) {
      if (races[r] === n && n >= 3) out.push('全' + r + '：' + ({ 龍族: '最大生命值 +40%', 妖精族: '回復效果 +40%', 神族: '技能冷卻 -2', 星靈族: '星座聯合技能' })[r]);
    });
  }
  return out;
}
CG.team = function (i) { S.teamIdx = i; S.slotSel = -1; render(); };
CG.rename = function (v) { S.teams[S.teamIdx].name = v || '隊伍'; save(); };
CG.starPet = function () {
  var t=S.teams[S.teamIdx];
  t.slots[5]=t.slots[5]==='star-pet' ? null : 'star-pet';
  S.slotSel=-1; save(); render();
};
CG.slot = function (i) { S.slotSel = i; render(); };
CG.pick = function (uid) {
  var assigned = otherTeamFor(uid);
  if (assigned) return A.toast('這張卡片已在「' + assigned.name + '」編成，請先從該隊伍移除');
  if (S.slotSel < 0) return A.toast('請先點選一個位置');
  var t = S.teams[S.teamIdx];
  var old = t.slots.indexOf(uid);
  if (old >= 0) t.slots[old] = null;
  t.slots[S.slotSel] = uid; S.slotSel = -1; save(); render();
};
CG.auto = function () {
  var sorted = S.cards.filter(function (c) { return !otherTeamFor(c.uid); }).sort(function (a, b) { return instStats(b).atk - instStats(a).atk; });
  var t = S.teams[S.teamIdx]; t.slots = [null, null, null, null, null, null];
  sorted.slice(0, 6).forEach(function (c, i) { t.slots[i] = c.uid; }); save(); render();
};
CG.clearTeam = function () { S.teams[S.teamIdx].slots = [null, null, null, null, null, null]; save(); render(); };

/* ---------- 強化 ---------- */
var pwUid = null;
function pgPower() {
  var inst = pwUid ? findInst(pwUid) : null, d = inst ? cardDef(inst.cid) : null, st = inst ? instStats(inst) : null;
  return head('卡牌強化') + '<div class="cg-body"><div class="cg-panel">' +
    (inst ? '<h3>' + esc(d.zh) + ' Lv.' + inst.lv + ' / ' + st.cap + '（EXP ' + fmt(inst.xp) + ' / ' + fmt(XP_NEED(inst.lv)) + '）</h3>' +
      '<p>點選下方水晶進行強化：</p><div class="cg-acts">' +
      CRYSTALS.map(function (c) { return '<button class="cg-btn alt" ' + (S.inv.cry[c[0]] <= 0 ? 'disabled' : '') + ' onclick="CG.power(\'' + c[0] + '\')">' + c[1] + ' ×' + S.inv.cry[c[0]] + '<br><small>+' + c[2] + ' EXP</small></button>'; }).join('') +
      ['exp_s', 'exp_m', 'exp_l'].map(function (k) { var it = ITEMS[k]; return '<button class="cg-btn alt" ' + (itemCnt(k) <= 0 ? 'disabled' : '') + ' onclick="CG.useItem(pwUid,\'' + k + '\');closeInfo()"><img class="pw-ii" src="' + itemFace(k) + '" alt=""> ' + it.zh + ' ×' + itemCnt(k) + '<br><small>+' + fmt(it.exp) + ' EXP</small></button>'; }).join('') + '</div>' +
      '<div class="cg-acts"><button class="cg-btn" onclick="CG.unsel()">重新選擇卡片</button></div>'
      : '<p>選擇要強化的卡片：</p><div class="cg-grid">' + S.cards.map(function (c) {
        var dd = cardDef(c.cid);
        return '<button class="cg-card r-' + dd.rar + '" onclick="CG.selPower(\'' + c.uid + '\')"><div class="cg-face el-' + dd.el + '">' + faceImg(dd, null, c.stage) + '</div><div class="nm">' + esc(dd.zh) + '</div><div class="info">Lv.' + c.lv + '</div></button>';
      }).join('') + '</div>') + '</div></div>';
}
CG.selPower = function (u) { pwUid = u; render(); };
CG.myPower = function () { try { if (!S.inv || S.user !== A.user()) load(); return teamPower(activeTeam()) || 0; } catch (e) { return 0; } }; // 活動中心：顯示戰力門檻用
CG.unsel = function () { pwUid = null; render(); };
CG.power = function (k) {
  var inst = findInst(pwUid); if (!inst || S.inv.cry[k] <= 0) return;
  var c = CRYSTALS.find(function (x) { return x[0] === k; });
  var st = instStats(inst);
  if (inst.lv >= st.cap) return A.toast('已達等級上限，請先升星');
  var gain = c[2] * (cardDef(inst.cid).el && false ? 1.5 : 1); // 同屬性加成預留
  S.inv.cry[k]--; inst.xp += gain;
  while (inst.lv < st.cap && inst.xp >= XP_NEED(inst.lv)) { inst.xp -= XP_NEED(inst.lv); inst.lv++; }
  if (inst.lv >= st.cap) inst.xp = Math.min(inst.xp, XP_NEED(inst.lv));
  save(); render();
};

/* ---------- 進化 ---------- */
function pgEvolve() {
  return head('卡牌進化') + '<div class="cg-body"><div class="cg-panel"><div class="cg-grid">' +
    S.cards.map(function (c) {
      var d = cardDef(c.cid), st = instStats(c);
      var maxed = c.stage >= evoCapOf(d), can = !maxed && c.lv >= st.cap;
      var req = evoReq(c);
      return '<button class="cg-card r-' + d.rar + '" onclick="CG.evoView(\'' + c.uid + '\')">' +
        '<div class="cg-face el-' + d.el + '">' + faceImg(d, null, c.stage) + '</div><div class="stars">' + '★'.repeat(Math.min(STAR_TOP, st.stars)) + '</div>' +
        '<div class="nm">' + esc(d.zh) + '</div><div class="info">' + (maxed ? '已達最終階段' : can ? '可進化 → ' + STAGE_LBL[c.stage + 1] : 'Lv.' + c.lv + '/' + st.cap + '・需 ' + req) + '</div></button>';
    }).join('') + '</div></div></div>';
}
var STAGE_LBL = ['N', 'R', 'SR', 'SSR', 'SSR+'];
var EVO_COST = { '0-1': [2, 0], '1-2': [3, 1], '2-3': [4, 2], '3-4': [5, 3], '0-2': [5, 1], '0-3': [8, 3] }; // [屬性素材, 專屬素材]
function evoRoutes(c) { return c.stage < evoCap(c) ? [c.stage + 1] : []; } // 只能依各角色的路線逐階進化，不可跳級或超過最高稀有度
function evoPlan(c, to, sel) { // 屬性素材不足時用萬用進化素材補（1 個／大 3 個）；sel＝玩家自己輸入的萬用素材數量；星數需先升到目前稀有度的上限
  to = to || c.stage + 1;
  var d = cardDef(c.cid), cost = EVO_COST[c.stage + '-' + to] || [c.stage + 1, 0];
  var elem = d.race === '元素族'; // 元素族：屬性素材欄用「元素石」、專屬素材欄用「X之心」
  var need = cost[0], exNeed = cost[1], have = elem ? itemCnt('es_' + d.el) : (S.inv.mats[d.el] || 0);
  var mat = Math.min(have, need), lack = need - mat, evo = Math.min(itemCnt('evo'), lack); lack -= evo;
  var evoL = Math.min(itemCnt('evo_l'), Math.ceil(lack / 3)); lack -= evoL * 3;
  if (sel) { // 自訂：先用指定數量的萬用素材，剩下的才扣屬性素材（大的每個抵 3 個，不會多扣到超過一顆的量）
    evo = Math.min(itemCnt('evo'), Math.max(0, sel.evo | 0), need);
    evoL = Math.min(itemCnt('evo_l'), Math.max(0, sel.evoL | 0), Math.ceil((need - evo) / 3));
    mat = Math.min(have, Math.max(0, need - evo - evoL * 3)); lack = need - mat - evo - evoL * 3;
  }
  var star = c.star || STAR_CAP[c.stage], starNeed = RAR_STAR_MAX[c.stage];
  var coin = 0; for (var s2 = c.stage; s2 < to; s2++) coin += 500 * (s2 + 1);
  coin = Math.round(coin * (1 - Math.min(.5, ttBonus('evoCost')))); // 稱號：卡片進化金幣消耗減少
  return { to: to, need: need, exNeed: exNeed, mat: mat, evo: evo, evoL: evoL, matNeed: sel ? Math.max(0, need - evo - evoL * 3) : Math.min(need, mat + Math.max(0, lack)), have: have, okMat: lack <= 0, okEx: exCnt(c.cid) >= exNeed,
    okStar: star >= starNeed, starNeed: starNeed, coin: coin, okCoin: A.coin.get() >= coin };
}
function evoReq(c) {
  var d = cardDef(c.cid), p = evoPlan(c), elem = d.race === '元素族';
  return (elem ? ITEMS['es_' + d.el].zh : MATS[d.el]) + '×' + p.need + (p.exNeed ? '・' + (elem ? ITEMS['eh_' + d.el].zh : '專屬') + '×' + p.exNeed : '') + ' + 🪙' + fmt(p.coin);
}
function evoApply(c, pl) { // 扣除素材並更新稀有度；等級、經驗、星數都保留
  var d = cardDef(c.cid);
  if (d.race === '元素族') { S.items['es_' + d.el] = itemCnt('es_' + d.el) - pl.mat; if (pl.exNeed) S.items['eh_' + d.el] = itemCnt('eh_' + d.el) - pl.exNeed; }
  else { S.inv.mats[d.el] = (S.inv.mats[d.el] || 0) - pl.mat; if (pl.exNeed) S.inv.ex[d.id] = exCnt(d.id) - pl.exNeed; }
  S.items.evo = itemCnt('evo') - pl.evo; S.items.evo_l = itemCnt('evo_l') - pl.evoL;
  A.coin.add(-pl.coin);
  c.stage = pl.to; save();
}
/* 稱號殿堂的「佩戴後能力試算」：目前出戰隊伍的基礎數值（不含稱號）與普通難度的轉珠時間 */
CG.titleBase = function () {
  var t = activeTeam(); if (!t) return null; var s = teamStats(t);
  return { atk: s.atk, hp: s.hp, rec: s.rec, time: (BCFG.diffTime && BCFG.diffTime[1]) || 8 };
};
CG.evoView = function (uid, to) { closeInfo(); pwUid = uid; fgTo = to || null; fgEvoSel = null; CG.go('evolve'); };
CG.evoDo = function (uid, to) { pwUid = uid; fgTo = to || null; fgEvoSel = null; CG.fgEvolve(); };

/* ---------- 強化／進化頁（設計畫布 1672×941，依視窗等比縮放） ---------- */
var fgSel = {}, fgTo = null, fgAnim = null, fgEvoSel = null; // fgEvoSel：進化頁自訂的萬用素材用量（null＝自動）
var FG_SLOTS = ['exp_s', 'exp_m', 'exp_l', 'enh', 'lim'];
function fgCards() {
  return S.cards.slice().sort(function (a, b) { return b.stage - a.stage || (b.star || 0) - (a.star || 0) || b.lv - a.lv; });
}
function fitForge() {
  var st = $('fgStage'); if (!st) return;
  var c = st.parentNode;
  var active = st.querySelector('.fz-av.on');
  if (active) active.parentNode.scrollTop = active.offsetTop - 200;
  fgFk = Math.min(c.clientWidth / 1672, c.clientHeight / 941);
  st.style.setProperty('--fk', fgFk);
}
var fgFk = null;
/* 只更新強化台內容（加減素材用）：外框、縮放比例、清單捲動位置都保留，畫面不會跳 */
function fgRefresh() {
  var st = $('fgStage'), inst = findInst(pwUid);
  if (!st || S.page !== 'power' || !inst) return render();
  var ls = st.querySelector('.fz-ls'), top = ls ? ls.scrollTop : 0;
  var menu = st.querySelector('.crystal-menu'), open = !!(menu && menu.open);
  st.innerHTML = fgEnh(inst);
  ls = st.querySelector('.fz-ls'); if (ls) ls.scrollTop = top;
  menu = st.querySelector('.crystal-menu'); if (menu && open) menu.open = true;
}
window.addEventListener('resize', fitForge);
function fgHave(k) { var cr = /^cry_(.+)$/.exec(k); return cr ? (S.inv.cry[cr[1]] || 0) : itemCnt(k); }
function fgExpOf(k) { var cr = /^cry_(.+)$/.exec(k); if (cr) { var c = CRYSTALS.find(function (x) { return x[0] === cr[1]; }); return c ? c[2] : 0; } return (ITEMS[k] && ITEMS[k].exp) || 0; }
/* 模擬：把已選素材全部用上後的等級、經驗與強化加成 */
function fgSim(inst) {
  var st = instStats(inst), lv = inst.lv, xp = inst.xp, gain = 0;
  Object.keys(fgSel).forEach(function (k) { gain += fgExpOf(k) * (fgSel[k] || 0); });
  gain = ttBoost(gain, 'enhExp'); // 稱號：卡片強化經驗
  xp += gain; while (lv < st.cap && xp >= XP_NEED(lv)) { xp -= XP_NEED(lv); lv++; }
  if (lv >= st.cap) xp = Math.min(xp, XP_NEED(lv));
  return { lv: lv, xp: xp, gain: gain, enh: Math.min(enhCap(inst), (inst.enh || 0) + (fgSel.enh || 0)), lim: Math.min(LIM_MAX, (inst.lim || 0) + (fgSel.lim || 0)) };
}
function fgList(inst, x) {
  return '<div class="fz-list" style="left:' + x + 'px"><button class="fz-chev up" onclick="this.nextElementSibling.scrollBy({top:-240,behavior:\'smooth\'})" aria-label="上一頁">︿</button><div class="fz-ls">' +
    fgCards().map(function (c) {
      var d = cardDef(c.cid);
      return '<button class="fz-av r-' + curRar(c) + (c.uid === inst.uid ? ' on' : '') + '" onclick="CG.fgPick(\'' + c.uid + '\')" title="' + esc(d.zh) + '"><img src="' + avatarOf(d, c.stage) + '" alt=""><em>' + curRar(c) + '</em><small>Lv.' + c.lv + '</small></button>';
    }).join('') + '</div><button class="fz-chev dn" onclick="this.previousElementSibling.scrollBy({top:240,behavior:\'smooth\'})" aria-label="下一頁">﹀</button></div>';
}
function fgTabs(evo) {
  return '<div class="fz-tabs"><button class="' + (evo ? '' : 'on') + '" onclick="CG.go(\'power\')">✦ 強化</button><button class="' + (evo ? 'on' : '') + '" onclick="CG.go(\'evolve\')">✦ 進化</button></div>';
}
function fgStars(n, max) { var h = ''; for (var i = 1; i <= max; i++) h += '<i class="' + (i <= n ? 'on' : '') + '">★</i>'; return '<span class="fz-st">' + h + '</span>'; }
function fgStatRows(hp, atk, rec, hp2, atk2, rec2) {
  function row(n, a, b) { return '<div class="fz-r"><span>' + n + '</span><b>' + fmt(a) + '</b>' + (b != null ? '<i>→</i><b class="' + (b > a ? 'up' : '') + '">' + fmt(b) + '</b>' : '') + '</div>'; }
  return row('生命', hp, hp2) + row('攻擊', atk, atk2) + row('回復', rec, rec2);
}
function pgForge() {
  var evo = S.page === 'evolve';
  if (!S.cards.length) return head(evo ? '卡牌進化' : '卡牌強化') + '<div class="cg-body"><div class="cg-panel"><p>還沒有卡片，先去星願召喚吧！</p></div></div>';
  var inst = (pwUid && findInst(pwUid)) || fgCards()[0]; pwUid = inst.uid;
  setTimeout(fitForge, 0);
  if (cloudOn() && !fgStarBusy) setTimeout(function () { if (starPendGet() && !document.querySelector('.fz-star')) starResume(true); starOverReport(); }, 0);
  return head(evo ? '卡牌進化' : '卡牌強化') + '<div class="fz-canvas"><div class="fz ' + (evo ? 'evo' : 'enh') + '" id="fgStage"' + (fgFk ? ' style="--fk:' + fgFk + '"' : '') + '>' + (evo ? fgEvo(inst) : fgEnh(inst)) + '</div></div>';
}

/* ===== 畫面一：強化頁 ===== */
function fgEnh(inst) {
  var d = cardDef(inst.cid), st = instStats(inst), sim = fgSim(inst), rar = curRar(inst);
  var atCap = inst.lv >= st.cap, canStar = st.stars < st.starMax;
  var pv = instStats(Object.assign({}, inst, { lv: sim.lv, enh: sim.enh, lim: sim.lim }));
  var need = XP_NEED(inst.lv), pct = atCap ? 100 : Math.min(100, inst.xp / need * 100);
  var pct2 = sim.lv > inst.lv ? 100 : atCap ? 100 : Math.min(100, sim.xp / need * 100);
  var any = Object.keys(fgSel).some(function (k) { return fgSel[k] > 0; });
  var bonus = sim.enh + sim.lim * 5, bonus0 = (inst.enh || 0) + (inst.lim || 0) * 5, enh0 = inst.enh || 0;
  var attrs = [['atk','攻擊','sword'], ['hp','生命','heart'], ['rec','回復','heal']];
  function rows(after, bonuses) {
    return attrs.map(function (attr) {
      var key = attr[0], value = (after ? pv : st)[key], up = after && value > st[key];
      return '<div class="attribute"><i class="' + attr[2] + '"></i>' + attr[1] +
        (bonuses ? '加成<b>+' + (key === 'rec' ? enh0 : bonus0) + '%' + ((key === 'rec' ? sim.enh > enh0 : bonus > bonus0) ? ' → +' + (key === 'rec' ? sim.enh : bonus) + '%' : '') :
          '<b class="' + (up ? 'raised' : '') + '">' + fmt(value) + (up ? '↑' : '')) + '</b></div>';
    }).join('');
  }
  return fgList(inst, 31) +
    '<div class="fz-card">' + myCell(d, inst) + '</div>' +
    '<div class="fz-main"></div>' + fgTabs(false) +
    '<div class="fz-head"><div class="ava"><img src="' + avatarOf(d, inst.stage) + '" alt=""></div>' +
    '<div class="fz-nb" title="' + esc(d.en) + '"><img src="assets/battle/badge-' + d.el + '.png" alt="' + ELEMENTS[d.el].name + '"><b>' + esc(d.zh) + '</b></div></div>' +
    '<div class="fz-stat"><div class="bx"><h5>強化前</h5>' + rows(false) + '</div>' +
    '<img class="arw" src="assets/forge/arrow.png" alt=""><div class="bx nx"><h5>強化後</h5>' + rows(true) + '</div></div>' +
    '<div class="forge-level">Lv. <b id="fzLv">' + inst.lv + '</b> / ' + st.cap + '</div>' +
    '<div class="fz-exp"><div class="tr"><b class="fl"><i class="pv" style="width:' + pct2 + '%"></i><i class="cur" style="width:' + pct + '%"></i></b></div>' +
    '<span>' + (atCap ? '已達等級上限' : fmt(inst.xp) + ' / ' + fmt(need) + (sim.gain ? '  +' + fmt(sim.gain) : '')) + '</span></div>' +
    '<div class="fz-prev" title="強化素材 ' + sim.enh + '/' + enhCap(inst) + (inst.stage >= 3 ? '・限定 ' + sim.lim + '/' + LIM_MAX : '') + '">' +
    '<h5>強化加成</h5><div class="big' + (bonus > bonus0 ? ' pv' : '') + '">+' + bonus0 + '%' + (bonus > bonus0 ? '<i>→</i><b>+' + bonus + '%</b>' : '') + '</div><small class="fz-eu">強化素材已用 ' + enh0 + '／' + enhCap(inst) + (inst.stage >= 3 ? '・限定 ' + (inst.lim || 0) + '／' + LIM_MAX : '') + '</small><div class="medals"><i class="sword"></i><i class="heart"></i><i class="heal"></i></div>' +
    rows(false, true) + '</div>' +
    '<div class="fz-slots">' + FG_SLOTS.map(function (k) {
      var it = ITEMS[k], have = itemCnt(k), sel = fgSel[k] || 0, isExp = !!it.exp, lock = '';
      if (isExp && atCap) lock = '需升星';
      else if (k === 'enh' && (inst.enh || 0) >= enhCap(inst)) lock = '已達上限';
      else if (k === 'lim' && inst.stage < 3) lock = '限 SSR';
      else if (k === 'lim' && (inst.lim || 0) >= LIM_MAX) lock = '已達上限';
      return '<div class="fz-slot rr-' + it.rar + (have <= 0 && !lock ? ' lack' : '') + (lock ? ' lock' : '') + (sel ? ' sel' : '') + '" onclick="CG.fgAdd(\'' + k + '\',1)" title="' + esc(it.desc) + '">' +
        '<img src="' + itemFace(k) + '" alt=""><b class="nm">' + it.zh + '</b><small class="hv">×' + have + '</small>' +
        (!lock && have > 0 ? '<input class="qt" type="number" inputmode="numeric" min="0" max="' + have + '" value="' + (sel || '') + '" placeholder="0" onclick="event.stopPropagation()" onkeydown="if(event.key===\'Enter\')this.blur()" onchange="CG.fgSet(\'' + k + '\',this.value)" aria-label="' + esc(it.zh) + '數量" title="直接輸入數量"><button class="mx" onclick="event.stopPropagation();CG.fgSet(\'' + k + '\',\'max\')" title="放入最多可用的數量">最大</button>' : '') +
        (sel ? '<button class="mi" onclick="event.stopPropagation();CG.fgAdd(\'' + k + '\',-1)" aria-label="減少">−</button>' : '') +
        (lock ? '<span class="lk">' + lock + '</span>' : have <= 0 ? '<span class="lk red">材料不足</span>' : '') +
        '<button class="pl" onclick="event.stopPropagation();CG.fgAdd(\'' + k + '\',1)" aria-label="增加">+</button></div>';
    }).join('') + '</div>' +
    '<details class="crystal-menu"><summary>星光水晶 ▾</summary><div class="fz-cry">' + CRYSTALS.map(function (c) {
      var k = 'cry_' + c[0], have = S.inv.cry[c[0]] || 0, sel = fgSel[k] || 0;
      return '<button class="' + (sel ? 'sel' : '') + (have <= 0 ? ' off' : '') + '" onclick="CG.fgAdd(\'' + k + '\',1)" oncontextmenu="event.preventDefault();CG.fgAdd(\'' + k + '\',-1)" title="+' + fmt(c[2]) + ' EXP（右鍵減少）">' + c[1].replace('星光水晶', '').replace('星辰水晶', '').replace('星辰結晶', '') + ' ' + have + (sel ? '<b>−' + sel + '</b>' : '') + '</button>' + (have > 0 ? '<input class="qt" type="number" min="0" max="' + have + '" value="' + (sel || '') + '" placeholder="0" onkeydown="if(event.key===\'Enter\')this.blur()" onchange="CG.fgSet(\'' + k + '\',this.value)" aria-label="' + esc(c[1]) + '數量">' : '');
    }).join('') + '</div></details>' +
    '<button class="fz-btn star" onclick="' + (canStar ? 'CG.fgStar()' : 'CG.go(\'evolve\')') + '"><i>⌃</i>' + (canStar ? '升星' : inst.stage >= evoCap(inst) ? '星數已滿' : '前往進化') + '</button>' +
    '<button class="fz-btn go' + (any ? '' : ' dim') + '" onclick="CG.fgEnhance()"><i>✦</i>強化</button>' +
    '<button class="fz-btn rs" onclick="CG.fgReset()"><i>↻</i>重置</button>';
}
function fgMax(inst, k) { // 這個素材最多能放幾個（持有量、強化上限、剛好升到等級上限）
  var have = fgHave(k), st = instStats(inst);
  if (k === 'enh') return Math.max(0, Math.min(have, enhCap(inst) - (inst.enh || 0)));
  if (k === 'lim') return inst.stage < 3 ? 0 : Math.max(0, Math.min(have, LIM_MAX - (inst.lim || 0)));
  if (!fgExpOf(k) || inst.lv >= st.cap) return 0;
  var keep = fgSel[k], n = 0;
  for (; n < have; n++) { fgSel[k] = n; if (fgSim(inst).lv >= st.cap) break; }
  fgSel[k] = keep; return n;
}
CG.fgSet = function (k, v) {
  var inst = findInst(pwUid); if (!inst) return;
  var mx = fgMax(inst, k), n = v === 'max' ? mx : parseInt(v, 10);
  if (!(n >= 0)) n = 0;
  if (n > mx) { A.toast(mx ? '最多只能放 ' + mx + ' 個' : (fgHave(k) <= 0 ? '材料不足' : '已達上限')); n = mx; }
  fgSel[k] = n; Sfx.play('card-hover'); fgRefresh();
  if (k.indexOf('cry_') === 0) { var menu = document.querySelector('#fgStage .crystal-menu'); if (menu) menu.open = true; }
};
CG.fgPick = function (uid) { pwUid = uid; fgSel = {}; fgTo = null; fgEvoSel = null; render(); };
CG.fgReset = function () { fgSel = {}; fgRefresh(); };
CG.fgAdd = function (k, n) {
  var inst = findInst(pwUid); if (!inst) return;
  var d = cardDef(inst.cid), st = instStats(inst), have = fgHave(k), cur = fgSel[k] || 0, nx = cur + n;
  if (n > 0) {
    if (have <= cur) return A.toast(have <= 0 ? '材料不足，可到關卡或商店取得' : '已選完持有的數量');
    if (fgExpOf(k)) { var sim = fgSim(inst); if (sim.lv >= st.cap) return A.toast(inst.lv >= st.cap ? '已達等級上限，需升星' : '經驗已足夠升到等級上限'); }
    if (k === 'enh' && (inst.enh || 0) + nx > enhCap(inst)) return A.toast('強化加成最多 +' + enhCap(inst) + '%');
    if (k === 'lim') { if (inst.stage < 3) return A.toast('限定強化素材只能用於 SSR 階段的卡片'); if ((inst.lim || 0) + nx > LIM_MAX) return A.toast('限定強化素材最多 5 個'); }
  }
  fgSel[k] = Math.max(0, nx); Sfx.play('card-hover'); fgRefresh();
  if (k.indexOf('cry_') === 0) {
    var menu = document.querySelector('#fgStage .crystal-menu');
    if (menu) menu.open = true;
  }
};
CG.fgEnhance = function () {
  var inst = findInst(pwUid); if (!inst) return;
  var ks = Object.keys(fgSel).filter(function (k) { return fgSel[k] > 0; });
  if (!ks.length) return A.toast('請先點選下方素材');
  var sim = fgSim(inst), d = cardDef(inst.cid), e0 = (inst.enh || 0) + (inst.lim || 0) * 5, e1 = sim.enh + sim.lim * 5;
  if (!$('mbFont')) { var ft = document.createElement('link'); ft.id = 'mbFont'; ft.rel = 'stylesheet'; ft.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700&display=swap'; document.head.appendChild(ft); } // 標題用的明體字，和信箱共用；載不到就用電腦內建的字
  var X = "this.closest('.cg-modal').remove()", up = sim.lv > inst.lv, bon = e1 > e0, sub = [];
  var to = function (x, y) { return '<b>' + x + '</b><i class="ar" aria-label="變成"></i><b class="nx">' + y + '</b>'; }; // 主要變化：等級 → 沒升級就顯示強化加成
  if (sim.gain) sub.push('獲得經驗<b>EXP +' + fmt(sim.gain) + '</b>');
  if (bon && up) sub.push('強化加成<b>+' + e0 + '% → +' + e1 + '%</b>');
  modal('<div class="fz-cfm2" role="dialog" aria-modal="true" aria-label="確認強化・' + esc(d.zh) + '"><i class="fr" aria-hidden="true"></i><i class="gt" aria-hidden="true"></i><i class="gb" aria-hidden="true"></i>' +
    '<h3>確認強化</h3><button class="x" onclick="' + X + '" aria-label="關閉"></button>' +
    '<div class="bd"><div class="up"><div class="who"><img src="' + avatarOf(d, inst.stage) + '" alt=""><b>' + esc(d.zh) + '</b></div>' +
    '<div class="lv">' + (up ? to('Lv.' + inst.lv, 'Lv.' + sim.lv) : bon ? to('+' + e0 + '%', '+' + e1 + '%') : '<b>Lv.' + inst.lv + '</b>') + '</div>' +
    '<div class="sub">' + (up ? '' : bon ? '<span>強化加成</span>' : '<span>累積經驗，尚未升級</span>') + sub.map(function (t) { return '<span>' + t + '</span>'; }).join('') + '</div></div>' +
    '<div class="mt"><h4>消耗素材</h4><div class="ls" tabindex="0">' + ks.map(function (k) {
      var cr = /^cry_(.+)$/.exec(k), nm = cr ? CRYSTALS.find(function (x) { return x[0] === cr[1]; })[1] : ITEMS[k].zh;
      return '<div class="it">' + (cr ? '<span class="em">💎</span>' : '<img src="' + itemFace(k) + '" alt="">') + '<b>' + nm + '</b><em>×' + fgSel[k] + '</em></div>';
    }).join('') + '</div><small>確認後將消耗上述素材</small></div></div>' +
    '<div class="bt"><button class="no" onclick="' + X + '">取消</button><button class="ok" onclick="CG.fgEnhanceDo()">確認強化</button></div></div>');
};
CG.fgEnhanceDo = function () {
  var inst = findInst(pwUid); if (!inst) return;
  var sim = fgSim(inst), lv0 = inst.lv;
  Object.keys(fgSel).forEach(function (k) {
    var n = fgSel[k] || 0; if (!n) return; var cr = /^cry_(.+)$/.exec(k);
    if (cr) S.inv.cry[cr[1]] -= n; else S.items[k] = itemCnt(k) - n;
  });
  inst.lv = sim.lv; inst.xp = sim.xp; inst.enh = sim.enh; inst.lim = sim.lim;
  fgSel = {}; save();
  var m = document.querySelector('.cg-modal'); if (m) m.remove();
  render();
  if (inst.lv > lv0) { // 等級數字跳動＋升級音效
    Sfx.play('reveal-r'); var el = $('fzLv'), v = lv0;
    if (el) { el.classList.add('pop'); var iv = setInterval(function () { v++; el.textContent = v; if (v >= inst.lv) { clearInterval(iv); setTimeout(function () { el.classList.remove('pop'); }, 400); } }, Math.max(40, 600 / (inst.lv - lv0))); el.textContent = lv0; }
    window.AM.fx('level'); A.toast('升級！Lv.' + lv0 + ' → Lv.' + inst.lv);
  } else { Sfx.play('reveal-n'); A.toast('強化完成！'); }
};
/* 升星：重複卡、升星道具或星辰碎片（擇一），需先升到目前星數的等級上限 */
var fgStarBusy = false;
function starPendKey() { return 'zcg_starpend_' + A.user(); } // 不跟存檔上傳：只記這台裝置還沒確認的升星
function starPendGet() { try { return JSON.parse(localStorage.getItem(starPendKey()) || 'null'); } catch (e) { return null; } }
function starPendSet(o) { try { if (o) localStorage.setItem(starPendKey(), JSON.stringify(o)); else localStorage.removeItem(starPendKey()); } catch (e) { } }
function starMats(inst, to) { // 四種升星材料：[代號, 名稱, 說明, 消耗, 持有, 圖, 不能用的原因]
  var d = cardDef(inst.cid), dup = (S.inv.dup || {})[d.id] || 0, price = starFragPrice(to);
  return [['dup', '重複卡', d.zh, 1, dup, avatarOf(d, inst.stage), ''],
    ['star_s', ITEMS.star_s.zh, '升到 4★ 以內可用', 1, itemCnt('star_s'), itemFace('star_s'), to > 4 ? '只能升到 4★ 以內' : ''],
    ['star_l', ITEMS.star_l.zh, '所有星數皆可用', 1, itemCnt('star_l'), itemFace('star_l'), ''],
    ['frag', '星辰碎片', '所有星數皆可用', price, S.inv.frag, 'assets/cg/ic-crystal2.png', '']].map(function (o) { if (!o[6] && o[4] < o[3]) o[6] = '不足，還差 ' + fmt(o[3] - o[4]); return o; });
}
function starStep(inst, to) { // 這一星解鎖或強化的能力
  var a = starAbList(heroRole(inst)).filter(function (x) { return x.at === to; })[0];
  return a ? '<div class="ab"><b>' + (to === 8 ? '強化' : '解鎖') + '「' + a.n.replace('・強化', '') + '」</b><p>' + a.t + '</p><small>轉珠戰鬥中生效</small></div>' : '<div class="ab no">這一星提升攻擊、生命、回復；下一個能力在 ' + [3, 6, 8, 10].filter(function (n) { return n > to; })[0] + '★</div>';
}
function starDiff(p, q) { // 升星前後的數值；回復不受等級影響
  return '<table class="df"><tbody>' + [['攻擊', p.atk, q.atk], ['生命', p.hp, q.hp], ['回復', p.rec, q.rec], ['等級上限', p.cap, q.cap], ['戰力', p.pw, q.pw]].map(function (r) {
    return '<tr><th>' + r[0] + '</th><td>' + fmt(r[1]) + '</td><td class="ar2">→</td><td class="n">' + fmt(r[2]) + '</td><td class="u">' + (r[2] > r[1] ? '+' + fmt(r[2] - r[1]) : '不變') + '</td></tr>';
  }).join('') + '</tbody></table>';
}
function starSnap(inst) { var o = instStats(inst); o.pw = cardPower(inst); return o; }
function starBox(inner, label) {
  return '<div class="fz-cfm2 fz-star" role="dialog" aria-modal="true" aria-label="' + label + '"><i class="fr" aria-hidden="true"></i><i class="gt" aria-hidden="true"></i><i class="gb" aria-hidden="true"></i>' + inner + '</div>';
}
function starSay(t, bad) { var el = document.querySelector('.fz-star .msg'); if (el) { el.textContent = t || ''; el.classList.toggle('red', !!bad); } else if (t) A.toast(t); }
CG.fgStar = function (kind) {
  var inst = findInst(pwUid); if (!inst || fgStarBusy) return;
  if (cloudOn() && starPendGet()) return starResume(true); // 上一次還沒確認：先問清楚結果，不能再送一筆新的
  var d = cardDef(inst.cid), st = starSnap(inst), to = st.stars + 1;
  if (st.stars > STAR_TOP) return A.toast('這張卡是 ' + st.stars + '★，超過目前支援的 ' + STAR_TOP + '★；資料已保留，請告訴老師');
  if (st.stars >= st.starMax) return A.toast(inst.stage < evoCap(inst) ? '已達 ' + curRar(inst) + ' 的星數上限，進化後才能繼續升星' : '已經 ' + STAR_TOP + '★ 滿星');
  var okLv = inst.lv >= st.cap, nx = starSnap(Object.assign({}, inst, { star: to })), M = starMats(inst, to);
  if (!kind) kind = (M.filter(function (o) { return !o[6]; })[0] || M[0])[0];
  if (!$('mbFont')) { var ft = document.createElement('link'); ft.id = 'mbFont'; ft.rel = 'stylesheet'; ft.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700&display=swap'; document.head.appendChild(ft); }
  var cur = M.filter(function (o) { return o[0] === kind; })[0], why = !okLv ? '需先升到 Lv.' + st.cap + ' 才能升星（目前 Lv.' + inst.lv + '）' : cur[6] ? cur[1] + '：' + cur[6] : '';
  var X = "this.closest('.cg-modal').remove()", old = document.querySelector('.cg-modal:has(.fz-star)'), top = old && old.querySelector('.bd').scrollTop; if (old) old.remove();
  modal(starBox('<h3>卡片升星</h3><button class="x" onclick="' + X + '" aria-label="關閉"></button>' +
    '<div class="bd" tabindex="0"><div class="up"><div class="who"><img src="' + avatarOf(d, inst.stage) + '" alt=""><b>' + esc(d.zh) + '</b></div>' +
    '<div class="lv"><b>' + st.stars + '★</b><i class="ar" aria-label="變成"></i><b class="nx">' + to + '★</b></div>' + starDiff(st, nx) + starStep(inst, to) + '</div>' +
    '<div class="mt"><h4>選擇一種升星材料</h4><div class="ls" role="radiogroup" aria-label="升星材料">' + M.map(function (o) {
      return '<button class="it' + (o[0] === kind ? ' on' : '') + (o[6] ? ' off' : '') + '" role="radio" aria-checked="' + (o[0] === kind) + '" onclick="CG.fgStar(\'' + o[0] + '\')"><img src="' + o[5] + '" alt=""><b>' + esc(o[1]) + '<span>' + (o[6] ? o[6] : esc(o[2])) + '</span></b><em>消耗 ' + fmt(o[3]) + '<span>持有 ' + fmt(o[4]) + '</span></em></button>';
    }).join('') + '</div></div></div>' +
    '<p class="msg' + (why ? ' red' : '') + '" role="status">' + (why || '確認後消耗 ' + esc(cur[1]) + ' ×' + fmt(cur[3])) + '</p>' +
    '<div class="bt"><button class="no" onclick="' + X + '">取消</button><button class="ok"' + (why ? ' disabled' : '') + ' onclick="CG.fgStarDo(\'' + kind + '\')">確認升星</button></div>', '升星・' + esc(d.zh)));
  if (top) document.querySelector('.fz-star .bd').scrollTop = top;
};
function starLock(on) { fgStarBusy = on; document.querySelectorAll('.fz-star button').forEach(function (b) { b.disabled = on; }); var k = document.querySelector('.fz-star .ok'); if (k) k.textContent = on ? '確認中…' : '確認升星'; }
CG.fgStarDo = function (kind) {
  var inst = findInst(pwUid); if (!inst || fgStarBusy) return;
  if (cloudOn() && starPendGet()) return starResume(); // 斷線後重試：沿用同一個交易編號
  var st = instStats(inst), to = st.stars + 1, m = starMats(inst, to).filter(function (o) { return o[0] === kind; })[0];
  if (!m || m[6] || inst.lv < st.cap || st.stars >= st.starMax || to > STAR_TOP) return CG.fgStar(kind);
  if (!cloudOn()) { // 本機模式（預覽、沒有雲端）：直接在這台結算
    if (kind === 'dup') S.inv.dup[inst.cid]--; else if (kind === 'frag') S.inv.frag -= m[3]; else S.items[kind] = itemCnt(kind) - 1;
    return starDone(inst, to);
  }
  starSend({ uid: inst.uid, cid: inst.cid, from: st.stars, kind: kind, txid: 'st' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) });
};
/* 正式帳號：條件、扣材料、結果都由雲端決定，收到成功才改畫面。
   同一次升星固定用同一個交易編號：斷線、重試、重新整理後再送，雲端都只會執行一次 */
function starSend(q) {
  var user = A.user(); starPendSet(q); starLock(true); starSay('正在跟雲端確認…');
  CG.mktSave();
  return Promise.resolve(A.cloud.flush && A.cloud.flush()).catch(function () { }).then(function () {
    var bd = A.cloud.bundle(); return cloudTx('cardStar', { uid: q.uid, cid: q.cid, from: q.from, kind: q.kind, txid: q.txid, data: bd.data, rev: bd.rev, sq: bd.sq });
  }).then(function (j) {
    starLock(false); if (A.user() !== user) return;
    starPendSet(null);
    if (j.conflict || j.diverged) { starSay(''); closeStar(); A.toast('別台裝置或老師更新過資料，這次沒有升星也沒有扣材料；同步後請再試一次'); A.cloud.applySave(j.data, j.rev, j); return; }
    var inst = findInst(j.uid); if (!inst) { A.cloud.sync(); return; }
    if ((inst.star || 0) >= j.star) { closeStar(); A.toast('上一次升星已經完成（' + j.star + '★）'); return render(); } // 這台已經同步到升星後的存檔：不再扣一次
    if (j.kind === 'dup') S.inv.dup[j.cid] = Math.max(0, (S.inv.dup[j.cid] || 0) - 1); else if (j.kind !== 'frag') S.items[j.kind] = Math.max(0, itemCnt(j.kind) - 1); // 碎片由雲端錢包更新
    starDone(inst, j.star, function () { A.cloud.setRev(Math.max(j.rev, A.cloud.bundle().rev || 0)); A.cloud.upload(); });
  }, function (e) {
    starLock(false); if (A.user() !== user) return;
    if (e && e.net) return starSay('連線中斷，還不知道有沒有升星成功。按「確認升星」會用同一筆交易查詢，不會重複扣材料。', true);
    if (/過期/.test(String(e && e.message))) return starSay(e.message + '；登入後會自動確認這次升星', true);
    starPendSet(null);
    starSay((/未知的動作/.test(e.message) ? '雲端後台還沒更新到支援升星的版本，請告訴老師' : e.message) + '（沒有扣材料）', true);
  });
}
function starResume(show) { // 接續上次沒確認的升星
  var q = starPendGet(); if (!q || fgStarBusy || !cloudOn()) return;
  if (!findInst(q.uid)) return starPendSet(null);
  if (show) A.toast('正在確認上一次的升星結果…');
  return starSend(q);
}
function closeStar() { var m = document.querySelector('.cg-modal:has(.fz-star)'); if (m) m.remove(); }
function starDone(inst, to, after) { // 存檔、更新畫面，再顯示實際變化
  var d = cardDef(inst.cid), from = instStats(inst).stars, p = starSnap(Object.assign({}, inst, { star: Math.min(from, to - 1) || 1 })), tp = teamPower(activeTeam());
  inst.star = Math.max(to, inst.star || 0); save(); if (after) after();
  var q = starSnap(inst), tq = teamPower(activeTeam()), X = "this.closest('.cg-modal').remove()";
  closeStar(); if (S.page === 'power' || S.page === 'evolve' || S.page === 'cards' || S.page === 'team') render();
  var m = modal(starBox('<h3>升星成功</h3><button class="x" onclick="' + X + '" aria-label="關閉"></button><div class="bd" tabindex="0"><div class="up"><div class="who"><img src="' + avatarOf(d, inst.stage) + '" alt=""><b>' + esc(d.zh) + '</b></div>' +
    '<div class="big">' + fgStars(to - 1, to) + '</div>' + starDiff(p, q) + starStep(inst, to) + (tq > tp ? '<p class="tp">出戰隊伍戰力 ' + fmt(tp) + ' → <b>' + fmt(tq) + '</b></p>' : '') + '</div></div>' +
    '<div class="bt"><button class="ok" onclick="' + X + '">完成</button></div>', '升星成功')), t0 = Date.now();
  m.addEventListener('click', function (e) { if (Date.now() - t0 < 600) { e.stopPropagation(); e.preventDefault(); } }, true); // 連點「確認升星」時，多出來的點擊不會馬上關掉結果
  m.querySelectorAll('.big i').forEach(function (el, i) { setTimeout(function () { if (!el.isConnected) return; el.classList.add('on'); if (i === to - 1) { el.classList.add('lit'); Sfx.play('star-appear', 0, 0, Math.min(5, i)); } }, i === to - 1 ? 350 : 0); });
}
function starOverReport() { // 超過 10★ 的舊資料：只回報，不改
  var L = S.cards.filter(function (c) { return +c.star > STAR_TOP; }); if (!L.length || !cloudOn()) return;
  var k = 'zcg_starover_' + A.user(), v = L.map(function (c) { return c.uid + ':' + c.star; }).join(); if (localStorage.getItem(k) === v) return;
  A.cloud.api('cardStarReport', {}).then(function (j) { if (j && j.success) localStorage.setItem(k, v); }).catch(function () { });
}

/* ===== 畫面二：進化頁 ===== */
function fgEvo(inst) {
  var d = cardDef(inst.cid), st = instStats(inst), routes = evoRoutes(inst), rar = curRar(inst);
  if (fgTo && routes.indexOf(fgTo) < 0) fgTo = null;
  var to = fgTo || routes[0], maxed = !routes.length, pl = maxed ? null : evoPlan(inst, to, fgEvoSel), ex = exMat(d);
  var after = maxed ? inst : Object.assign({}, inst, { stage: to }), sa = instStats(after), rar2 = curRar(after);
  function slot(icon, name, have, need, ok, tip, k) {
    return '<button class="fz-eslot' + (need != null && !ok ? ' lack' : '') + (need == null ? ' sub' : '') + '" onclick="CG.fgSlotTip(' + (ok ? 1 : 0) + ',\'' + k + '\')" title="' + esc(tip) + '">' + icon +
      '<b>' + name + '</b><small class="' + (need != null && !ok ? 'red' : '') + '">' + (need != null ? have + ' / ' + need : '持有 ' + have) + '</small></button>';
  }
  function qslot(k, name, tip) { // 萬用進化素材：可以直接輸入要用幾個
    var have = itemCnt(k), use = k === 'evo' ? pl.evo : pl.evoL;
    return '<div class="fz-eslot sub q' + (use ? ' sel' : '') + '" title="' + esc(tip) + '"><img src="' + itemFace(k) + '" alt=""><b>' + name + '</b><small>持有 ' + have + '</small>' +
      (have > 0 ? '<input class="qt" type="number" inputmode="numeric" min="0" max="' + have + '" value="' + use + '" onkeydown="if(event.key===\'Enter\')this.blur()" onchange="CG.fgEvoSet(\'' + k + '\',this.value)" aria-label="' + name + '使用數量" title="輸入要用幾個"><button type="button" class="emx" onclick="CG.fgEvoSet(\'' + k + '\',\'max\')" title="用最多">最大</button>' : '') + '</div>';
  }
  var row1 = maxed ? '' : slot('<img src="assets/matstage/mic-' + d.el + '.webp" alt="">', MATS[d.el], fmt(S.inv.mats[d.el] || 0), pl.matNeed, pl.okMat, ELEMENTS[d.el].name + '屬性角色進化用的共通素材' + (pl.matNeed < pl.need ? '（萬用素材已抵 ' + (pl.need - pl.matNeed) + ' 個）' : ''), 'mat') +
    qslot('evo', '進化素材', '萬用素材：可代替 1 個屬性素材') + qslot('evo_l', '進化素材（大）', '萬用素材：可代替 3 個屬性素材');
  var row2 = maxed ? '' : (pl.exNeed ? slot(exIcon(d), ex.zh, exCnt(d.id), pl.exNeed, pl.okEx, ex.tip + '・來源：' + ex.src, 'ex') : '<div class="fz-eslot none"><b>專屬素材</b><small>這條路線不需要</small></div>') +
    slot('<img src="assets/cg/icon-coin.png" alt="">', '金幣', fmt(A.coin.get()), fmt(pl.coin), pl.okCoin, '進化費用', 'coin') +
    slot('<span class="si">★</span>', '星數條件', st.stars + '★', pl.starNeed + '★', pl.okStar, '需先把星數升到 ' + rar + ' 的上限', 'star');
  var can = !maxed && pl.okStar;
  return fgList(inst, 22) + fgTabs(true) +
    '<div class="fz-banner"><b>進化</b><small>' + esc(d.zh) + '</small>' + (routes.length > 1 ? '<div class="fz-routes">' + routes.map(function (t) {
      return '<button class="' + (t === to ? 'on' : '') + '" onclick="CG.fgRoute(' + t + ')">' + STAGE_LBL[inst.stage] + ' → ' + STAGE_LBL[t] + (t - inst.stage > 1 ? '<em>跳級</em>' : '') + '</button>';
    }).join('') + '</div>' : !maxed ? '<div class="fz-routes"><button class="on">' + STAGE_LBL[inst.stage] + ' → ' + STAGE_LBL[to] + '</button></div>' : '') + '</div>' +
    '<img class="fz-arrow a1" src="assets/forge/arrow.png" alt=""><img class="fz-arrow a2" src="assets/forge/arrow.png" alt="">' +
    '<div class="fz-card fz-before"><div class="in">' + myCell(d, inst) + '</div></div>' +
    '<div class="fz-card fz-after"><div class="in">' + myCell(d, after) + '</div><img class="laurel" src="assets/forge/laurel.png" alt=""></div>' +
    '<div class="fz-mp"><h6 class="h1">屬性素材' + (fgEvoSel && !maxed ? '<button type="button" class="fz-auto" onclick="CG.fgEvoSet(\'auto\')" title="改回自動：先用屬性素材，不夠再用萬用素材">↺ 自動分配</button>' : '') + '</h6><div class="row r1">' + row1 + '</div><h6 class="h2">專屬素材・條件</h6><div class="row r2">' + row2 + '</div>' + (maxed ? '<p class="mx">已達最終階段<br><small>這張卡已經是最高稀有度</small></p>' : '') + '</div>' +
    '<div class="fz-core"><i class="halo"></i><img src="assets/summon/ui/crystal.png" alt=""></div>' +
    '<div class="fz-sp l"><h5>進化前 <em class="rb r-' + rar + '">' + STAGE_LBL[inst.stage] + '</em></h5><div class="cap">星數 ' + fgStars(st.stars, st.starMax) + '　Lv.' + inst.lv + ' / ' + st.cap + '</div>' + fgStatRows(st.hp, st.atk, st.rec) + '</div>' +
    '<div class="fz-sp r"><h5>進化後 <em class="rb r-' + rar2 + '">' + STAGE_LBL[after.stage] + '</em></h5><div class="cap">星數上限 <b class="up">' + sa.starMax + '★</b>　保留等級、經驗與星數</div>' + fgStatRows(st.hp, st.atk, st.rec, sa.hp, sa.atk, sa.rec) + '</div>' +
    '<button class="fz-btn e1" onclick="CG.fgGuide()"><i>📖</i>圖鑑</button>' +
    '<button class="fz-btn e2' + (can ? '' : ' dim') + '" onclick="CG.fgEvolve()"><i>⌃</i>' + (maxed ? '已達最終階段' : pl.okStar ? (to - inst.stage > 1 ? '跳級進化' : '進化') : '需先升到 ' + pl.starNeed + ' 星') + '</button>' +
    '<button class="fz-btn e3" onclick="CG.fgSynth()"><i>⚒</i>碎片合成</button>';
}
CG.fgRoute = function (t) { fgTo = t; fgEvoSel = null; render(); };
CG.fgEvoSet = function (k, v) {
  var inst = findInst(pwUid); if (!inst) return;
  var to = fgTo || evoRoutes(inst)[0]; if (to == null) return;
  if (k === 'auto') fgEvoSel = null;
  else {
    var pl = evoPlan(inst, to, fgEvoSel), cur = { evo: pl.evo, evoL: pl.evoL }, key = k === 'evo' ? 'evo' : 'evoL';
    var mx = k === 'evo' ? Math.min(itemCnt('evo'), pl.need) : Math.min(itemCnt('evo_l'), Math.ceil((pl.need - cur.evo) / 3)), n = v === 'max' ? mx : parseInt(v, 10);
    if (!(n >= 0)) n = 0;
    if (n > mx) { A.toast('最多只能用 ' + mx + ' 個'); n = mx; }
    cur[key] = n; fgEvoSel = cur;
  }
  Sfx.play('card-hover'); var st = $('fgStage'); if (st && S.page === 'evolve') st.innerHTML = fgEvo(inst); else render();
};
CG.fgSlotTip = function (ok, k) {
  var inst = findInst(pwUid), d = cardDef(inst.cid);
  if (k === 'star') return A.toast(ok ? '星數條件已達成' : '需先在「強化」頁升星到上限');
  if (k === 'ex') return A.toast(ok ? exMat(d).tip : '素材不足，可到關卡或商店取得（' + exMat(d).src + '）');
  if (!ok) return A.toast('素材不足，可到關卡或商店取得');
};
/* 進化動畫（約 4 秒，點擊可跳過；設定中關閉動畫則直接顯示結果） */
CG.fgEvolve = function () {
  var inst = findInst(pwUid); if (!inst || inst.stage >= evoCap(inst)) return;
  var to = fgTo || evoRoutes(inst)[0]; if (to == null) return;
  var pl = evoPlan(inst, to, fgEvoSel), d = cardDef(inst.cid);
  if (!pl.okStar) return A.toast('需先升到 ' + pl.starNeed + ' 星才能進化');
  if (!pl.okMat || !pl.okEx) return A.toast('素材不足，可到關卡或商店取得');
  if (!pl.okCoin) return A.toast('金幣不足');
  evoApply(inst, pl); fgTo = null; fgEvoSel = null; tsAdd('evo');
  var done = function () { if (!fgAnim) return; fgAnim.t.forEach(clearTimeout); fgAnim = null; render(); A.toast(d.zh + ' 進化為 ' + STAGE_LBL[inst.stage] + '！'); CardVoice.say(d, 'evolve', null, false, tierOf(d, inst.stage)); };
  var stg = $('fgStage');
  fgAnim = { t: [] };
  if (!stg || Sfx.get('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) { Sfx.play('reveal-sr'); return done(); }
  var ov = document.createElement('div'); ov.className = 'fz-anim'; ov.title = '點擊跳過'; ov.onclick = done; stg.appendChild(ov);
  stg.classList.add('anim');
  var T = function (ms, fn) { fgAnim.t.push(setTimeout(fn, ms)); };
  stg.querySelector('.fz-core').classList.add('charge'); Sfx.play('magic-circle');                        // 1. 水晶充能
  T(1000, function () {                                                                                     // 2. 素材飛入水晶
    var core = stg.querySelector('.fz-core'), cr = core.getBoundingClientRect(), k = cr.width / 250;
    stg.querySelectorAll('.fz-mp .fz-eslot:not(.none) img, .fz-mp .fz-eslot .si').forEach(function (ic, i) {
      var r = ic.getBoundingClientRect(), f = ic.cloneNode(true); f.className = 'fz-fly';
      f.style.left = r.left + 'px'; f.style.top = r.top + 'px'; f.style.width = r.width + 'px'; f.style.height = r.height + 'px';
      document.body.appendChild(f); fgAnim.t.push(setTimeout(function () { f.remove(); }, 1300));
      T(i * 150, function () { f.style.transform = 'translate(' + (cr.left + cr.width / 2 - r.left - r.width / 2) + 'px,' + (cr.top + cr.height / 2 - r.top - r.height / 2) + 'px) scale(.2)'; f.style.opacity = '0'; });
      T(i * 150 + 450, function () { Sfx.play('star-appear', 0, 0, i); });
    });
  });
  T(2000, function () { stg.querySelector('.fz-before').classList.add('gold'); stg.querySelector('.fz-after').classList.add('wreath'); Sfx.play('card-rise'); }); // 3. 銀框變金框、花環展開
  T(3000, function () {                                                                                     // 4. 新卡出現、星星點亮
    var a = stg.querySelector('.fz-after'); a.classList.add('born'); Sfx.play(inst.stage >= 3 ? 'reveal-ssr' : 'reveal-sr');
    stg.querySelectorAll('.fz-sp.r .fz-st i').forEach(function (s, i) { T(i * 120, function () { s.classList.add('lit'); }); });
  });
  T(4300, done);
};
CG.fgGuide = function () {
  var inst = findInst(pwUid), d = cardDef(inst.cid), ex = exMat(d);
  var rows = [['0-1', 'N → R'], ['1-2', 'R → SR'], ['2-3', 'SR → SSR'], ['3-4', 'SSR → SSR+'], ['0-2', 'N → SR（跳級）'], ['0-3', 'N → SSR（跳級）']];
  modal('<h3>進化圖鑑・' + esc(d.zh) + '</h3><div class="fz-gd">' +
    '<div class="m"><img src="assets/matstage/mic-' + d.el + '.webp" alt=""><div><b>屬性素材：' + MATS[d.el] + '</b><small>取得方式：抽卡道具池、' + ELEMENTS[d.el].name + '系關卡、素材關卡、碎片商店／碎片合成</small></div></div>' +
    '<div class="m">' + exIcon(d) + '<div><b>專屬素材：' + ex.zh + '</b><small>' + ex.tip + '・取得方式：' + ex.src + '（不能用碎片兌換）</small></div></div>' +
    '<table><tr><th>路線</th><th>星數條件</th><th>' + MATS[d.el] + '</th><th>' + ex.zh + '</th><th>金幣</th></tr>' + rows.map(function (r) {
      var c = EVO_COST[r[0]], f = +r[0][0], t = +r[0][2], coin = 0; for (var s2 = f; s2 < t; s2++) coin += 500 * (s2 + 1);
      return '<tr class="' + (inst.stage === f ? 'cur' : '') + '"><td>' + r[1] + '</td><td>' + RAR_STAR_MAX[f] + '★</td><td>' + c[0] + '</td><td>' + c[1] + '</td><td>' + fmt(coin) + '</td></tr>';
    }).join('') + '</table><p class="nt">進化後等級、經驗與星數都會保留，星數上限提高。</p></div>' +
    '<div class="cg-acts"><button class="cg-btn alt" onclick="this.closest(\'.cg-modal\').remove()">關閉</button></div>');
};
/* 碎片合成：用星辰碎片補足屬性素材或重複卡（價格與碎片商店相同）；專屬素材只能從關卡取得 */
CG.fgSynth = function () {
  var inst = findInst(pwUid), d = cardDef(inst.cid), ex = exMat(d), cp = SHOP_PRICE[d.rar] || RARITY[d.rar].cost;
  var old = document.querySelector('.cg-modal'); if (old) old.remove();
  modal('<h3>碎片合成</h3><p class="fz-sy-h">持有星辰碎片 <b>' + fmt(S.inv.frag) + '</b></p><div class="fz-sy">' +
    '<div class="it"><img src="assets/matstage/mic-' + d.el + '.webp" alt=""><div><b>' + MATS[d.el] + ' ×2</b><small>持有 ' + (S.inv.mats[d.el] || 0) + '</small></div><button ' + (S.inv.frag >= SHOP_PRICE.mat ? '' : 'disabled ') + 'onclick="CG.fgBuy(\'mat\')">💠 ' + SHOP_PRICE.mat + '</button></div>' +
    '<div class="it"><img class="exf" src="' + avatarOf(d, inst.stage) + '" alt=""><div><b>重複卡：' + esc(d.zh) + ' ×1</b><small>用於升星・持有 ' + ((S.inv.dup || {})[d.id] || 0) + '</small></div><button ' + (S.inv.frag >= cp ? '' : 'disabled ') + 'onclick="CG.fgBuy(\'dup\')">💠 ' + fmt(cp) + '</button></div>' +
    '<div class="it off">' + exIcon(d) + '<div><b>專屬素材：' + ex.zh + '</b><small>只能從關卡取得（' + ex.src + '）</small></div><button disabled>不可合成</button></div>' +
    '</div><div class="cg-acts"><button class="cg-btn alt" onclick="this.closest(\'.cg-modal\').remove()">關閉</button></div>');
};
CG.fgBuy = function (kind) {
  var inst = findInst(pwUid), d = cardDef(inst.cid), price = kind === 'mat' ? SHOP_PRICE.mat : (SHOP_PRICE[d.rar] || RARITY[d.rar].cost);
  if (S.inv.frag < price) return A.toast('星辰碎片不足');
  S.inv.frag -= price;
  if (kind === 'mat') S.inv.mats[d.el] = (S.inv.mats[d.el] || 0) + 2; else { S.inv.dup = S.inv.dup || {}; S.inv.dup[d.id] = (S.inv.dup[d.id] || 0) + 1; }
  save(); Sfx.play('reveal-n'); A.toast('合成成功！'); render(); CG.fgSynth();
};

/* ---------- 昇華（英文挑戰） ---------- */
function pgAscend() {
  return head('卡牌昇華') + '<div class="cg-body"><div class="cg-panel"><p>昇華需完成英文挑戰：I 單字、II 拼字、III 朗讀、IV 文法。</p><div class="cg-grid">' +
    S.cards.map(function (c) {
      var d = cardDef(c.cid);
      return '<button class="cg-card r-' + d.rar + '" onclick="CG.ascQuiz(\'' + c.uid + '\')"><div class="cg-face el-' + d.el + '">' + faceImg(d, null, c.stage) + '</div><div class="nm">' + esc(d.zh) + '</div><div class="info">昇華 ' + 'ⅠⅡⅢⅣ'.slice(0, c.asc) + '（' + c.asc + '/4）</div></button>';
    }).join('') + '</div></div></div>';
}
/* 昇華說明（給玩家看）：有指定卡片時，也顯示這張卡目前與滿階的數值 */
CG.ascHelp = function (uid, cid) {
  var c = uid ? findInst(uid) : null, d = c ? cardDef(c.cid) : cid ? cardDef(cid) : null, a = c ? c.asc || 0 : 0;
  var mine = '';
  if (d && d.cd) {
    var at = function (n) { return { lv: Math.min(skMaxOf(d), 1 + n), cd: Math.max(cdMinOf(d), d.cd - n) }; };
    var now = at(a), max = at(4);
    mine = '<section class="ah-card"><h4>' + esc(d.zh) + (c ? '・目前昇華 ' + a + ' / 4' : '') + '</h4><table>' +
      '<tr><th></th><th>' + (c ? '目前' : '未昇華') + '</th><th>昇華 Ⅳ</th></tr>' +
      '<tr><td>能力加成</td><td>+' + a * 5 + '%</td><td>+20%</td></tr>' +
      '<tr><td>技能等級</td><td>Lv.' + now.lv + '</td><td>Lv.' + max.lv + '</td></tr>' +
      '<tr><td>技能 CD</td><td>' + now.cd + '</td><td>' + max.cd + '</td></tr></table>' +
      '<p><b>' + esc(d.skill.name) + '</b>：' + esc(d.skill.desc) + '</p>' +
      (skillLvTxt(d, 5) ? '<p class="up">Lv.5 轉珠戰鬥加成：' + esc(skillLvTxt(d, 5)) + '</p>' : '') + '</section>';
  }
  var hm = modal('<div class="ah"><h3>✨ 什麼是昇華？</h3>' +
    '<p class="lead">昇華是用<b>英文能力</b>讓角色變強的方法！每張卡都有 4 階挑戰，答對一題就昇華一階。</p>' +
    '<div class="ah-steps">' + [['Ⅰ', '單字', '看英文，選出正確的中文意思'], ['Ⅱ', '拼字', '用字母方塊拼出單字，也可以用鍵盤打'], ['Ⅲ', '朗讀', '聽例句，按 🎤 跟著唸；也可以改用聽力題'], ['Ⅳ', '文法', '把打散的字卡排回正確的句子']].map(function (s, i) {
      return '<div class="' + (d && i < a ? 'ok' : '') + '"><b>' + s[0] + '</b><span><em>' + s[1] + '</em>' + s[2] + '</span></div>';
    }).join('') + '</div>' +
    '<h4>🌟 昇華的好處（每升一階）</h4><ul class="ah-list">' +
      '<li><b>生命、攻擊、回復 +5%</b>：滿 4 階 +20%，戰力也會提高</li>' +
      '<li><b>技能等級 +1</b>：Lv.1 → Lv.5</li>' +
      '<li><b>技能冷卻 −1 回合</b>：最低降到原本約 60%（至少 3 回合）</li>' +
      '<li><b>轉珠戰鬥技能變強</b>：轉更多珠、回復更多、傷害與攻擊倍率更高</li>' +
      '<li><b>單字冒險技能變強</b>：🔥 傷害更高、❄ 凍結更久、🌿 回復更多、✦ 守護更多次、🌙 排除更多選項</li></ul>' +
    mine +
    '<h4>💡 小提醒</h4><ul class="ah-list s">' +
      '<li>昇華<b>不用金幣、不用素材</b>，只要答對就好</li>' +
      '<li>答錯沒有懲罰，可以一直挑戰，每次都會換新題目</li>' +
      '<li>每張卡都可以昇華，不限稀有度或進化階段</li></ul>' +
    '<div class="cg-acts"><button class="cg-btn alt" onclick="this.closest(\'.cg-modal\').remove()">知道了</button></div></div>');
  hm.classList.add('ah-ov');
};
/* 昇華作答視窗：Ⅰ 單字（看英文選中文）Ⅱ 拼字（字母方塊）Ⅲ 朗讀（跟著唸，或聽句子選句子）Ⅳ 文法（句子重組） */
function ascShuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function ascBankZh(b) { return b.s.map(function (s) { return s[1]; }).join('；'); }
function ascSentOf(b) { var s = (window.SENTENCES || {})[b.id]; return s ? { en: s[0].replace(/[\[\]]/g, ''), zh: s[1] } : null; }
function ascBankOk(b) { return b && b.spell && /^[a-z]{3,9}$/.test(b.ans) && b.s && b.s[0] && ascSentOf(b); }
/* 昇華要考的字：卡片專屬單字在題庫裡就考它；不在題庫時，依卡片編號固定挑一個題庫單字（每次都同一個），連例句一起換成題庫的 */
function ascTarget(d) {
  var bank = window.WORDBANK || [], w = String(d.word || '').toLowerCase();
  var own = bank.find(function (x) { return x.ans === w && x.s && x.s[0]; });
  if (own) { var os = ascSentOf(own); return { word: w, zh: ascBankZh(own), b: own, sent: d.sentence || (os && os.en) || '', sentZh: d.sentence ? '' : (os && os.zh) || '', sub: false }; }
  var ok = bank.filter(ascBankOk);
  if (!ok.length) return { word: w, zh: '', b: null, sent: String(d.sentence || ''), sentZh: '', sub: false };
  var h = 0, key = String(d.id) + d.zh; for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  var b = ok[h % ok.length], s = ascSentOf(b);
  return { word: b.ans, zh: ascBankZh(b), b: b, sent: s.en, sentZh: s.zh, sub: true };
}
CG.ascQuiz = function (uid) {
  var c = findInst(uid), d = cardDef(c.cid);
  if (c.asc >= 4) return A.toast('已完成全部昇華');
  var old = document.querySelector('.cg-modal'); if (old) old.remove();
  var T = ascTarget(d), lv = c.asc + 1, word = T.word, sent = String(T.sent || ''), rec = null, done = false;
  var NAMES = ['單字', '拼字', '朗讀', '文法'], TIPS = ['選出這個單字的意思', '用字母拼出' + (T.sub ? '這個單字' : '專屬單字'), '聽例句，跟著唸一次', '把句子排回正確順序'];
  var BANK_OK = (window.WORDBANK || []).filter(ascBankOk);
  function bankWrongZh(n) { // 從題庫挑意思不同的干擾選項，優先同詞性
    var pos = T.b ? T.b.s[0][0] : '', seen = {}, out = []; seen[T.zh] = 1;
    var list = ascShuffle(BANK_OK);
    list.sort(function (a, b) { return (b.s[0][0] === pos) - (a.s[0][0] === pos); });
    list.forEach(function (b) { var z = ascBankZh(b); if (out.length < n && !seen[z] && b.ans !== word) { seen[z] = 1; out.push(z); } });
    return out;
  }
  function bankWrongSent(n) { var out = []; ascShuffle(BANK_OK).forEach(function (b) { var s = ascSentOf(b).en; if (out.length < n && s !== sent && out.indexOf(s) < 0) out.push(s); }); return out; }
  var others = CARDS.filter(function (x) { return x.id !== d.id && x.word && x.word !== word && !x.isItem; });
  Sfx.focus('ascend-question', true);
  var m = modal('<div class="aq" data-lv="' + lv + '">' +
    '<div class="aq-steps">' + NAMES.map(function (n, i) { return '<span class="' + (i < c.asc ? 'ok' : i === c.asc ? 'on' : '') + '"><b>' + 'ⅠⅡⅢⅣ'[i] + '</b>' + n + '</span>'; }).join('<i></i>') + '</div>' +
    '<div class="aq-head"><img src="' + avatarOf(d, c.stage) + '" alt=""><div><small>昇華挑戰 ' + 'ⅠⅡⅢⅣ'[c.asc] + '・' + NAMES[c.asc] + '</small><h3>' + esc(d.zh) + '</h3><p>' + TIPS[c.asc] + (T.sub ? '<small class="aq-sub">（專屬單字不在題庫，改考題庫單字）</small>' : '') + '</p></div></div>' +
    '<div class="aq-q"></div><div class="aq-msg" aria-live="polite"></div>' +
    '<div class="cg-acts aq-acts"><button class="cg-btn alt aq-close">離開</button></div><button type="button" class="aq-help" aria-label="昇華說明" title="昇華說明">？</button></div>');
  var box = m.querySelector('.aq'), q = box.querySelector('.aq-q'), msg = box.querySelector('.aq-msg');
  function onKey(e) { if (m.onkeydown && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) m.onkeydown(e); }
  document.addEventListener('keydown', onKey);
  function close() { document.removeEventListener('keydown', onKey); if (rec) try { rec.abort(); } catch (e) { } try { speechSynthesis.cancel(); } catch (e) { } Sfx.focus('ascend-question', false); m.remove(); }
  m.addEventListener('click', function (e) { if (e.target.closest('.aq-help')) return CG.ascHelp(uid); if (e.target === m || e.target.closest('.aq-close')) close(); });
  function say(t) { CG.speak(t); }
  function pass() {
    if (done) return; done = true;
    c.asc++; save(); try { Sfx.play('reveal-ssr'); } catch (e) { }
    box.classList.add('win');
    msg.className = 'aq-msg good';
    msg.innerHTML = '✨ 昇華成功！全能力 +' + (c.asc * 5) + '%' + (skMaxOf(d) ? '<small>技能升到 Lv.' + skillLv(c) + '（CD ' + skillCd(c) + '）' + (skillLvTxt(d, skillLv(c)) ? '<br>' + esc(skillLvTxt(d, skillLv(c))) : '') + '</small>' : '');
    box.querySelector('.aq-acts').innerHTML = (c.asc < 4 ? '<button class="cg-btn aq-next">下一階挑戰</button>' : '') + '<button class="cg-btn alt aq-close">完成</button>';
    var nx = box.querySelector('.aq-next'); if (nx) nx.onclick = function () { close(); render(); CG.ascQuiz(uid); };
    render(); document.body.appendChild(m); // render 後把視窗留在最上層
  }
  function fail(ans) {
    try { Sfx.play('reveal-n'); } catch (e) { }
    box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
    msg.className = 'aq-msg bad';
    msg.innerHTML = '答錯了，正確答案是 <b>' + esc(ans) + '</b>';
    box.querySelector('.aq-acts').innerHTML = '<button class="cg-btn aq-retry">再試一次</button><button class="cg-btn alt aq-close">離開</button>';
    box.querySelector('.aq-retry').onclick = function () { msg.className = 'aq-msg'; msg.innerHTML = ''; box.querySelector('.aq-acts').innerHTML = '<button class="cg-btn alt aq-close">離開</button>'; build(); };
  }
  function choices(list, right, show) { // 四選一按鈕
    q.querySelectorAll('.aq-opts').forEach(function (n) { n.remove(); });
    var wrap = document.createElement('div'); wrap.className = 'aq-opts';
    ascShuffle(list).forEach(function (t) {
      var b = document.createElement('button'); b.className = 'aq-opt'; b.textContent = t;
      b.onclick = function () {
        if (done || wrap.classList.contains('lock')) return; wrap.classList.add('lock');
        b.classList.add(t === right ? 'right' : 'wrong');
        if (t === right) pass(); else { wrap.querySelectorAll('.aq-opt').forEach(function (o) { if (o.textContent === right) o.classList.add('right'); }); fail(show || right); }
      };
      wrap.appendChild(b);
    });
    q.appendChild(wrap);
  }
  function pickOthers(fn, n) { var seen = {}, out = []; ascShuffle(others).forEach(function (x) { var v = fn(x); if (v && !seen[v] && out.length < n) { seen[v] = 1; out.push(v); } }); return out; }
  function tiles(parts, answer, sep, fakes) { // 方塊重組（拼字、句子重組共用）；fakes 是干擾字母，點了只會搖一下
    var pickd = [], lock = false;
    var src = ascShuffle(parts.map(function (t) { return { t: t }; }).concat((fakes || []).map(function (t) { return { t: t, fake: true }; })));
    q.insertAdjacentHTML('beforeend', '<div class="aq-slots' + (sep ? ' w' : '') + '"></div><div class="aq-tiles"></div><div class="aq-tool"><button class="aq-mini aq-back">⌫ 退一格</button><button class="aq-mini aq-clr">↺ 重來</button>' + (sep ? '<button class="cg-btn aq-ok" disabled>確定</button>' : '') + '</div>');
    var slots = q.querySelector('.aq-slots'), pool = q.querySelector('.aq-tiles'), okb = q.querySelector('.aq-ok');
    function draw() {
      slots.innerHTML = sep ? (pickd.map(function (p) { return '<span class="aq-slot fill w">' + esc(p.t) + '</span>'; }).join('') || '<span class="aq-ph">點下面的字卡排出句子</span>')
        : parts.map(function (_, k) { return '<span class="aq-slot' + (pickd[k] ? ' fill' : '') + '">' + (pickd[k] ? esc(pickd[k].t) : '') + '</span>'; }).join('');
      pool.innerHTML = src.map(function (p, k) { return '<button class="aq-tile' + (sep ? ' w' : '') + '" data-k="' + k + '"' + (pickd.indexOf(p) >= 0 ? ' disabled' : '') + '>' + esc(p.t) + '</button>'; }).join('');
      if (okb) okb.disabled = pickd.length !== parts.length;
    }
    function add(p, b) {
      if (lock || done || !p || pickd.indexOf(p) >= 0) return;
      if (p.fake) { if (b) { b.classList.add('no'); setTimeout(function () { b.classList.remove('no'); }, 400); } return; }
      pickd.push(p); draw(); if (!sep && pickd.length === parts.length) check();
    }
    function check() {
      if (lock || done) return;
      if (pickd.map(function (p) { return p.t; }).join(sep).toLowerCase() === answer.toLowerCase()) pass(); else { lock = true; fail(answer); }
    }
    pool.onclick = function (e) { var b = e.target.closest('.aq-tile'); if (b) add(src[+b.dataset.k], b); };
    q.querySelector('.aq-back').onclick = function () { if (!lock) { pickd.pop(); draw(); } };
    q.querySelector('.aq-clr').onclick = function () { if (!lock) { pickd = []; draw(); } };
    if (okb) okb.onclick = check;
    m.onkeydown = function (e) { // 拼字也可以直接用鍵盤
      if (sep || lock || done) return;
      if (e.key === 'Backspace') { pickd.pop(); draw(); e.preventDefault(); return; }
      if (e.key === 'Enter' || e.key.length !== 1) return;
      var k = e.key.toLowerCase(), p = src.find(function (x) { return !x.fake && pickd.indexOf(x) < 0 && x.t === k; });
      if (p) add(p); else { var f = src.findIndex(function (x) { return x.fake && x.t === k; }); if (f >= 0) add(src[f], pool.children[f]); }
    };
    draw();
  }
  function build() {
    q.innerHTML = ''; m.onkeydown = null;
    if (lv === 1) { // 單字：看英文選中文，干擾選項從題庫挑（題庫完全讀不到時，才改成選出這張卡的專屬單字）
      var zh = T.zh;
      if (zh) {
        var wrong = bankWrongZh(3);
        if (wrong.length >= 2) {
          q.innerHTML = '<div class="aq-word"><b>' + esc(word) + '</b><button class="aq-say" aria-label="唸單字">🔊</button></div>';
          q.querySelector('.aq-say').onclick = function () { say(word); }; say(word);
          return choices([zh].concat(wrong), zh);
        }
      }
      q.innerHTML = '<div class="aq-word"><small>「' + esc(d.zh) + '」的專屬單字是哪一個？</small><button class="aq-say" aria-label="聽提示">🔊</button></div>';
      q.querySelector('.aq-say').onclick = function () { say(word); };
      return choices([word].concat(pickOthers(function (x) { return String(x.word).toLowerCase(); }, 3)), word);
    }
    if (lv === 2) { // 拼字：字母方塊，多放 2 個干擾字母
      q.innerHTML = '<div class="aq-word"><small>' + esc(T.zh || '「' + d.zh + '」的專屬單字') + '</small><button class="aq-say" aria-label="唸單字">🔊</button></div>';
      q.querySelector('.aq-say').onclick = function () { say(word); }; say(word);
      var letters = word.split(''), abc = 'abcdefghijklmnopqrstuvwxyz', extra = [];
      while (extra.length < 2) { var ch = abc[Math.floor(Math.random() * 26)]; if (letters.indexOf(ch) < 0 && extra.indexOf(ch) < 0) extra.push(ch); }
      return tiles(letters, word, '', extra);
    }
    if (lv === 3) { // 朗讀：跟著唸（語音辨識），不支援或唸不出來時可以改聽句子選句子
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      q.innerHTML = '<div class="aq-sent"><p>' + esc(sent) + '</p><button class="aq-say" aria-label="聽例句">🔊</button></div>' +
        (SR ? '<div class="aq-tool c"><button class="cg-btn aq-mic">🎤 跟著唸</button><button class="aq-mini aq-alt">改用聽力題</button></div>' : '');
      q.querySelector('.aq-say').onclick = function () { say(sent); }; say(sent);
      var listen = function () {
        if (rec) try { rec.abort(); } catch (e) { }
        q.innerHTML = '<div class="aq-sent"><p class="hid">🎧 仔細聽，選出你聽到的句子</p><button class="aq-say" aria-label="再聽一次">🔊</button></div>';
        q.querySelector('.aq-say').onclick = function () { say(sent); }; say(sent);
        var ws = BANK_OK.length ? bankWrongSent(2) : pickOthers(function (x) { return x.sentence !== sent ? x.sentence : ''; }, 2);
        choices([sent].concat(ws), sent);
      };
      if (!SR) return listen();
      q.querySelector('.aq-alt').onclick = listen;
      var mic = q.querySelector('.aq-mic');
      mic.onclick = function () {
        try { speechSynthesis.cancel(); } catch (e) { }
        rec = new SR(); rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 3;
        var norm = function (s) { return s.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean); }, target = norm(sent);
        mic.disabled = true; mic.textContent = '🎙️ 請唸出句子…'; msg.className = 'aq-msg'; msg.innerHTML = '';
        Sfx.focus('microphone', true);
        rec.onresult = function (e) {
          var best = 0, heard = '';
          for (var a = 0; a < e.results[0].length; a++) { var h = norm(e.results[0][a].transcript), hit = target.filter(function (w) { return h.indexOf(w) >= 0; }).length / target.length; if (hit > best) { best = hit; heard = e.results[0][a].transcript; } }
          var pc = Math.round(best * 100);
          if (pc >= 60) pass();
          else { msg.className = 'aq-msg bad'; msg.innerHTML = '跟讀相似度 <b>' + pc + '%</b>，要 60% 以上才算過喔！<small>我聽到：' + esc(heard || '（沒有聽清楚）') + '</small>'; }
        };
        rec.onerror = function () { msg.className = 'aq-msg bad'; msg.innerHTML = '沒有聽到聲音，請確認已允許使用麥克風，或改用聽力題。'; };
        rec.onend = function () { Sfx.focus('microphone', false); mic.disabled = false; mic.textContent = '🎤 再唸一次'; };
        try { rec.start(); } catch (e) { rec.onend(); }
      };
      return;
    }
    // 文法：句子重組
    var words = sent.replace(/\s+/g, ' ').trim().split(' ');
    q.innerHTML = '<div class="aq-word"><small>中文提示：' + esc(T.sentZh || (T.zh && sent.toLowerCase().indexOf(word) >= 0 ? '句子裡有「' + word + '（' + T.zh + '）」' : '跟「' + d.zh + '」有關的句子')) + '</small><button class="aq-say" aria-label="聽例句">🔊</button></div>';
    q.querySelector('.aq-say').onclick = function () { say(sent); };
    tiles(words, words.join(' '), ' ');
  }
  build();
};

/* ---------- 冒險 ---------- */
var ISLES = CGD.ISLES;
var ISLE_BG = CGD.ISLE_BG; // 十二星域各自的戰鬥背景（assets/wq/），沒有的星域用預設星辰聖殿
var MON_EMOJI = { fire: '🐺', water: '🦈', wood: '🐗', light: '👻', dark: '🦇' };
var MON_NAMES = { fire: '焰爪魔狼', water: '怒潮鯊', wood: '荊棘野豬', light: '聖骸靈', dark: '噬影蝠' };
var advIsle = null;
var CHAPTERS = CGD.CHAPTERS;
var SHIELDS = {
  森林守衛:[3,.5], 冰晶巨獸:[4,.5], 烈焰守護者:[5,.25], 暗影魔王:[6,0], 遠古龍神:[7,0], 終極星神:[8,0]
};
var FOREST = CGD.FOREST;
var RANKS = [
  ['普通',1,1],['強化',1.5,1.3],['精英',2.5,1.8],['小 BOSS',5,2.5],['大 BOSS',10,3.5],['世界 BOSS',20,5]
];
var WAVE_ART = CGD.WAVE_ART;
/* 主線章節（第 2 章起）。stages 格式與 FOREST 相同：
   [關卡名, 建議Lv, 建議Lv上限, [首通獎勵,數量], 層數, [小怪名], 頭目名, 屬性, [頭目技能]]
   怪物名要存在 WAVE_ART、頭目技能要存在 FOREST_SKILLS；GM 後台可以逐關覆寫（stages.story.<key>） */
var STORY = [];
(function () {
  var MID_SKILLS = [['回血'], ['燃燒'], ['冰凍'], ['鎖定'], ['狂暴'], ['召喚'], ['魔法封印'], ['連擊盾']];
  function ch(key, name, el, bg, lv, step, mobs, bosses, names, fl, gifts) {
    var rewards = [['exp_m', 1], ['enh', 2], [el, 1], ['exp_m', 1], ['star_s', 1], ['ticket', 1]];
    STORY.push({ key: key, name: name, el: el, bg: bg, gifts: gifts, stages: names.map(function (n, i) {
      var last = i === names.length - 1, base = lv + i * step;
      return [n, base, base + 4, last ? ['ticket', 2] : rewards[i % rewards.length],
        fl[0] + Math.round((fl[1] - fl[0]) * i / Math.max(1, names.length - 1)),
        mobs.slice(), last ? bosses[bosses.length - 1] : bosses[i % (bosses.length - 1)], el,
        last ? ['連擊盾', '回血', '狂暴', '第二形態'] : i ? MID_SKILLS[i % MID_SKILLS.length] : []];
    })});
  }
  ch('cave', CHAPTERS[1][0], 'water', 'bt-snow', 22, 3,
    ['雪史萊姆', '冰晶企鵝', '雪原飛狐', '冰晶騎士'], ['冰晶騎士長', '冰晶企鵝王', '雪狐女王', '寒冰巨像', '冰原猛獁王'],
    ['洞窟入口', '冰晶迴廊', '雪狐冰原', '寒冰殿堂', '凍土深處', '猛獁王座'], [3, 4],
    [[6, 'exp_m', 2], [12, 'ticket', 1], [18, 'water', 3]]);
  ch('volcano', CHAPTERS[2][0], 'fire', 'bt-desert', 34, 3,
    ['熔岩史萊姆', '火掌仙人掌', '沙漠毒蠍', '火元素精靈'], ['仙人掌王', '沙蠍王', '熔岩巨像', '烈焰守護者', '火山斯芬克斯'],
    ['火山山麓', '熔岩小徑', '灰燼高原', '烈焰裂谷', '炎心洞窟', '斯芬克斯神殿'], [4, 4],
    [[6, 'exp_m', 2], [12, 'ticket', 1], [18, 'fire', 3]]);
  ch('valley', CHAPTERS[3][0], 'dark', 'bt-throne', 46, 4,
    ['暗影蝙蝠', '幽谷烏鴉', '南瓜妖', '月影石像鬼'], ['南瓜王', '烏鴉首領', '石像鬼王', '暗月魔導師'],
    ['谷口小徑', '月光沼澤', '烏鴉樹海', '南瓜田', '石像迴廊', '月影深淵', '暗月祭壇'], [4, 5],
    [[7, 'exp_m', 2], [14, 'ticket', 1], [21, 'dark', 3]]);
  ch('sky', CHAPTERS[4][0], 'light', 'bt-castle', 58, 4,
    ['聖光元素', '飛行魔法書', '寶箱怪', '聖城騎士'], ['寶箱怪王', '魔導書守衛', '聖城騎士長', '天空城女王'],
    ['雲端城門', '聖光大廳', '書庫迴廊', '寶物庫', '騎士練武場', '空中庭園', '天頂迴廊', '女王寶座'], [5, 5],
    [[8, 'exp_l', 1], [16, 'ticket', 2], [24, 'light', 3]]);
  ch('mage', CHAPTERS[5][0], 'light', 'bt-library', 70, 4,
    ['飛行魔法書', '寶箱怪', '遺跡守衛', '塔樓魔像'], ['塔樓魔像王', '遺跡守衛長', '魔導幻影', '星辰魔導龍'],
    ['塔底迴廊', '藏書閣', '魔導實驗室', '星象儀室', '守衛大廳', '螺旋階梯', '塔頂平台', '魔導龍之間'], [5, 6],
    [[8, 'exp_l', 1], [16, 'ticket', 2], [24, 'star_s', 3]]);
  ch('dragon', CHAPTERS[6][0], 'wood', 'bt-island', 85, 4,
    ['神殿守衛', '遠古石像', '森林騎士', '藤蔓怪'], ['遺跡守衛長', '神殿龍衛', '海島巨龜', '遠古龍神'],
    ['神殿遺址', '青苔石階', '龍骨迴廊', '祭祀廣場', '巨龜聖池', '龍衛試煉', '封龍之門', '神殿中庭', '龍眠深處', '遠古龍神座'], [6, 7],
    [[10, 'exp_l', 2], [20, 'ticket', 2], [30, 'wood', 3]]);
  ch('chaos', CHAPTERS[7][0], 'dark', 'bt-star', 100, 4,
    ['混沌魔影', '星界傀儡', '墮落聖騎', '深淵魔像'], ['墮落聖騎士長', '星界傀儡王', '深淵魔王', '混沌星龍'],
    ['星界裂縫', '混沌荒原', '傀儡墳場', '墮落城塞', '深淵迴廊', '星塵風暴', '混沌核心', '虛空祭壇', '星龍之巢', '混沌星龍座'], [7, 10],
    [[10, 'exp_l', 2], [20, 'ticket', 2], [30, 'star_s', 5]]);
  ch('ruins', CHAPTERS[8][0], 'wood', 'bt-island', 115, 4,
    ['翡翠石像', '遺跡藤蔓', '古代樹精', '遺跡守衛'], ['遺跡守衛長', '石像鬼王', '翡翠巨像', '遺跡龍衛', '翡翠古龍'],
    ['遺跡外圍', '藤蔓迴廊', '翡翠廣場', '崩塌神殿', '祭壇遺址', '守衛大廳', '古龍祭壇'], [7, 9],
    [[10, 'exp_l', 2], [20, 'ticket', 2], [28, 'wood', 5]]);
  ch('temple', CHAPTERS[9][0], 'light', 'bt-castle', 130, 4,
    ['神殿守衛', '聖光元素', '飛行魔法書', '雲翼飛狐'], ['神殿龍衛', '聖城騎士長', '魔導書守衛', '天穹守護者', '天空神殿主'],
    ['雲海階梯', '聖光門廊', '神殿中庭', '祈禱大廳', '天穹迴廊', '審判之間', '神殿王座'], [7, 10],
    [[10, 'exp_l', 2], [20, 'ticket', 2], [28, 'light', 5]]);
  ch('abyss', CHAPTERS[10][0], 'dark', 'bt-throne', 148, 5,
    ['混沌魔影', '深淵魔像', '墮落聖騎', '暗影蝙蝠'], ['墮落聖騎士長', '深淵魔王', '混沌魔將', '暗月魔導師', '深淵星龍'],
    ['魔界裂口', '暗影荒原', '墮落迴廊', '魔像熔爐', '深淵底層', '魔將王座', '虛無深淵', '星龍沉眠處'], [8, 10],
    [[10, 'exp_l', 2], [20, 'ticket', 2], [30, 'dark', 5]]);
  ch('sanctum', CHAPTERS[11][0], 'light', 'bt-star', 168, 5,
    ['星界傀儡', '聖光元素', '塔樓魔像', '星塵妖精'], ['星界傀儡王', '星辰魔導龍', '聖域執事', '星界龍衛', '終極星神'],
    ['聖域門扉', '星光長廊', '祈星祭壇', '傀儡中庭', '聖光穹頂', '星界迴廊', '執事大殿', '龍衛聖堂', '星神御座'], [9, 12],
    [[12, 'exp_l', 3], [24, 'ticket', 3], [36, 'star_s', 8]]);
})();
var BOSS_EXTRA = CGD.BOSS_EXTRA;
STORY.forEach(function (c) { var ex = BOSS_EXTRA[c.key]; if (ex) c.stages[c.stages.length - 1][8] = c.stages[c.stages.length - 1][8].concat(ex); });
// ch：0 = 第一章森林（FOREST），1～7 = STORY[0～6]
function storyChapters() { return [{ name: CHAPTERS[0][0], stages: FOREST, gifts: STAR_GIFTS, el: 'wood' }].concat(STORY); }
function storyScores(ch) { return ch ? ((S.prog.story || {})[STORY[ch - 1].key] || []) : (S.prog.forest || []); }
function storyStars(ch) { return storyScores(ch).reduce(function (s, v) { return s + v; }, 0); }
function storyUnlocked(ch) { // 第 N 章要先破完第 N-1 章最後一關
  if (!ch) return true;
  var prev = storyScores(ch - 1);
  return (prev[storyChapters()[ch - 1].stages.length - 1] || 0) > 0;
}
function storyWaves(ch, i) {
  var stages = ch ? STORY[ch - 1].stages : FOREST, stage = stages[i];
  if (!ch && !i) return [['slime', 'slime'], ['bat', 'spider', 'slime'], ['bat', 'spider', 'guard']];
  var count = stage[4], names = stage[5];
  return Array.from({ length: count }, function (_, w) {
    if (w === count - 1) return [[stage[6], count >= 10 ? 4 : 3, stage[8]]];
    if (count >= 10 && w === count - 2) { var g = stage[9] || (i ? stages[i - 1][6] : stage[6]); return [[g, 3, i ? stages[i - 1][8] : stage[8]]]; }
    var ranks = count === 3 ? [[0, 0], [0, 1]][w] : [[0, 0, 0], [0, 0, 1], [2, 2], [2, 2, 2]][Math.min(3, w)];
    return ranks.map(function (rank, j) {
      return [names[(w + j) % names.length], rank, rank === 2 ? ['狂暴', '回血'] : rank ? ['狂暴'] : []];
    });
  });
}
var DROP_ITEMS = ['exp_s','exp_m','exp_l','enh','star_s','material','exclusive','shard','ticket'];
var ENEMY_DROPS = CGD.ENEMY_DROPS;
function rollLoot(unit) {
  var loot = BT.loot, rates = ENEMY_DROPS[Math.min(ENEMY_DROPS.length-1, Math.max(0,unit.rank-1))];
  loot.coins += Math.round(BT.opt.lv * (unit.rank+1) * BCFG.coin * (BCFG.diffCoin[diffIdx()]||1));
  DROP_ITEMS.forEach(function (key,i) {
    if (Math.random()*100 >= rates[i]) return;
    if (key === 'material') key = Math.random() < .25 ? 'es_' + BT.opt.el : 'mat_' + BT.opt.el; // 25% 掉元素族的屬性元素石
    if (key === 'exclusive') {
      if (Math.random() < .2) key = 'eh_' + BT.opt.el; // 20% 掉元素族的屬性之心
      else {
        var pool = CARDS.filter(function (d) { return d.el === BT.opt.el && d.race !== '元素族' && !d.wb; });
        key = 'ex_' + rnd(pool).id;
      }
    }
    loot[key] = (loot[key] || 0) + 1;
  });
  if (BT.tt && BT.tt.drop && Math.random() < BT.tt.drop) { var gk = 'mat_' + BT.opt.el; loot[gk] = (loot[gk] || 0) + 1; } // 公會加成：額外素材掉落機率（每個敵人判斷一次，多掉 1 個屬性素材）
}
function grantLoot(rewards) {
  Object.keys(BT.loot).forEach(function (key) {
    var n = BT.loot[key];
    if (key === 'coins') return;
    if (key === 'shard') { S.inv.frag += n; rewards.push('星辰碎片 ×' + n); }
    else if (key.indexOf('ex_') === 0) {
      var id = Number(key.slice(3)), before = exCnt(id);
      exAdd(id,n); rewards.push(exMat(cardDef(id)).zh + ' ×' + (exCnt(id)-before));
    } else rewards.push(giveGift(key,n));
  });
}
var STAR_GIFTS = [[5,'exp_m',3],[10,'enh',5],[15,'ticket',2]];
function giftText(key,n) {
  return (key === 'ticket' ? '星願召喚券' : ELEMENTS[key] ? ELEMENTS[key].name + '屬性進化素材' : ITEMS[key] ? ITEMS[key].zh : key) + ' ×' + n;
}
function giveGift(key,n) {
  if (key === 'ticket') S.inv.tickets += n;
  else if (ELEMENTS[key]) S.inv.mats[key] = (S.inv.mats[key] || 0) + n; // 屬性進化素材
  else n = addItem(key,n).got;
  return giftText(key,n) + (n ? '' : '（已滿）');
}
function forestStars() { return storyStars(0); }
function forestWin(i, res) { storyWin(0, i, res); } // 第一章沿用舊入口
// 高難度通關紀錄（普通難度沿用原有 stars 陣列）：storyD[章][關][難度] = 星數
function storyDGet(ch, i, d) { var m = (S.prog.storyD || {})[ch]; return (m && m[i] && m[i][d]) || 0; }
function storyDSet(ch, i, d, s) { var all = S.prog.storyD = S.prog.storyD || {}, m = all[ch] = all[ch] || {}, st = m[i] = m[i] || {}; st[d] = Math.max(st[d] || 0, s); }
function diffOpen(ch, i, d) { return d <= 1 || (d - 1 === 1 ? (storyScores(ch)[i] || 0) > 0 : storyDGet(ch, i, d - 1) > 0); }
var DIFF_GIFT = CGD.DIFF_GIFT;
function storyWin(ch, i, res, diff, practice) {
  if (practice) { res.rewards.push('練習模式：通關不計入紀錄'); return; }
  var chap = storyChapters()[ch], scores;
  if (diff && diff !== 1) { // 高難度/新手：獨立紀錄，首次通關發放難度專屬獎勵，三星再加碼
    if (!storyDGet(ch, i, diff)) {
      (DIFF_GIFT[diff] || [chap.stages[i][3]]).forEach(function (g) { res.rewards.push(DIFFS[diff] + '首通 ' + giveGift.apply(null, g)); });
      if (res.stars === 3 && diff >= 2) res.rewards.push('三星加獎 ' + giveGift('enh', diff * 2));
    }
    storyDSet(ch, i, diff, res.stars);
    return;
  }
  if (!ch) scores = S.prog.forest = S.prog.forest || [];
  else { var st = S.prog.story = S.prog.story || {}; scores = st[STORY[ch - 1].key] = st[STORY[ch - 1].key] || []; }
  var sum = function () { return scores.reduce(function (s, v) { return s + v; }, 0); }, before = sum();
  if ((ch || i) && !scores[i]) res.rewards.push((i === chap.stages.length - 1 ? '章節首通 ' : '首通 ') + giveGift.apply(null, chap.stages[i][3]));
  scores[i] = Math.max(scores[i] || 0, res.stars);
  var after = sum();
  (chap.gifts || STAR_GIFTS).forEach(function (g) {
    if (before < g[0] && after >= g[0]) res.rewards.push(g[0] + '★ ' + giveGift(g[1], g[2]));
  });
}
var advCh = 0, advDiff = 1, advPractice = false;
CG.advCh = function (ch) { advCh = Math.max(0, Math.min(+ch || 0, storyChapters().length - 1)); render(); };
CG.advDiff = function (d) { advDiff = Math.max(0, Math.min(+d || 0, DIFFS.length - 1)); render(); };
CG.advPractice = function () { advPractice = !advPractice; render(); };
var CH_IMG = CGD.CH_IMG; // 帶 / 的項目直接當完整路徑（第 1、2、9~12 章用橫式圖）
var CH_POS = { 0: '70% center' }; // 章節卡背景定位（0=星光森林偏右取城堡）
var CH_BAN = CGD.CH_BAN; // 有專屬寬幅橫幅的章節（key=章index, value=檔名）
function chNum(i) { return '一二三四五六七八九十十一十二'.match(/十一|十二|./g)[i]; }
function giftIcon(k) { return /ticket/.test(k) ? 'gift-ticket' : /exp|enh|book/.test(k) ? 'gift-book' : 'gift-gem'; }
var ST_TH = CGD.ST_TH; // 各章場景縮圖（key=章index，多張依關卡輪播）
var BOSS_TH = { 10: 'st-boss-11.jpg' }; // 各章魔王關專屬縮圖（key=章index）
function stageThumb(ch, i, stage) {
  var isLast = i === storyChapters()[ch].stages.length - 1;
  if (isLast) {
    if (BOSS_TH[ch]) return 'assets/cg/story/' + BOSS_TH[ch];
    var art = WAVE_ART[stage[6]];
    if (art && /^[a-z]/.test(art)) return 'assets/cg/' + art + '.png';
  }
  if (ch === 0 && i < 6) return 'assets/cg/story/st-thumb-' + (i + 1) + '.png';
  if (ST_TH[ch] && i < ST_TH[ch].length) return 'assets/cg/story/' + ST_TH[ch][i];
  var mob = stage[6] && i === storyChapters()[ch].stages.length - 2 ? stage[6] : stage[5] && stage[5][i % stage[5].length];
  var art2 = WAVE_ART[mob] || WAVE_ART[stage[6]];
  if (art2 && /^[a-z]/.test(art2)) return 'assets/cg/' + art2 + '.png';
  return CH_IMG[ch].indexOf('/') >= 0 ? CH_IMG[ch] : 'assets/cg/story/' + CH_IMG[ch] + '.png';
}
function pgAdv() {
  var chaps = storyChapters(), ch = Math.min(advCh, chaps.length - 1), chap = chaps[ch],
    scores = storyScores(ch), stars = storyStars(ch), maxStar = chap.stages.length * 3,
    unlocked = storyUnlocked(ch);
  var diffRow = '<div class="story-diffs">' + DIFFS.map(function (n, di) {
    return '<button class="diff d' + di + (advDiff === di ? ' on' : '') + '" onclick="CG.advDiff(' + di + ')">' + n + '</button>';
  }).join('') + '<button class="diff prac' + (advPractice ? ' on' : '') + '" title="轉珠時間 +5 秒，通關不計入紀錄" onclick="CG.advPractice()">練習</button></div>' +
    '<p class="diff-info d' + advDiff + '"><b>' + DIFFS[advDiff] + '</b>敵人生命 ×' + (BCFG.diffHp[advDiff] || 1) + '、攻擊 ×' + (BCFG.diffAtk[advDiff] || 1) + '　轉珠 ' + (BCFG.diffTime[advDiff] || 8) + ' 秒　金幣 ×' + (BCFG.diffCoin[advDiff] || 1) + '　戰力門檻 ×' + diffGateMult(advDiff).toFixed(1) + (advPractice ? '　｜　練習：轉珠 +5 秒，不計紀錄' : '') + '</p>';
  var tabs = '<div class="story-chs">' + chaps.map(function (c, i) {
    var ok = storyUnlocked(i), s = storyStars(i);
    return '<button class="story-ch el-' + c.el + (i === ch ? ' on' : '') + (ok ? '' : ' lock') + '"' + (ok ? ' onclick="CG.advCh(' + i + ')"' : ' disabled') +
      ' style="background-image:url(' + (CH_IMG[i].indexOf('/') >= 0 ? CH_IMG[i] : 'assets/cg/story/' + CH_IMG[i] + '.png') + ');background-position:' + (CH_POS[i] || 'center') + '"><span class="ch-shade"></span>' +
      '<span class="ch-top"><b>第' + chNum(i) + '章</b><em>' + esc(c.name) + '</em></span>' +
      '<span class="ch-bot"><small>' + (ok ? '★ ' + s + ' / ' + c.stages.length * 3 : '<img src="assets/cg/story/ico-lock-s.png" alt=""> 需先破完前一章') + '</small></span></button>';
  }).join('') + '</div>';
  var teamPwr = teamPower(activeTeam());
  var stages = !unlocked ? '<p class="story-lock">🔒 破完前一章最後一關即可解鎖本章。</p>' : '<div class="st-list">' + chap.stages.map(function (stage, i) {
    var locked = (i > 0 && !scores[i - 1] && !(ch === 0 && i === 1 && S.prog.mossClear)) || !diffOpen(ch, i, advDiff),
      rank = advDiff === 1 ? (scores[i] || 0) : storyDGet(ch, i, advDiff),
      isBoss = i === chap.stages.length - 1, gate = stageGate(stage, advDiff), weak = !locked && teamPwr < gate.min;
    var cleared = '<small class="dc">' + DIFFS[advDiff] + ' ' + (rank ? '★'.repeat(rank) + '☆'.repeat(3 - rank) : '未通關') + '</small>'; // 只顯示目前分頁難度的成績
    return '<button class="story-stage' + (isBoss ? ' boss' : '') + (advDiff >= 2 ? ' hd' : '') + (weak ? ' weak' : '') + '" ' + (locked ? 'disabled' : 'onclick="CG.story(' + ch + ',' + i + ')"') +
      '><img class="st-thumb" src="' + stageThumb(ch, i, stage) + '" alt=""><span class="st-main"><b>' + (ch + 1) + '-' + (i + 1) + '　' + esc(stage[0]) + (advDiff !== 1 ? '［' + DIFFS[advDiff] + (advPractice ? '・練習' : '') + '］' : advPractice ? '［練習］' : '') + '</b>' + cleared +
      '<span class="st-meta"><i class="pill">' + stage[4] + ' 層</i><i>建議 Lv.' + stage[1] + '～' + stage[2] + '</i><i class="pw' + (weak ? ' low' : '') + '">戰力 ≥' + fmt(gate.min) + '</i><i>' + (advDiff !== 1 ? (rank ? '已領取' : DIFFS[advDiff] + '首通') + '　' + (DIFF_GIFT[advDiff] || [stage[3]]).map(function (g) { return giftText.apply(null, g); }).join('、') : ch || i ? (rank ? '已領取' : '首通') + '　' + giftText.apply(null, stage[3]) : rank || S.prog.mossClear ? '重玩 200 幣、經驗書（小）' : '首通 500 幣、中經驗書、強化素材 ×2') + '</i></span></span>' +
      '<strong class="' + (locked || rank || (ch === 0 && !i && S.prog.mossClear && advDiff === 1) ? '' : 'go') + '">' + (locked ? (diffOpen(ch, i, advDiff) ? '尚未解鎖' : '需通過' + DIFFS[advDiff - 1]) : rank || (ch === 0 && !i && S.prog.mossClear && advDiff === 1) ? '★'.repeat(rank) + '☆'.repeat(3 - rank) : weak ? '戰力不足' : '挑戰 ›') + '</strong></button>';
  }).join('') + '</div>';
  return head('星辰守護戰') + '<div class="cg-body"><section class="story-map two-col"><aside class="story-left">' + tabs + '</aside>' +
    '<div class="story-right">' + (unlocked ?
    '<header class="ch-banner" style="background-image:url(' + (CH_BAN[ch] ? 'assets/cg/story/' + CH_BAN[ch] : CH_IMG[ch].indexOf('/') >= 0 ? CH_IMG[ch] : 'assets/cg/story/' + CH_IMG[ch] + '.png') + ')"><div class="ch-bt"><small>第' + chNum(ch) + '章　✦　' + chap.stages.length + ' 關</small><h2>' + esc(chap.name) + '</h2></div>' +
    '<div class="ch-progress"><span>★ ' + stars + ' / ' + maxStar + '</span><span class="ch-pwr" title="隊伍戰力＝上陣角色戰力總和">⚔ ' + fmt(teamPwr) + '</span><div class="ch-starbar"><i style="width:' + Math.round(stars / maxStar * 100) + '%"></i></div></div></header>' +
    '<div class="story-gifts">' + (chap.gifts || STAR_GIFTS).map(function (g) {
      var got = stars >= g[0];
      return '<div class="gift-slot' + (got ? ' earned' : '') + '"><img src="assets/cg/story/' + giftIcon(g[1]) + '.png" alt=""><span class="g-info"><b>' + g[0] + '★</b><i>' + giftText(g[1], g[2]) + '</i><em>' + (got ? '✓ 已領取' : '') + '</em></span></div>';
    }).join('') + '</div><details class="star-cond"><summary>ⓘ 三星條件</summary><div class="sc-body">' +
      '<div class="sc-row"><b>★1</b><span>成功通關本關</span></div>' +
      '<div class="sc-row"><b>★2</b><span>答對 1 題英文題</span></div>' +
      '<div class="sc-row"><b>★3</b><span>' + (ch ? '12 回合內通關，或單回合達成 3 Combo' : '1-1 為：8 回合內、生命 ≥50%、未使用技能；1-2 起同其他關卡') + '</span></div>' +
      '<div class="sc-note">每顆星額外加 100 金幣</div>' +
      '</div></details>' : '') +
    (unlocked ? diffRow : '') + stages + '<footer><button onclick="CG.go(\'wq\')">單字冒險</button><button onclick="CG.go(\'isles\')">十二星域</button><button onclick="CG.go(\'tower\')">試煉塔</button><button onclick="CG.go(\'mats\')">元素試煉</button></footer></div></section></div>';
}
CG.gateGo = function (p) { var m = document.querySelector('.cg-modal'); if (m) m.remove(); go(p); };
function powerGate(gate, tp) {
  modal('<h3 style="margin-top:0">⚔ 戰力不足</h3><div class="pw-gate">' +
    '<div class="pg-row"><span>目前戰力</span><b>' + fmt(tp) + '</b></div>' +
    '<div class="pg-row"><span>所需戰力</span><b>' + fmt(gate.min) + '</b><small>（推薦 ' + fmt(gate.rec) + '）</small></div>' +
    '<div class="pg-row lack"><span>尚需提升</span><b>' + fmt(Math.max(0, gate.min - tp)) + '</b></div>' +
    '<p class="pg-note">達到最低戰力只代表取得挑戰資格，通關仍需轉珠操作與隊伍技能。</p>' +
    '<div class="pg-btns"><button class="cg-btn" onclick="CG.gateGo(\'power\')">前往強化</button><button class="cg-btn alt" onclick="CG.gateGo(\'team\')">調整隊伍</button></div></div>');
}
function storyCanStart(ch, i) {
  var stage = (ch ? STORY[ch - 1].stages : FOREST)[i], scores = storyScores(ch);
  return !!stage && storyUnlocked(ch) && !(i && !scores[i - 1] && !(ch === 0 && i === 1 && S.prog.mossClear)) && diffOpen(ch, i, advDiff);
}
function storyNext(ch, i) { // 結算畫面的「下一關」：同章下一關，章末接下一章第 1 關
  var nch = ch, ni = i + 1;
  if (ni >= storyChapters()[ch].stages.length) { nch = ch + 1; ni = 0; }
  if (nch >= storyChapters().length || !storyCanStart(nch, ni)) return null;
  return { label: ni ? '下一關' : '下一章', go: function () { CG.story(nch, ni); } };
}
CG.story = function (ch, i) {
  var stage = (ch ? STORY[ch - 1].stages : FOREST)[i];
  if (BT || !storyCanStart(ch, i)) return;
  var tp = teamPower(activeTeam()), gate = stageGate(stage, advDiff);
  if (tp < gate.min && !(ch === 0 && i === 0 && advDiff <= 1)) return powerGate(gate, tp); // 1-1 新手教學關在新手／普通不設戰力門檻
  var chap = storyChapters()[ch], moss = ch === 0 && i === 0, diff = advDiff; // 1-1 也照選擇的難度打（敵人數值由 diffIdx 依難度放大）
  startBattle({ name: (ch + 1) + '-' + (i + 1) + ' ' + stage[0] + (diff !== 1 ? '・' + DIFFS[diff] : '') + (advPractice ? '・練習' : ''),
    bg: ch ? STORY[ch - 1].bg : 'bt-story-forest', el: stage[7], lv: stage[1], diff: diff, practice: advPractice,
    moss: moss, cdTier: CD_TIER.story[diff] != null ? CD_TIER.story[diff] : 1, squad: chap.name + '小隊', waves: moss ? storyWaves(ch, i) : cdTierWaves(storyWaves(ch, i), CD_TIER.story[diff] != null ? CD_TIER.story[diff] : 1, stage[7], stage[1]), onWin: function (res) { storyWin(ch, i, res, diff, advPractice); },
    next: function () { return storyNext(ch, i); } });
};
CG.forest = function (i) { CG.story(0, i); };
function diffIdx() { return Math.max(0, Math.min(DIFFS.length - 1, BT && BT.opt.diff != null ? BT.opt.diff : 1)); }
function enemyUnit(spec) {
  // 第四欄可指定個別等級，第五欄可指定 mob/swift/heavy/healer/elite/mini/boss。
  var rank = spec[1], lv = enemyLevel(spec[3] == null ? BT.opt.lv : spec[3]);
  var type = spec[4] || (rank >= 4 ? 'boss' : rank === 3 ? 'mini' : rank === 2 ? 'elite' : 'mob');
  var stats = enemyStats(lv, type, diffIdx());
  if (rank === 1 && type === 'mob') { stats.hp = Math.round(stats.hp * 1.5); stats.atk = Math.round(stats.atk * 1.3); }
  if (rank === 5) { stats.hp *= 2; stats.atk = Math.round(stats.atk * 1.5); }
  var ov = spec[5]; // 第六欄可直接指定 {hp, atk, cd}（星域守護魔王用；仍套用難度倍率）
  if (ov && ov.hp) stats.hp = Math.round(ov.hp * (BCFG.diffHp[diffIdx()] || 1));
  if (ov && ov.atk) stats.atk = Math.round(ov.atk * (BCFG.diffAtk[diffIdx()] || 1));
  if (BT.opt.hpX) stats.hp = Math.round(stats.hp * BT.opt.hpX); // 星域難度倍率
  if (BT.opt.atkX) stats.atk = Math.round(stats.atk * BT.opt.atkX);
  if (BT.opt.wb && ov) { stats.hp = ov.hp; stats.atk = ov.atk; } // 世界王：雲端鎖定的生命值與攻擊力
  var u = {name:spec[0], el:ov && ov.el || BT.opt.el, def:BT.opt.defCut || 0, rank:rank, skills:spec[2] || [], lv:lv, archetype:type, // el 可由第六欄 {el} 個別指定，沒有就用關卡屬性；def：減傷比例
    hp:stats.hp, max:stats.hp, atk:stats.atk, rec:stats.rec};
  prepareEnemy(u); if (ov && ov.cd) u.cd0 = u.cd = ov.cd;
  if (ov && ov.cd1) u.cd = ov.cd1;
  u.cdInit = u.cd; u.cdLock = rank >= 3 || !!(ov && ov.cd && !ov.cdAuto); // 頭目與關卡指定的 CD 不參與錯開
  if (ov && ov.fix) u.fixCd = true;
  if (ov && ov.name) { u.base = u.name; u.name = ov.name; }
  if (ov && ov.msb) u.msb = JSON.parse(JSON.stringify(ov.msb));
  if (ov && ov.max) u.max = Math.max(u.hp, ov.max); // 公會魔王：血條用全公會共同的總血量
  if (ov && ov.gbo) u.gbo = JSON.parse(JSON.stringify(ov.gbo));
  if (ov && ov.face && /^(assets\/|https:\/\/)[^"'<>\s]+$/.test(ov.face)) u.face = ov.face; // 世界王：用專屬立繪
  return u;
}
function hasPower(name) { return BT.foe.skills && BT.foe.skills.indexOf(name) >= 0; }
// 1-1 森林入口：各單位獨立倒數，小怪在前，守衛最後受擊。
var MOSS_UNITS = {
  slime:['森林史萊姆','water',1200,180,3,'黏液','mon-slime'],
  spider:['荊棘蜘蛛','wood',1800,260,3,'纏絲','mon-spider'],
  bat:['暗影蝙蝠','dark',1500,320,2,'吸血','mon-dark'],
  guard:['苔石守衛','wood',9000,480,3,'震地','mon-golem-moss']
};
function mossUnit(key, level) {
  var spec = MOSS_UNITS[key], type = key === 'guard' ? 'mini' : key === 'bat' ? 'swift' : 'mob';
  var lv = enemyLevel(level == null ? BT.opt.lv : level), stats = enemyStats(lv, type, diffIdx());
  var u = {key:key,name:spec[0],el:spec[1],lv:lv,archetype:type,hp:stats.hp,max:stats.hp,
    atk:stats.atk,rec:stats.rec,skill:spec[5],art:spec[6],skills:[]};
  prepareEnemy(u);
  if (BT.opt.cdTier != null) { // 共用怪物 CD 系統（1-1 也依難度）
    var D = msDiff(BT.opt.cdTier), r = D.cd.m;
    if (key === 'guard') { u.cd0 = D.boss.cd; u.cd = D.boss.cd1; } else u.cd0 = u.cd = r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1));
    u.fixCd = true;
  }
  u.cdInit = u.cd; u.cdLock = key === 'guard';
  return u;
}
function mossWave(index) {
  var units = BT.opt.waves[index].map(function (key) { return mossUnit(key); });
  staggerCd(units);
  BT.wave = index; BT.aim = null;
  BT.foe = {units:units,age:0,boss:index===2,skills:[],web:false,stone:false};
  BT.foe.hpM = units.reduce(function (n,u) { return n+u.max; },0);
  showMoss(); drawBoard();
}
function mossFace(u) {
  if (ORB_ANIM[u.art]) return orbAnimImg(u.art);
  return /^[a-z]/.test(u.art) ? '<img src="assets/cg/' + u.art + '.png" alt="">' : '<span class="em">' + u.art + '</span>';
}
function showMoss() {
  var f = BT.foe, stage = $('cgStage'), current = f.units[0], focus = f.boss ? f.units[f.units.length-1] : current;
  f.name = focus.name; f.el = focus.el;
  f.hp = f.units.reduce(function (a,u) { return a+u.hp; },0);
  f.cd = Math.min.apply(null,f.units.map(function (u) { return u.cd; }));
  stage.classList.add('moss-stage');
  stage.classList.toggle('boss-wave',f.boss);
  stage.querySelector('.bs-bossbar span').textContent = '第 ' + (BT.wave+1) + ' 波 / 共 3 波　' + (f.boss ? '苔石守衛' : '森林入口');
  var badge = stage.querySelector('.bs-bossbar .bd');
  if (badge) badge.src = BA_DIR + 'badge-' + focus.el + '.png';
  stage.querySelector('.bs-boss').innerHTML = f.units.map(function (u) {
    var status = u.key === 'guard' ? (f.stone ? '🛡' : '⚡') : {slime:'💧',spider:'🕸',bat:'🩸'}[u.key];
    return foeUnitHtml(u, mossFace(u), status + ' <img alt="' + ELEMENTS[u.el].name + '" src="assets/battle/badge-' + u.el + '.png">' + u.name + ' L' + u.lv);
  }).join('');
  stage.querySelector('.enemy .pt').innerHTML = mossFace(focus);
  stage.querySelector('.enemy .row1 > div:last-child').innerHTML = '<b>' + f.name + ' L' + focus.lv + '</b><span>' + ELEMENTS[f.el].name + '屬性 · 攻擊 ' + focus.atk + ' · 回復 ' + focus.rec + '</span><span>' + (f.boss?'先清小怪 · 火傷 ×1.5':'消 5 顆以上打全體') + '</span>';
  var desc = {slime:'黏液 · 3 顆轉水',spider:'纏絲 · 封木珠 1 回合',bat:'吸血 · 實際傷害 20%，上限 REC ×2'};
  var rows = f.boss ? [['苔石震地 · ' + Math.round(focus.atk * 1.2) + ' 傷害',focus.cd],['召喚荊棘 · 上限 2 隻',4-f.age%4],['石化護盾 · 土珠破盾',5-f.age%5]] :
    f.units.map(function(u){return [desc[u.key],u.cd];});
  stage.querySelector('.enemy .sk').innerHTML = rows.map(function (r) {
    return '<div class="' + (r[1]===1?'urgent':'') + '">' + r[0] + '<b>' + r[1] + ' 回合</b></div>';
  }).join('');
  stage.querySelector('.wave-shield').textContent = (f.web?'木珠封鎖中　':'') + (f.stone?'減傷 50% · 消 3 土解除':f.boss?'消木珠使守衛回復 ' + focus.rec + ' HP':'');
  stage.querySelector('.cond').innerHTML = '<h4>星級條件</h4>' + ['8 回合內通關','生命至少 50%','不使用角色技能'].map(function (t,i) {
    return '<p><i>' + (mossGoals()[i]?'★':'☆') + '</i>' + t + '</p>';
  }).join('');
}
function mossGoals() { return [BT.turn<=8, BT.hp*2>=BT.hpM, !BT.usedSkill]; }
function mossIntro() { // 1-1 的登場說明（動畫由 waveIntro 統一播放）
  return BT.foe.boss ? '先清小怪，再擊破守衛。消除木珠會讓守衛回血。' : '';
}

function mossTurn() {
  var f = BT.foe, damage = 0, events = [];
  f.age++; f.web = false; f.stone = false;
  BT.board = BT.board.map(function(o){return o==='earth'?ORBS[weightedIndex(BCFG.dropW)]:o;});
  prepareEnemies();
  f.units.forEach(function(u) { foePhase(u); u.cd = Math.max(0, u.cd - 1); });
  f.units.forEach(function(u, i) {
    if (u.cd || BT.hp <= 0) return;
    u.cd = u.cd0; events.push(u.skill);
    damage += foeStrike(u, i, u.key === 'guard' ? Math.round(u.atk * 1.2) : u.atk);
    if (u.key==='slime') {
      var pool = BT.board.map(function(o,i){return o==='water'?-1:i;}).filter(function(i){return i>=0;});
      for (var k=0;k<3 && pool.length;k++) BT.board[pool.splice(Math.floor(Math.random()*pool.length),1)[0]]='water';
    }
    if (u.key==='spider') f.web = true;
  });
  if (f.boss && f.age%4===0 && f.units.filter(function(u){return u.key==='spider';}).length<2) {
    var guard = f.units.find(function (u) { return u.key === 'guard'; });
    var summoned = mossUnit('spider', guard ? guard.lv : BT.opt.lv);
    staggerCd([summoned], f.units.map(function (u) { return u.cd; }));
    f.units.unshift(summoned); f.hpM += summoned.max; events.push('召喚蜘蛛');
  }
  // 第 5、10… 個玩家回合開始時亮盾，土珠只留這一回合。
  if (f.boss && f.age%5===4) {
    f.stone = true; events.push('石化護盾');
    [13,15,16].forEach(function(i){BT.board[i]='earth';});
  }
  if (BT.hp > 0) enemyRecoveryTurn();
  if (damage) Sfx.play('hurt');
  showMoss(); drawBoard();
  $('cgMsg').textContent = events.length ? events.join('、') + (damage?' · −'+fmt(damage)+' HP':'') : '拖曳魔法珠 · ' + moveSeconds() + ' 秒';
}
function mossReward(stars) {
  var o = BT.opt, diff = o.diff != null ? o.diff : 1, normal = diff === 1 && !o.practice; // 只有普通難度（非練習）才算新手首通
  var first = normal && !S.prog.mossClear && !(S.prog.forest||[])[0], coins = ttBoost((first?500:200)+stars*100, 'clearCoin');
  var rewards = ['🪙+'+coins+'（含星級 +'+stars*100+'）'];
  A.coin.add(coins);
  if (first) rewards.push('首通 '+giveGift('exp_m',1),giveGift('enh',2));
  else rewards.push('重玩 '+giveGift('exp_s',1));
  if (BT.books) rewards.push('小怪 '+giveGift('exp_s',BT.books));
  if (normal) S.prog.mossClear = true;
  storyWin(0, 0, {stars:stars,rewards:rewards}, diff, o.practice); // 依難度分開記錄；練習模式不記錄
  save(); endBattle({stars:stars,rewards:rewards});
}
function enterWave(index) {
  if (BT.opt.moss) return mossWave(index);
  var units = BT.opt.waves[index].map(enemyUnit), first = units[0], cd = first.rank === 2 ? 2 : 3;
  staggerCd(units);
  BT.wave = index; BT.aim = null; // 換波清除鎖定
  BT.foe = { name:first.name, el:BT.opt.el, cd:cd, cd0:cd, age:0, units:units,
    boss:first.rank >= 3, skills:first.skills };
  if (first.gbo) gboApply(first);
  BT.foe.english = hasPower('英文封印');
  BT.foe.seal = hasPower('魔法封印') ? 1 : 0;
  BT.hazards = {};
  if (hasPower('冰凍')) Object.assign(BT.hazards, {8:'ice',21:'ice'});
  if (hasPower('燃燒')) Object.assign(BT.hazards, {7:'burn',22:'burn'});
  if (hasPower('鎖定')) Object.assign(BT.hazards, {9:'lock',19:'lock'});
  if (hasPower('暗盤')) { for (var dc = 0, tries = 0; dc < 8 && tries < 200; tries++) { var di = Math.floor(Math.random() * 30); if (!BT.hazards[di]) { BT.hazards[di] = 'dark'; dc++; } } }
  BT.foe.dead = hasPower('死限') ? 15 : 0;
  showWave(); drawBoard();
}
/* 星辰守護戰的 4 格動畫頭目：有影格的圖檔名放這裡（檔案為 名稱-1.png～名稱-4.png） */
var ORB_ANIM = { 'mon-forest-dragon': 4, 'boss-zod-aries': 4, 'boss-zod-taurus': 4, 'boss-zod-gemini': 4, 'boss-zod-cancer': 4, 'boss-zod-leo': 4, 'boss-zod-virgo': 4, 'boss-zod-libra': 4, 'boss-zod-scorpio': 4, 'boss-zod-sagittarius': 4, 'boss-zod-capricorn': 4, 'boss-zod-aquarius': 4, 'boss-zod-pisces': 4, 'boss-tower-fire': 4, 'boss-tower-water': 4, 'boss-tower-wood': 4, 'boss-tower-light': 4, 'boss-tower-dark': 4, 'mon-golem-moss': 4, 'mon-water-magic': 4, 'mon-mush-king': 4, 'mon-wolfking': 4, 'mon-tree-boss': 4, 'mon-ruin-guard': 4, 'mon-slime': 4, 'mon-slime-big': 4, 'mon-mush': 4, 'mon-mush-poison': 4, 'mon-bee': 4, 'mon-spider': 4, 'mon-wolf': 4, 'mon-dark': 4, 'mon-water-spirit': 4, 'mon-frog': 4, 'mon-vine': 4, 'mon-treant': 4, 'mon-golem': 4, 'mon-knight-forest': 4, 'mon-fire': 4, 'mon-water': 4, 'mon-light': 4, 'mon-wood': 4 }, orbAF = {}, orbAT = {};
function orbAnimImg(base, cls) {
  if (!ORB_ANIM[base]) return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="assets/cg/' + base + '.png" alt="">';
  for (var k = 1; k <= ORB_ANIM[base]; k++) new Image().src = 'assets/cg/' + base + '-' + k + '.png';
  return '<img' + (cls ? ' class="' + cls + '"' : '') + ' data-oanim="' + base + '" src="assets/cg/' + base + '-' + (orbAF[base] || 1) + '.png" alt="">';
}
function orbAnimPlay(base, loops, el) { // el：只播這一張（同波有兩隻一樣的怪時，只有出手的那隻動）
  if (!ORB_ANIM[base] || (el ? el._oat : orbAT[base])) return;
  var seq = [], step = 0;
  for (var l = 0; l < (loops || 1); l++) for (var k = 2; k <= ORB_ANIM[base]; k++) seq.push(k);
  seq.push(1);
  var t = setInterval(function () {
    var fr = seq[step++], on = step < seq.length; if (!el) orbAF[base] = fr;
    (el ? [el] : document.querySelectorAll('img[data-oanim="' + base + '"]')).forEach(function (im) { im.src = 'assets/cg/' + base + '-' + fr + '.png'; im.classList.toggle('anim-cast', on); });
    if (!on) { clearInterval(t); if (el) el._oat = 0; else orbAT[base] = 0; }
  }, 170);
  if (el) el._oat = t; else orbAT[base] = t;
}
function orbAnimIn(node, loops) { if (!node) return; var im = node.matches && node.matches('img[data-oanim]') ? node : node.querySelector('img[data-oanim]'); if (im) orbAnimPlay(im.getAttribute('data-oanim'), loops, im); }
function unitFace(u) {
  var src = WAVE_ART[u.base || u.name];
  if (u.face) { var fb = /^[a-z]/.test(src || '') ? 'assets/cg/' + (ORB_ANIM[src] ? src + '-1' : src) + '.png' : ''; return '<img class="face-art" src="' + u.face + '" alt=""' + (fb ? ' onerror="this.onerror=null;this.src=\'' + fb + '\'"' : '') + '>'; } // 世界王立繪（讀不到就用原本的怪物圖）
  if (ORB_ANIM[src]) return orbAnimImg(src);
  return /^[a-z]/.test(src) ? '<img src="assets/cg/' + src + '.png" alt="">' : '<span class="em">' + src + '</span>';
}
function unitAttack(u) {
  return Math.round(u.atk * (u.msAtkX || 1) * ((u.skills.includes('狂暴') || u.skills.includes('夢海覺醒') || u.skills.includes('未來覺醒') || bossMech(u).some(function (m) { return m.rage; })) && u.hp < u.max*.3 ? 1.5 : 1));
}
function wavePowers() {
  var f = BT.foe, labels = {連擊盾:'未滿 3 Combo 減傷 50%',火盾:'火傷減半',冰凍:'冰凍 1 回合',燃燒:'碰火扣 3% HP',鎖定:'答對解鎖',回血:'每 4 回合回復 REC ×2（L10 起每 3 回合）',狂暴:'低於 30% 攻擊 ×1.5',召喚:'半血召喚',英文封印:f.english?'答對破盾':'已破盾',魔法封印:f.seal?'封技 1 回合':'已解封',第二形態:f.phase?'第' + '二三'[f.phase - 1] + '形態':'多階段',第三形態:f.phase === 3 ? '最終形態' : '三階段',
    高防禦:'所受傷害減半',反傷:'反彈 15% 傷害',復活:f.revived?'已復活':'倒下後復活一次',死限:f.dead?'限 ' + f.dead + ' 回合內擊敗':'回合限制',縮時:'轉珠時間 −3 秒',中毒:'每回合隊伍 −5% HP',暗盤:'部分符石被隱藏',屬性盾:f.shieldDown?'屬性盾已解除':'消除' + ELEMENTS[f.el].name + '符石破盾',回復盾:'未消回復珠傷害 ×0.3',燃燒珠:'生命 70% 以上時每 3 回合產生 3 顆燃燒珠（消除每顆扣 2% 生命）',連擊護盾:(f.units && f.units[0] && f.units[0].hp <= f.units[0].max * .7 ? '護盾中：未達 ' + (BT.opt.shieldN || 5) + ' Combo 無法造成傷害' : '生命 70% 以下展開 ' + (BT.opt.shieldN || 5) + ' Combo 護盾'),
    夢境連結:'生命 70% 以上：受到傷害 −40%，每 3 回合 3 顆珠變水珠',潮汐輪轉:'生命 70%～30%：治癒潮（回復 5%）與幻夢潮（冰凍 3 珠）輪流',夢海覺醒:'生命 30% 以下：攻擊 ×1.5、CD 1、' + (BT.opt.shieldN || 5) + ' Combo 護盾',星河傾注:'生命 70% 以上：每 2 回合星霧遮住 5 顆珠',時空逆流:'生命 70% 以下：轉珠時間 −2 秒；70%～30% 每 3 回合回復 8% 生命',未來覺醒:'生命 30% 以下：攻擊 ×1.5、CD 1、' + (BT.opt.shieldN || 5) + ' Combo 護盾',噬能:'消除' + ELEMENTS[f.el].name + '符石回復 REC ×1，每回合一次'};
  return Array.from(new Set(f.units.flatMap(function(u){return u.skills;}))).map(function (k) { var m = ISLE_MECH[k]; return labels[k] || (m ? '生命 ' + ISLE_PH_NAME[m.ph] + '：' + m.d.replace('{s}', BT.opt.shieldN || 5) : undefined); }).concat(f.units.map(msDesc), f.units.map(gboDesc)).filter(Boolean).join(' · ');
}
function showWave() {
  if (BT.opt.moss) return showMoss();
  var f = BT.foe, wave = 'Wave ' + (BT.wave+1) + '/' + BT.opt.waves.length;
  var first = f.units[0], name = f.boss ? RANKS[first.rank][0] + ' ' + first.name : (BT.opt.squad || '敵方小隊') + ' ×' + f.units.length;
  f.hp = 0; f.hpM = 0; f.damage = 0;
  f.units.forEach(function (u) { f.hp += u.hp; f.hpM += u.max; f.damage += unitAttack(u); });
  var stage = $('cgStage');
  stage.classList.toggle('boss-wave',f.boss);
  stage.querySelector('.bs-bossbar span').textContent = wave + '　' + name;
  stage.querySelector('.bs-boss').innerHTML = f.units.map(function (u) {
    return foeUnitHtml(u, unitFace(u), (u.rank < 3 ? RANKS[u.rank][0] : '') + u.name + ' L' + u.lv);
  }).join('');
  stage.querySelector('.enemy .pt').innerHTML = unitFace(first);
  stage.querySelector('.enemy .row1 b').textContent = name + ' L' + first.lv;
  stage.querySelector('.enemy .row1 > div:last-child > span:last-child').textContent = '類型：' + RANKS[first.rank][0];
  stage.querySelector('.enemy .sk div').innerHTML = '<b>獨立普攻與回復</b><small>每隻敵人獨立計算等級、攻擊倒數及治療倒數</small>';
  stage.querySelector('.wave-shield').textContent = wavePowers();
  stage.querySelector('.cond').innerHTML = BT.opt.wb ? '<h4>' + (BT.opt.wb.title || '世界王討伐') + '</h4><p><i>⚔</i>' + BT.opt.wb.turns + ' 回合內造成最多傷害</p><p><i>⚔</i>隊伍倒下或回合用完都會結算傷害</p><p><i>⚔</i>不能使用復活道具</p>' : BT.opt.goals ? '<h4>三星條件</h4>' + isleGoalTxt(BT.opt.goals).map(function (t) { return '<p><i>★</i>' + t + '</p>'; }).join('') :
    '<h4>關卡條件</h4><p><i>★</i>擊敗最終頭目</p><p><i>★</i>答對 1 題英文' + (BT.answers ? ' ✓' : '') + '</p><p><i>★</i>12 回合內或 3 Combo</p>';
}
function syncFoeHp() { var f = BT.foe; if (!f.units) return; f.units = f.units.filter(function (u) { return u.hp > 0; }); f.hp = f.units.reduce(function (n, u) { return n + u.hp; }, 0); }
function hurtFoe(u, amount) { // 一隻敵人受到一次傷害：回傳實際扣掉的生命；處理變身、復活、擊破。擊破後 u.hp 為 0，由 syncFoeHp 移出隊伍
  var f = BT.foe, sk = u.skills || [], dealt = Math.max(0, Math.min(u.hp, Math.round(amount)));
  if (!dealt) return 0;
  u.hp -= dealt; if (u.hp > 0) return dealt;
  if (sk.includes('第二形態') && !f.phase) {
    f.phase = 2; u.hp = u.max; u.atk = Math.round(u.atk*1.25); u.base = u.base || u.name;
    u.name = u.name.replace(/・覺醒$/, '') + '・覺醒'; $('cgMsg').textContent = u.name + ' · 第二形態';
    twShift(f);
    if (sk.includes('第三形態')) { // 三型態魔王：二階追加冰凍與技能封鎖
      f.skills = f.skills.concat(['冰凍', '魔法封印'].filter(function (k) { return f.skills.indexOf(k) < 0; }));
      f.seal = Math.max(f.seal, 1);
    }
    Sfx.play('magic-circle'); return dealt;
  }
  if (sk.includes('第三形態') && f.phase === 2) {
    f.phase = 3; u.hp = u.max; u.atk = Math.round(u.atk * 1.4); u.base = u.name;
    u.name = u.name.replace(/・(覺醒|混沌)$/, '') + '・混沌'; $('cgMsg').textContent = u.name + ' · 最終形態！10 回合內擊敗！';
    if (!f.skills.includes('死限')) f.skills = f.skills.concat('死限');
    if (!f.skills.includes('狂暴')) f.skills = f.skills.concat('狂暴');
    f.dead = 10; twShift(f);
    Sfx.play('magic-circle'); return dealt;
  }
  if (sk.includes('復活') && !u.revived) {
    u.revived = true; u.hp = Math.ceil(u.max * .3);
    $('cgMsg').textContent = u.name + ' 復活了！'; Sfx.play('magic-circle');
    return dealt;
  }
  var node = foeNode(u); if (BT.aim === u.id) BT.aim = null;
  if (BT.opt.moss) { if (u.key !== 'guard' && BT.books < 3) { BT.books++; if (node) node.classList.add('book-drop'); } } // 1-1 另有小怪獎勵
  else if (BT.opt.waves) rollLoot(u);
  if (f.units) foeVanish(node);
  return dealt;
}
function damageWave(amount, aoe) { // 主動技能的直接傷害：單體打鎖定的敵人，全體打每一隻
  var killed = false;
  (aoe ? livingFoes() : [pickFoe()]).forEach(function (u) {
    if (!u) return; var node = foeNode(u), pos = foeHitPos(node), n = hurtFoe(u, amount);
    dmgFloat(pos, n, '', 1); hitFlash(node); if (u.hp <= 0) killed = true;
  });
  syncFoeHp(); return killed;
}
/* ---------- 鎖定目標 ----------
   單體攻擊（一組 3～4 顆）優先打鎖定的敵人；沒有鎖定、或鎖定的敵人倒下時，改打 CD 最短的，CD 一樣就打剩餘生命最少的。 */
function livingFoes() { return enemies().filter(function (u) { return u.hp > 0; }); }
function pickFoe() {
  var L = livingFoes(), a = L.filter(function (u) { return u.id === BT.aim; })[0];
  return a || L.sort(function (x, y) { return x.cd - y.cd || x.hp - y.hp; })[0] || null;
}
CG.aim = function (id) { // 點敵人：鎖定／再點一次解除。只有操作階段可以換目標
  if (!BT || BT.phase !== 'input' || BT.paused || BT.casting || BT.settled) return;
  var u = livingFoes().filter(function (x) { return x.id === id; })[0]; if (!u) return;
  BT.aim = BT.aim === id ? null : id; Sfx.play(BT.aim ? 'aim' : 'aim-off'); paintAim();
};
function paintAim() {
  document.querySelectorAll('#cgStage .wave-unit').forEach(function (n) { var on = !!BT.aim && n.dataset.id === BT.aim; n.classList.toggle('aimed', on); n.setAttribute('aria-pressed', on); });
}
function foeUnitHtml(u, face, label) {
  return '<div class="wave-unit r' + (u.key === 'guard' ? 3 : u.rank || 0) + (BT.aim === u.id ? ' aimed' : '') + '" data-id="' + u.id + '" role="button" tabindex="0" aria-pressed="' + (BT.aim === u.id) + '" aria-label="鎖定' + esc(u.name) + '">' + face +
    '<small>' + label + '</small><div class="moss-hp"><i style="width:' + 100 * u.hp / u.max + '%"></i><b>' + fmt(u.hp) + ' / ' + fmt(u.max) + '</b></div><span class="aim-mark" aria-hidden="true"><b>鎖定</b></span></div>';
}
function paintFoeHp() { // 只更新血條，不重畫敵人（動畫不會中斷）
  if (!BT.foe.units) return;
  document.querySelectorAll('#cgStage .wave-unit').forEach(function (n) {
    var u = BT.foe.units.filter(function (x) { return x.id === n.dataset.id; })[0], hp = u ? u.hp : 0, bar = n.querySelector('.moss-hp'); if (!bar) return;
    bar.firstChild.style.width = (u ? 100 * hp / u.max : 0) + '%'; bar.lastChild.textContent = u ? fmt(hp) + ' / ' + fmt(u.max) : '0';
  });
}
function enemyEffects() {
  var f = BT.foe; f.age++; f.seal = Math.max(0,f.seal-1);
  if (hasPower('冰凍')) { // 每回合重新凍結 2 顆隨機符石
    Object.keys(BT.hazards).forEach(function (k) { if (BT.hazards[k] === 'ice') delete BT.hazards[k]; });
    for (var ic = 0, it = 0; ic < 2 && it < 100; it++) { var ii = Math.floor(Math.random() * 30); if (!BT.hazards[ii]) { BT.hazards[ii] = 'ice'; ic++; } }
  }
  if (hasPower('中毒')) { var pn = hitParty(Math.ceil(BT.hpM * .05)); if (pn) { updBars(); Sfx.play('hurt'); } }
  if (f.dead > 0 && --f.dead <= 0) { BT.doomed = true; }
  if (hasPower('燃燒珠') || hasPower('連擊護盾') || hasPower('夢境連結') || hasPower('星河傾注')) { // 星域守護魔王：第一階段每 3 回合產生 3 顆燃燒珠；第三階段攻擊 CD 縮為 1 回合
    var gu = f.units[0], gr = gu ? gu.hp / gu.max : 0;
    if (gu && hasPower('夢境連結')) { // 雙魚座：夢境連結（轉水珠）→ 潮汐輪轉（治癒潮／幻夢潮）→ 夢海覺醒
      (f.iceT || []).forEach(function (k) { if (BT.hazards[k] === 'ice') delete BT.hazards[k]; }); f.iceT = [];
      if (gr > .7 && f.age % 3 === 0) {
        var wc = BT.board.map(function (o, k) { return o && o !== 'water' && o !== 'heal' ? k : -1; }).filter(function (k) { return k >= 0; });
        for (var wn = 0; wn < 3 && wc.length; wn++) BT.board[wc.splice(Math.floor(Math.random() * wc.length), 1)[0]] = 'water';
        f.note = '夢境連結：3 顆珠變成水珠';
      } else if (gr > .3 && gr <= .7) {
        f.tide = !f.tide;
        if (f.tide) { var hh = enemyHeal(gu, gu.max * .05); f.note = '治癒潮：回復 ' + fmt(hh) + ' 生命'; }
        else { for (var ic2 = 0, it2 = 0; ic2 < 3 && it2 < 200; it2++) { var ii2 = Math.floor(Math.random() * 30); if (!BT.hazards[ii2]) { BT.hazards[ii2] = 'ice'; f.iceT.push(ii2); ic2++; } } f.note = '幻夢潮：冰凍 3 顆珠'; }
      }
    }
    if (gu && hasPower('星河傾注')) { // 水瓶座：星河傾注（星霧遮珠）→ 時空逆流（縮時＋時間回溯）→ 未來覺醒
      (f.darkT || []).forEach(function (k) { if (BT.hazards[k] === 'dark') delete BT.hazards[k]; }); f.darkT = [];
      if (gr > .7 && f.age % 2 === 0) { for (var dn = 0, dt = 0; dn < 5 && dt < 200; dt++) { var dk = Math.floor(Math.random() * 30); if (!BT.hazards[dk]) { BT.hazards[dk] = 'dark'; f.darkT.push(dk); dn++; } } f.note = '星河傾注：星霧遮住 5 顆珠'; }
      else if (gr > .3 && gr <= .7 && f.age % 3 === 0) { var th = enemyHeal(gu, gu.max * .08); f.note = '時間回溯：回復 ' + fmt(th) + ' 生命'; }
    }
    if (gu && hasPower('燃燒珠') && gr > .7 && f.age % 3 === 0) { for (var bc = 0, bt = 0; bc < 3 && bt < 200; bt++) { var bi = Math.floor(Math.random() * 30); if (!BT.hazards[bi]) { BT.hazards[bi] = 'burn'; bc++; } } }
    if (gu && gr < .3 && (hasPower('狂暴') || hasPower('夢海覺醒') || hasPower('未來覺醒'))) { gu.cd0 = 1; gu.cd = Math.min(gu.cd, 1); }
  }
  var mu = f.units && f.units[0];
  if (bossMech(mu).length) { // 星座守護魔王（共用機制表 ISLE_MECH）
    (f.mT || []).forEach(function (k) { if (['ice', 'lock', 'dark', 'burn'].includes(BT.hazards[k])) delete BT.hazards[k]; }); f.mT = [];
    var notes = [];
    mechActive(mu).forEach(function (m) {
      if (m.poison) { var pd = hitParty(Math.ceil(BT.hpM * m.poison)); if (pd) { updBars(); Sfx.play('hurt'); } }
      if (m.rage) { mu.cd0 = 1; mu.cd = Math.min(mu.cd, 1); }
      if (m.every && f.age % m.every !== 0) return;
      if (m.conv) { var cv = BT.board.map(function (o, k) { return o && o !== m.conv[0] && o !== 'heal' ? k : -1; }).filter(function (k) { return k >= 0; }); for (var cn = 0; cn < m.conv[1] && cv.length; cn++) BT.board[cv.splice(Math.floor(Math.random() * cv.length), 1)[0]] = m.conv[0]; }
      if (m.haz) { for (var hn = 0, ht = 0; hn < m.haz[1] && ht < 200; ht++) { var hk = Math.floor(Math.random() * 30); if (!BT.hazards[hk]) { BT.hazards[hk] = m.haz[0]; f.mT.push(hk); hn++; } } }
      if (m.heal) enemyHeal(mu, mu.max * m.heal);
      if (m.n) notes.push(m.n);
    });
    if (notes.length) f.note = notes.join('；');
  }
  msTick(f); gboTick(f);
  if (hasPower('召喚') && !f.summoned && f.units[0].hp <= f.units[0].max/2) {
    f.summoned = true;
    var pool = BT.opt.waves ? BT.opt.waves[BT.wave].map(function (w) { return w[0]; }) : ['樹精'];
    var su = enemyUnit([rnd(pool), 1, ['狂暴'], f.units[0].lv]); su.fresh = true;
    staggerCd([su], f.units.map(function (u) { return u.cd; })); f.units.push(su);
  }
  showWave(); drawBoard();
}
function bossIntro() { // 頭目登場說明（動畫由 waveIntro 統一播放）
  return ELEMENTS[BT.foe.el].name + '屬性　' + wavePowers();
}
function canMoveOrb(i) { return !BT.hazards || !['ice','lock'].includes(BT.hazards[i]); }
function touchOrb(i) {
  if (!BT.hazards || BT.hazards[i] !== 'burn' || hasPower('燃燒珠') || hasPower('烈日灼燒') || hasPower('流星箭雨')) return; // 燃燒珠改在消除時才灼傷
  delete BT.hazards[i]; hitParty(Math.ceil(BT.hpM*.03));
  Sfx.play('hurt'); updBars();
}
function fitIsles() {
  var root = $('cgRoot');
  if (root && root.classList.contains('pg-isles')) root.style.setProperty('--isles-scale', Math.min(root.clientWidth / 1672, root.clientHeight / 941));
}
window.addEventListener('resize', fitIsles);
function islesWalletHtml() {
  var w = W();
  return [['ticket','res2-ticket.png','星願券',w.wishTicket],['shard','res2-shard.png','星辰碎片',w.starShard],['coin','res2-coin.png','金幣',w.starCoin],['gem','res2-gem.png','星鑽',w.starGem]].map(function (v) {
    return '<div class="isles-currency"><img src="assets/cg/' + v[1] + '" alt=""><span>' + v[2] + '</span><b>' + fmt(v[3]) + '</b><button onclick="' + (v[0] === 'shard' ? "CG.go(\'shop\')" : "CG.summonNav(\'" + v[0] + "\')") + '" aria-label="取得' + v[2] + '">＋</button></div>';
  }).join('');
}
function isleStarCount(id) {
  return (S.prog.adv[id] || []).slice(0,10).reduce(function (sum, value) { return sum + Math.max(0, Math.min(3, Number(value) || 0)); }, 0);
}
function pgIsles() {
  if (advIsle) return pgStageList();
  var total = ISLES.reduce(function (sum, m) { return sum + isleStarCount(m[0]); }, 0);
  return '<section class="isles-scene" aria-label="十二星域"><header class="isles-top"><button class="isles-nav" onclick="CG.go(\'menu\')">← 返回</button><div class="isles-brand"><strong>星辰冒險・十二星域</strong><small>星語魔法學院 · 星座冒險</small></div><div class="isles-wallet" id="islesWallet">' + islesWalletHtml() + '</div><button class="isles-nav" onclick="CG.close()">✕ 關閉</button></header>' +
    '<div class="isles-title"><h1>十二星域</h1><div class="isles-progress" role="progressbar" aria-label="星域總進度" aria-valuemin="0" aria-valuemax="' + (ISLES.length * 30) + '" aria-valuenow="' + total + '"><span>總進度</span><b><i>★</i> ' + total + '/' + (ISLES.length * 30) + '</b></div></div><div class="isles-grid">' +
    ISLES.map(function (m, index) {
      var count = isleStarCount(m[0]), x = [95,389,677,968][index % 4], y = [249,413,577][Math.floor(index / 4)], lock = !isleOpen(index);
      return '<button class="isles-card' + (count ? ' started' : '') + (lock ? ' locked' : '') + '" onclick="CG.isle(\'' + m[0] + '\')" aria-label="' + esc(m[1] + '・' + m[2]) + '，星數 ' + count + '／30"><svg class="isles-card-art" viewBox="' + x + ' ' + y + ' 290 157" aria-hidden="true" focusable="false"><image href="assets/cg/isles-atlas.webp" width="1344" height="756"/></svg><span class="isles-card-label"><strong>' + esc(m[1] + '・' + m[2]) + '</strong>' + (lock ? '<b class="lk">🔒 未解鎖</b>' : '<b><i>★</i> ' + count + '/30</b>') + '</span></button>';
    }).join('') + '</div></section>';
}
/* ---------- 星域關卡地圖（十二星域共用一套介面：背景、怪物、屬性、關卡資料各自替換） ----------
   ISLE_STAGES 每關：[難度, 層數, 最低戰力, 推薦戰力, [回合上限, Combo 數或 'hp'(剩餘生命 50%)], 首通金幣, [[首通獎勵, 數量]…], 重複通關金幣]
   數值以牡羊座為準；其他星域的戰力與魔王數值依星域順序 ×isleMul（金牛 ×1.3、雙子 ×1.6…） */
var ISLE_STAGES = CGD.ISLE_STAGES;
var ISLE_NAMES = CGD.ISLE_NAMES;
var ISLE_NAME_TPL = ['{a}入口', '{a}小徑', '{a}秘境', '{a}古道', '{a}祭壇', '{a}深谷', '{a}守衛之路', '{a}聖殿', '{z}王城前殿', '{z}守護聖殿'];
var ISLE_BOSS = CGD.ISLE_BOSS;
var ISLE_BOSS_SK = CGD.ISLE_BOSS_SK;
/* 星座守護魔王的共用機制表（技能名 → 效果）。ph：1＝生命 100%～70%、2＝70%～30%、3＝30% 以下；every：每幾回合觸發一次（轉珠、異常珠、回血）
   cut：受到傷害倍率｜need：本回合沒消到該珠傷害 ×0.5（heal＝回復珠）｜conv：[屬性, 顆數] 轉珠｜haz：[ice 冰凍/lock 石化/dark 隱藏/burn 燃燒, 顆數] 維持 1 回合
   heal：回復最大生命 %｜time：轉珠秒數 −N｜poison：每回合隊伍 −% HP｜reflect：反彈 % 傷害｜rage：攻擊 ×1.5、CD 1｜shield：Combo 護盾 */
var ISLE_MECH = CGD.ISLE_MECH;
var ISLE_PH_NAME = ['', '100%～70%', '70%～30%', '30% 以下'];
function mechOn(m, u) { var g = u ? u.hp / u.max : 1; return m.ph === 1 ? g > .7 : m.ph === 2 ? g > .3 && g <= .7 : g < .3; }
function bossMech(u) { return u && u.skills ? u.skills.map(function (k) { return ISLE_MECH[k]; }).filter(Boolean) : []; } // 這隻魔王的機制
function mechActive(u) { return bossMech(u).filter(function (m) { return mechOn(m, u); }); }
function mechVal(key) { var u = BT && BT.foe && BT.foe.units && BT.foe.units[0]; return mechActive(u).map(function (m) { return m[key]; }).filter(function (v) { return v != null; }); }
function isleBossPh(id, sn) { // 右側面板的魔王階段說明（sn＝本難度護盾 Combo 數）
  var P = { aries: [['100%～70%', '每 3 回合產生 3 顆燃燒珠，消除每顆扣 2% 生命'], ['70%～30%', sn + ' Combo 護盾：未達 ' + sn + ' Combo 無法造成傷害'], ['30% 以下', '狂暴：攻擊 ×1.5、CD 1 回合，護盾保留']],
    pisces: [['夢境連結 100%～70%', '受到傷害 −40%，每 3 回合把 3 顆珠轉成水珠'], ['潮汐輪轉 70%～30%', '輪流：治癒潮回復 5% 生命／幻夢潮冰凍 3 顆珠 1 回合'], ['夢海覺醒 30% 以下', '攻擊 ×1.5、CD 1 回合，' + sn + ' Combo 護盾']],
    aquarius: [['星河傾注 100%～70%', '每 2 回合用星霧遮住 5 顆珠（看不到屬性）1 回合'], ['時空逆流 70%～30%', '轉珠時間 −2 秒，每 3 回合時間回溯回復 8% 生命'], ['未來覺醒 30% 以下', '攻擊 ×1.5、CD 1 回合，' + sn + ' Combo 護盾，轉珠時間仍 −2 秒']] };
  var sk = ISLE_BOSS_SK[id];
  if (!P[id] && sk && ISLE_MECH[sk[0]]) return sk.map(function (k) { var m = ISLE_MECH[k]; return [k + ' ' + ISLE_PH_NAME[m.ph], m.d.replace('{s}', sn)]; });
  return P[id] || [['70%～30%', sn + ' Combo 護盾：未達 ' + sn + ' Combo 無法造成傷害'], ['30% 以下', '狂暴：攻擊 ×1.5、CD 1 回合']];
}
/* 星域難度：普通 10 關拿滿 30 星後依序開放。[名稱, 最低戰力倍率, 怪物生命倍率, 怪物攻擊倍率, 魔王護盾 Combo, 轉珠秒數, 金幣倍率]
   戰力倍率以雙魚座第 10 關為基準（23,200 → 35,000／55,000／85,000）；各難度星數分開記錄，普通難度的紀錄與獎勵不受影響 */
var ISLE_DIFF = CGD.ISLE_DIFF;
var isleDiff = 0;
function isleArr(id, d, make) { // 某難度的星數陣列（普通沿用 S.prog.adv）
  if (!d) return make ? (S.prog.adv[id] = S.prog.adv[id] || []) : (S.prog.adv[id] || []);
  var all = S.prog.advD = S.prog.advD || {}, m = all[id] = all[id] || {};
  return make ? (m[d] = m[d] || []) : (m[d] || []);
}
function isleStarsD(id, d) { return isleArr(id, d).slice(0, 10).reduce(function (n, v) { return n + Math.max(0, Math.min(3, Number(v) || 0)); }, 0); }
function isleDiffOpen(id, d) { return d <= 0 || isleStarsD(id, d - 1) >= 30; } // [戰鬥中名稱, 稱號]；沒填的星域用「○○座守護者」
var ISLE_MOBS = CGD.ISLE_MOBS;
var ISLE_MOBS_BY = CGD.ISLE_MOBS_BY;
function isleMobs(id) { var m = isleOf(id); return ISLE_MOBS_BY[id] || ISLE_MOBS[m[3]] || ISLE_MOBS.fire; }
Object.assign(WAVE_ART, { 火焰史萊姆: 'mon-aries-slime', 赤焰狐狸: 'mon-aries-fox', 火羽鳥: 'mon-aries-bird', 赤晶巨人: 'mon-aries-golem', 烈焰魔狼: 'mon-aries-beast', 烈焰小龍: 'mon-aries-drake',
  火焰小惡魔: 'mon-aries-imp', 烈焰騎士: 'mon-aries-knight', 炎角羊: 'mon-aries-ram', 熔岩蜥蜴: 'mon-aries-lizard',
  泡泡水精靈: 'mon-water-spirit', 星光水母: 'jellyfish-avatar', 珍珠海馬: 'mon-water', 夢境魔法師: 'lunar-sea-priest-avatar', 深海水晶巨人: 'deepsea-behemoth-avatar', 潮汐魔龍: 'boss-dragon',
  光點精靈: 'mon-light', 星塵貓頭鷹: 'stardust-owl-avatar', 星河水滴: 'droplet-sprite-avatar', 星軌守衛: 'mon-ruin-guard', 天穹祭司: 'astral-priest-avatar', 時空星龍: 'boss-star-dragon' });
Object.assign(WAVE_ART, { // 各星域專屬怪物（assets/cg/mon-星域-編號.png，切自 assets/星座 的怪物總表）
  烈陽史萊姆: 'mon-leo-0', 烈陽幼獅: 'mon-leo-1', 烈陽火鷹: 'mon-leo-2', 熔岩幼獸: 'mon-leo-3', 烈陽小火靈: 'mon-leo-4', 熔岩獅像: 'mon-leo-5', 獅心騎士: 'mon-leo-6', 黃金戰獅: 'mon-leo-7', 炎鬃獅獸: 'mon-leo-9',
  天秤史萊姆: 'mon-libra-0', 天秤小雀: 'mon-libra-1', 天秤小仙子: 'mon-libra-2', 金角小鹿: 'mon-libra-3', 光翼天秤球: 'mon-libra-4', 審判石像: 'mon-libra-5', 天秤騎士: 'mon-libra-6', 天秤聖獸: 'mon-libra-7', 白晶守護龍: 'mon-libra-9',
  嫩芽史萊姆: 'mon-taurus-0', 翡翠野豬: 'mon-taurus-1', 花冠樹精: 'mon-taurus-2', 葉片精靈: 'mon-taurus-4', 苔石巨人: 'mon-taurus-5', 森林斧兵: 'mon-taurus-6', 岩甲犀牛: 'mon-taurus-7', 翠鱗幼龍: 'mon-taurus-3', 翡翠小蠻牛: 'mon-taurus-bull',
  飛翔魔法書: 'mon-gemini-0', 金羽筆精: 'mon-gemini-1', 學者貓頭鷹: 'mon-gemini-2', 墨水瓶精: 'mon-gemini-3', 雙子小妖精: 'mon-gemini-4', 見習書記官: 'mon-gemini-5', 書城騎士: 'mon-gemini-6', 黃銅魔像: 'mon-gemini-7', 書城獅鷲: 'mon-gemini-9',
  月光水泡: 'mon-cancer-0', 貝殼寄居蟹: 'mon-cancer-1', 月光海豹: 'mon-cancer-2', 月光水母: 'mon-cancer-3', 潮汐守衛: 'mon-cancer-5', 月之巫女: 'mon-cancer-6', 水晶巨蟹: 'mon-cancer-7', 月光海馬: 'mon-cancer-9', 潮汐幼龍: 'mon-cancer-4',
  花苞史萊姆: 'mon-virgo-0', 紫藤花仙: 'mon-virgo-1', 星塵小鹿: 'mon-virgo-2', 花語小鳥: 'mon-virgo-3', 花苞精靈: 'mon-virgo-4', 花園騎士: 'mon-virgo-5', 花語魔女: 'mon-virgo-6', 花冠小貓: 'mon-virgo-9', 紫藤飛龍: 'mon-virgo-7',
  紫晶史萊姆: 'mon-scorpio-0', 幻影蝙蝠: 'mon-scorpio-1', 紫晶小蠍: 'mon-scorpio-2', 幽影狼: 'mon-scorpio-4', 紫晶魔像: 'mon-scorpio-5', 幻影刺客: 'mon-scorpio-6', 毒晶蜘蛛: 'mon-scorpio-7', 暗晶蜥獸: 'mon-scorpio-9', 暗晶幼龍: 'mon-scorpio-3',
  流星火球: 'mon-sagittarius-0', 熔岩火蜥: 'mon-sagittarius-1', 星火鷹: 'mon-sagittarius-2', 流星狐: 'mon-sagittarius-3', 火焰小天使: 'mon-sagittarius-4', 星際弓手: 'mon-sagittarius-5', 隕石魔像: 'mon-sagittarius-6', 烈焰戰馬: 'mon-sagittarius-9', 半人馬射手: 'mon-sagittarius-7',
  雪花史萊姆: 'mon-capricorn-0', 雪山羊: 'mon-capricorn-1', 霜羽企鵝: 'mon-capricorn-2', 霜狐: 'mon-capricorn-3', 雪梟: 'mon-capricorn-4', 冰霜騎士: 'mon-capricorn-5', 冰晶巨人: 'mon-capricorn-6', 冰晶妖精: 'mon-capricorn-9', 冰甲雪獸: 'mon-capricorn-7',
  光點精靈: 'mon-aquarius-0', 星光機器人: 'mon-aquarius-1', 星環光球: 'mon-aquarius-2', 機械星貓: 'mon-aquarius-3', 星光妖精: 'mon-aquarius-4', 星軌守衛: 'mon-aquarius-5', 天穹祭司: 'mon-aquarius-6', 光翼浮游球: 'mon-aquarius-9', 時空星龍: 'mon-aquarius-7',
  泡泡水精靈: 'mon-pisces-0', 星光水母: 'mon-pisces-1', 珍珠海馬: 'mon-pisces-2', 夢境魔法師: 'mon-pisces-5', 深海水晶巨人: 'mon-pisces-6', 潮汐魔龍: 'mon-pisces-7' });
ISLES.forEach(function (m) { WAVE_ART[isleBossName(m[0])] = 'boss-zod-' + m[0]; });
var ISLE_BOX = CGD.ISLE_BOX;
var ISLE_PADS = CGD.ISLE_PADS;
var isleSel = -1;
function isleOf(id) { return ISLES.find(function (x) { return x[0] === id; }); }
function isleIdx(id) { return ISLES.findIndex(function (x) { return x[0] === id; }); }
function isleMul(id) { return 1 + .3 * Math.max(0, isleIdx(id)); }
function isleBossName(id) { var b = ISLE_BOSS[id], m = isleOf(id); return b ? b[0] : m[1] + '守護者'; }
function isleBossTitle(id) { var b = ISLE_BOSS[id], m = isleOf(id); return b ? b[1] : m[1] + '守護者'; }
function isleStageName(id, i) {
  var m = isleOf(id), n = ISLE_NAMES[id];
  return n && n[i] ? n[i] : ISLE_NAME_TPL[i].replace('{a}', m[2]).replace('{z}', m[1]);
}
function isleLvOf(pow) { // 由最低戰力反推敵人等級（與主線「戰力門檻＝a·Lv²+b·Lv+c」同一條曲線）
  var g = BCFG.pwrGate || [1.6, 60, 350], d = g[1] * g[1] - 4 * g[0] * (g[2] - pow);
  return Math.max(1, Math.round(d > 0 ? (-g[1] + Math.sqrt(d)) / (2 * g[0]) : 1));
}
function r50(n) { return Math.round(n / 50) * 50; }
function isleBossStat(id) { var k = isleMul(id); return { hp: Math.round(85000 * k), atk: Math.round(2200 * k), cd: 2 }; }
function isleStage(id, i, d) {
  d = d == null ? isleDiff : d;
  var s = ISLE_STAGES[i], k = isleMul(id), D = ISLE_DIFF[d] || ISLE_DIFF[0], got = isleArr(id, d), stars = Math.max(0, Math.min(3, Number(got[i]) || 0));
  var min0 = k === 1 ? s[2] : r50(s[2] * k), rec0 = k === 1 ? s[3] : r50(s[3] * k); // 牡羊座照表格原值，其他星域取整到 50
  var min = d ? Math.round(min0 * D[1] / 500) * 500 : min0, rec = d ? r50(min * rec0 / min0) : rec0;
  return { i: i, d: d, name: isleStageName(id, i), kind: s[0], floors: s[1], min: min, rec: rec, lv: isleLvOf(min0), goals: s[4], fc: Math.round(s[5] * D[6]), gifts: s[6], rc: Math.round(s[7] * D[6]),
    stars: stars, open: isleDiffOpen(id, d) && (i === 0 || (Number(got[i - 1]) || 0) > 0 || stars > 0), boss: i === 9, mini: i === 4, elite: i >= 6 && i < 9 };
}
function isleOpen(k) { // 第 1 個星域一開始就開放；之後要「前一星域第 10 關通關且累積 15 星」（已經玩過的星域保持開放）
  if (k <= 0) return true;
  var prev = ISLES[k - 1][0], id = ISLES[k][0];
  return isleStarCount(id) > 0 || ((Number((S.prog.adv[prev] || [])[9]) || 0) > 0 && isleStarCount(prev) >= 15);
}
function isleGoalTxt(g) { return ['成功通關', g[0] + ' 回合內通關', g[1] === 'hp' ? '剩餘生命 50% 以上' : '達成 ' + g[1] + ' Combo']; }
function isleGiftTxt(key, n, el, id) {
  if (key === 'el') return ELEMENTS[el].name + '屬性素材 ×' + n;
  if (key === 'shard') return '星辰碎片 ×' + n;
  if (key === 'gem') return '星鑽 ×' + n;
  if (key === 'coin') return '金幣 ×' + fmt(n);
  if (key === 'ticket') return '星願券 ×' + n;
  if (key === 'badge') return isleOf(id)[1] + '專屬徽章';
  return giftText(key, n);
}
function isleGift(key, n, el, id) {
  if (key === 'el') return giveGift(el, n);
  if (key === 'shard') { S.inv.frag += n; return '星辰碎片 ×' + n; }
  if (key === 'gem') { A.wallet.add('starGem', n); return '星鑽 ×' + n; }
  if (key === 'coin') { A.coin.add(n); return '金幣 ×' + fmt(n); }
  if (key === 'badge') { var b = S.prog.isleBadge = S.prog.isleBadge || {}; b[id] = 1; return isleOf(id)[1] + '專屬徽章'; }
  return giveGift(key, n);
}
function isleWaves(id, i) {
  var m = isleOf(id), info = isleStage(id, i), n = info.floors, set = isleMobs(id), mobs = set[0], elite = function (k) { var e = [].concat(set[1]); return e[k % e.length]; };
  return Array.from({ length: n }, function (_, w) {
    var last = w === n - 1;
    if (last && info.boss) return [[isleBossName(id), 4, (ISLE_BOSS_SK[id] || ['連擊護盾', '狂暴']).slice(), null, 'boss', isleBossStat(id)]];
    if (last && info.mini) return [[set[2], 3, ['狂暴', '回血']]];
    if (info.boss && w === n - 2) return [[set[2], 3, ['狂暴']], [elite(w), 2, ['狂暴']]];
    if (last && info.elite) return [[elite(w), 2, ['狂暴', '回血']], [mobs[w % mobs.length], 1, ['狂暴']]];
    var ranks = w === 0 ? [0, 0] : w === 1 ? [0, 0, 1] : last ? [1, 1, 0] : (info.elite || info.boss) ? [1, 2] : [0, 1, 1];
    return ranks.map(function (r, j) { return r === 2 ? [elite(w + j), 2, ['狂暴']] : [mobs[(w + j) % mobs.length], r, r ? ['狂暴'] : []]; });
  });
}
function isleFoes(id, i) { // 右側面板的敵人預覽（不重複）
  var seen = {}, out = [];
  isleWaves(id, i).forEach(function (w) { w.forEach(function (u) { if (!seen[u[0]]) { seen[u[0]] = 1; out.push([u[0], u[1]]); } }); });
  return out;
}
function isleFace(name) { var src = WAVE_ART[name] || 'mon-fire'; return 'assets/cg/' + (ORB_ANIM[src] ? src + '-1' : src) + '.png'; }
function fitIsleMap() {
  var root = $('cgRoot');
  if (root && root.classList.contains('pg-imap')) root.style.setProperty('--im-scale', Math.min(root.clientWidth / 1920, root.clientHeight / 1080));
}
window.addEventListener('resize', fitIsleMap);
var ISLE_ART = CGD.ISLE_ART;
var IM = 'assets/isles/', EL_ICON = { fire: IM + 'el-fire.webp', water: IM + 'el-water.webp', light: IM + 'el-light.webp', wood: IM + 'el-wood.webp' };
function isleRwIcon(key, el) {
  return { exp_s: IM + 'reward-book.webp', exp_m: IM + 'reward-book.webp', coin: IM + 'reward-coin.webp', gem: 'assets/cg/icon-diamond.png', ticket: 'assets/cg/icon-ticket.png', shard: 'assets/cg/res2-shard.png',
    el: 'assets/matstage/mic-' + el + '.webp', enh: 'assets/cg/res-cluster.png', badge: (ISLE_ART[advIsle] || {}).emblem || 'assets/cg/res2-gem.png' }[key] || 'assets/cg/res-cluster.png';
}
function pgStageList() {
  var m = isleOf(advIsle), list = ISLES.indexOf(m), art = ISLE_ART[advIsle] || {}, stages = ISLE_STAGES.map(function (_, i) { return isleStage(advIsle, i); });
  if (!isleDiffOpen(advIsle, isleDiff)) isleDiff = 0;
  var D = ISLE_DIFF[isleDiff], total = isleStarsD(advIsle, isleDiff), cur = stages.findIndex(function (s) { return s.open && !s.stars; });
  if (isleSel < 0 || isleSel > 9) isleSel = cur >= 0 ? cur : 9;
  var sel = stages[isleSel], tp = teamPower(activeTeam()), boxGot = (S.prog.isleBox || {})[advIsle] || [], el = ELEMENTS[m[3]];
  var bossImg = art.boss || isleFace(isleBossName(advIsle)), miniImg = art.mini || isleFace(isleMobs(advIsle)[2]);
  var nodes = stages.map(function (s, i) {
    var p = (art.pads || ISLE_PADS)[i], st = !s.open ? 's-lock' : s.stars ? 's-clear' : 's-cur';
    var kind = s.boss ? ' k-boss' : s.mini ? ' k-mini' : s.elite ? ' k-elite' : '';
    var img = IM + (!s.open ? 'node-locked' : s.stars ? 'node-clear' : 'node-active') + (art.nodes || '') + '.webp';
    var stars = s.stars ? '<span class="im-st">' + [0, 1, 2].map(function (k) { return '<i class="' + (k < s.stars ? 'on' : '') + '">★</i>'; }).join('') + '</span>' : '';
    return '<button class="im-node ' + st + kind + (i === isleSel ? ' sel' : '') + '" style="left:' + p[0] + '%;top:' + p[1] + '%" onclick="CG.isleSel(' + i + ')" aria-label="' + (list + 1) + '-' + (i + 1) + ' ' + esc(s.name) + (s.open ? '，' + s.stars + ' 星' : '，未解鎖') + '">' +
      '<img class="im-nb" src="' + img + '" alt="">' + (s.elite ? '<span class="im-sw" aria-hidden="true">⚔</span>' : '') + '<em>' + (i + 1) + '</em>' + stars + '</button>';
  }).join('');
  var CH = ['chest-1', 'chest-2', 'chest-3', 'chest-3', 'chest-4', 'chest-5'];
  var miles = ISLE_BOX.map(function (b, k) {
    var got = boxGot.indexOf(b[0]) >= 0, ready = !got && total >= b[0], tip = b[1].map(function (g) { return isleGiftTxt(g[0], g[1], m[3], advIsle); }).join('、');
    return '<button class="im-box' + (got ? ' got' : ready ? ' ready' : '') + (k === ISLE_BOX.length - 1 ? ' big' : '') + '" onclick="CG.isleBox(' + b[0] + ')" aria-label="★' + b[0] + ' 寶箱：' + esc(tip) + '">' +
      '<img src="' + IM + (got && art.chestsGot ? art.chestsGot + (k + 1) + '-got' : (art.chests || CH)[k]) + '.webp" alt="">' + (got && !art.chestsGot ? '<i class="ck">✓</i>' : '') + '<b>★ ' + b[0] + '</b><span class="im-tip">' + esc(tip) + (got ? '（已領取）' : ready ? '（點擊領取）' : '（未達成）') + '</span></button>';
  }).join('');
  var weak = tp < sel.min;
  var foes = isleFoes(advIsle, isleSel).map(function (f) { return '<span class="im-foe r' + f[1] + '"><img src="' + (f[1] === 3 && art.mini ? art.mini : isleFace(f[0])) + '" alt=""><small>' + esc(f[0]) + '</small></span>'; }).join('');
  var bossInfo = sel.boss ? (function () {
    var bs = isleBossStat(advIsle);
    return '<div class="im-boss"><img src="' + (art.icon || bossImg) + '" alt=""><div><b>' + esc(isleBossTitle(advIsle)) + '</b><small>' + el.name + '屬性・星座守護者・神獸族</small>' +
      '<small>生命 ' + fmt(Math.round(bs.hp * D[2])) + '・攻擊 ' + fmt(Math.round(bs.atk * D[3])) + '・CD ' + bs.cd + '</small></div></div>' +
      '<ol class="im-phase">' + isleBossPh(advIsle, D[4]).map(function (p) { return '<li><b>' + p[0] + '</b>' + p[1] + '</li>'; }).join('') + '</ol>';
  })() : '';
  var goals = isleGoalTxt(sel.goals).map(function (t, k) { return '<li class="' + (k < sel.stars ? 'ok' : '') + '"><i>★</i>' + t + '</li>'; }).join('');
  var rw = [['coin', sel.stars ? sel.rc : sel.fc]].concat(sel.stars ? [] : sel.gifts).map(function (g) {
    return '<span class="im-rwi"><img src="' + isleRwIcon(g[0], m[3]) + '" alt=""><small>' + esc(isleGiftTxt(g[0], g[1], m[3], advIsle).replace('經驗書（小）', '小經驗書').replace('經驗書（中）', '中經驗書')) + '</small></span>';
  }).join('');
  var goSt = art.plate ? ' style="background-image:url(' + art.plate + ')"' : ''; // 各星域自己的按鈕底圖
  var go = !sel.open ? '<button class="im-go"' + goSt + ' disabled>🔒 尚未解鎖</button>' : '<button class="im-go' + (weak && !sel.stars ? ' weak' : '') + '"' + goSt + ' onclick="CG.battle(\'' + advIsle + '\',' + isleSel + ')">' + (weak && !sel.stars ? '戰力不足' : sel.stars ? '再次挑戰' : '開始挑戰') + '</button>';
  var info = '<aside class="im-info"><div class="im-ih"><h2>第' + (isleSel + 1) + '關・' + esc(sel.name) + '</h2>' +
    '<div class="im-tags"><span class="im-el el-' + m[3] + '">' + (EL_ICON[m[3]] ? '<img src="' + EL_ICON[m[3]] + '" alt="">' : '') + el.name + '屬性</span><i class="kd' + (sel.boss ? ' boss' : sel.mini ? ' mini' : sel.elite ? ' elite' : '') + '">' + sel.kind + '</i></div></div>' +
    '<div class="im-pow"><p><span>⚔ 最低戰力</span><b>' + fmt(sel.min) + '</b></p><p><span>⚔ 推薦戰力</span><b>' + fmt(sel.rec) + '</b></p><p><span>☰ 戰鬥層數</span><b>' + sel.floors + '</b></p></div>' +
    (bossInfo || '<div class="im-sec"><h4>✦ 出現敵人 ✦</h4><div class="im-foes">' + foes + '</div></div>') +
    '<div class="im-sec"><h4>✦ 關卡目標 ✦</h4><ul class="im-goals">' + goals + '</ul></div>' +
    '<div class="im-sec"><h4>✦ ' + (sel.stars ? '重複通關獎勵' : '首次通關獎勵') + ' ✦</h4><div class="im-rw">' + rw + '</div></div>' +
    '<div class="im-team ' + (weak ? 'low' : 'ok') + '"><span>目前隊伍戰力 <b>' + fmt(tp) + '</b></span>' +
    (!sel.open ? '<strong>請先通過上一關</strong>' : weak ? '<strong>戰力不足・還差 ' + fmt(sel.min - tp) + '</strong><div class="im-tb"><button onclick="CG.go(\'power\')">前往強化</button><button onclick="CG.go(\'team\')">隊伍編成</button></div>' :
      (tp >= sel.rec ? '<small class="im-over">超出推薦戰力 +' + fmt(tp - sel.rec) + '（' + ((tp - sel.rec) / sel.rec * 100).toFixed(1) + '%）</small>' : '') + '<strong>戰力符合・可挑戰</strong>') + '</div>' +
    go + '</aside>';
  var next = list + 1 < ISLES.length ? ISLES[list + 1] : null;
  var gate = next ? (isleOpen(list + 1) ? '「' + next[1] + '」已開放' : '通過第 10 關＋15 星解鎖「' + next[1] + '」') : '';
  if (isleDiff) gate = isleDiff + 1 < ISLE_DIFF.length ? '集滿 30 星解鎖「' + ISLE_DIFF[isleDiff + 1][0] + '」' : '最高難度';
  var diffTabs = '<div class="im-diff" role="tablist" aria-label="難度">' + ISLE_DIFF.map(function (x, d) {
    var open = isleDiffOpen(advIsle, d), st = isleStage(advIsle, 9, d), n = isleStarsD(advIsle, d);
    var txt = !open ? '🔒 未解鎖' : n >= 30 ? '✓ 30/30' : '★ ' + n + '/30', tip = x[0] + '：最低戰力 ' + fmt(st.min) + (open ? (tp >= st.min ? '（戰力符合）' : '（戰力不足）') : '（' + ISLE_DIFF[d - 1][0] + '拿滿 30 星解鎖）');
    return '<button role="tab" aria-selected="' + (d === isleDiff) + '" title="' + tip + '" class="d' + d + (d === isleDiff ? ' on' : '') + (open ? '' : ' lock') + '" onclick="CG.isleDiff(' + d + ')"><b>' + x[0] + '</b><small class="' + (open && tp < st.min ? 'low' : '') + '">⚔ ' + fmt(st.min) + '</small><em>' + txt + '</em></button>';
  }).join('') + '</div>';
  return '<section class="im-scene el-' + m[3] + '" aria-label="' + esc(m[1] + '・' + m[2]) + ' 關卡地圖">' +
    '<header class="im-top"><button class="isles-nav" onclick="CG.isle(null)">◀ 返回</button><div class="im-brand">' + (art.emblem ? '<img src="' + art.emblem + '" alt="">' : '') + '<strong>' + esc(m[1] + '・' + m[2]) + '</strong></div>' +
    '<div class="isles-wallet" id="islesWallet">' + islesWalletHtml() + '</div><button class="isles-nav" onclick="CG.close()">✕ 關閉</button></header>' +
    '<div class="im-map" style="--map:' + cssUrl(art.map || 'assets/wq/' + (ISLE_BG[advIsle] || 'bt-star') + '.jpg') + '"><div class="im-world">' +
        '<img class="im-bossart' + (stages[9].stars ? ' beat' : '') + '" src="' + bossImg + '" alt=""' + (art.bossCss ? ' style="' + art.bossCss + '"' : '') + '>' +
    '<img class="im-miniart' + (stages[4].stars ? ' beat' : '') + '" src="' + miniImg + '" alt=""' + (art.miniCss ? ' style="' + art.miniCss + '"' : '') + '>' +
    nodes + '</div>' +
    '<div class="im-prog"><span>' + (isleDiff ? D[0] + '進度' : '星域進度') + '</span><b><i>★</i> ' + total + '/30</b>' + ((S.prog.isleBadge || {})[advIsle] ? '<em>🏅 專屬徽章</em>' : '') + '</div>' +
    (gate ? '<small class="im-gate">' + esc(gate) + '</small>' : '') + diffTabs +
    (isleDiff ? '' : '<div class="im-chests">' + miles + '</div>') + '</div>' +
    info + '</section>';
}
CG.isle = function (i) {
  if (i) { var k = isleIdx(i); if (k > 0 && !isleOpen(k)) { var p = ISLES[k - 1]; return A.toast('先通過「' + p[1] + '・' + p[2] + '」第 10 關並累積 15 星，才能解鎖這個星域'); } }
  if (i !== advIsle) { isleSel = -1; isleDiff = 0; }
  advIsle = i; render();
};
CG.isleSel = function (i) { isleSel = i; render(); };
CG.isleDiff = function (d) {
  if (!isleDiffOpen(advIsle, d)) return A.toast('先在「' + ISLE_DIFF[d - 1][0] + '」通過 10 關並拿滿 30 星，才能挑戰「' + ISLE_DIFF[d][0] + '」');
  isleDiff = d; isleSel = -1; render();
};
CG.isleBox = function (n) {
  var m = isleOf(advIsle), b = ISLE_BOX.find(function (x) { return x[0] === n; }); if (!m || !b) return;
  var all = S.prog.isleBox = S.prog.isleBox || {}, got = all[advIsle] = all[advIsle] || [];
  if (got.indexOf(n) >= 0) return A.toast('這個寶箱已經領取過了');
  if (isleStarCount(advIsle) < n) return A.toast('累積 ' + n + ' 星才能打開，目前 ' + isleStarCount(advIsle) + ' 星');
  got.push(n);
  var txt = b[1].map(function (g) { return isleGift(g[0], g[1], m[3], advIsle); });
  save(); Sfx.play('reveal-n'); A.toast('🎁 ★' + n + ' 寶箱：' + txt.join('、')); render();
};

/* ---------- 試煉塔 / 素材關 ---------- */
/* ---------- 星座試煉塔：100 層、10 個主題，每頁 10 層 ----------
   一般層 3 波；每 5 層菁英試煉 5 波；每 10 層 BOSS 7 波；50/70/90F 8 波；100F 終極魔王 10 波
   首通獎勵與通關進度：雲端模式由雲端（towerClear）驗證、發放與記錄，不會重複領；本機模式記在存檔 */
var TW_TH = CGD.TW_TH;
TW_TH.forEach(function (t) { if (!WAVE_ART[t[1]]) WAVE_ART[t[1]] = t[6]; });
var TW_KIND = CGD.TW_KIND;
var TW_MECH = CGD.TW_MECH;
var TW_RW = CGD.TW_RW;
var TW_REP = CGD.TW_REP;
var TW_TITLE = { 10: '星光挑戰者', 30: '元素征服者', 50: '星塔守護者', 70: '星辰支配者', 90: '神域征服者', 100: '星辰試煉之王' };
var TW_RWK = CGD.TW_RWK;
var TWC = {}; // GM「星座試煉塔管理」發布的設定（applyBattleCfg 套用）
var twPg = -1, twPick = 0, twAsked = false;
function twArr(a) { return Array.isArray(a) && a.length === 4 && a.every(function (x) { return +x >= 0; }) ? a.map(function (x) { return Math.round(+x); }) : null; }
function twType(n) { return n === 100 ? 'final' : n % 10 === 0 ? (n === 50 || n === 70 || n === 90 ? 'high' : 'boss') : n % 5 === 0 ? 'elite' : 'normal'; }
function twRwKey(n) { var t = twType(n); return n === 50 ? 'f50' : n === 100 ? 'f100' : t === 'high' ? 'boss' : t; }
function twFloor(n) {
  var t = Math.floor((n - 1) / 10), k = (n - 1) % 10 + 1, th = TW_TH[t], o = (TWC.floors || {})[n] || {}, type = twType(n), K = TW_KIND[type], rk = twRwKey(n);
  var prev = t ? TW_TH[t - 1][2] : 3000, rec = +o.rec > 0 ? Math.round(+o.rec) : Math.round((prev + (th[2] - prev) * k / 10) / 100) * 100;
  var min = +o.min > 0 ? Math.min(Math.round(+o.min), rec) : Math.round(rec / 1.3 / 100) * 100;
  return { n: n, t: t, k: k, th: th, type: type, kind: K[0], mech: TW_MECH[type], rec: rec, min: min, lv: isleLvOf(min), el: th[3] || EKEYS[(n - 1) % 5],
    waves: +o.waves >= 1 && +o.waves <= 12 ? Math.round(+o.waves) : K[1], skills: Array.isArray(o.skills) ? o.skills.filter(function (s) { return FOREST_SKILLS.indexOf(s) >= 0; }) : K[2].slice(),
    foe: k === 10 ? th[1] : k === 5 ? th[5] : '', rw: twArr(o.rw) || twArr((TWC.rw || {})[rk]) || TW_RW[rk], rep: twArr(o.rep) || twArr((TWC.rep || {})[rk]) || TW_REP[rk],
    title: o.title ? String(o.title).replace(/[<>]/g, '') : TW_TITLE[n] || '', card: +o.card > 0 && cardDef(+o.card) ? +o.card : 0, off: !!o.off,
    hpX: +o.hp > 0 ? +o.hp / 100 : 1, atkX: +o.atk > 0 ? +o.atk / 100 : 1, def: +o.def > 0 ? Math.min(80, +o.def) / 100 : 0 };
}
function twWaves(f) {
  var mobs = f.th[4], out = [], W = f.waves, big = f.type === 'boss' || f.type === 'high' || f.type === 'final';
  for (var w = 0; w < W; w++) {
    var m = function (j, r, s) { return [mobs[(w + j) % mobs.length], r, s || []]; };
    if (w === W - 1) out.push(big ? [[f.foe, f.type === 'final' ? 5 : 4, f.skills.slice(), null, 'boss']]
      : f.type === 'elite' ? [[f.foe, 3, f.skills.slice(), null, 'mini'], m(1, 1)] : [m(0, 1, f.skills.slice()), m(1, 1), m(2, 0)]);
    else if (W > 3 && w === W - 2) out.push([[f.th[5], 2, ['狂暴']], m(0, 1, ['狂暴'])]);
    else out.push(w === 0 ? [m(0, 0), m(1, 0)] : w % 2 ? [m(0, 0), m(1, 0), m(2, 1)] : [m(0, 1), m(1, 1)]);
  }
  return out;
}
function twBest() { return Math.max(0, Math.min(100, Math.round(+S.prog.tower || 0))); }
function twGot() { return S.prog.towerGot = S.prog.towerGot || {}; }
function twTitles() { var best = twBest(), out = []; for (var n = 10; n <= 100; n++) { var f = twFloor(n); if (f.title && (TW_TITLE[n] || n <= best)) out.push([n, f.title, n <= best]); } return out; }
function twRwTxt(r) { return TW_RWK.map(function (k, i) { return r[i] > 0 ? k[1] + ' ×' + fmt(r[i]) : ''; }).filter(Boolean); }
function twPay(r) { if (r[0]) A.coin.add(r[0]); if (r[1]) A.wallet.add('starGem', r[1]); if (r[2]) A.wallet.add('wishTicket', r[2]); if (r[3]) A.wallet.add('starShard', r[3]); }
function twSync(j) { // 雲端回傳的進度為準（換裝置、重新整理都一樣）
  if (!j) return;
  if (j.best != null) S.prog.tower = Math.max(0, Math.min(100, +j.best || 0));
  if (Array.isArray(j.got)) { var g = {}; j.got.forEach(function (n) { g[n] = 1; }); S.prog.towerGot = g; }
  save();
}
function twAsk() { // 打開試煉塔時向雲端讀一次進度；舊存檔的最高樓層第一次會登記到雲端（只解鎖樓層，不發獎勵）
  if (twAsked || !cloudOn()) return; twAsked = true;
  A.cloud.api('towerInfo', { legacy: twBest() }).then(function (j) {
    if (!j || !j.success) { twAsked = false; return; }
    twSync(j); if (S.page === 'tower' && !BT) render();
  }).catch(function () { twAsked = false; });
}
function twShift(f) { // 100F 終極魔王：每次變身換成另一個屬性，屬性盾重新展開
  if (!BT || !BT.opt.elShift || !f) return;
  f.el = EKEYS[(EKEYS.indexOf(f.el) + 2) % 5]; f.shieldDown = false; f.units.forEach(function (u) { u.el = f.el; });
  setTimeout(function () { if (BT && $('cgMsg')) $('cgMsg').textContent = '屬性轉換！魔王變成' + ELEMENTS[f.el].name + '屬性，消除' + ELEMENTS[f.el].name + '符石破盾'; if (BT && BT.opt.waves) showWave(); }, 900);
}
function twFace(name) { return '<img src="' + isleFace(name) + '" alt="">'; }
function pgTower() {
  twAsk();
  var best = twBest(), got = twGot(), tp = teamPower(activeTeam());
  if (twPg < 0) twPg = Math.min(9, Math.floor(Math.min(best, 99) / 10));
  if (!twPick || Math.floor((twPick - 1) / 10) !== twPg) twPick = Math.min(Math.max(best + 1, twPg * 10 + 1), twPg * 10 + 10);
  var th = TW_TH[twPg], f = twFloor(twPick), titles = twTitles(), cur = titles.filter(function (x) { return x[2]; }).pop();
  var state = function (n) { var x = twFloor(n); return x.off ? 'off' : n <= best ? 'done' : n === best + 1 ? 'open' : 'lock'; };
  var order = [9, 10, 7, 8, 5, 6, 3, 4, 1, 2]; // 由下往上爬：1F 在左下，10F 在最上面
  var grid = order.map(function (k) {
    var n = twPg * 10 + k, x = twFloor(n), st = state(n);
    return '<button type="button" class="tw-fl s-' + st + ' k-' + x.type + (n === twPick ? ' on' : '') + '" onclick="CG.twSel(' + n + ')">' +
      '<img class="tw-ic" src="assets/tower/f' + k + '.webp" alt=""><span class="tw-fn"><b>' + n + '<small>F</small></b><em>' +
      (x.type === 'normal' ? '' : '<i class="tw-tag">' + x.kind + '</i>') + (st === 'done' ? '已通關' : st === 'open' ? '可挑戰' : st === 'off' ? '暫停開放' : '未解鎖') + '</em></span>' +
      (st === 'done' ? '<img class="tw-st" src="assets/mail/check.webp" alt="已通關">' : st === 'lock' || st === 'off' ? '<img class="tw-st" src="assets/tower/lock.webp" alt="未解鎖">' : '<span class="tw-go-ic">▶</span>') + '</button>';
  }).join('');
  var st = state(f.n), first = !got[f.n], ok = tp >= f.min, rw = first ? f.rw : f.rep;
  var rwHtml = TW_RWK.map(function (k, i) { return rw[i] > 0 ? '<span><img src="' + k[2] + '" alt=""><b>' + fmt(rw[i]) + '</b><small>' + k[1] + '</small></span>' : ''; }).join('');
  var foes = f.foe ? [f.foe] : []; f.th[4].slice(0, f.foe ? 2 : 3).forEach(function (n) { foes.push(n); });
  var btn = st === 'lock' ? ['🔒 請先通過 ' + (best + 1) + 'F', 1, ''] : st === 'off' ? ['暫停開放', 1, ''] : !ok ? ['戰力不足', 0, ' lack'] : [st === 'done' ? '再次挑戰' : '開始挑戰', 0, ''];
  var info = '<div class="tw-plq"><b>第 ' + f.n + ' 層</b></div>' +
    '<p class="tw-sub">' + f.th[0] + '・<b class="k-' + f.type + '">' + f.kind + '</b></p>' +
    '<div class="tw-ib"><img src="assets/tower/orb-' + f.el + '.webp" alt=""><div><small>敵人屬性</small><b>' + ELEMENTS[f.el].name + '</b></div><div><small>戰鬥波數</small><b>' + f.waves + ' 波</b></div><div><small>敵人等級</small><b>Lv.' + f.lv + '</b></div></div>' +
    '<h5>戰鬥機制</h5><div class="tw-mech">' + f.mech.map(function (m) { return '<span>' + m + '</span>'; }).join('') + (f.skills.length ? '<small>魔物技能：' + f.skills.join('、') + '</small>' : '') + '</div>' +
    '<h5>戰力需求</h5><div class="tw-pw"><p><span>推薦戰力</span><b>' + fmt(f.rec) + '</b></p><p><span>最低戰力</span><b>' + fmt(f.min) + '</b></p><p class="' + (ok ? 'ok' : 'no') + '"><span>我的戰力</span><b>' + fmt(tp) + '</b></p></div>' +
    '<p class="tw-note">未達最低戰力無法進場；達到最低戰力不代表必定通關，所有卡片技能皆可使用。</p>' +
    '<h5>出現魔物</h5><div class="tw-foes">' + foes.map(function (n, i) { return '<span class="' + (i === 0 && f.foe ? 'bs' : '') + '">' + twFace(n) + '<small>' + esc(n) + '</small></span>'; }).join('') + '</div>' +
    '<h5>' + (first ? '首通獎勵' : '重複通關獎勵') + (got[f.n] ? '<em class="tw-gotm">首通已領取</em>' : '') + '</h5><div class="tw-rw">' + (rwHtml || '<small>無</small>') + '</div>' +
    (f.title || f.card ? '<p class="tw-ttl">' + (f.title ? '🏆 稱號「' + esc(f.title) + '」' : '') + (f.card ? ' 🎴 限定卡「' + esc(cardDef(f.card).zh) + '」' : '') + '</p>' : '') +
    '<button type="button" class="tw-go' + btn[2] + '"' + (btn[1] ? ' disabled' : '') + ' onclick="CG.tower(' + f.n + ')">' + btn[0] + '</button>';
  var mk = Math.max(3, Math.min(96, best)); // 塔身上的進度標記
  return head('星座試煉塔', 'close') + '<div class="cg-body tw-body"><section class="tw"><div class="tw-stage">' +
    '<aside class="tw-left"><div class="tw-tower"><img src="assets/tower/tower.webp" alt="星座試煉塔"><i class="tw-mark" style="bottom:' + (6 + mk * .8) + '%">' + (best ? best + 'F' : '入口') + '</i></div>' +
      '<div class="tw-best"><span>最高紀錄</span><b>' + best + '<small>F</small></b></div><p class="tw-cur">' + (cur ? '目前稱號・<b>' + esc(cur[1]) + '</b>' : '尚未取得稱號') + '</p>' +
      '<div class="tw-prog"><i style="width:' + best + '%"></i><em>' + best + ' / 100 層</em></div>' +
      '<div class="tw-titles">' + titles.map(function (x) { return '<span class="' + (x[2] ? 'got' : '') + '" title="通過 ' + x[0] + 'F 取得"><b>' + x[0] + 'F</b>' + esc(x[1]) + '</span>'; }).join('') + '</div></aside>' +
    '<main class="tw-mid"><div class="tw-head"><button type="button" class="tw-arw" onclick="CG.twPage(-1)"' + (twPg ? '' : ' disabled') + ' aria-label="上一個主題"><img src="assets/tower/arrow-l.webp" alt=""></button>' +
      '<div class="tw-name"><b>' + th[0] + '</b><small>' + (twPg * 10 + 1) + 'F – ' + (twPg * 10 + 10) + 'F・魔王 ' + th[1] + '・推薦戰力 ' + fmt(th[2]) + '</small></div>' +
      '<button type="button" class="tw-arw" onclick="CG.twPage(1)"' + (twPg < 9 ? '' : ' disabled') + ' aria-label="下一個主題"><img src="assets/tower/arrow-r.webp" alt=""></button></div>' +
      '<div class="tw-dots">' + TW_TH.map(function (_, i) { return '<i class="' + (i === twPg ? 'on' : best >= i * 10 + 10 ? 'done' : '') + '" onclick="CG.twPage(' + (i - twPg) + ')" title="' + TW_TH[i][0] + '"></i>'; }).join('') + '</div>' +
      '<div class="tw-grid">' + grid + '</div></main>' +
    '<aside class="tw-info">' + info + '</aside>' +
    '</div></section></div>';
}
function fitTower() { // 1920×1000 為基準等比縮放；手機／直立畫面改成上下排列
  var r = document.querySelector('.tw'), body = r && r.closest('.cg-body'); if (!r) return;
  var w = body.clientWidth, h = window.innerHeight - body.getBoundingClientRect().top, fit = w >= 900 && w / Math.max(1, h) > 1.2;
  r.classList.toggle('fit', fit);
  if (fit) { var k = Math.min(w / 1920, h / 1000); r.style.setProperty('--k', k); r.style.height = Math.floor(1000 * k) + 'px'; }
  else { r.style.removeProperty('--k'); r.style.height = ''; }
}
window.addEventListener('resize', function () { if (document.querySelector('.tw')) fitTower(); });
CG.towerBase = function () { // GM 管理中心：100 層的原始設定（不含 GM 覆寫）
  var keep = TWC; TWC = {};
  try {
    return { skills: FOREST_SKILLS.slice(), rw: gcClone(TW_RW), rep: gcClone(TW_REP), themes: TW_TH.map(function (t) { return [t[0], t[1], t[2]]; }),
      floors: Array.from({ length: 100 }, function (_, i) { var f = twFloor(i + 1); return { n: f.n, t: f.t, type: f.type, kind: f.kind, rk: twRwKey(f.n), el: f.el, rec: f.rec, min: f.min, waves: f.waves, skills: f.skills, title: f.title, foe: f.foe }; }) };
  } finally { TWC = keep; }
};
CG.twPage = function (d) { twPg = Math.max(0, Math.min(9, twPg + d)); twPick = 0; Sfx.play('navigate'); render(); };
CG.twSel = function (n) { twPick = n; render(); };
CG.tower = function (n) {
  if (BT) return;
  n = Math.round(+n); if (!(n >= 1 && n <= 100)) return;
  var f = twFloor(n), best = twBest();
  if (f.off) return A.toast('這一層暫停開放中');
  if (n > best + 1) return A.toast('請先通過第 ' + (best + 1) + ' 層');
  var tp = teamPower(activeTeam());
  if (tp < f.min) return powerGate({ min: f.min, rec: f.rec }, tp); // 未達最低戰力禁止進場
  twPick = n;
  startBattle({ name: '試煉塔 ' + n + 'F・' + f.th[0], tower: n, bg: f.t ? 'bt-el-' + f.el : 'bt-library', el: f.el, lv: f.lv, boss: f.k === 10, elite: f.type === 'elite',
    hpX: f.hpX, atkX: f.atkX, defCut: f.def, elShift: f.type === 'final', waves: cdTierWaves(twWaves(f), twTier(n), f.el, f.lv, true), squad: f.th[0] + '魔物',
    onWin: function (res) { twWin(f, res); },
    next: function () { return n < 100 && n + 1 <= twBest() + 1 && !twFloor(n + 1).off ? { label: '挑戰 ' + (n + 1) + 'F', go: function () { CG.tower(n + 1); } } : null; } });
};
function twWin(f, res) {
  var got = twGot(), first = !got[f.n], r = first ? f.rw : f.rep;
  if (f.n > twBest()) { S.prog.tower = f.n; if (f.n < 100) { twPick = f.n + 1; twPg = Math.floor(f.n / 10); } } // 先解鎖下一層；雲端模式稍後以雲端紀錄為準
  if (cloudOn()) {
    res.rewards.push((first ? '首通獎勵' : '重複通關獎勵') + '（雲端確認後入帳）：' + (twRwTxt(r).join('、') || '無'));
    if (first && f.title) res.rewards.push('🏆 稱號「' + f.title + '」');
    setTimeout(function () { // 等這場戰鬥的金幣、掉落都記進錢包後再送出，雲端回傳的錢包才不會少算
      cloudTx('towerClear', { floor: f.n }).then(function (j) {
        twSync(j);
        if (j.card && cardDef(j.card)) { addCard(j.card, true); save(); }
        A.toast(j.dup || !j.rw ? '已同步試煉塔紀錄' : '🗼 ' + f.n + 'F ' + (j.first ? '首通' : '重複通關') + '獎勵已入帳：' + (twRwTxt(j.rw).join('、') || '無') + (j.title ? '・獲得稱號「' + j.title + '」' : '') + (j.card && cardDef(j.card) ? '・限定卡「' + cardDef(j.card).zh + '」' : ''));
        if (S.page === 'tower' && !BT) render();
      }).catch(function (e) { A.toast('⚠️ 試煉塔獎勵沒有入帳：' + e.message); });
    }, 0);
    return;
  }
  twPay(r); if (first) got[f.n] = 1;
  twRwTxt(r).forEach(function (t) { res.rewards.push((first ? '首通 ' : '重複通關 ') + t); });
  if (first && f.title) res.rewards.push('🏆 稱號「' + f.title + '」');
  if (first && f.card) { addCard(f.card, true); res.rewards.push('🎴 限定卡「' + cardDef(f.card).zh + '」'); }
}
/* ---------- 星辰素材關卡：屬性素材採集（每天開放、五種難度）＋元素族試煉（每週輪替、週末全屬性開放） ----------
   雲端模式：通關後由雲端（matClear）確認開放日、每日次數、首通，決定掉落數量後才放進背包；本機模式在這裡計算。
   開放日、次數都用台灣時間，每天 00:00 重置。GM 在「星辰素材關卡管理」改的設定放在 c.matst（applyBattleCfg 套用） */
var MS_DIFF = CGD.MS_DIFF;
var MS_HEART = [.05, .12, .25, .45, .8]; // 元素族試煉：各難度另外掉 1 個「之心」的機率
var MS_LIM = 10, MS_TDAYS = [1, 2, 3, 4, 5], MS_WK = [6, 0]; // 每關每天挑戰次數；試煉開放日（火水木光暗）；週末全屬性開放
var MS_TH = { fire: 1, water: 2, wood: 3, light: 4, dark: 5 }; // 魔物沿用試煉塔各屬性主題
var MS_TNAME = { fire: '烈焰試煉', water: '潮汐試煉', wood: '森林試煉', light: '聖光試煉', dark: '幻影試煉' };
var MS_SK = { m: ['屬性盾'], t: ['屬性盾', '第二形態'] };
var WEEKDAYS_ZH = '日一二三四五六';
var MSC = {}, msAsked = false;
function msNum(v, lo, hi) { v = +v; return v === v && v >= lo && v <= hi ? v : null; }
function msDiff(i) {
  var b = MS_DIFF[i], o = (MSC.diff || [])[i] || {}, lo = msNum(o.lo, 0, 999), hi = msNum(o.hi, 0, 999);
  if (lo === null || hi === null || lo > hi) { lo = b[3]; hi = b[4]; }
  var f = Array.isArray(o.first) && o.first.length === 2 && o.first.every(function (x) { return msNum(x, 0, 1e7) !== null; }) ? o.first.map(Math.round) : b[7];
  return { i: i, name: b[0], pw: Math.round(msNum(o.pw, 1, 99999999) || b[1]), fl: Math.round(msNum(o.fl, 1, 12) || b[2]), lo: lo, hi: hi,
    hp: msNum(o.hp, 10, 1000) || b[5], atk: msNum(o.atk, 10, 1000) || b[6], first: f, heart: msNum(o.heart, 0, 1) !== null ? +o.heart : MS_HEART[i],
    cd: { m: msCdR(o.mcd, MS_CDT[i][0]), e: msCdR(o.ecd, MS_CDT[i][1]) }, boss: msBoss(i) };
}
function msStage(k) { // k：m_<屬性> 屬性素材採集、t_<屬性> 元素族試煉
  var t = k.charAt(0), el = k.slice(2), o = (MSC.st || {})[k] || {}, trial = t === 't', clean = function (s) { return String(s || '').replace(/[<>]/g, ''); };
  return { k: k, el: el, trial: trial, name: clean(o.name) || (trial ? MS_TNAME[el] : MATS[el]), img: /^(https:\/\/|assets\/)[^\s"'<>()]+$/.test(o.img || '') ? o.img : '', off: !!o.off,
    day: trial ? (msNum(o.day, 0, 6) !== null ? +o.day : MS_TDAYS[EKEYS.indexOf(el)]) : -1,
    skills: (Array.isArray(o.skills) ? o.skills : MS_SK[t]).filter(function (s) { return FOREST_SKILLS.indexOf(s) >= 0; }), drop: trial ? 'es_' + el : 'mat_' + el };
}
function msNow() { var d = new Date(Date.now() + 8 * 3600000); return { day: d.toISOString().slice(0, 10), dow: d.getUTCDay() }; }
function msWk() { return Array.isArray(MSC.wk) ? MSC.wk : MS_WK; }
function msOpen(s, dow) { return !s.off && (!s.trial || s.day === dow || msWk().indexOf(dow) >= 0); }
function msLim() { return Math.round(msNum(MSC.lim, 1, 99) || MS_LIM); }
function msDbl(day) { var d = MSC.dbl, x = d && d.from <= day && day <= d.to ? (+d.x === 3 ? 3 : 2) : 1, ev = window.ZEvents && ZEvents.matx ? ZEvents.matx() : 1; return Math.max(x, ev || 1); } // GM 雙倍＋活動中心「素材加倍」活動（雲端掉落另外由雲端判定）
function msDay() { var t = msNow().day, m = S.prog.msDay; if (!m || m.d !== t) m = S.prog.msDay = { d: t, n: {} }; return m.n; } // 今天各關用掉的次數（雲端模式以雲端為準）
function msFirst() { return S.prog.msFirst = S.prog.msFirst || {}; }
function msRwTxt(r) { return [r[0] ? '金幣 ×' + fmt(r[0]) : '', r[1] ? '星鑽 ×' + fmt(r[1]) : ''].filter(Boolean).join('、'); }
function msDropTxt(list) { return list.map(function (x) { return ITEMS[x.k].zh + ' ×' + x.n; }).join('、'); }
function msAsk() { // 打開素材關卡時向雲端讀一次：今天用掉的次數、已首通的難度
  if (msAsked || !cloudOn()) return; msAsked = true;
  A.cloud.api('matInfo', {}).then(function (j) { if (!j || !j.success) { msAsked = false; return; } msSync(j); if (S.page === 'mats' && !BT) render(); }).catch(function () { msAsked = false; });
}
function msSync(j) {
  if (j.used && j.day) S.prog.msDay = { d: j.day, n: j.used };
  if (Array.isArray(j.first)) { var f = {}; j.first.forEach(function (x) { f[x] = 1; }); S.prog.msFirst = f; }
  save();
}
function msArt(s) { // 卡片圖：GM 指定的整張圖優先；否則用新的素材／元素石圖示（屬性素材卡襯屬性戰場底圖），載入失敗退回原本的素材圖示
  var fb = s.trial ? itemFace('eh_' + s.el) : 'assets/summon/mats/el-' + s.el + '.png';
  if (s.img) return '<div class="ms-art"><img class="ms-full" src="' + esc(s.img) + '" alt="" onerror="this.onerror=null;this.src=\'' + fb + '\';this.className=\'ms-ic\'"></div>';
  return '<div class="ms-art ms-art2"' + (s.trial ? '' : ' style="background-image:url(assets/wq/bt-el-' + s.el + '.jpg)"') + '><img class="ms-ic" src="assets/matstage/' + (s.trial ? 'tic-' : 'mic-') + s.el + '.webp" alt="" onerror="this.onerror=null;this.src=\'' + fb + '\'"></div>';
}
function pgMats() { // 版面照「星辰素材關卡」設計稿：上排屬性素材採集（直式卡）、下排元素族試煉（橫式卡）＋週末全屬性開放
  msAsk();
  var now = msNow(), used = msDay(), lim = msLim(), wk = msWk(), x2 = msDbl(now.day), wkOn = wk.indexOf(now.dow) >= 0;
  var mat = function (s) {
    var left = Math.max(0, lim - (used[s.k] || 0)), n = S.prog.matStages[s.el] || 0, st = s.off ? 'off' : !left ? 'used' : 'open';
    return '<div class="ms-card el-' + s.el + ' s-' + st + '"><span class="ms-el"><i>' + ELEMENTS[s.el].orb + '</i><b>' + ELEMENTS[s.el].name + '</b></span>' + msArt(s) +
      '<div class="ms-info"><b class="ms-nm">' + esc(s.name) + '</b><small class="ms-cnt">' + (st === 'used' ? '次數用完・明天 00:00 重置' : st === 'off' ? '暫停開放' : '通關 ' + n + ' 次') + '</small>' +
      '<button type="button" class="ms-go" title="今日剩餘 ' + left + ' / ' + lim + ' 次"' + (st === 'open' ? ' onclick="CG.msPick(\'' + s.k + '\')"' : ' disabled') + '>' + (st === 'open' ? '挑戰' : st === 'used' ? '明日再來' : '暫停') + '</button></div></div>';
  };
  var trial = function (s) {
    var open = msOpen(s, now.dow), left = Math.max(0, lim - (used[s.k] || 0)), st = s.off ? 'off' : !open ? 'lock' : !left ? 'used' : 'open';
    var btn = { open: '✦ 今日開放 ✦', lock: '<i class="ms-lk"></i>開放', used: '次數用完・明天 00:00 重置', off: '暫停開放' }[st];
    var tip = st === 'lock' ? '每週' + WEEKDAYS_ZH[s.day] + (wk.length ? '、週' + wk.map(function (d) { return WEEKDAYS_ZH[d]; }).join('、') : '') + '開放' : st === 'open' ? '今日剩餘 ' + left + ' / ' + lim + ' 次' : '';
    return '<div class="ms-tr el-' + s.el + ' s-' + st + '" title="' + tip + '"' + (st === 'open' ? ' onclick="CG.msPick(\'' + s.k + '\')"' : '') + '>' + msArt(s) +
      '<div class="ms-tinfo"><b class="ms-tnm">' + esc(s.name) + '</b><span class="ms-day">週' + WEEKDAYS_ZH[s.day] + '</span></div>' +
      '<button type="button" class="ms-tgo"' + (st === 'open' ? '' : ' disabled') + '>' + btn + '</button></div>';
  };
  var wkTxt = !wk.length ? '' : wk.length === 2 && wk.indexOf(6) >= 0 && wk.indexOf(0) >= 0 ? '週末全屬性開放' : '週' + wk.map(function (d) { return WEEKDAYS_ZH[d]; }).join('、') + '全屬性開放';
  var hd = function (t, tag) { return '<h3 class="ms-h"><i class="ms-med">✦</i><span class="ms-ht">' + t + '</span><em>' + tag + '</em><s class="ms-hl"></s></h3>'; };
  return head('星辰素材關卡') + '<div class="cg-body ms-body"><div class="ms">' +
    (x2 > 1 ? '<div class="ms-dbl">🎉 活動期間素材掉落 ×' + x2 + '（' + MSC.dbl.from + '～' + MSC.dbl.to + '）</div>' : '') +
    '<section class="ms-sec">' + hd('屬性素材採集', '每日開放') + '<div class="ms-row">' + EKEYS.map(function (e) { return mat(msStage('m_' + e)); }).join('') + '</div></section>' +
    '<section class="ms-sec">' + hd('元素族試煉', '元素族進化素材') + '<div class="ms-row ms-trow">' + EKEYS.map(function (e) { return trial(msStage('t_' + e)); }).join('') + '</div>' +
    (wkTxt ? '<div class="ms-wk' + (wkOn ? ' on' : '') + '"><s></s><span>✦</span><b>' + wkTxt + '</b><span>✦</span><s></s></div>' : '') + '</section></div></div>';
}
CG.msPick = function (k) { // 選難度：五屬性共用同一個版面（只換標題、素材圖示、掉落與主題色）；自動推薦目前戰力可挑戰的最高難度
  var s = msStage(k), now = msNow(), tp = teamPower(activeTeam()), left = Math.max(0, msLim() - (msDay()[k] || 0)), x2 = msDbl(now.day), F = msFirst();
  if (!msOpen(s, now.dow)) return A.toast('這個關卡今天沒有開放');
  var D = MS_DIFF.map(function (_, i) { return msDiff(i); }), rec = -1;
  D.forEach(function (d, i) { if (tp >= d.pw) rec = i; });
  var ic = 'assets/matstage/' + (s.trial ? 'tic-' : 'mic-') + s.el + '.webp', dn = ITEMS[s.drop].zh, img = function (src, c) { return '<img class="' + c + '" src="' + src + '" alt="">'; };
  modal('<div class="ms-pick ms-e-' + s.el + '"><button type="button" class="ms-px" onclick="this.closest(\'.cg-modal\').remove()" aria-label="關閉">✕</button>' +
    '<div class="ms-ph">' + img(ic, 'ms-phi') + '<h3>' + esc(s.name + (s.trial ? '' : '採集場')) + '</h3><span class="ms-psub">✦ 選擇挑戰難度</span></div>' +
    '<div class="ms-pst"><span><i class="ms-isw"></i>我的戰力<b>' + fmt(tp) + '</b></span><span class="ms-pdv"></span><span><i class="ms-ical"></i>今日剩餘<b>' + left + '</b>次</span>' + (x2 > 1 ? '<span class="ms-px2">活動掉落 ×' + x2 + '</span>' : '') + '</div>' +
    '<div class="ms-tb"><div class="ms-th"><span>難度</span><span>最低戰力</span><span>戰鬥層數</span><span>素材掉落</span><span>首通獎勵</span><span>挑戰</span></div>' +
    D.map(function (d, i) {
      var ok = tp >= d.pw, got = F[k + '|' + i], btn, rw;
      if (!ok) btn = '<button type="button" class="ms-pgo" disabled><i class="ms-lk"></i>戰力不足</button><small class="ms-need">尚差 ' + fmt(d.pw - tp) + '</small>';
      else if (!left) btn = '<button type="button" class="ms-pgo" disabled>次數用完</button><small class="ms-need">明天 00:00 重置</small>';
      else btn = '<button type="button" class="ms-pgo" onclick="CG.msGo(\'' + k + '\',' + i + ')">挑戰</button>';
      rw = got ? '<span class="ms-got">✔ 首通獎勵已領取</span>' : !(d.first[0] || d.first[1]) ? '<span class="ms-got">—</span>' :
        (d.first[0] ? '<span class="ms-rw">' + img('assets/matstage/ic-coin.webp', 'ms-ri') + '金幣×' + fmt(d.first[0]) + '</span>' : '') + (d.first[1] ? '<span class="ms-rw">' + img('assets/matstage/ic-gem.webp', 'ms-ri') + '星鑽×' + fmt(d.first[1]) + '</span>' : '');
      return '<div class="ms-tr2 d' + i + (i === rec ? ' rec' : '') + (ok ? '' : ' lack') + '" title="' + esc('BOSS：' + msBossName(s, i) + '｜生命 ' + fmt(d.boss.hp) + '｜攻擊 ' + fmt(d.boss.atk) + '｜CD ' + d.boss.cd + '｜小怪 CD ' + d.cd.m.join('～') + '｜菁英 CD ' + d.cd.e.join('～')) + '">' +
        '<span class="ms-c ms-cb"><b class="ms-dn">' + (i === rec ? '<em>推薦</em>' : '') + d.name + '</b></span>' +
        '<span class="ms-c" data-l="最低戰力">' + fmt(d.pw) + '</span><span class="ms-c" data-l="戰鬥層數">' + d.fl + ' 層</span>' +
        '<span class="ms-c ms-cd">' + img(ic, 'ms-ri') + '<span>' + esc(dn) + ' ' + (d.lo * x2) + '～' + (d.hi * x2) + (s.trial && d.heart ? '<small>' + esc(ITEMS['eh_' + s.el].zh) + ' ' + Math.round(d.heart * 100) + '%</small>' : '') + '</span></span>' +
        '<span class="ms-c ms-cr">' + rw + '</span><span class="ms-c ms-cg">' + btn + '</span></div>';
    }).join('') + '</div>' +
    '<p class="ms-pf"><s></s>✦ 首通獎勵僅可領取一次・挑戰失敗不扣次數 ✦<s></s></p>' + (s.skills.length ? '<p class="ms-sk">BOSS 技能：' + esc(s.skills.join('、')) + '</p>' : '') + '</div>');
};
/* ---------- 素材關卡怪物：小怪／菁英／BOSS 的攻擊 CD、BOSS 數值與特殊技能都依難度區分（五屬性共用，GM 可在後台調整） ----------
   CD 規則沿用轉珠戰鬥：玩家轉珠結算後所有存活怪物 CD −1，歸零就攻擊並回到自己的普通 CD；延遲技能直接加 CD；只放主動技不轉珠不扣 CD。 */
var CD_COLOR = ['#ef4444', '#ef4444', '#f59e0b', '#3b82f6', '#22c55e'];
var MS_CDT = [[[4, 5], [3, 4]], [[3, 4], [3, 3]], [[2, 3], [2, 3]], [[2, 3], [1, 2]], [[1, 3], [1, 2]]]; // [小怪 CD 範圍, 菁英 CD 範圍]
var MS_BOSS = CGD.MS_BOSS;
var MS_BNAME = CGD.MS_BNAME;
var MS_ESK = CGD.MS_ESK;
var MS_TRAIT = CGD.MS_TRAIT;
function msBoss(i) { // 合併 GM 設定
  var b = MS_BOSS[i], o = ((MSC.diff || [])[i] || {}).boss || {}, k = ['hp', 'atk', 'cd1', 'cd', 'sh', 'rh', 'rcd', 'scd'], L = [[1, 1e8], [1, 1e7], [1, 9], [1, 9], [0, 12], [0, 90], [1, 9], [0, 9]], r = {};
  k.forEach(function (n, j) { var v = msNum(o[n], L[j][0], L[j][1]); r[n] = Math.round(v !== null ? v : b[j]); });
  return r;
}
function msCdR(v, d) { return Array.isArray(v) && v.length === 2 && v.every(function (x) { return msNum(x, 1, 9) !== null; }) && +v[0] <= +v[1] ? v.map(Math.round) : d; }
function msBossName(s, i) { return MS_BNAME[s.el][i]; }
function msWaves(s, D) {
  var th = TW_TH[MS_TH[s.el]], mobs = th[4], out = [], W = D.fl, B = D.boss, rr = function (a) { return a[0] + Math.floor(Math.random() * (a[1] - a[0] + 1)); };
  var mk = function (name, rank, cdr) { return [name, rank, [], null, null, { cd: rr(cdr), cdAuto: 1, fix: 1 }]; };
  var spec = { el: s.el, d: D.i, sh: B.sh, rh: B.rh, rcd: B.rcd, cd: B.cd, scd0: D.i >= 2 ? B.scd : 0, scd: D.i >= 2 ? B.scd : 0, sk: D.i >= 4 ? 'smash' : D.i >= 2 ? s.el : '', conv: D.i === 1 ? 3 : 0, ph: 1, guard: 0 };
  for (var w = 0; w < W; w++) {
    var m = function (j, rk) { return mk(mobs[(w + j) % mobs.length], rk, D.cd.m); };
    if (w === W - 1) { // 最後一層：本難度的 BOSS（圖沿用試煉塔同屬性的魔物）
      var boss = [D.i >= 2 || s.trial ? th[1] : th[5], 4, s.skills.slice(), null, 'boss', { hp: B.hp, atk: B.atk, cd: B.cd, cd1: B.cd1, fix: 1, name: msBossName(s, D.i), msb: spec }];
      out.push(D.i >= 2 ? [boss] : [boss, m(1, 1)]);
    } else if (W > 3 && w === W - 2) out.push([mk(th[5], 2, D.cd.e), m(0, 1)]);
    else out.push(w % 2 ? [m(0, 0), m(1, 0), m(2, 1)] : [m(0, 0), m(1, 0)]);
  }
  return out;
}
/* 共用怪物 CD 系統：星辰守護戰（主線）、十二星域也依難度套用同一張 CD 表（MS_CDT，GM 在「怪物與 BOSS」調整）
   試煉塔依樓層每 20 層升一級（樓層已代表進度，不再依等級扣 CD）。tier 0～4 ＝ 初級～地獄級；小怪／菁英依表隨機 CD，後期關卡（Lv 5、15 以上）再 −1／−2（等級減免最低到 2）；同一波的首次 CD 由 staggerCd 錯開；
   BOSS 用表上的首次／普通 CD；高級以上的 BOSS 加上屬性技能（地獄級為毀滅重擊），技能 CD 到了取代該回合普通攻擊。原本的狂暴、護盾、階段機制照舊。 */
var CD_TIER = { story: [0, 1, 2, 3, 4, 4], isle: [1, 2, 3, 4] }; // 主線：新手～星空傳說；十二星域：普通～星座傳說
function twTier(n) { return Math.max(0, Math.min(4, Math.floor((n - 1) / 20))); } // 試煉塔：1～20F 初級、21～40F 中級、41～60F 高級、61～80F 超級、81～100F 地獄級
function cdTierWaves(waves, tier, el, lv, noCut) {
  var D = msDiff(tier), B = D.boss, cut = noCut ? 0 : enemyCdCut(enemyLevel(lv)), rr = function (a) { return a[0] + Math.floor(Math.random() * (a[1] - a[0] + 1)); };
  return waves.map(function (w) { return w.map(function (sp) {
    if (!Array.isArray(sp)) return sp; // 1-1 教學關的單位代號不處理
    var x = sp.slice(), ov = Object.assign({}, x[5] || {}), rank = x[1], boss = rank >= 3;
    while (x.length < 5) x.push(null);
    if (boss) { ov.cd = B.cd; ov.cd1 = B.cd1; }
    else if (!ov.cd) { var c0 = rr(rank === 2 ? D.cd.e : D.cd.m); ov.cd = Math.max(Math.min(2, c0), c0 - cut); ov.cdAuto = 1; } // 等級最多把 CD 減到 2，不會整波變成 CD 1
    ov.fix = 1;
    if (rank >= 4 && tier >= 2 && MS_ESK[el] && B.scd) ov.msb = { el: el, d: tier, sh: 0, rh: 0, rcd: 1, cd: B.cd, scd0: B.scd, scd: B.scd, sk: tier >= 4 ? 'smash' : el, conv: 0, ph: 1, guard: 0, lite: 1 };
    x[5] = ov; return x;
  }); });
}
function msShieldOn(u) { var m = u.msb; return m.sh > 0 && (m.d < 4 || m.ph >= 2); } // 地獄級從第二階段（70% 以下）開始有護盾
function msCut(u) { var m = u.msb; return (m.guard > 0 ? .5 : 1) * (!m.lite && m.d >= 4 && m.ph >= 2 && MS_TRAIT[m.el][1] === 'cut' ? MS_TRAIT[m.el][2] : 1); }
function msHaz(type, n, t) { // 在空格放異常珠，t 回合後消失
  var f = BT.foe; f.msHz = f.msHz || [];
  for (var c = 0, tries = 0; c < n && tries < 300; tries++) { var k = Math.floor(Math.random() * 30); if (!BT.hazards[k]) { BT.hazards[k] = type; f.msHz.push([k, type, t]); c++; } }
}
function msConv(u, n) { // 中級：攻擊後把 n 顆符石轉成自己的屬性珠
  var el = u.msb.el, cv = BT.board.map(function (o, k) { return o && o !== el && o !== 'heal' ? k : -1; }).filter(function (k) { return k >= 0; });
  for (var c = 0; c < n && cv.length; c++) BT.board[cv.splice(Math.floor(Math.random() * cv.length), 1)[0]] = el;
  drawBoard(); return u.name + '把 ' + n + ' 顆符石變成' + ELEMENTS[el].name + '珠';
}
function msCast(u, i) {
  var m = u.msb, sk = m.sk === 'smash' ? ['毀滅重擊', 'hit', 2.5] : MS_ESK[m.sk], dmg = 0;
  msAlert(u.name + '・' + sk[0]); Sfx.foe(u, i, sk[1] === 'guard' ? 'guard' : 'skill');
  if (sk[1] === 'hit') dmg = foeStrike(u, i, Math.round(unitAttack(u) * sk[2]));
  else if (sk[1] === 'heal') enemyHeal(u, u.max * sk[2]);
  else if (sk[1] === 'guard') m.guard = sk[3];
  else msHaz(sk[1], sk[2], sk[3]);
  drawBoard();
  return { dmg: dmg, n: u.name + '發動「' + sk[0] + '」' };
}
function msTrait(u) {
  var t = MS_TRAIT[u.msb.el];
  if (t[1] === 'heal') enemyHeal(u, u.max * t[2]); else if (t[1] !== 'cut') msHaz(t[1], t[2], 1);
  return t[0];
}
function msTick(f) {
  (f.msHz || []).forEach(function (h) { if (--h[2] <= 0 && BT.hazards[h[0]] === h[1]) delete BT.hazards[h[0]]; });
  f.msHz = (f.msHz || []).filter(function (h) { return h[2] > 0; });
  (f.units || []).forEach(function (u) {
    var m = u.msb; if (!m || u.hp <= 0) return;
    if (m.guard > 0) m.guard--;
    if (m.lite) return;
    var g = u.hp / u.max, ph = m.d >= 4 ? (g <= .2 ? 4 : g <= .4 ? 3 : g <= .7 ? 2 : 1) : m.rh && g <= m.rh / 100 ? 2 : 1;
    var jumped = m.ph < ph;
    while (m.ph < ph) { // 階段只會往前，不會因回血退回；狂暴只觸發一次，倍率不疊加
      m.ph++;
      var cd = u.cd0, note;
      if (m.d >= 4) {
        if (m.ph === 2) { cd = Math.max(1, m.cd - 1); note = msTrait(u) + '・' + m.sh + ' Combo 護盾'; }
        if (m.ph === 3) { u.msAtkX = 1.5; note = '龍帝怒吼・攻擊 ×1.5'; }
        if (m.ph === 4) { cd = m.rcd; u.msAtkX = 1.8; note = '毀滅狂暴・攻擊 ×1.8・CD ' + m.rcd; Sfx.rage(); }
      } else { cd = m.rcd; u.msAtkX = 1.5; note = '狂暴・攻擊 ×1.5・CD ' + m.rcd; Sfx.rage(); }
      if (cd < u.cd0) { u.cd0 = cd; u.cd = Math.min(u.cd, cd); }
      msAlert(u.name + '・' + note); f.note = note;
    }
    if (!jumped && m.d >= 4 && m.ph >= 2 && f.age % 3 === 0) f.note = msTrait(u); // 切換階段那回合已放過特性，不重複
  });
}
function msAlert(txt) { // 階段切換／技能的警告字幕
  var st = $('cgStage'); if (!st) return;
  var a = document.createElement('div'); a.className = 'ms-alert'; a.textContent = '⚠ ' + txt; st.appendChild(a);
  stageShake(6); setTimeout(function () { a.remove(); }, 1800);
}
function msWarn(panel) { // 下回合會攻擊或技能蓄力中的怪物警告
  var w = panel.querySelector('.ms-warn'), live = enemies().filter(function (u) { return u.hp > 0; }), txt = '';
  var ch = live.filter(function (u) { return u.msb && u.msb.scd0 && u.msb.scd === 1; })[0], soon = live.filter(function (u) { return u.cd === 1; });
  if (ch) txt = '⚠ ' + ch.name + '正在蓄力「' + (ch.msb.sk === 'smash' ? '毀滅重擊（攻擊 ×2.5）' : MS_ESK[ch.msb.sk][0]) + '」';
  else if (soon.length && live.length > 1) txt = '⚠ ' + soon.sort(function (a, b) { return unitAttack(b) - unitAttack(a); })[0].name + '即將發動攻擊，建議優先擊倒！';
  if (!txt) { if (w) w.remove(); return; }
  if (!w) { w = document.createElement('div'); w.className = 'ms-warn'; panel.appendChild(w); }
  w.textContent = txt;
}
function msDesc(u) { // BOSS 登場與敵人面板上的機制說明
  var m = u && u.msb; if (!m) return '';
  var a = ['攻擊 CD ' + m.cd];
  if (m.conv) a.push('攻擊後把 ' + m.conv + ' 顆符石變成' + ELEMENTS[m.el].name + '珠');
  if (m.sh) a.push(m.sh + ' Combo 護盾' + (m.d >= 4 ? '（70% 以下）' : ''));
  if (m.sk) a.push((m.sk === 'smash' ? '毀滅重擊：蓄力後攻擊 ×2.5' : MS_ESK[m.sk][0] + '：' + MS_ESK[m.sk][4]) + '（技能 CD ' + m.scd0 + '）');
  if (m.lite) return a.join('・');
  if (m.d >= 4) a.push('70% ' + MS_TRAIT[m.el][0] + '・40% 攻擊 ×1.5・20% 攻擊 ×1.8、CD ' + m.rcd);
  else if (m.rh) a.push('生命 ' + m.rh + '% 以下狂暴：攻擊 ×1.5、CD ' + m.rcd);
  return a.join('・');
}
CG.msGo = function (k, i) {
  if (BT) return;
  var s = msStage(k), D = msDiff(i), now = msNow(), tp = teamPower(activeTeam());
  document.querySelectorAll('.cg-modal').forEach(function (m) { m.remove(); });
  if (!msOpen(s, now.dow)) return A.toast('這個關卡今天沒有開放');
  if ((msDay()[k] || 0) >= msLim()) return A.toast('今天這個關卡的挑戰次數已經用完了，明天 00:00 重置');
  if (tp < D.pw) return powerGate({ min: D.pw, rec: Math.round(D.pw * 1.3) }, tp);
  var th = TW_TH[MS_TH[s.el]];
  startBattle({ name: s.name + '・' + D.name, ms: k, bg: 'bt-el-' + s.el, el: s.el, lv: isleLvOf(D.pw), hpX: D.hp / 100, atkX: D.atk / 100, waves: msWaves(s, D), squad: th[0] + '魔物',
    onWin: function (res) { msWin(s, D, res); },
    next: function () { return (msDay()[k] || 0) < msLim() && msOpen(s, msNow().dow) ? { label: '再挑戰一次', go: function () { CG.msGo(k, i); } } : null; } });
};
function msRoll(s, D, day) { // 本機模式的掉落（雲端模式由雲端決定）
  var x = msDbl(day), out = [{ k: s.drop, n: (D.lo + Math.floor(Math.random() * (D.hi - D.lo + 1))) * x }];
  if (s.trial && Math.random() < D.heart) out.push({ k: 'eh_' + s.el, n: x });
  return out.filter(function (d) { return d.n > 0; });
}
function msGive(list) { list.forEach(function (d) { if (ITEMS[d.k] && d.n > 0) addItem(d.k, Math.min(999, Math.round(d.n))); }); }
function msWin(s, D, res) {
  var now = msNow(), u = msDay(), fk = s.k + '|' + D.i;
  u[s.k] = (u[s.k] || 0) + 1;
  if (s.trial) { S.prog.etrial = S.prog.etrial || {}; S.prog.etrial[s.el] = (S.prog.etrial[s.el] || 0) + 1; } else S.prog.matStages[s.el] = (S.prog.matStages[s.el] || 0) + 1;
  if (!s.trial && Math.random() < .3) { var ex = exDrop(s.el, false); if (ex) res.rewards.push(ex); } // 角色專屬素材
  if (cloudOn()) {
    res.rewards.push('素材（雲端確認後放進背包）');
    setTimeout(function () { // 等這場戰鬥的金幣記進錢包後再送出
      cloudTx('matClear', { k: s.k, d: D.i }).then(function (j) {
        if (!j.dup) msGive(j.drops || []);
        if (j.used != null) msDay()[s.k] = j.used;
        if (j.first) msFirst()[fk] = 1;
        save();
        A.toast(j.dup ? '已同步素材關卡紀錄' : '💎 ' + s.name + '・' + D.name + ' 獲得：' + msDropTxt(j.drops || []) + (j.first && (j.first[0] || j.first[1]) ? '・首通獎勵 ' + msRwTxt(j.first) : ''));
        if (S.page === 'mats' && !BT) render();
      }).catch(function (e) { u[s.k] = Math.max(0, (u[s.k] || 1) - 1); save(); A.toast('⚠️ 素材沒有發放：' + e.message); });
    }, 0);
    return;
  }
  var drops = msRoll(s, D, now.day); msGive(drops); res.rewards.push(msDropTxt(drops));
  if (!msFirst()[fk]) { msFirst()[fk] = 1; if (D.first[0]) A.coin.add(D.first[0]); if (D.first[1]) A.wallet.add('starGem', D.first[1]); if (D.first[0] || D.first[1]) res.rewards.push('首通獎勵 ' + msRwTxt(D.first)); }
}
CG.matstBase = function () { // GM 管理中心：素材關卡的原始設定（不含 GM 覆寫）
  var keep = MSC; MSC = {};
  try {
    var st = {}; ['m', 't'].forEach(function (t) { EKEYS.forEach(function (e) { var s = msStage(t + '_' + e); st[s.k] = { name: s.name, day: s.day, skills: s.skills, drop: ITEMS[s.drop].zh, el: ELEMENTS[e].name }; }); });
    return { diff: MS_DIFF.map(function (_, i) { return msDiff(i); }), st: st, lim: MS_LIM, wk: MS_WK.slice(), skills: FOREST_SKILLS.slice(), heartName: EKEYS.map(function (e) { return ITEMS['eh_' + e].zh; }), bname: MS_BNAME, esk: MS_ESK, trait: MS_TRAIT };
  } finally { MSC = keep; }
};

/* ---------- 收藏 ---------- */
function pgCol() {
  var owned = {}; S.cards.forEach(function (c) { owned[c.cid] = true; });
  var sup = S.support.map(function (u) { var c = findInst(u); return c ? cardDef(c.cid).zh : ''; }).filter(Boolean);
  return head('我的收藏') + '<div class="cg-body"><div class="cg-panel">' +
    '<div class="cg-stats"><span>收藏率 <b>' + Object.keys(owned).length + ' / ' + CARDS.length + '</b></span><span>試煉塔 <b>' + S.prog.tower + 'F</b></span>' +
    '<span>召喚次數 <b>' + S.inv.hist.length + '</b></span></div>' +
    '<h3>英文學習支援隊（最多 3 張，僅用於練習及遊戲模式）</h3>' +
    (sup.length ? '<p>' + sup.join('、') + '</p>' : '<p>尚未設定。到我的卡牌點選卡片加入。</p>') +
    '<p class="info">支援效果：智慧之書（額外提示）、時間魔法（增加答題時間）、星光護盾（保護連勝）、月光祝福（學習經驗加成）。正式檢測與認證不適用。</p></div></div>';
}

/* ---------- 轉珠戰鬥 ---------- */
CG.battle = function (isle, idx) {
  if (BT) return;
  var m = isleOf(isle); if (!m) return;
  var k = isleIdx(isle), s = isleStage(isle, idx), d = s.d, D = ISLE_DIFF[d];
  if (!isleOpen(k)) return A.toast('這個星域尚未解鎖');
  if (!isleDiffOpen(isle, d)) return A.toast('這個難度尚未解鎖');
  if (!s.open) return A.toast('請先通過上一關');
  var tp = teamPower(activeTeam());
  if (tp < s.min && !s.stars) return powerGate({ min: s.min, rec: s.rec }, tp); // 已通關的關卡可以重新挑戰拿三星
  startBattle({ name: (k + 1) + '-' + (idx + 1) + ' ' + s.name + (d ? '・' + D[0] : ''), isle: isle, bg: ISLE_BG[isle], el: m[3], lv: s.lv, boss: s.boss, elite: s.elite,
    hpX: D[2], atkX: D[3], shieldN: D[4], moveT: D[5], isleDiff: d,
    waves: cdTierWaves(isleWaves(isle, idx), CD_TIER.isle[d] != null ? CD_TIER.isle[d] : 1, m[3], s.lv), squad: m[2] + '魔物', goals: s.goals, onWin: function (res) {
    var arr = isleArr(isle, d, true), was = Number(arr[idx]) || 0;
    arr[idx] = Math.max(was, res.stars); // 星數以歷史最佳為準
    if (!was) {
      var fc = ttBoost(s.fc, 'clearCoin'); A.coin.add(fc); res.rewards.push('首通 金幣 ×' + fmt(fc));
      s.gifts.forEach(function (g) { res.rewards.push('首通 ' + isleGift(g[0], g[1], m[3], isle)); });
    } else { var rc = ttBoost(s.rc, 'clearCoin'); A.coin.add(rc); res.rewards.push('重複通關 金幣 ×' + fmt(rc)); }
    // 專屬素材：一般關 40%、菁英關 60%；BOSS 關必掉 BOSS 專屬素材＋一個關卡專屬素材
    var r1 = (s.boss || Math.random() < (idx >= 6 ? .6 : .4)) && exDrop(m[3], false); if (r1) res.rewards.push(r1);
    var r2 = s.boss && exDrop(m[3], true); if (r2) res.rewards.push(r2);
    isleSel = idx < 9 ? idx + 1 : idx;
  }, next: function () { return idx < 9 && isleStage(isle, idx + 1, d).open ? { label: '下一關', go: function () { CG.battle(isle, idx + 1); } } : null; } });
};
var BT = null;
var CHAR_DROP = CGD.CHAR_DROP;
function mergeDrop() { // 隊伍被動加成＋主動技＋隊長天降加成
  var b = {};
  BT.members.forEach(function (c) { if (!c) return; var w = CHAR_DROP[cardDef(c.cid).zh]; if (w) Object.keys(w).forEach(function (k) { b[k] = (b[k] || 0) + w[k]; }); });
  if (live(0) && BT.leadEl && BCFG.skyLead) b[BT.leadEl] = (b[BT.leadEl] || 0) + BCFG.skyLead;
  return b;
}
function skyAssistP() {
  if (Sfx.get('extraSky') === false) return 0; // 暫停選單可關閉天降輔助
  var m = 1;
  BT.members.forEach(function (c) { if (c && cardDef(c.cid).zh === '星光精靈') m += .3; });
  return Math.min(1, (BCFG.skyAssist + BCFG.skyEvent) * m * (BCFG.diffSky[diffIdx()] || 1));
}
function skyFill(pos, rates, assist) { // 天降補珠：有機率生成「剛好連成三消」的符石（真的產生消除，不是假 Combo）
  if (assist > 0) {
    var b = BT.board, cand = {}, v;
    v = b[pos + 6]; if (v && v === b[pos + 12]) cand[v] = 1;                       // 下面兩顆相同 → 垂直三消
    if (pos % 6 >= 2) { v = b[pos - 1]; if (v && v === b[pos - 2]) cand[v] = 1; }   // 左邊兩顆相同
    if (pos % 6 >= 1 && pos % 6 <= 4) { v = b[pos - 1]; if (v && v === b[pos + 1]) cand[v] = 1; } // 左右夾一顆
    if (pos % 6 <= 3) { v = b[pos + 1]; if (v && v === b[pos + 2]) cand[ v] = 1; }  // 右邊兩顆相同（已存在的珠）
    var c = Object.keys(cand);
    if (c.length && Math.random() < assist) return c[Math.floor(Math.random() * c.length)];
  }
  return ORBS[weightedIndex(rates)];
}
var GRADES = ['', '普通', 'Good', 'Nice', 'Great', 'Excellent', 'Amazing', 'Fantastic', 'Perfect', 'Legendary', '超級連擊'];
function weightedIndex(weights) {
  var roll = Math.random() * 100;
  for (var i = 0; i < weights.length - 1; i++) {
    roll -= weights[i]; if (roll < 0) return i;
  }
  return weights.length - 1;
}
// 同屬性取最高值，其他未加成符石按原權重分攤。
function dropRates(boost) {
  var free = 0, added = 0;
  ORBS.forEach(function (o,i) { if (boost[o]) added += boost[o]; else free += BCFG.dropW[i]; });
  if (!added) return BCFG.dropW;
  var used = Math.min(free, added);
  return ORBS.map(function (o,i) {
    return boost[o] ? BCFG.dropW[i] + boost[o] * used / added : BCFG.dropW[i] * (1 - used / free);
  });
}
function countGroups(hit) {
  var remaining = new Set(Object.keys(hit).map(Number)), groups = 0;
  remaining.forEach(function (start) {
    groups++;
    var stack = [start]; remaining.delete(start);
    while (stack.length) {
      var i = stack.pop(), near = [i - 6, i + 6];
      if (i % 6) near.push(i - 1);
      if (i % 6 < 5) near.push(i + 1);
      near.forEach(function (j) {
        if (hit[j] === hit[i] && remaining.delete(j)) stack.push(j);
      });
    }
  });
  return groups;
}
/* 找出這一輪消珠的每一組，回傳 [{ el 屬性, n 顆數, cells 位置, shape 形狀, aoe 是否群攻 }]（傷害依「每組 0.25 + 0.25×顆數」計算） */
function matchGroups(hit) { // hit 只有真的連成一線的珠子，所以只是剛好相鄰、沒有消除的不會算進來；交會的珠子只算一次
  var seen = {}, out = [];
  Object.keys(hit).forEach(function (start) {
    if (seen[start]) return;
    var el = hit[start], cells = [], stack = [+start]; seen[start] = 1;
    while (stack.length) {
      var i = stack.pop(); cells.push(i);
      var near = [i - 6, i + 6];
      if (i % 6) near.push(i - 1);
      if (i % 6 < 5) near.push(i + 1);
      near.forEach(function (j) { if (hit[j] === el && !seen[j]) { seen[j] = 1; stack.push(j); } });
    }
    out.push({ el: el, n: cells.length, cells: cells, shape: groupShape(cells), aoe: el !== 'heal' && cells.length >= 5 });
  });
  return out;
}
/* 一組消珠的形狀：row 橫排、col 直排、cross 十字、T、L、square 九宮格、block 其他。只有角色技能指定時才有額外效果（fx.shape） */
function groupShape(cells) {
  var on = {}, best = 0, sq = false; cells.forEach(function (i) { on[i] = 1; });
  var arm = function (i, dc, dr) { var c = i % 6 + dc, r = Math.floor(i / 6) + dr, n = 0; while (c >= 0 && c < 6 && r >= 0 && r < 5 && on[r * 6 + c]) { n++; c += dc; r += dr; } return n; };
  cells.forEach(function (i) {
    if (i % 6 < 4 && i < 18 && [0, 1, 2, 6, 7, 8, 12, 13, 14].every(function (k) { return on[i + k]; })) sq = true;
    var a = [arm(i, -1, 0), arm(i, 1, 0), arm(i, 0, -1), arm(i, 0, 1)];
    if (a[0] + a[1] >= 2 && a[2] + a[3] >= 2) best = Math.max(best, a.filter(Boolean).length);
  });
  if (sq) return 'square';
  if (best) return best === 4 ? 'cross' : best === 3 ? 'T' : 'L';
  var r0 = Math.floor(cells[0] / 6), c0 = cells[0] % 6;
  return cells.every(function (i) { return Math.floor(i / 6) === r0; }) ? 'row' : cells.every(function (i) { return i % 6 === c0; }) ? 'col' : 'block';
}
/* 戰鬥速度：1/2/3 倍速、4=簡易（只有光束＋數字）、0=關閉動畫（直接顯示結果） */
var BSPD_LABEL = { 1: '×1', 2: '×2', 3: '×3', 4: '簡易', 0: '關閉' };
var BSPD_CYCLE = [1, 2, 3, 4, 0];
function bSpd() { var v = Sfx.get('bspd'); return v == null ? 1 : +v; }
function bMs(ms) { var s = bSpd(); return s === 0 ? 40 : s === 4 ? Math.max(30, ms * .45) : Math.max(40, ms / s); }
CG.battleSpeed = function () {
  var nx = BSPD_CYCLE[(BSPD_CYCLE.indexOf(bSpd()) + 1) % BSPD_CYCLE.length];
  Sfx.set('bspd', nx);
  var btn = $('cgSpd'); if (btn) btn.textContent = BSPD_LABEL[nx];
  if (BT) $('cgMsg').textContent = '動畫速度：' + BSPD_LABEL[nx];
};
function centerOf(node) { var r = node && node.getBoundingClientRect ? node.getBoundingClientRect() : null; return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }
function stageScale() { return Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1; }
function foeHitPos(node) { var r = node && node.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height * .3 } : null; } // 數字從敵人上半身往上飄，不蓋到血條和 CD
function dmgFloat(pos, dmg, el, m) { // dmg：實際扣掉的生命；m：屬性倍率
  if (!pos) return;
  var f = document.createElement('div'), k = Math.max(.5, stageScale());
  f.className = 'cg-float atk-num' + (el ? ' el-' + el : '') + (dmg > 0 && m > 1 ? ' weak' : dmg > 0 && m < 1 ? ' resist' : '');
  f.innerHTML = dmg > 0 ? (m > 1 ? '<small>弱點！</small>' : m < 1 ? '<small>抵抗</small>' : '') + '−' + fmt(Math.round(dmg)) : '抵擋';
  f.style.fontSize = Math.round((m > 1 ? 36 : m < 1 ? 27 : 32) * k) + 'px';
  f.style.left = (pos.x + (Math.random() * 24 - 12) * k) + 'px';
  f.style.top = (pos.y - Math.random() * 24 * k) + 'px';
  document.body.appendChild(f); setTimeout(function () { f.remove(); }, 950);
}
function fxCalm() { return bSpd() === 0 || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
function hitFlash(t) { // 敵人被打中：閃白光
  if (!BT || !t || fxCalm() || !t.animate) return;
  t.animate([{ filter: 'brightness(2.6) saturate(.3)' }, { filter: 'none' }], { duration: 220, easing: 'ease-out' });
}
function foeHitFx(t, el, aoe) { // 命中光圈：單體集中一點，全體是同時展開的大光環
  if (!t || fxCalm()) return;
  var d = document.createElement('i'); d.className = 'foe-hit el-' + el + (aoe ? ' aoe' : ''); t.appendChild(d); setTimeout(function () { d.remove(); }, 520);
}
function stageShake(power) { // 大傷害：整個戰鬥畫面震動（用 translate，不影響 fitStage 的縮放 transform）
  var st = $('cgStage'); if (!st || fxCalm() || !st.animate) return;
  var p = power || 8;
  st.animate([{ translate: '0 0' }, { translate: -p + 'px ' + p / 2 + 'px' }, { translate: p * .8 + 'px ' + -p * .6 + 'px' }, { translate: -p / 2 + 'px ' + p / 3 + 'px' }, { translate: '0 0' }], { duration: 340, easing: 'ease-out' });
}
function orbSrc(o) { var g = 'gem-' + (o === 'heal' ? 'heart' : o) + '.png'; return BA.bad[g] ? 'assets/cg/orb-' + o + '.png' : BA_DIR + g; } // 還沒預載完也直接用正式寶石圖，讀取失敗才用舊圖
function festCast(i, d, list, before) {
  var card = $('cgTeam') && $('cgTeam').children[i];
  if (fxCalm()) return orbConvFx(list);
  if (card) { card.classList.add('casting', 'elc-' + d.el); setTimeout(function () { card.classList.remove('casting', 'elc-' + d.el); }, 1400); }
  var st = $('cgStage'), ov = document.createElement('div');
  ov.className = 'ny-cast'; ov.style.setProperty('--ec', ELEMENTS[d.el].color);
  var fw = ''; for (var k = 0; k < 7; k++) fw += '<i class="fw" style="--x:' + (8 + Math.random() * 84) + '%;--y:' + (6 + Math.random() * 46) + '%;--d:' + (k * 110) + 'ms"></i>';
  ov.innerHTML = fw + '<img src="' + d.art + '" alt=""><b>' + esc(d.skill.name) + '</b>';
  if (st) st.appendChild(ov);
  setTimeout(function () { ov.remove(); }, 1900);
  // 盤面先顯示原本的珠，再一顆一顆翻成新屬性
  BT.casting = true;
  list.forEach(function (idx) { var o = document.querySelector('#cgBoard .cg-orb[data-i="' + idx + '"] img'); if (o) o.src = orbSrc(before[idx]); });
  list.forEach(function (idx, k) {
    setTimeout(function () {
      if (!BT) return;
      var n = document.querySelector('#cgBoard .cg-orb[data-i="' + idx + '"]'); if (!n) return;
      var im = n.querySelector('img'); if (im) im.src = orbSrc(BT.board[idx]);
      n.classList.add('conv'); setTimeout(function () { n.classList.remove('conv'); }, 800);
    }, 900 + k * 45);
  });
  setTimeout(function () { if (BT) BT.casting = false; }, 900 + list.length * 45 + 200);
}
function orbConvFx(list) { // 技能轉珠：被轉換的珠子翻轉並發出屬性光
  if (!list || !list.length || fxCalm()) return;
  list.forEach(function (i, k) {
    var o = document.querySelector('#cgBoard .cg-orb[data-i="' + i + '"]'); if (!o) return;
    o.style.animationDelay = (k * 35) + 'ms'; o.classList.add('conv');
    setTimeout(function () { o.classList.remove('conv'); o.style.animationDelay = ''; }, 900 + k * 35);
  });
}
function moveSeconds() {
  var s = (BT.opt.moveT || BCFG.diffTime[diffIdx()] || 8) + (live(0) && curRar(BT.members[0]) === 'SSR' && !cardDef(BT.members[0].cid).fest ? 1 : 0) + (live(0) ? BT.leadTime || 0 : 0) + (BT.bond ? BT.bond.time : 0) + BT.timeBonus + (BT.quizTime || 0) + (BT.opt.practice ? 5 : 0);
  if (BT.tt && BT.tt.time) s += BT.tt.time; // 稱號：轉珠時間
  if (BT.foe && hasPower('縮時')) s -= 3;
  if (BT.foe && BT.foe.units) mechVal('time').forEach(function (t) { s -= t; }); // 星座守護魔王縮短轉珠時間
  if (BT.foe && hasPower('時空逆流') && BT.foe.units[0] && BT.foe.units[0].hp <= BT.foe.units[0].max * .7) s -= 2; // 水瓶座魔王第二階段起
  return Math.max(3, s);
}
function showCombo(n, extra, study) {
  var label = n ? n + ' Combo · ×' + COMBO_MULT(n).toFixed(2) + '<small>' + GRADES[Math.min(n,10)] + '</small>' : '';
  if (extra || study) label += '<small>' + (extra ? '天降 +' + extra : '') + (study ? ' 答題 +' + study : '') + '</small>';
  var box = $('cgCombo'); box.innerHTML = label;
  box.classList.toggle('c5', n >= 5); box.classList.toggle('c8', n >= 8);
  if (n && !fxCalm()) { box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); } // 每多 1 Combo 跳一下
}
var QUIZ = CGD.QUIZ;
var TIPS = ['消除 3 顆以上相同顏色的魔法珠，來發動隊伍的攻擊吧！', '連續消除可以累積 Combo，傷害會越來越高！', '屬性相剋：火剋木、木剋水、水剋火，光暗互剋。', '答對英文挑戰可以回復生命並縮短技能冷卻！', '頭像上的數字是攻擊 CD：變成金色「攻」才會攻擊喔！', '點一下敵人就能鎖定！連 3～4 顆會優先打牠，連成 5 顆以上打全部敵人。'];
var SK_ICON = { fire: 'skill-fire.png', wood: 'skill-leaf.png', dark: 'skill-moon.png', water: 'badge-water.png', light: 'badge-light.png' };
function fitStage() {
  var st = $('cgStage'); if (!st) return;
  var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  st.style.transform = 'scale(' + s + ')';
  st.style.left = (window.innerWidth - 1920 * s) / 2 + 'px'; st.style.top = (window.innerHeight - 1080 * s) / 2 + 'px';
}
window.addEventListener('resize', fitStage);
function battleVolume(key, label) {
  var value = Math.round(Sfx.get(key) * 100);
  return '<label>' + label + '<input type="range" min="0" max="100" data-volume="' + key + '" value="' + value + '"><output>' + value + '%</output></label>';
}
document.addEventListener('visibilitychange', function () {
  if (BT) BT.last=performance.now(); // 切到別的分頁時音樂怎麼處理，由 AM 決定
});
/* ======================================================================
   轉珠戰鬥 CD 規則（回合制）：每移動一次珠子算一回合
   - 攻擊 CD：角色攻擊後要等幾回合才能再攻擊；CD 0 = 就緒。與技能 CD 分開計算。
   - 就緒角色只有在自己屬性的珠子被消除時才攻擊；沒消到就保持就緒，不消耗 CD。
   - 攻擊目標：一組 3～4 顆打單體（鎖定的敵人優先，其次 CD 最短、再其次生命最少）；同一組 5 顆以上打全體，每隻都受完整傷害
   - 每一組消珠分開算傷害和範圍：兩組分開的 3 顆不會變成群攻；屬性、防禦、護盾每隻敵人各自計算
   - 回合結算：消珠→就緒角色攻擊並重設 CD→移除被擊倒的敵人→所有 CD −1→CD 0 的敵人由左到右攻擊→判定勝負
   ====================================================================== */
// 可調參數：之後調整數值只要改這張表
var ORB_CD = {
  roles: { // 角色定位：基礎攻擊 CD（回合）、傷害倍率
    atk:   { name: '攻擊型', cd: 2, mult: 1.0, note: '攻擊頻率高，傷害較低' },
    melee: { name: '近戰型', cd: 3, mult: 1.4, note: '攻擊頻率低，單次傷害高' },
    tank:  { name: '坦克型', cd: 3, mult: 0.8, note: '敵人優先攻擊坦克' },
    sup:   { name: '輔助型', cd: 4, mult: 0.6, note: '攻擊時回復全隊生命' }
  },
  jobs: { 法師: 'atk', 弓箭手: 'atk', 元素使: 'atk', 召喚師: 'atk', 騎士: 'melee', 戰士: 'melee', 刺客: 'melee', 守護者: 'tank', 祭司: 'sup', 學者: 'sup' },
  pet: 'sup',            // 白貓星寵的定位
  supHeal: 1.5,          // 輔助型攻擊時回復：回復力 × 1.5
  star: { from: 2, per: 1, min: 1 }, // 升星減 CD：2★ 為基準不減，之後每升一星減 1 回合（3★ −1、4★ −2…），最低 1；等級不影響 CD
  foes: { // 敵人類型：攻擊 CD、血量低於門檻時改用的 CD
    mob:   { name: '小怪', cd: 3, phases: [] },
    swift: { name: '迅捷型', cd: 2, phases: [] },
    heavy: { name: '重擊型', cd: 4, phases: [] },
    healer:{ name: '治療型', cd: 3, phases: [] },
    elite: { name: '精英怪', cd: 3, phases: [] },
    mini:  { name: '小 BOSS', cd: 4, phases: [[0.5, 3]] },
    boss:  { name: 'BOSS', cd: 4, phases: [[0.5, 3]], aoeBelow: 0.25 }
  },
  aoe: 0.5               // BOSS 範圍攻擊：主目標以外的成員各受 50% 傷害
};
function heroRole(c) {
  if (c.cid === 'pet') return ORB_CD.pet;
  return ORB_CD.jobs[cardDef(c.cid).job] || 'atk';
}
function heroCd(c, role) {
  var star = instStats(c).stars, r = ORB_CD.star, cut = Math.max(0, star - r.from) * r.per;
  return Math.max(r.min, ORB_CD.roles[role].cd - cut);
}
function foeType(u) {
  if (BT.opt.moss) return u.key === 'guard' ? 'mini' : 'mob';
  if (u.rank != null) return u.rank >= 4 ? 'boss' : u.rank === 3 ? 'mini' : u.rank === 2 ? 'elite' : 'mob';
  return BT.opt.boss ? 'boss' : BT.opt.elite ? 'elite' : 'mob';
}
// 統一敵人等級與回復規則；難度仍使用 GM 戰鬥設定的倍率。
var ENEMY_LEVEL = {
  mob: [1, 1, 1], swift: [.8, .7, .5], heavy: [1.5, 1.6, .5], healer: [1, .6, 2],
  elite: [2, 1.3, 1.2], mini: [4, 1.6, 1.5], boss: [8, 2, 2]
};
function enemyLevel(lv) { lv = Number(lv); return Number.isFinite(lv) ? Math.max(1, Math.floor(lv)) : 1; }
function enemyStats(lv, type, difficulty) {
  lv = enemyLevel(lv); var m = ENEMY_LEVEL[type] || ENEMY_LEVEL.mob;
  var dh = BCFG.diffHp[difficulty] || 1, da = BCFG.diffAtk[difficulty] || 1;
  return {hp:Math.max(1, Math.round(1000 * (1 + .25 * (lv - 1)) * m[0] * dh)),
    atk:Math.max(1, Math.round(100 * (1 + .15 * (lv - 1)) * m[1] * da)),
    rec:Math.max(1, Math.round(50 * (1 + .2 * (lv - 1)) * m[2]))};
}
function enemyCdCut(lv) { return lv >= 15 ? 2 : lv >= 5 ? 1 : 0; }
function foeCdOf(type, base, lv) { // 等級減 CD：小怪／菁英最多減到 2，小 BOSS、BOSS 可以到 1
  return Math.max(type === 'mini' || type === 'boss' ? 1 : Math.min(2, base), base - enemyCdCut(lv));
}
/* 每隻怪物自己的倒數：cdInit 初始 CD、cd0 攻擊週期、cd 目前剩餘；特殊技能是 msb.scd0／msb.scd（週期／剩餘），治療是 healCd0／healCd。
   staggerCd 只錯開「首次」倒數（三隻 CD 3 的小怪 → 3、1、2），之後各自照自己的週期走。taken：場上其他怪物已占用的倒數。 */
var CD_TYPE_W = { swift: -1, mob: 0, healer: .2, elite: .5, heavy: 1 }; // 越小越先出手
function cdFirst(u, v) { return u.rank === 2 ? Math.max(2, Math.min(4, v)) : Math.max(1, Math.min(3, v)); } // 首次倒數的範圍：小怪 1～3、菁英 2～4
function staggerCd(units, taken) {
  var auto = units.filter(function (u) { return !u.cdLock; }), n = auto.length;
  auto.forEach(function (u) { u.cdInit = u.cd = cdFirst(u, u.cd); });
  if (!n || units.length + (taken ? taken.length : 0) < 2) return;
  if (units.length > 1 && units.every(function (u) { return u.cd0 <= 1; })) auto.forEach(function (u, i) { if (i || n < units.length) u.cd0 = 2; }); // 不讓整波都是每回合攻擊
  var used = (taken || []).concat(units.filter(function (u) { return u.cdLock; }).map(function (u) { return u.cd; }));
  var low = auto.every(function (u) { return u.rank === 2; }) ? 2 : 1, top = Math.max.apply(null, [n].concat(auto.map(function (u) { return cdFirst(u, u.cd0); }))), vals = [];
  for (var v = top; v >= low && vals.length < n; v--) if (used.indexOf(v) < 0) vals.unshift(v);
  for (v = top + 1; vals.length < n; v++) if (used.indexOf(v) < 0) vals.push(v);
  auto.map(function (u, i) { return { u: u, w: CD_TYPE_W[u.ftype] || 0, p: [2, 0, 1][i % 3] + 3 * Math.floor(i / 3) }; })
    .sort(function (a, b) { return a.w - b.w || a.p - b.p; })
    .forEach(function (x, i) { x.u.cdInit = x.u.cd = cdFirst(x.u, vals[i]); });
}
function prepareEnemy(u) {
  if (u.levelReady) return;
  u.id = 'e' + (BT.eid = (BT.eid || 0) + 1); // 這場戰鬥裡不重複，換波也不會沿用
  u.lv = enemyLevel(u.lv == null ? BT.opt.lv : u.lv);
  u.ftype = ORB_CD.foes[u.archetype] ? u.archetype : foeType(u);
  u.cdInit = u.cd0 = u.cd = foeCdOf(u.ftype, ORB_CD.foes[u.ftype].cd, u.lv);
  u.healCd0 = u.healCd = u.lv >= 10 ? 3 : 4;
  u.aoe = false; u.levelReady = true;
}
function foeCdText(type, lv) {
  var t = ORB_CD.foes[type], cd = foeCdOf(type, t.cd, enemyLevel(lv));
  return '每 ' + cd + ' 回合' + (t.phases.length ? '・半血後每 ' + Math.max(1, cd - 1) + ' 回合' : '') + (t.aoeBelow ? '・低於 25% 範圍攻擊' : '');
}
function enemies() { return BT.foe.units || [BT.foe]; }
function prepareEnemies() { enemies().forEach(prepareEnemy); }
function foePhase(u) {
  var t = ORB_CD.foes[u.ftype], ratio = u.hp / (u.max || u.hpM);
  if (u.fixCd) { if (t.aoeBelow && ratio < t.aoeBelow && !(u.msb && !u.msb.lite)) u.aoe = true; return; }
  var cd = foeCdOf(u.ftype, t.cd, u.lv);
  t.phases.forEach(function (p) { if (ratio < p[0]) cd = Math.min(cd, foeCdOf(u.ftype, p[1], u.lv)); });
  // 狂暴只會加速，不會因為治療恢復而解除。
  if (cd < u.cd0) { u.cd0 = cd; u.cd = Math.min(u.cd, cd); if (BT.foe.boss && !u._rage) { u._rage = 1; Sfx.rage(); } }
  if (t.aoeBelow && ratio < t.aoeBelow) u.aoe = true;
}
function enemyHeal(u, amount) {
  if (u.hp <= 0) return 0;
  var before = u.hp; u.hp = Math.min(u.max || u.hpM, u.hp + Math.max(0, Math.round(amount)));
  return u.hp - before;
}
function enemyRecoveryTurn() {
  enemies().forEach(function (u) {
    if (u.hp <= 0) return;
    var skills = u.skills || [];
    if (u.ftype !== 'healer' && !skills.includes('回血') && !skills.includes('群體治療')) return;
    u.healCd = Math.max(0, u.healCd - 1);
    if (u.healCd) return;
    u.healCd = u.healCd0;
    if (skills.includes('群體治療')) enemies().forEach(function (target) { enemyHeal(target, u.rec); });
    else enemyHeal(u, u.rec * 2);
  });
}
function ttAtkM(el, combo) { // 稱號攻擊倍率：只有消除該屬性珠、該屬性角色出手時才套用
  var t = BT && BT.tt; if (!t) return 1;
  var m = 1 + t.atk + (t.el[el] || 0), cm = 0;
  t.combo.forEach(function (c) { if (combo >= c[0]) cm += c[1]; });
  m *= 1 + cm;
  if (t.boss && (BT.opt.boss || (BT.foe && BT.foe.boss))) m *= 1 + t.boss;
  return m;
}
function initAttackClock() {
  BT.log = []; BT.barrier = 0; BT.target = 0; BT.rr = 0;
  BT.party = BT.members.map(function (c, i) {
    if (!c) return null;
    var d = cardDef(c.cid), stats = instStats(c), role = heroRole(c), cd = heroCd(c, role);
    var hm = 1, rm = 1; // 隊長技（同屬性生命/回復）＋元素族羈絆加成
    if (leaderMatches(d)) { hm *= BT.leadHp || 1; rm *= BT.leadRec || 1; }
    if (d.race === '元素族' && BT.bond) { hm *= 1 + BT.bond.hp; rm *= 1 + BT.bond.rec; }
    if (BT.tt) { hm *= 1 + BT.tt.hp; rm *= 1 + BT.tt.rec; } // 稱號：全隊生命／回復
    var hp = Math.round(stats.hp * hm);
    return { slot: i, name: d.zh, el: d.el, hp: hp, max: hp, atk: stats.atk, rec: Math.round(stats.rec * rm), role: role, acd0: cd, acd: 0, ab: starAb(stats.stars), kit: STAR_AB[role] };
  });
}
/* ---------- 星級能力：戰鬥效果 ---------- */
function abOn(role, k) { return BT.party.filter(function (p) { return p && p.hp > 0 && p.role === role && p.ab && p.ab[k]; }); } // 倒下的角色一律不生效
function starSum(role) { var L = abOn(role, 'p'), x = STAR_AB[role].p; return Math.min(x.cap, L.length * x.up); }
function starHealM() { return 1 + starSum('sup'); } // 輔助 3★：全隊獲得的治療
function starAwake(p) { return !!(p.ab.a && p.kit.a.every && BT.turn % p.kit.a.every === 0); }
function starAtkM(p, combo) { // 攻擊／近戰：自身消珠傷害（被動與覺醒相加，不連乘）
  var up = 0; if (!p.ab) return 1;
  if (p.role === 'atk' && p.ab.p && combo >= p.kit.p.combo) up += p.kit.p.up;
  if ((p.role === 'atk' || p.role === 'melee') && starAwake(p)) { up += p.kit.a.up; starFx(p, p.kit.a.n); }
  return 1 + up;
}
function starShield(n) { // 護盾累積；總量上限＝全隊最大生命的 40%
  var add = Math.max(0, Math.min(Math.round(n), Math.round(BT.hpM * STAR_AB.tank.s.cap) - BT.barrier)); BT.barrier += add; return add;
}
function starGuard() { abOn('tank', 's').forEach(function (p) { if (starShield(p.max * p.kit.s.v[p.ab.s - 1])) starFx(p, p.kit.s.n); }); } // 坦克 6★／8★
function starRain() { return abOn('sup', 's').reduce(function (n, p) { starFx(p, p.kit.s.n); return n + p.rec * p.kit.s.v[p.ab.s - 1]; }, 0); } // 輔助 6★／8★
function starAfterFoe() { // 敵人行動後：坦克與輔助的覺醒（每人每場 1 次）
  var out = []; if (BT.hp <= 0) return out;
  if (BT.hp < BT.hpM * STAR_AB.tank.a.below) { // 一次只用一位，留給下一次危急
    var t = abOn('tank', 'a').filter(function (p) { return !p.awk; })[0];
    if (t) { t.awk = 1; var add = starShield(t.max * t.kit.a.v), h = Math.min(t.max - t.hp, Math.round(t.max * t.kit.a.heal)); t.hp += h; BT.hp += h; starFx(t, t.kit.a.n); out.push(t.kit.a.n + '：護盾 +' + fmt(add) + '、回復 ' + fmt(h)); }
  }
  var down = BT.party.filter(function (p) { return p && p.hp <= 0; })[0], s = down && abOn('sup', 'a').filter(function (p) { return !p.awk; })[0];
  if (s) { s.awk = 1; down.hp = Math.round(down.max * s.kit.a.v); BT.hp += down.hp; starFx(s, s.kit.a.n); out.push(s.kit.a.n + '：' + down.name + ' 復活'); }
  return out;
}
async function starFollow(who, guards, wfb, atk) { // 攻擊／近戰 6★：消珠攻擊後的追擊；照樣套用屬性、護盾、減傷、反傷
  for (var i = 0; i < who.length; i++) {
    var p = who[i], lv = p.ab && p.hp > 0 && (p.role === 'atk' || p.role === 'melee') ? p.ab.s : 0; if (!lv) continue;
    var T = p.kit.s.aoe ? livingFoes() : [pickFoe()].filter(Boolean), sum = 0; if (!T.length) break;
    starFx(p, p.kit.s.n);
    T.forEach(function (u) {
      var g = guards[u.id], m = elMult(p.el, g ? g.el : u.el || BT.foe.el), node = foeNode(u), pos = foeHitPos(node);
      var n = hurtFoe(u, p.atk * p.kit.s.v[lv - 1] * m * (g ? g.cut * (p.el === 'fire' ? g.fire : 1) : 1));
      dmgFloat(pos, n, p.el, m); if (n) hitFlash(node); sum += n; atk.reflect += n * (g ? g.reflect : 0); if (u.hp <= 0) atk.killed = true; if (atk.hit.indexOf(u) < 0) atk.hit.push(u);
    });
    atk.total += sum; if (sum) logStrike(p.name + '・' + p.kit.s.n, false, T.length > 1 ? '敵方 ' + T.length + ' 隻' : T[0].name, sum);
    syncFoeHp(); updBars(); if (!await wfb(bMs(170))) return false;
  }
  return true;
}
function starFx(p, txt) { // 角色頭上的能力名稱
  var t = $('cgTeam'), at = t && centerOf(t.children[p.slot]); if (!at) return;
  var f = document.createElement('div'); f.className = 'cg-float star-ab'; f.textContent = '★ ' + txt.replace('星辰覺醒・', '覺醒・');
  f.style.left = at.x + 'px'; f.style.top = (at.y - 46) + 'px'; document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1100);
}
function live(i) { return BT.party[i] && BT.party[i].hp>0; }
function healParty(n) {
  n = Math.round(n * starHealM());
  BT.party.filter(function(p){return p && p.hp>0;}).sort(function(a,b){return a.hp/a.max-b.hp/b.max;}).forEach(function(p){
    var add = Math.min(n,p.max-p.hp); p.hp+=add; BT.hp+=add; n-=add;
  });
}
function hitParty(amount) {
  if (live(0) && BT.leadReduction) amount = Math.round(amount * (1 - BT.leadReduction));
  if (BT.tt && BT.tt.cut) amount = Math.round(amount * (1 - BT.tt.cut)); // 稱號：受到傷害降低
  var sg = starSum('tank'); if (sg) amount = Math.round(amount * (1 - sg)); // 坦克 3★
  var shield = Math.min(BT.barrier,amount);
  BT.barrier-=shield; amount-=shield;
  var dealt = 0;
  for (var k=0;k<BT.party.length && amount>0;k++) {
    var p = BT.party[(BT.target+k)%BT.party.length];
    if (!p || !p.hp) continue;
    var n = Math.min(amount,p.hp);
    p.hp-=n; BT.hp-=n; amount-=n; dealt+=n;
    if (!p.hp) { drawTeam(); drawSkills(); }
  }
  return dealt;
}
function foeNode(u) { return u && BT.foe.units ? document.querySelector('#cgStage .wave-unit[data-id="' + u.id + '"]:not(.vanish)') : document.querySelector('#cgStage .bs-boss'); }
function attackFX(from,to,damage) {
  if (!to) return;
  if (!Sfx.get('calm') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (from) from.animate([{filter:'brightness(2.8) drop-shadow(0 0 14px gold)'},{filter:'brightness(1)'}],380);
    to.animate([{translate:'-6px'},{translate:'6px'},{translate:'-4px'},{translate:'0px'}],260);
  }
  var rect=to.getBoundingClientRect(), pop=document.createElement('div');
  pop.className='cg-float rt-number'; pop.textContent=damage ? '−'+fmt(damage) : '抵擋';
  pop.style.left=(rect.left+rect.width*.36)+'px'; pop.style.top=(rect.top+rect.height*.25)+'px';
  document.body.appendChild(pop); setTimeout(function(){pop.remove();},900);
}
/* 回合攻擊演出：消到屬性珠的角色集氣 → 屬性彈幕飛向敵人 → 命中震動＋逐卡傷害數字。
   同屬性角色同時出手、不同屬性依序；scale 為護盾/封印等全域係數（0 時顯示「抵擋」）。 */
async function heroVolleys(vols, G, wfb) { // 回傳 { total 實際總傷害, killed 有沒有擊破, reflect 反彈量, hit 打到的敵人 }；戰鬥已結束回傳 null
  var team = $('cgTeam'), spd = bSpd(), simple = spd === 4, still = spd === 0 || simple || !team, div = spd || 1, out = { total: 0, killed: false, reflect: 0, hit: [] };
  for (var vi = 0; vi < vols.length; vi++) {
    var v = vols[vi], targets = v.aoe ? livingFoes() : [pickFoe()].filter(Boolean), shots = [], heroes = [];
    if (!targets.length) break; // 敵人已經全部倒下
    v.hits.forEach(function (h) { if (heroes.indexOf(h.i) < 0) heroes.push(h.i); });
    if (!still) {
      var ends = targets.map(function (u) { return centerOf(foeNode(u)); }).filter(Boolean);
      heroes.forEach(function (i, k) {
        var card = team.children[i], cp = centerOf(card); if (!cp) return;
        card.classList.add('casting', 'elc-' + v.el);
        var afx = (BT.members[i] ? cardDef(BT.members[i].cid).atkFx : null) || {}, nShots = v.aoe ? 1 : afx.n || 1;
        ends.forEach(function (tp) { for (var j = 0; j < nShots; j++) shots.push(heroShot(cp, tp, v.el, afx, (k * 70 + j * 90) / div, 340 / div)); });
      });
    }
    var ok = await wfb(spd === 0 ? 40 : simple ? 110 : (350 + heroes.length * 70) / div);
    shots.forEach(function (s) { s.remove(); });
    heroes.forEach(function (i) { var n = team && team.children[i]; if (n) n.classList.remove('casting', 'elc-' + v.el); });
    if (!ok) return null;
    var R = [], weak = false, hurt = false;
    v.hits.forEach(function (h) { // 每位角色 × 每一組消珠各結算一次；單體攻擊的目標倒下後，後面的攻擊自動換目標
      (v.aoe ? targets : [pickFoe()]).forEach(function (u) {
        if (!u || u.hp <= 0) return;
        var g = G[u.id], m = elMult(v.el, g.el), r = R.filter(function (x) { return x.u === u; })[0];
        if (!r) { var node = foeNode(u); R.push(r = { u: u, node: node, pos: foeHitPos(node), n: 0, m: m }); }
        var n = hurtFoe(u, h.dmg * (h.low && u.hp < (u.max || u.hpM) * h.low[0] ? 1 + h.low[1] : 1) * m * g.cut * (v.el === 'fire' ? g.fire : 1));
        r.n += n; out.total += n; out.reflect += n * g.reflect; if (u.hp <= 0) out.killed = true;
      });
    });
    R.forEach(function (r) {
      dmgFloat(r.pos, r.n, v.el, r.m); if (r.n) { hurt = true; weak = weak || r.m > 1; hitFlash(r.node); foeHitFx(r.node, v.el, v.aoe); }
      if (out.hit.indexOf(r.u) < 0) out.hit.push(r.u);
    });
    if (hurt) { if (v.aoe) Sfx.aoe(v.el, weak); else Sfx.atk(v.el, weak); }
    syncFoeHp(); updBars();
    if (!await wfb(bMs(170))) return null;
  }
  return out;
}
function heroShot(cp, tp, el, afx, delay, ms) {
  var shot = document.createElement('div');
  shot.className = 'atk-shot el-' + el + (afx.cls ? ' v-' + afx.cls : '') + (afx.img ? ' v-img' : '');
  if (afx.img) shot.style.backgroundImage = 'url(' + afx.img + ')'; // 角色專屬攻擊特效圖
  shot.style.left = cp.x + 'px'; shot.style.top = cp.y + 'px';
  document.body.appendChild(shot);
  shot.animate([
    { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 1, offset: .18 },
    { transform: 'translate(calc(-50% + ' + (tp.x - cp.x) + 'px), calc(-50% + ' + (tp.y - cp.y) + 'px)) scale(1)', opacity: 1 }
  ], { duration: ms, delay: delay, easing: 'cubic-bezier(.3,.4,.6,1)', fill: 'both' }).onfinish = function () { shot.remove(); };
  return shot;
}
/* 每隻敵人自己的護盾：回傳 [需要的 Combo, 沒達到時的傷害倍率]，沒有護盾回傳 null */
function foeShield(u) {
  var g = u.hp / u.max, n = BT.opt.shieldN || 5, sk = u.skills || [], has = function (k) { return sk.indexOf(k) >= 0; }, r = has('連擊盾') ? SHIELDS.森林守衛 : null;
  if (u.gbo && u.gbo.sh > 0) r = [u.gbo.sk.n, .5]; // 公會魔王的護盾技能
  if (bossMech(u).some(function (m) { return m.shield; })) r = mechActive(u).some(function (m) { return m.shield; }) ? [n, 0] : null;
  else if (has('連擊護盾') || has('夢海覺醒') || has('未來覺醒')) r = (has('連擊護盾') ? g <= .7 : g < .3) ? [n, 0] : null; // 守護魔王護盾：未達指定 Combo 傷害歸零
  if (u.msb && u.msb.sh) r = msShieldOn(u) ? [u.msb.sh, 0] : null; // 素材關卡 BOSS
  return r;
}
/* 每隻敵人這回合的減傷，在攻擊前算好，整回合不變。T：{ combo, by 各屬性消除顆數, heal 有沒有消心珠 } */
function foeGuard(u, T) {
  var sk = u.skills || [], has = function (k) { return sk.indexOf(k) >= 0; }, el = u.el || BT.foe.el, sh = foeShield(u), cut = 1 - (u.def || 0), rf = has('反傷') ? .15 : 0, need = 0;
  if (sh && T.combo < sh[0]) { need = sh[0]; cut *= sh[1]; }
  if (has('高防禦')) cut *= .5;
  if (has('夢境連結') && u.hp / u.max > .7) cut *= .6;
  mechActive(u).forEach(function (m) { if (m.cut) cut *= m.cut; if (m.need && !(m.need === 'heal' ? T.heal : T.by[m.need])) cut *= .5; rf += m.reflect || 0; }); // 星座守護魔王減傷／指定珠／反彈
  if (u.msb) cut *= msCut(u);
  if (has('屬性盾')) { // 消除敵人屬性的珠才能破盾；沒破盾傷害歸零
    if (!BT.foe.shieldDown && T.by[el]) { BT.foe.shieldDown = true; $('cgMsg').textContent = ELEMENTS[el].name + '屬性盾已解除！'; }
    if (!BT.foe.shieldDown) cut = 0;
  }
  if (has('回復盾') && !T.heal) cut *= .3; // 這回合沒消心珠，傷害打折
  if (u.key === 'guard' && BT.foe.stone) cut *= .5;
  if (BT.foe.english) cut = 0;
  return { el: el, cut: cut, fire: has('火盾') ? .5 : 1, reflect: rf, need: need };
}
/* 戰鬥階段：input 玩家操作 → match 消珠判定 → cascade 掉落連鎖 → attack 攻擊與回復 → enemy 敵人行動 → 回到 input 或 wave 換波 → over 結算。
   只有 input 可以轉珠、放技能、答題、換目標；moving 是舊名字，由這裡一起更新。 */
function setPhase(p, battle) { battle = battle || BT; if (!battle) return; battle.phase = p; battle.moving = p !== 'input'; }
/* 回復演出：隊伍血條上浮綠色 +n */
function healFx(n) {
  var pos = centerOf(document.querySelector('#cgStage .bs-hpbar.team'));
  if (!pos) return;
  var f = document.createElement('div');
  f.className = 'cg-float heal-num';
  f.textContent = '+' + fmt(n);
  f.style.left = pos.x + 'px'; f.style.top = (pos.y - 34) + 'px';
  document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1000);
}
function logStrike(who,enemy,target,n) {
  BT.log.unshift({turn:BT.turn,who:who,enemy:enemy,target:target,n:n});
  BT.log.length=Math.min(5,BT.log.length);
  $('attackLog').innerHTML=BT.log.map(function(e){
    return '<li class="'+(e.enemy?'hostile':'')+'"><time>T'+e.turn+'</time><span>'+esc(e.who)+' → '+esc(e.target)+'</span><b>'+fmt(e.n)+'</b></li>';
  }).join('');
}
function pickTarget() { // 坦克型優先承受攻擊，沒有坦克就輪流
  var tank = BT.party.findIndex(function (p) { return p && p.hp > 0 && p.role === 'tank'; });
  if (tank >= 0) return tank;
  for (var k = 0; k < BT.party.length; k++) {
    var i = (BT.rr + k) % BT.party.length;
    if (live(i)) { BT.rr = (i + 1) % BT.party.length; return i; }
  }
  return -1;
}
function foeStrike(u, i, base) {
  var t = pickTarget(); if (t < 0) return 0;
  BT.target = t;
  orbAnimIn(foeNode(u)); Sfx.foe(u, i, u.aoe ? 'big' : '');
  var n = hitParty(base), total = n;
  logStrike(u.name, true, BT.party[t].name, n);
  attackFX(foeNode(u), $('cgTeam').children[t], n);
  if (u.aoe) BT.party.forEach(function (p, k) {
    if (k === t || !p || !p.hp) return;
    BT.target = k; var m = hitParty(Math.round(base * ORB_CD.aoe)); total += m;
    attackFX(null, $('cgTeam').children[k], m);
  });
  if (u.key === 'bat' || (u.skills || []).includes('吸血')) enemyHeal(u, Math.min(total * .2, u.rec * 2));
  return total;
}
function tickHeroes() { BT.party.forEach(function (p) { if (p) p.acd = Math.max(0, p.acd - 1); }); }
// 一般關卡與森林波次的敵人回合（1-1 苔石守衛另見 mossTurn）
function enemyTurn() {
  prepareEnemies();
  var list = enemies().filter(function (u) { return u.hp > 0; }), dmg = 0, aoe = false;
  list = list.filter(function (u) { if (!u.fresh) return true; u.fresh = false; return false; }); // 本回合才登場的怪物不倒數
  list.forEach(function (u) { foePhase(u); u.cd = Math.max(0, u.cd - 1); });
  var cast = [];
  list.forEach(function (u, i) {
    if (BT.hp <= 0) return;
    var m = u.msb;
    if (m && m.scd0) { m.scd = Math.max(0, m.scd - 1); if (!m.scd) { m.scd = m.scd0; u.cd = u.cd0; var r = msCast(u, i); dmg += r.dmg; cast.push(r.n); return; } } // 特殊技能取代本回合普通攻擊，避免沒預警的雙重傷害
    if (u.cd) return;
    u.cd = u.cd0; aoe = aoe || u.aoe;
    dmg += foeStrike(u, i, u.skills ? unitAttack(u) : u.atk);
    if (m && m.conv) cast.push(msConv(u, m.conv));
  });
  if (BT.hp > 0) enemyRecoveryTurn();
  if (BT.opt.waves) showWave();
  if (dmg) Sfx.play('hurt');
  return cast.concat(dmg ? ['敵人攻擊' + (aoe ? '（範圍）' : '') + ' −' + fmt(dmg) + ' HP'] : []).join('・');
}
function paintClocks() {
  var nearest=Infinity;
  BT.party.forEach(function(p,i){
    if (!p) return;
    var node=$('cgTeam').children[i];
    node.style.setProperty('--charge',p.hp ? (p.acd ? 1-p.acd/p.acd0 : 1)*360+'deg':'0deg');
    node.style.setProperty('--health',100*p.hp/p.max+'%');
    node.querySelector('.rt-hp').textContent=p.hp ? fmt(p.hp) : '倒下';
  });
  enemies().forEach(function(u){
    if (!u.hp || u.cd == null) return;
    nearest=Math.min(u.cd,nearest);
    var node=foeNode(u); if (!node) return;
    var meter=node.querySelector('.foe-cd'), lv=Math.max(1,Math.min(4,u.cd)); // CD 1 紅、2 橘、3 藍、4 以上綠
    if (!meter) {meter=document.createElement('div'); node.appendChild(meter);}
    meter.className='foe-cd c'+lv; meter.style.setProperty('--cc', CD_COLOR[lv]);
    var tag=(u.aoe?'範圍':'')+(u.msb&&u.msb.scd0?(u.aoe?'・':'')+'技能 '+u.msb.scd:'');
    meter.innerHTML='<b>'+u.cd+'</b><span>'+(u.cd<=1?'下回合攻擊':'回合後攻擊')+(tag?'<em>'+tag+'</em>':'')+'</span>';
    meter.title = 'L' + u.lv + '｜攻擊 ' + u.atk + '｜回復 ' + u.rec + '｜治療倒數 ' + u.healCd;
  });
  var panel = document.querySelector('#cgStage .enemy'), details = panel.querySelector('.enemy-level-details');
  if (!details) {
    details = document.createElement('details'); details.className = 'enemy-level-details';
    panel.appendChild(details);
  }
  details.innerHTML = '<summary>敵人等級與詳細能力</summary>' + enemies().map(function (u) {
    var skills = u.skills || [], healing = u.ftype === 'healer' || skills.includes('回血') || skills.includes('群體治療');
    return '<p><b>' + esc(u.name) + ' L' + u.lv + '</b><br>生命 ' + fmt(u.hp) + ' / ' + fmt(u.max || u.hpM) +
      '<br>攻擊 ' + (u.skills ? unitAttack(u) : u.atk) + ' · 回復 ' + u.rec +
      '<br>攻擊倒數 ' + u.cd + ' · 週期 ' + u.cd0 + ' 回合 · 初始 ' + (u.cdInit || u.cd0) +
      (u.msb && u.msb.scd0 ? '<br>技能倒數 ' + u.msb.scd + ' · 週期 ' + u.msb.scd0 + ' 回合' : '') +
      (healing ? '<br>治療倒數 ' + u.healCd + ' · CD ' + u.healCd0 + ' 回合' : '') +
      (ORB_CD.foes[u.ftype].phases.length ? '<br>半血後加速，最低 CD 1' : '') + '</p>';
  }).join('');
  msWarn(panel);
  $('cgFoeCd').textContent=isFinite(nearest)?nearest:'—';
  $('cgFoeCd').className=isFinite(nearest)?'c'+Math.max(1,Math.min(4,nearest)):''; // 存活怪物中最快的攻擊倒數
  $('rtStatus').textContent=BT.barrier?'護盾 '+BT.barrier:'';
}
function startClock() { prepareEnemies(); paintClocks(); }
function cancelDrag() {
  if (drag) { drag.moved=false; endDrag(); }
}
function stopClock() {
  if (!BT) return;
  clearTimeout(BT.autoTimer); cancelDrag();
}
/* ---------- 波次轉場 ----------
   怪物全滅 → 星光消散 → WAVE CLEAR → WAVE X/Y＋下一波怪物 → 新怪物登場。
   轉場期間 BT.moving 與 BT.transition 都是 true：轉珠、技能、答題、自動戰鬥都會被擋下，怪物也不倒數；暫停時計時一起停。 */
var WAVE_MS = { clear: 700, mob: 1300, elite: 1500, boss: 2300, enter: 600 }; // 普通共 2 秒、菁英 2.2 秒、BOSS 3 秒
var WAVE_MS_CALM = { clear: 400, mob: 700, elite: 700, boss: 1200, enter: 0 };  // 減少動態效果／關閉動畫：只顯示文字
function waveCalm() { return fxCalm() || !!Sfx.get('calm'); }
function fxLow() { return (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4; } // 低效能裝置：減少星光數量
function waveKind(specs) {
  var rank = Math.max.apply(null, specs.map(function (x) { return Array.isArray(x) ? +x[1] || 0 : x === 'guard' ? 3 : 0; }));
  return rank >= 3 ? 'boss' : rank === 2 ? 'elite' : 'mob';
}
function waveNames() {
  var n = {}; BT.foe.units.forEach(function (u) { n[u.name] = (n[u.name] || 0) + 1; });
  return Object.keys(n).map(function (k) { return esc(k) + (n[k] > 1 ? ' ×' + n[k] : ''); }).join('、');
}
function starBurst(node) { // 在怪物的位置灑星光
  var st = $('cgStage'); if (!st || !node || waveCalm()) return;
  var a = node.getBoundingClientRect(), b = st.getBoundingClientRect(), k = b.width / 1920 || 1, n = fxLow() ? 5 : 10;
  var box = document.createElement('div'), h = '';
  box.className = 'star-burst';
  box.style.left = (a.left + a.width / 2 - b.left) / k + 'px'; box.style.top = (a.top + a.height * .42 - b.top) / k + 'px';
  for (var i = 0; i < n; i++) {
    var g = i / n * 6.28 + Math.random() * .5, d = 70 + Math.random() * 70;
    h += '<i style="--x:' + Math.round(Math.cos(g) * d) + 'px;--y:' + Math.round(Math.sin(g) * d - 30) + 'px;animation-delay:' + i % 3 * 50 + 'ms"></i>';
  }
  box.innerHTML = h; st.appendChild(box); setTimeout(function () { box.remove(); }, 950);
}
function foeVanish(node) { if (node) { node.classList.add('vanish'); starBurst(node); } }
async function waveHold(battle, ms) { // 等待 ms（暫停時不計時）；戰鬥已結束就回傳 false
  var last = performance.now();
  while (ms > 0 || battle.paused) {
    await sleep(Math.max(16, Math.min(50, ms)));
    if (BT !== battle) return false;
    var now = performance.now(); if (!battle.paused) ms -= now - last; last = now;
  }
  return BT === battle;
}
function waveVeil(kind) {
  var ov = document.createElement('div');
  ov.className = 'wave-trans k-' + kind + (waveCalm() ? ' calm' : '') + (fxLow() ? ' low' : '');
  ov.setAttribute('role', 'status');
  $('cgStage').appendChild(ov); return ov;
}
function waveReveal(delay) { // 新怪物登場（每一波只由這裡播一次）；delay：影格動畫延後播放，等圖片載入
  var st = $('cgStage'), battle = BT;
  st.classList.remove('wave-hold');
  if (!waveCalm()) {
    st.classList.add('wave-enter');
    st.querySelectorAll('.wave-unit').forEach(starBurst);
    setTimeout(function () { st.classList.remove('wave-enter'); }, 900);
  }
  setTimeout(function () { if (BT === battle) st.querySelectorAll('.bs-boss img[data-oanim]').forEach(function (im) { orbAnimIn(im); }); }, delay || 0);
}
async function waveIntro(battle, kind, ov) { // WAVE X/Y 字幕與登場，結束後移除字幕
  var T = waveCalm() ? WAVE_MS_CALM : WAVE_MS, note = battle.opt.moss ? mossIntro() : kind === 'boss' ? bossIntro() : '';
  $('cgStage').classList.add('wave-hold');
  ov.innerHTML = '<div class="wt-box">' + (kind === 'boss' ? '<em>⚠ BOSS WARNING ⚠</em>' : kind === 'elite' ? '<em>菁英來襲</em>' : '') +
    '<b>WAVE ' + (battle.wave + 1) + '/' + battle.opt.waves.length + '</b><strong>' + waveNames() + '</strong>' + (note ? '<small>' + esc(note) + '</small>' : '') + '</div>';
  window.AM.fx('wave-next'); setTimeout(function () { if (BT === battle) window.AM.fx('foe-' + kind); }, 350);
  if (!await waveHold(battle, T[kind] - T.enter)) return false;
  ov.classList.add('out'); waveReveal();
  if (T.enter && !await waveHold(battle, T.enter)) return false;
  ov.remove(); return true;
}
async function nextWave(battle) {
  if (BT !== battle || battle.transition || battle.settled) return false; // 防止重複觸發
  battle.transition=true; setPhase('wave', battle); clearTimeout(battle.autoTimer);
  if (!battle.opt.waves || battle.wave+1===battle.opt.waves.length) { setPhase('over', battle); win(); return false; }
  var kind = waveKind(battle.opt.waves[battle.wave+1]), ov = waveVeil(kind);
  ov.innerHTML = '<div class="wt-box clear"><b>WAVE CLEAR</b></div>';
  $('cgMsg').textContent = ''; $('cgFoeCd').textContent = '—'; $('cgFoeCd').className = '';
  window.AM.fx('wave-clear');
  if (!await waveHold(battle, (waveCalm() ? WAVE_MS_CALM : WAVE_MS).clear)) return false;
  enterWave(battle.wave+1); prepareEnemies(); updBars(); paintClocks();
  Sfx.wave(kind);
  if (!await waveIntro(battle, kind, ov)) return false;
  battle.transition=false; return true;
}
async function skillClear(battle) { // 主動技能把整波清光：直接接下一波，不必再轉一次珠
  if (!battle || BT !== battle || battle.moving || !battle.opt.waves || battle.foe.units.length) return;
  setPhase('wave', battle); clearTimeout(battle.autoTimer);
  if (!await waveHold(battle, 550)) return;
  while (battle.casting) if (!await waveHold(battle, 100)) return;
  if (!await nextWave(battle)) return;
  setPhase('input', battle);
  $('cgMsg').textContent = '進入第 ' + (battle.wave + 1) + ' 波 · 轉珠 ' + moveSeconds() + ' 秒';
  drawTeam(); updBars(); drawSkills(); autoStep();
}
/*@wq*/ var WQ = cgPart('CG_WQ', 'cardgame-wq', '1')({
  S: S, today: today, render: render, esc: esc, isleGift: isleGift, save: save, A: A, modal: modal, fmt: fmt, isleRwIcon: isleRwIcon, head: head, startBattle: startBattle, MON_NAMES: MON_NAMES, ISLES: ISLES,
  ELEMENTS: ELEMENTS, skillLv: skillLv, $: $, cardDef: cardDef, SKILL_NAMES: SKILL_NAMES, Sfx: Sfx, faceOf: faceOf, addItem: addItem, itemCnt: itemCnt, ITEMS: ITEMS, itemFace: itemFace, activeTeam: activeTeam, go: go, ttLock: ttLock,
  findInst: findInst, teamStats: teamStats, ttBonus: ttBonus, skillCd: skillCd, vocabDesc: vocabDesc, avatarOf: avatarOf, ttBoost: ttBoost, elMult: elMult, MATS: MATS, tsAdd: tsAdd, noteCombo: noteCombo, giveGift: giveGift, key: key,
  get BT() { return BT; }
});
CG.wqStage = function (n) { WQ.study(n); };
CG.itemCount = function (k) { if (!S.inv || S.user !== A.user()) load(); return itemCnt(k); }; // 首頁用：查／扣道具（例如改名卡）
CG.useItem = function (k) { if (!S.inv || S.user !== A.user()) load(); if (itemCnt(k) < 1) return false; S.items[k]--; save(); return true; };
CG.profileStats = function () {
  var cards = []; try { cards = JSON.parse(localStorage.getItem(key('cards')) || '[]') || []; } catch (e) { }
  var own = {}; cards.forEach(function (c) { own[c.cid] = 1; });
  return Object.assign({ have: CARDS.filter(function (d) { return own[d.id]; }).length, total: CARDS.length }, WQ.profile());
};
CG.wqCh = function (i) { WQ.chapter(i); };
CG.wqWorld = function () { WQ.world(); };
CG.wqSel = function (n) { WQ.select(n); };
CG.wqBox = function (ci, k) { WQ.openBox(ci, k); };
CG.wqHelp = function () { WQ.help(); };
CG.wqMaze = function (n) { WQ.maze(n); };

/* 戰鬥分流：單字冒險（wq 關卡、帶單字清單的複習）用單字戰鬥 WQ；
   星辰守護戰的其他關卡（十二星域、試煉塔、元素試煉、赤焰森林…）一律用轉珠戰鬥 orbBattle */
function startBattle(opt) { return (opt.wq || (opt.words && opt.words.length)) ? WQ.start(opt) : orbBattle(opt); }
function orbBattle(opt) {
  var t = activeTeam();
  if (!t) { A.toast('請先到「隊伍編成」安排隊伍'); return go('team'); }
  var members = t.slots.map(function (u) { return u ? findInst(u) : null; });
  var st = teamStats(t);
  var zIsle = opt.boss && opt.isle && ISLES.find(function (x) { return x[0] === opt.isle; });
  var tBoss = opt.boss && opt.tower && !zIsle;
  var dif = Math.max(0, Math.min(DIFFS.length - 1, opt.diff != null ? opt.diff : 1));
  var foe = { name: zIsle ? zIsle[1] + '守護者' : tBoss ? '試煉塔守護者・' + ELEMENTS[opt.el].name : opt.boss ? '星座守護者・' + MON_NAMES[opt.el] : MON_NAMES[opt.el], en: 'Lv.' + opt.lv, el: opt.el,
    emoji: MON_EMOJI[opt.el] };
  var foeStats = enemyStats(opt.lv, opt.boss ? 'boss' : opt.elite ? 'elite' : 'mob', dif);
  Object.assign(foe, {lv:enemyLevel(opt.lv), hp:foeStats.hp, hpM:foeStats.hp, atk:foeStats.atk, rec:foeStats.rec});
  var leadD = members[0] ? cardDef(members[0].cid).lead : {};
  BT = { opt: opt, members: members, foe: foe, hp: st.hp, hpM: st.hp, rec: st.rec, turn: 0, cds: members.map(function (c) { return c ? skillCd(c) : 0; }),
    leadMult: leadD.mult || 1, leadEl: members[0] ? cardDef(members[0].cid).el : null,
    leadAll: leadD.all || 1, leadTime: leadD.time || 0, leadHp: leadD.hp || 1, leadRec: leadD.rec || 1,
    newYearMult:newYearSet(t), leadRace:leadD.race || null, leadReduction:leadD.reduction || 0,
    leadComboMin:leadD.comboMin || 0, leadComboMult:leadD.comboMult || 1,
    bond: elementalBond(t), maxCombo: 0, auto: false, paused: false, quizDone: false,
    tt: window.ZT && ZT.battle ? ZT.battle(opt.tower ? 'tower' : opt.isle ? 'isle' : '') : null }; // 進場時鎖定稱號能力
  ttLock(true);
  Object.assign(BT, {boost:{}, mode:'word', lessons:{word:[],grammar:[],read:[]},
    books:0, usedSkill:false, loot:{coins:0}, hazards:{}, answers:0, streak:0, timeBonus:0, studyCombo:0, grammar:false,
    elBoost:{}, selfBoost:{}, allBoost:1, shapeBoost:{}, aim:null, eid:0});
  initAttackClock();
  BT.hp = BT.hpM = BT.party.reduce(function (n, p) { return n + (p ? p.hp : 0); }, 0); // 隊長技/羈絆已加成後的隊伍總生命
  BT.rec = BT.party.reduce(function (n, p) { return n + (p ? p.rec : 0); }, 0);
  if (opt.wb) { // 世界王學習祝福（只在世界王戰鬥）：生命加成要加在每位隊員身上，總血量才會和隊員一致
    BT.leadAll *= opt.wb.atkX || 1;
    var hx = opt.wb.hpX || 1; if (hx !== 1) { BT.party.forEach(function (p) { if (p) { p.hp = Math.round(p.hp * hx); if (p.max) p.max = Math.round(p.max * hx); } }); BT.hp = BT.hpM = BT.party.reduce(function (n, p) { return n + (p ? p.hp : 0); }, 0); }
    BT.rec = Math.round(BT.rec * (opt.wb.recX || 1));
  } // 世界王學習祝福（只在世界王戰鬥）
  abOn('tank', 's').forEach(function (p) { starShield(p.max * p.kit.s.v[p.ab.s - 1]); }); // 坦克 6★：開戰護盾
  BT.board = [];
  for (var i = 0; i < 30; i++) BT.board.push(ORBS[weightedIndex(BCFG.dropW)]);
  var lead = members[0] ? cardDef(members[0].cid).lead : { name: '—', desc: '' };
  var oldB = $('cgBattle'); if (oldB) oldB.remove();
  var b = document.createElement('div'); b.id = 'cgBattle';
  var MON_IMG = { fire: 'mon-fire.png', water: 'mon-water.png', wood: 'mon-wood.png', light: 'mon-light.png', dark: 'mon-dark.png' };
  var face = zIsle ? orbAnimImg('boss-zod-' + opt.isle, 'mon zod')
    : tBoss ? orbAnimImg('boss-tower-' + opt.el, 'mon zod')
    : opt.boss
    ? '<img class="hue-' + foe.el + '" src="' + ba('boss-dragon-abyss.png', 'assets/cg/boss-dragon.png') + '" alt="">'
    : orbAnimImg(MON_IMG[foe.el].replace('.png', ''), 'mon');
  var bgBadge = BA.ok['badge-' + foe.el + '.png'] ? '<img class="bd" src="' + BA_DIR + 'badge-' + foe.el + '.png" alt="">' : '';
  b.innerHTML = '<div id="cgStage">' +
    '<div class="bs-title"><b>星辰守護戰</b><small>' + esc(opt.name) + '</small></div>' +
    '<div class="bs-panel cond cream"><h4>關卡條件</h4><p><i>★</i>通關關卡</p><p><i>★</i>12 回合內通關</p><p><i>★</i>6 回合內通關</p></div>' +
    '<div class="bs-tutor"><img src="assets/battle/tutor-witch.png" alt=""><div class="tt" id="cgTip">' + TIPS[0] + '</div></div>' +
    '<div class="bs-panel skills"><h4>主動技能</h4><div id="cgSkills"></div><div class="bs-lead"><img src="assets/battle/badge-leader.png" alt=""><b>隊長技能</b><small>' + esc(lead.name) + '</small></div></div>' +
    '<div class="bs-bossbar">' + bgBadge + '<span>' + (opt.boss ? 'BOSS ' : '') + esc(zIsle || tBoss ? foe.name : MON_NAMES[foe.el]) + ' Lv.' + opt.lv + '</span></div>' +
    '<div class="bs-hpbar foe"><div class="trk"><i id="cgFoeHp" style="width:100%"></i></div><span id="cgFoeHpT"></span></div>' +
    '<div class="bs-cd"><small>最快攻擊</small><b id="cgFoeCd">—</b><small>回合</small></div>' +
    '<div class="bs-boss' + (opt.boss ? '' : ' mini') + '">' + face + '</div>' +
    '<div class="bs-team" id="cgTeam"></div>' +
    '<div class="bs-hpbar team"><img class="hrt" src="assets/cg/heart-wing.png" alt=""><div class="trk"><i id="cgMyHp" style="width:100%"></i></div><span id="cgMyHpT"></span></div>' +
    '<div class="bs-timer"><i id="cgTimer" style="width:0%"></i></div>' +
    '<div class="bs-boardwrap"><div class="cg-board" id="cgBoard"></div></div>' +
    '<div id="cgCombo" class="bs-combo"></div><div id="cgMsg" class="bs-msg">拖曳魔法珠開始（限時 ' + moveSeconds() + ' 秒）</div>' +
    '<aside class="rt-log"><header>攻擊紀錄<small id="rtStatus"></small></header><ol id="attackLog"></ol></aside>' +
    '<div class="bs-round">回合 <b id="cgTurn">' + (opt.wb ? '0/' + opt.wb.turns : '0') + '</b></div>' +
    '<button class="bs-ib auto" id="cgAuto" onclick="CG.battleAuto()"><img src="assets/battle/btn-auto.png" alt="AUTO"></button>' +
    '<button class="bs-ib spd" id="cgSpd" title="攻擊動畫速度" onclick="CG.battleSpeed()">' + BSPD_LABEL[bSpd()] + '</button>' +
    '<button class="bs-ib pause" onclick="CG.pause(true)"><img src="assets/battle/btn-pause.png" alt="暫停"></button>' +
    '<button class="bs-ib gear" onclick="CG.pause(true)"><img src="assets/battle/btn-gear.png" alt="選單"></button>' +
    '<div class="bs-panel enemy"><h4>敵人資訊</h4><div class="row1"><div class="pt">' + face + '</div><div><b>' + esc(foe.name) + '</b><span>L' + foe.lv + '</span><span>屬性：' + ELEMENTS[foe.el].name + '</span><span>種族：' + (tBoss ? '試煉塔守護者' : opt.boss ? '星座守護者' : '魔物') + '</span></div></div>' +
    '<div class="mini"><i id="cgEnHp" style="width:100%"></i><span id="cgEnHpT"></span></div>' +
    '<h5>技能</h5><div class="sk"><img src="assets/battle/skill-abyss.png" alt=""><div><b>普攻・' + ORB_CD.foes[foeType(foe)].name + '</b><small>' + foeCdText(foeType(foe), foe.lv) + '・回復 ' + foe.rec + '・傷害 <span id="cgEnAtk"></span></small></div></div>' +
    (opt.boss ? '<div class="sk"><img src="assets/battle/skill-meteor.png" alt=""><div><b>守護者之力</b><small>生命值大幅提升</small></div></div>' : '') + '</div>' +
    '<div class="bs-panel quiz cream"><h4>英文挑戰</h4><div id="cgLessons"><button data-mode="word">單字</button><button data-mode="grammar">文法</button><button data-mode="read">閱讀</button></div><p id="cgProgress"></p><div class="qw" id="cgQW"></div><div id="cgQA"></div></div>' +
    '<div class="bs-pausebox" id="cgPause" hidden><div><h3>戰鬥暫停</h3>' +
    battleVolume('vMusic', '背景音樂') + battleVolume('vSfx', '音效') +
    '<label><input type="checkbox" id="battleSound"' + (Sfx.on() ? ' checked' : '') + '>啟用音效</label>' +
    '<label><input type="checkbox" id="extraSky"' + (Sfx.get('extraSky') !== false ? ' checked' : '') + '>天降輔助（提高天降連擊機率）</label><button class="cg-btn" onclick="CG.pause(false)">繼續</button> <button class="cg-btn alt" onclick="CG.flee()">撤退</button></div></div>' +
    '</div>';
  var BV = { bg: 'battle-bg.jpg', tile: 'board-tile.png', combo: 'combo-burst.png' };
  Object.keys(BV).forEach(function (k) { if (BA.ok[BV[k]]) { b.style.setProperty('--ba-' + k, cssUrl(BA_DIR + BV[k])); b.classList.add('ba-' + k); } });
  b.style.setProperty('--ba-bg', cssUrl('assets/wq/' + (opt.bg || 'bt-star') + '.jpg')); b.classList.add('ba-bg'); // 轉珠戰鬥背景：預設星辰聖殿，關卡可用 opt.bg 指定（試煉塔＝魔法圖書館）
  document.body.appendChild(b);
  fitStage();
  if (opt.waves) {
    $('cgStage').classList.add('story-battle');
    b.querySelector('.enemy').insertAdjacentHTML('beforeend','<div class="wave-shield"></div>');
    enterWave(0);
  } else { $('cgEnAtk').textContent = fmt(foe.atk); setTimeout(function () { if (BT) orbAnimIn(document.querySelector('#cgStage .bs-boss')); }, 1500); }
  drawTeam(); drawBoard(); drawSkills(); updBars(); newQuiz();
  b.addEventListener('pointerdown', orbDown);
  var aimAt = function (e) { var n = e.target.closest('.wave-unit'); if (n && (e.type === 'click' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); CG.aim(n.dataset.id); } };
  b.addEventListener('click', aimAt); b.addEventListener('keydown', aimAt);
  $('extraSky').onchange = function () { Sfx.set('extraSky', this.checked); };
  $('cgLessons').onclick = function (e) {
    if (!BT || BT.moving || BT.paused || BT.quizDone || drag || !e.target.dataset.mode) return;
    BT.mode = e.target.dataset.mode; showQuestion();
  };
  $('cgPause').addEventListener('input', function (e) {
    var input = e.target, key = input.dataset.volume;
    if (key) {
      Sfx.set(key, input.value / 100);
      input.nextElementSibling.textContent = input.value + '%';
    } else if (input.id === 'battleSound') Sfx.set('sfx', input.checked);
  });
  $('cgPause').addEventListener('change', function (e) {
    if (e.target.dataset.volume === 'vSfx' || e.target.id === 'battleSound') Sfx.play('reveal-n');
  });
  startClock();
  var intro = opt.moss || opt.waves && waveKind(opt.waves[0]) === 'boss'; // 第一波就是魔王：先播 BOSS WARNING
  setPhase('input'); if (opt.waves && !intro) waveReveal(1300);
  Sfx.battle(true, opt); if (opt.waves) Sfx.wave(waveKind(opt.waves[0]));
  if (intro) {
    var opening = BT, kind = waveKind(opt.waves[0]);
    setPhase('wave'); opening.transition=true;
    waveIntro(opening, kind, waveVeil(kind)).then(function (ok) { if (ok) { setPhase('input', opening); opening.transition=false; opening.last=performance.now(); autoStep(); } });
  } else Sfx.play('card-rise');
}
var LESSONS = CGD.LESSONS;
function newQuiz() {
  if (!BT) return;
  BT.quizDone = false;
  BT.questions = {};
  showQuestion();
  $('cgTip').textContent = TIPS[BT.turn % TIPS.length];
}
function showQuestion() {
  var mode = BT.mode, lesson = BT.lessons[mode], bank = LESSONS[mode];
  if (!BT.questions[mode]) {
    var q = rnd(bank.filter(function (x) { return lesson.indexOf(x) < 0; }));
    var opts = q.slice(1);
    while (opts.length < 3) {
      var option = rnd(bank)[1]; if (opts.indexOf(option) < 0) opts.push(option);
    }
    BT.questions[mode] = {q:q, opts:opts.sort(function () { return Math.random() - .5; })};
  }
  var current = BT.questions[mode];
  BT.quiz = current.q;
  $('cgLessons').querySelectorAll('button').forEach(function (button) {
    button.classList.toggle('on', button.dataset.mode === mode);
    button.disabled = false;
  });
  $('cgProgress').textContent = (mode === 'read' ? '閱讀答對回血 20%' : (lesson.length + 1) + '/3 · 滿分' + (mode === 'word' ? '發動技能' : '攻擊 ×1.5')) + '　連對 ' + BT.streak;
  $('cgQW').textContent = BT.quiz[0];
  $('cgQW').className = 'qw ' + mode;
  $('cgQA').innerHTML = current.opts.map(function (answer,i) {
    return '<button class="ans" data-ok="' + (answer === BT.quiz[1] ? 1 : 0) + '" onclick="CG.ans(this)"><i>' + 'ABC'[i] + '</i>' + esc(answer) + '</button>';
  }).join('');
}
CG.ans = function (el) {
  if (!BT || BT.quizDone || BT.moving || BT.paused || drag) return;
  BT.quizDone = true;
  var ok = el.dataset.ok === '1', mode = BT.mode, lesson = BT.lessons[mode];
  if (window.ZLearn) try { window.ZLearn.ans(ok, false); } catch (e) { }
  $('cgLessons').querySelectorAll('button').forEach(function (b) { b.disabled = true; });
  Sfx.play(ok ? 'reveal-n' : 'miss');
  el.classList.add(ok ? 'right' : 'wrong');
  if (!ok) {
    BT.streak = 0; lesson.length = 0;
    document.querySelectorAll('#cgQA .ans').forEach(function (x) { if (x.dataset.ok === '1') x.classList.add('right'); });
    $('cgProgress').textContent = '連對 0 · 下一輪重新挑戰';
    $('cgMsg').textContent = '正解：' + BT.quiz[1] + ' · 轉珠 ' + moveSeconds() + ' 秒'; return;
  }
  if (BT.opt.waves) { BT.foe.english = false; if (hasPower('鎖定')) { BT.hazards = {}; drawBoard(); } }
  BT.answers++; BT.streak++; BT.quizTime = 1; // 答對 +1 秒，和技能加秒分開算，不會互相蓋掉
  if (window.DailyTasks) window.DailyTasks.record(mode === 'grammar' ? 'grammar' : mode === 'read' ? 'quiz' : 'word', 1, 'ans');
  if (BT.opt.waves && !BT.opt.moss) showWave();
  var milestone = BT.streak % 5;
  BT.studyCombo = milestone === 3 ? 1 : milestone === 0 ? 2 : 0;
  BT.cds = BT.cds.map(function (x) { return Math.max(0, x - 1); });
  var reward = '';
  if (mode === 'read') {
    healParty(Math.round(BT.hpM * .2));
    reward = '回血 20%';
  } else {
    healParty(Math.round(BT.hpM * .08));
    lesson.push(BT.quiz);
    if (lesson.length === 3) {
      lesson.length = 0;
      if (mode === 'word') {
        var index = BT.party.findIndex(function(p) { return p && p.hp>0; });
        if (BT.foe.seal) BT.foe.seal = 0;
        var previousCd = BT.cds[index];
        activateSkill(index); BT.cds[index] = previousCd; reward = '已發動' + cardDef(BT.members[index].cid).skill.name;
      } else { BT.grammar = true; reward = '攻擊 ×1.5'; }
    }
  }
  if (BT.opt.moss) showMoss();
  $('cgProgress').textContent = '連對 ' + BT.streak + ' · 時間 +1 秒' + (BT.studyCombo ? ' · Combo +' + BT.studyCombo : '');
  $('cgMsg').textContent = (reward || '答對！冷卻 -1') + ' · 轉珠 ' + moveSeconds() + ' 秒';
  updBars(); drawTeam(); drawSkills(); skillClear(BT);
};
CG.pause = function (on) { if (!BT || drag) return; BT.paused = on; $('cgStage').classList.toggle('paused', on); BT.last=performance.now(); Sfx.pause(on); $('cgPause').hidden = !on; if (!on) autoStep(); };
CG.battleAuto = function () { if (!BT) return; BT.auto = !BT.auto; $('cgAuto').classList.toggle('on', BT.auto); autoStep(); };
function autoStep() {
  if (!BT || !BT.auto || BT.moving || BT.paused) return;
  var battle = BT;
  clearTimeout(battle.autoTimer);
  battle.autoTimer = setTimeout(function () {
    if (BT !== battle || !BT.auto || BT.moving || BT.paused) return;
    if (drag) return autoStep();
    BT.members.forEach(function (c, i) { if (c && live(i) && BT.cds[i] <= 0) CG.skill(i); });
    if (BT !== battle || BT.moving) return; // 技能清光整波，正在轉場
    var best = null, bs = 0;
    for (var i = 0; i < 30; i++) [i + 1, i + 6].forEach(function (j) {
      if (j > 29 || !canMoveOrb(i) || !canMoveOrb(j) || (j === i + 1 && i % 6 === 5)) return;
      var tmp = BT.board[i]; BT.board[i] = BT.board[j]; BT.board[j] = tmp;
      var hits = findMatches(), n = countGroups(hits) * 31 + Object.keys(hits).length;
      tmp = BT.board[i]; BT.board[i] = BT.board[j]; BT.board[j] = tmp;
      if (n > bs) { bs = n; best = [i, j]; }
    });
    if (!best) return resolve();
    touchOrb(best[0]); touchOrb(best[1]);
    if (BT.hp <= 0) return lose();
    var x = BT.board[best[0]]; BT.board[best[0]] = BT.board[best[1]]; BT.board[best[1]] = x;
    drawBoard(); resolve();
  }, 900);
}
function drawSkills() {
  var rows = [];
  BT.members.forEach(function (c, i) {
    if (!c || !live(i)) return;
    var d = cardDef(c.cid), isReady = BT.cds[i] <= 0;
    rows.push('<div class="skr' + (isReady ? ' ready' : '') + '" onclick="CG.skillInfo(' + i + ')"><img src="' + BA_DIR + SK_ICON[d.el] + '" alt=""><b>' + esc(d.skill.name) + '</b><span class="cdr">' + (isReady ? '技' : BT.cds[i]) + '</span></div>');
  });
  var box = $('cgSkills'); box.innerHTML = rows.join(''); box.classList.toggle('many', rows.length > 4);
  paintTeamSkills();
}
CG.flee = function () { if (BT && BT.opt.wb) return wbEndBattle(false); stopClock(); Sfx.focus('battle', false); Sfx.battle(false); var b = $('cgBattle'); if (b) b.remove(); BT = null; ttLock(false); Sfx.scene(S.page); };
// 隊伍卡右上角顯示技能 CD；技能可發動時整張卡往上跳一點
function teamSkillReady(i) { return live(i) && BT.cds[i] <= 0 && !BT.foe.seal; }
function teamSkillClass(i) { return !live(i) ? ' fallen' : teamSkillReady(i) ? ' sk-ready' : ' sk-cd'; }
function teamSkillMark(i) { return teamSkillReady(i) ? '技' : BT.foe.seal ? '封' : BT.cds[i]; }
function paintTeamSkills() {
  var box = $('cgTeam'); if (!box || !BT) return;
  BT.members.forEach(function (c, i) {
    var n = box.children[i]; if (!c || !n) return;
    n.classList.remove('fallen', 'sk-ready', 'sk-cd'); n.classList.add(teamSkillClass(i).trim());
    var m = n.querySelector('.cdc'); if (m) m.textContent = teamSkillMark(i);
  });
}
function drawTeam() {
  $('cgTeam').innerHTML = BT.members.map(function (c, i) {
    if (!c) return '<div class="bs-card empty"><span>' + (i === 5 ? '支援' : '空位') + '</span></div>';
    var d = cardDef(c.cid), s = instStats(c);
    var inner = teamPortrait(d, c.stage);
    var E = ELEMENTS[d.el] || { name: '?', color: '#777' };
    var badge = '';
    var role = i === 0 ? '<img class="crown" src="' + BA_DIR + 'badge-leader.png" alt="隊長">' : i === 5 ? '<span class="sup">支援</span>' : '';
    return '<div class="bs-card' + teamSkillClass(i) + '" style="--ec:' + E.color + '" title="' + esc(d.zh + '｜' + E.name + '屬性｜技能 ' + d.skill.name + '（CD ' + skillCd(c) + ' 回合）：' + d.skill.desc) + '" onclick="CG.skillInfo(' + i + ')">' +
      '<i class="rt-ring"></i><span class="rt-hp">' + fmt(BT.party[i].hp) + '</span><div class="pic framed bsel-' + d.el + '"><div class="face">' + inner + '</div></div>' + badge + role +
      '<span class="cdc">' + teamSkillMark(i) + '</span><span class="role-tag" style="--ec:' + E.color + '"><b class="elc" style="--ec:' + E.color + '">' + E.name + '</b></span>' +
      '<div class="info"><div class="stars' + (s.stars > 6 ? ' n' : '') + '">' + (s.stars > 6 ? s.stars + '★' : '★'.repeat(s.stars)) + '</div><div class="lv">Lv.' + c.lv + '</div></div></div>';
  }).join('');
}
function drawBoard() {
  $('cgBoard').innerHTML = BT.board.map(function (o, i) {
    if (o==='earth') return '<div class="cg-orb earth" data-i="' + i + '"><b>土</b></div>';
    return '<div class="cg-orb el-' + o + ' ' + (BT.hazards[i] || '') + '" data-i="' + i + '"><img src="' + orbSrc(o) + '" draggable="false" alt=""></div>';
  }).join('');
}
function updBars() {
  $('cgFoeHp').style.width = Math.max(0, BT.foe.hp / BT.foe.hpM * 100) + '%';
  $('cgFoeHpT').textContent = fmt(Math.max(0, BT.foe.hp)) + ' / ' + fmt(BT.foe.hpM);
  paintFoeHp();
  $('cgMyHp').style.width = Math.max(0, BT.hp / BT.hpM * 100) + '%';
  $('cgMyHpT').textContent = fmt(Math.max(0, BT.hp)) + ' / ' + fmt(BT.hpM);
  if (BT.party && BT.foe.hp>0) { prepareEnemies(); paintClocks(); }
  $('cgEnHp').style.width = Math.max(0, BT.foe.hp / BT.foe.hpM * 100) + '%';
  $('cgEnHpT').textContent = fmt(Math.max(0, BT.foe.hp)) + ' / ' + fmt(BT.foe.hpM);
}
var drag = null, dragT = null;
function orbDown(e) {
  var el = e.target.closest('.cg-orb'); if (!el || drag || BT.moving || BT.paused || BT.casting || !canMoveOrb(+el.dataset.i)) return;
  e.preventDefault();
  drag = { i: +el.dataset.i, moved: false, pid: e.pointerId };
  el.classList.add('drag');
  var duration = moveSeconds() * 1000, t0 = Date.now(), bar = $('cgTimer');
  dragT = setInterval(function () {
    var left = Math.max(0, duration - (Date.now() - t0));
    bar.style.width = (left * 100 / duration) + '%';
    if (left <= 0) endDrag();
  }, 80);
  var boardEl = $('cgBoard');
  var move = function (ev) {
    if (ev.pointerId !== drag.pid) return; // 另一根手指不能搶走正在拖的珠子
    var r = boardEl.getBoundingClientRect();
    var c = Math.floor((ev.clientX - r.left) / r.width * 6), rw = Math.floor((ev.clientY - r.top) / r.height * 5);
    c = Math.max(0, Math.min(5, c)); rw = Math.max(0, Math.min(4, rw));
    var j = rw * 6 + c, changed = false;
    while (j !== drag.i) {
      var ci = drag.i % 6, ri = Math.floor(drag.i / 6), cj = j % 6, rj = Math.floor(j / 6);
      var nx = Math.abs(cj - ci) >= Math.abs(rj - ri) ? drag.i + (cj > ci ? 1 : -1) : drag.i + (rj > ri ? 6 : -6);
      if (!canMoveOrb(nx)) break;
      touchOrb(drag.i); touchOrb(nx);
      if (BT.hp <= 0) { drag.moved = false; endDrag(); return lose(); }
      var tmp = BT.board[drag.i]; BT.board[drag.i] = BT.board[nx]; BT.board[nx] = tmp;
      drag.i = nx; drag.moved = true; changed = true;
    }
    if (!changed) return;
    if (!drag.soundAt || performance.now() - drag.soundAt > 85) { Sfx.play('swap'); drag.soundAt = performance.now(); }
    drawBoard();
    document.querySelectorAll('.cg-orb').forEach(function (x) { if (+x.dataset.i === drag.i) x.classList.add('drag'); });
  };
  drag.move = move;
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);
}
function endDrag(e) {
  if (e && drag && e.pointerId !== drag.pid) return;
  if (dragT) clearInterval(dragT); dragT = null;
  document.removeEventListener('pointerup', endDrag);
  document.removeEventListener('pointercancel', endDrag);
  if (drag) document.removeEventListener('pointermove', drag.move);
  if ($('cgTimer')) $('cgTimer').style.width = '0%';
  var moved = drag && drag.moved; drag = null;
  document.querySelectorAll('.cg-orb.drag').forEach(function (x) { x.classList.remove('drag'); });
  if (moved) resolve();
}
function findMatches() {
  var hit = {};
  for (var r = 0; r < 5; r++) for (var c = 0; c < 4; c++) {
    var i = r * 6 + c;
    if (BT.hazards[i] !== 'lock' && BT.hazards[i+1] !== 'lock' && BT.hazards[i+2] !== 'lock' && BT.board[i] && BT.board[i] === BT.board[i + 1] && BT.board[i] === BT.board[i + 2]) { hit[i] = hit[i + 1] = hit[i + 2] = BT.board[i]; }
  }
  for (c = 0; c < 6; c++) for (r = 0; r < 3; r++) {
    i = r * 6 + c;
    if (BT.hazards[i] !== 'lock' && BT.hazards[i+6] !== 'lock' && BT.hazards[i+12] !== 'lock' && BT.board[i] && BT.board[i] === BT.board[i + 6] && BT.board[i] === BT.board[i + 12]) { hit[i] = hit[i + 6] = hit[i + 12] = BT.board[i]; }
  }
  if (BT.foe.web) Object.keys(hit).forEach(function(k){if (hit[k]==='wood') delete hit[k];});
  return hit;
}
async function resolve() {
  if (!BT || BT.moving || BT.settled) return; setPhase('match');
  var battle = BT;
  BT.turn++; $('cgTurn').textContent = BT.turn + (BT.opt.wb ? '/' + BT.opt.wb.turns : '');
  $('cgMsg').textContent = '消除中…';
  async function waitForBattle(ms) {
    await sleep(ms);
    while (battle === BT && battle.paused) await sleep(100);
    return battle === BT;
  }
  var rates = dropRates(mergeDrop()), assist = skyAssistP(), guard = 0;
  showCombo(0);
  var combo = 0, dmgBy = {}, groups = [], heal = 0, burnN = 0;
  while (true) {
    var hit = findMatches(), keys = Object.keys(hit);
    if (!keys.length || ++guard > BCFG.skyCap) break; // 天降連鎖安全上限，防止極端盤面死循環
    combo += countGroups(hit); showCombo(combo);
    var elCount = {}; keys.forEach(function (k) { elCount[hit[k]] = (elCount[hit[k]] || 0) + 1; }); // 這一輪消最多的屬性決定音色
    Sfx.match(Object.keys(elCount).sort(function (a, b) { return (b !== 'heal') - (a !== 'heal') || elCount[b] - elCount[a]; })[0], combo);
    keys.forEach(function (k) { var o = hit[k]; if (o === 'heal') heal += 300; else dmgBy[o] = (dmgBy[o] || 0) + 1; });
    if (hasPower('燃燒珠') || hasPower('烈日灼燒') || hasPower('流星箭雨')) keys.forEach(function (k) { if (BT.hazards[k] === 'burn') { delete BT.hazards[k]; burnN++; } });
    groups = groups.concat(matchGroups(hit)); // 每次消除的每一組各自記錄（屬性、顆數、形狀、是否群攻），包含掉落連鎖
    keys.forEach(function (k) { document.querySelector('.cg-orb[data-i="' + k + '"]') && document.querySelector('.cg-orb[data-i="' + k + '"]').classList.add('pop'); BT.board[k] = null; });
    if (!await waitForBattle(bMs(320))) return;
    setPhase('cascade');
    for (var c = 0; c < 6; c++) {
      var write = 4;
      for (var r = 4; r >= 0; r--) {
        var pos = r * 6 + c;
        if (BT.hazards[pos] === 'lock') {
          while (write > r) BT.board[write * 6 + c] = skyFill(write-- * 6 + c, rates, assist);
          write = r - 1;
        } else if (BT.board[pos]) BT.board[write-- * 6 + c] = BT.board[pos];
      }
      while (write >= 0) BT.board[write * 6 + c] = skyFill(write-- * 6 + c, rates, assist);
    }
    drawBoard(); if (!await waitForBattle(bMs(160))) return;
  }
  if (burnN) { var bdm = hitParty(Math.ceil(BT.hpM * .02 * burnN)); Sfx.play('hurt'); updBars(); drawTeam(); $('cgMsg').textContent = '燃燒珠灼傷 ×' + burnN + ' −' + fmt(bdm) + ' HP'; }
  if (!combo) { $('cgMsg').textContent = '沒有消除，怪物回合'; }
  var extra = 0; // 天降 Combo 由天降輔助真實生成符石，不再加顯示數字
  if (combo) combo += BT.studyCombo;
  BT.maxCombo = Math.max(BT.maxCombo, combo); if (combo >= 5 && !BT.opt.practice) tsAdd('c5');
  setPhase('attack');
  /* 攻擊：每一組消珠分開結算（3 顆 1.00、4 顆 1.25、5 顆 1.50…每多 1 顆 +0.25；5 顆以上打全體）。
     vols＝動畫批次：同屬性、同攻擊範圍的組一起出手，傷害仍然一組一組算。 */
  var mult = COMBO_MULT(Math.max(1, combo)), attackers = [], vols = [], waiting = 0, sam = {}; // sam：每位角色這回合的星級攻擊加成
  groups.forEach(function (g) {
    BT.members.forEach(function (c, i) {
      if (!c || !live(i)) return; var d = cardDef(c.cid); if (d.el !== g.el) return;
      var p = BT.party[i]; if (p.acd > 0) { waiting++; return; } // 攻擊 CD 中：這回合不攻擊，也不消耗 CD
      if (attackers.indexOf(p) < 0) attackers.push(p);
      var bondM = (d.race === '元素族' && BT.bond ? 1 + BT.bond.atk : 1) * ttAtkM(g.el, combo); // 元素族羈絆；稱號：全隊／屬性攻擊、Combo、BOSS 傷害
      var skillM = (BT.elBoost[g.el] || 1) * (BT.selfBoost[i] || 1) * (BT.allBoost || 1) * (BT.shapeBoost[g.shape] || 1); // 主動技能的本回合增益
      var dmg = instStats(c).atk * (.25 + .25 * g.n) * (BCFG.dmgScale || 1) * mult * leaderAttack(d, combo) * (BT.newYearMult || 1) * ORB_CD.roles[p.role].mult * skillM * bondM * (BT.grammar ? 1.5 : 1) * (sam[i] = sam[i] || starAtkM(p, combo));
      var v = vols.filter(function (x) { return x.el === g.el && x.aoe === g.aoe; })[0];
      if (!v) vols.push(v = { el: g.el, aoe: g.aoe, hits: [] });
      v.hits.push({ i: i, dmg: dmg, low: p.role === 'melee' && p.ab.p ? [p.kit.p.low, p.kit.p.up] : null }); // low：近戰 3★
    });
  });
  var supHeal = 0;
  attackers.forEach(function (p) { p.acd = p.acd0; if (p.role === 'sup') supHeal += p.rec * ORB_CD.supHeal; });
  if (dmgBy.earth >= 3) BT.foe.stone = false; // 1-1：消 3 顆土珠解除石化護盾
  var guards = {}, need = 0;
  livingFoes().forEach(function (u) { var g = guards[u.id] = foeGuard(u, { combo: combo, by: dmgBy, heal: heal }); need = Math.max(need, g.need); });
  var atk = await heroVolleys(vols, guards, waitForBattle); if (!atk) return;
  if (!await starFollow(attackers, guards, waitForBattle, atk)) return;
  var total = atk.total, killed = atk.killed;
  if (total > 0) {
    var big = total >= (BT.foe.hpM || Infinity) * .25 || combo >= 6, st = $('cgStage').getBoundingClientRect(), k = stageScale();
    Sfx.impact(big, !!(BT.foe.boss || BT.opt.boss));
    var f = document.createElement('div');
    f.className = 'cg-float total-num' + (big ? ' big' : '');
    f.style.left = st.left + 520 * k + 'px'; f.style.top = st.top + 306 * k + 'px'; f.style.fontSize = Math.max(17, Math.round((big ? 48 : 40) * k)) + 'px'; // 放在 Combo 框下緣，不蓋住敵人的血條和 CD
    f.textContent = '−' + fmt(total);
    document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1300);
    if (big) stageShake(combo >= 8 ? 12 : 8);
    logStrike(attackers.length > 2 ? attackers[0].name + ' 等 ' + attackers.length + ' 人' : attackers.map(function (p) { return p.name; }).join('、'), false, atk.hit.length > 1 ? '敵方 ' + atk.hit.length + ' 隻' : atk.hit[0].name, total);
    var rf = atk.reflect ? hitParty(Math.round(atk.reflect)) : 0;
    if (rf > 0) { updBars(); drawTeam(); $('cgMsg').textContent = '傷害被反彈 −' + fmt(rf) + ' HP'; }
  }
  livingFoes().forEach(function (u) {
    if (dmgBy[u.el] && (u.skills || []).indexOf('噬能') >= 0) enemyHeal(u, u.rec); // 消除敵人屬性的珠反而幫敵人回血
    if (dmgBy.wood && u.key === 'guard') enemyHeal(u, u.rec); // 1-1：消木珠守衛回血
  });
  syncFoeHp();
  var healSum = Math.round(heal * (1 + BT.rec / 5000) * mult) + Math.round(supHeal) + Math.round(starRain()); // 回復珠＋支援型角色回復，攻擊結算後補血
  if (healSum) { Sfx.play('reveal-n'); healParty(healSum); healFx(Math.round(healSum * starHealM())); }
  if (BT.turn % STAR_AB.tank.s.every === 0) starGuard();
  showCombo(combo, extra, BT.studyCombo);
  updBars(); drawTeam();
  if (killed) { if (!await waitForBattle(bMs(550))) return; }
  var advance = BT.foe.hp <= 0, foeMsg = '';
  tickHeroes();
  if (advance) {
    if (!await nextWave(battle)) return;
  } else {
    setPhase('enemy');
    if (BT.opt.moss) mossTurn();
    else { if (BT.opt.waves) enemyEffects(); foeMsg = enemyTurn(); }
    if (!BT.doomed) { var sa = starAfterFoe(); if (sa.length) foeMsg = [foeMsg].concat(sa).filter(Boolean).join(' · '); }
    if (BT.opt.wb && BT.hp > 0 && !BT.party.some(function (p) { return p && p.hp > 0; })) BT.hp = 0; // 世界王：隊員全部倒下＝結算
    if (BT.hp <= 0 || BT.doomed) { if (BT.doomed) $('cgMsg').textContent = '死亡倒數歸零…'; updBars(); drawTeam(); if (BT.opt.wb) $('cgMsg').textContent = '隊伍全部倒下，結算傷害…'; return lose(); }
  }
  if (BT.opt.wb && BT.turn >= BT.opt.wb.turns) { $('cgMsg').textContent = '回合用完，結算傷害…'; return lose(); } // 世界王：單次戰鬥回合上限
  BT.cds = BT.cds.map(function (x) { return Math.max(0, x - 1); });
  drawTeam(); updBars();
  BT.elBoost = {}; BT.selfBoost = {}; BT.allBoost = 1; BT.shapeBoost = {}; BT.studyCombo = 0; BT.timeBonus = 0; BT.quizTime = 0; BT.grammar = false;
  if (BT.foe.english) $('cgMsg').textContent = '英文封印 · 答對一題才能攻擊';
  else if (advance && BT.opt.moss) $('cgMsg').textContent = BT.foe.boss ? '先擊倒蝙蝠和蜘蛛，再攻擊守衛' : '注意纏絲與吸血';
  else if (advance) $('cgMsg').textContent = '進入第 ' + (BT.wave + 1) + ' 層 · 轉珠 ' + moveSeconds() + ' 秒';
  else if (need && combo) $('cgMsg').textContent = '護盾生效！需 ' + need + ' Combo';
  else if (!BT.opt.moss && combo) $('cgMsg').textContent = '拖曳魔法珠（限時 ' + moveSeconds() + ' 秒）';
  if (!advance && !BT.opt.moss && !BT.foe.english) {
    var note = [];
    if (combo && !attackers.length && waiting) note.push('消到的屬性角色都在攻擊 CD 中');
    if (BT.foe.note) { note.push(BT.foe.note); BT.foe.note = ''; }
    if (foeMsg) note.push(foeMsg);
    if (note.length) $('cgMsg').textContent = note.join(' · ');
  }
  setPhase('input');
  newQuiz(); drawSkills(); autoStep();
}
CG.skill = function (i) {
  if (!BT || drag || BT.paused || BT.moving) return;
  var c = BT.members[i]; if (!c || !live(i)) return;
  var d = cardDef(c.cid);
  if (BT.foe.seal) { $('cgMsg').textContent = '魔法封印 · 本回合無法使用技能'; return; }
  if (BT.cds[i] > 0) { $('cgMsg').textContent = d.skill.name + '：冷卻 ' + BT.cds[i] + ' 回合'; return; }
  activateSkill(i); skillClear(BT);
};
// 點擊卡片/技能列：先看技能說明，再由「發動技能」按鈕施放
CG.skillInfo = function (i) {
  if (!BT || !BT.members[i]) return;
  var c = BT.members[i], d = cardDef(c.cid), p = BT.party[i], s = instStats(c);
  var stat = !live(i) ? '已倒下，無法發動' : BT.foe.seal ? '魔法封印中 · 本回合無法使用' : BT.cds[i] > 0 ? '冷卻中，還需 ' + BT.cds[i] + ' 回合' : (BT.paused || BT.moving) ? '稍後發動（轉珠結算中）' : '可以發動';
  var canCast = live(i) && !BT.foe.seal && BT.cds[i] <= 0 && !BT.paused && !BT.moving && !drag;
  if (canCast && d.skill.fx && d.skill.fx.selfMult && p.acd > 0) stat += '・注意：本角色攻擊 CD 還有 ' + p.acd + ' 回合，這回合不會出手，「自身攻擊加倍」會浪費';
  var ov = document.createElement('div'); ov.className = 'ci-ov sk-ov';
  ov.innerHTML = '<div class="pb sk-pop" role="dialog"><button class="ci-x" aria-label="關閉">✕</button>' +
    '<div class="sk-head"><div class="sk-face">' + teamPortrait(d, c.stage) + '</div><div><b>' + esc(d.zh) + '</b><small>' + esc(d.en) + '</small><span>' + esc(d.job + '・' + ELEMENTS[d.el].name + '屬性') + '</span></div></div>' +
    '<div class="sk-box"><div class="sk-tit"><em class="tag a">主動</em><b>' + esc(d.skill.name) + '</b><span class="cdr">' + (skMaxOf(d) ? '技能 Lv.' + skillLv(c) + '・' : '') + 'CD ' + skillCd(c) + '</span></div><p>' + esc(d.skill.desc) + (skillLvTxt(d, skillLv(c)) ? '<br><small>技能 Lv.' + skillLv(c) + ' 加成：' + esc(skillLvTxt(d, skillLv(c))) + '</small>' : '') + '</p></div>' +
    starAbHtml(c, s.stars) + '<div class="sk-stat">' + esc(ORB_CD.roles[p.role].name + '・攻擊 ' + fmt(s.atk) + '・攻擊 CD ' + p.acd0 + ' 回合') + '</div>' +
    '<div class="sk-state' + (canCast ? ' ok' : '') + '">' + esc(stat) + '</div>' +
    '<button type="button" class="sk-cast"' + (canCast ? '' : ' disabled') + '>發動技能</button></div>';
  ov.querySelector('.sk-cast').onclick = function () { ov.remove(); CG.skill(i); };
  ov.querySelector('.ci-x').onclick = function () { ov.remove(); };
  ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov);
};
function activateSkill(i) {
  BT.usedSkill = true;
  var c = BT.members[i], d = cardDef(c.cid), fx = skillFx(d, skillLv(c)); // 套用技能等級（昇華）加成
  var msgs = [];
  var fromSet = fx && fx.from ? (Array.isArray(fx.from) ? fx.from : [fx.from]) : null; // from:只轉指定屬性的珠（可含 heal）；未指定→隨機非自身非回復珠
  var conv = fx && fx.all ? 30 : fromSet ? (fx.fromN || 30) : fx ? (fx.orbs || 0) : 10;
  var others = BT.board.map(function (o, idx) { return { o: o, i: idx }; }).filter(function (x) { return fx && fx.all ? x.o !== d.el : canMoveOrb(x.i) && x.o !== 'earth' && x.o !== d.el && (fromSet ? fromSet.indexOf(x.o) >= 0 : x.o !== 'heal'); });
  var changed = [], before = BT.board.slice(); // 被技能轉換的珠子位置，畫面上播放翻轉動畫
  for (var k = 0, nConv = Math.min(conv, others.length); k < nConv; k++) { var x = others.splice(Math.floor(Math.random() * others.length), 1)[0]; BT.board[x.i] = d.el; changed.push(x.i); }
  if (fx && fx.healOrbs) { // 再把 N 顆可動的非回復珠轉為回復珠
    var rest = BT.board.map(function (o, idx) { return { o: o, i: idx }; }).filter(function (x) { return canMoveOrb(x.i) && x.o !== 'earth' && x.o !== 'heal' && x.o !== d.el; });
    for (var k2 = 0, nHeal = Math.min(fx.healOrbs, rest.length); k2 < nHeal; k2++) { x = rest.splice(Math.floor(Math.random() * rest.length), 1)[0]; BT.board[x.i] = 'heal'; changed.push(x.i); }
  }
  if (fx && fx.healPct) { var h = Math.round(BT.hpM * fx.healPct); healParty(h); h = Math.round(h * starHealM()); healFx(h); msgs.push('回復 ' + fmt(h)); }
  if (fx && fx.delay) { enemies().forEach(function (u) { if (u.cd != null) u.cd += fx.delay; }); msgs.push('敵方攻擊延遲 ' + fx.delay + ' 回合'); }
  if (fx && fx.time) { BT.timeBonus += fx.time; msgs.push('轉珠時間 +' + fx.time + ' 秒'); }
  if (fx && fx.selfMult) { BT.selfBoost[i] = Math.max(BT.selfBoost[i] || 1, fx.selfMult); msgs.push('自身攻擊 ×' + fx.selfMult + (BT.party[i] && BT.party[i].acd > 0 ? '（但本回合攻擊 CD 中，不會出手）' : '')); }
  if (fx && fx.elMult) { BT.elBoost[d.el] = Math.max(BT.elBoost[d.el] || 1, fx.elMult); msgs.push(ELEMENTS[d.el].name + '屬性攻擊 ×' + fx.elMult); }
  if (fx && fx.allMult) { BT.allBoost = Math.max(BT.allBoost || 1, fx.allMult); msgs.push('全隊攻擊 ×' + fx.allMult); }
  if (fx && fx.shape) { Object.assign(BT.shapeBoost, fx.shape); msgs.push('特殊形狀消珠強化'); } // 例：shape: { cross: 1.5 } ＝ 這回合十字消珠傷害 ×1.5
  if (fx && fx.cleanse) { BT.hazards = {}; if (BT.foe.seal) BT.foe.seal = 0; msgs.push('異常狀態解除'); }
  if (fx && fx.dmg) { var nd = Math.round(instStats(c).atk * fx.dmg); damageWave(nd, !!fx.aoe); msgs.push('造成 ' + fmt(nd) + ' 傷害' + (fx.aoe ? '（全體）' : '')); }
  Sfx.skill(d.el, changed.length); BT.cds[i] = skillCd(c);
  drawBoard(); drawTeam(); drawSkills();
  if (d.fest) festCast(i, d, changed.sort(function (a, b) { return a - b; }), before); else orbConvFx(changed);
  if (BT.opt.moss) showMoss();
  updBars();
  $('cgMsg').textContent = d.skill.name + (msgs.length ? ' · ' + msgs.join('・') : '');
}
/* 結算畫面：差幾顆星的提示、輸掉時的「差一點」、每關個人最佳紀錄 */
function starHint(r, stars) {
  if (stars >= 3) return '';
  var miss = [];
  if (r.opt.moss) {
    [[r.turn <= 8, '8 回合內通關'], [r.hp * 2 >= r.hpM, '生命保持 50% 以上'], [!r.usedSkill, '不使用技能']].forEach(function (g) { if (!g[0]) miss.push(g[1]); });
    return miss.length ? '再做到「' + miss.join('、') + '」就能拿 3★' : '';
  }
  if (r.opt.goals) {
    var gl = r.opt.goals, gt = isleGoalTxt(gl);
    if (!(r.turn <= gl[0])) miss.push(gt[1]);
    if (!(gl[1] === 'hp' ? r.hp * 2 >= r.hpM : r.maxCombo >= gl[1])) miss.push(gt[2]);
    return miss.length ? '下次' + miss.join('，再') + '，就能拿 3★' : '';
  }
  if (r.opt.waves) {
    if (!(r.answers > 0)) miss.push('答對 1 題英文題');
    if (!(r.turn <= 12 || r.maxCombo >= 3)) miss.push('12 回合內通關或單回合 3 Combo');
    return miss.length ? '下次' + miss.join('，再') + '，就能拿 3★' : '';
  }
  return r.turn > 6 ? '再快 ' + (r.turn - 6) + ' 回合（6 回合內通關）就能拿 3★' : '';
}
function nearMiss(r, comboBest) {
  var foe = r.foe || {}, pct = foe.hpM > 0 ? foe.hp / foe.hpM : 1, msg = '';
  var total = r.opt.waves ? r.opt.waves.length : 1, w = Math.max(0, r.wave || 0), lastWave = w >= total - 1;
  if (pct > 0 && pct <= .35) msg = '差一點！' + (lastWave ? '敵人' : '這一波') + '只剩 ' + Math.max(1, Math.round(pct * 100)) + '% 生命';
  else if (total > 1 && w > 0) msg = '已經打到第 ' + (w + 1) + ' / ' + total + ' 波' + (lastWave ? '（最後一波）' : '') + '，再試一次！';
  if (comboBest > 0 && r.maxCombo > comboBest) msg += (msg ? '　' : '') + '還打破了個人最高 Combo！';
  else if (comboBest > 0 && r.maxCombo > 0 && comboBest - r.maxCombo <= 2) msg += (msg ? '　' : '') + 'Combo 離個人紀錄只差 ' + (comboBest - r.maxCombo);
  return msg;
}
function noteStageBest(r, stars) { // 回傳 { first, news:[破紀錄項目], t:最佳回合 }；練習模式不記錄
  if (r.opt.practice || !S.prog) return null;
  var all = S.prog.best = S.prog.best || {}, key = r.opt.name, prev = all[key];
  if (!prev) { all[key] = { t: r.turn, c: r.maxCombo, s: stars }; return { first: true, news: [], t: r.turn }; }
  var news = [];
  if (r.turn < prev.t) { news.push('最少 ' + r.turn + ' 回合'); prev.t = r.turn; }
  if (r.maxCombo > prev.c) { news.push('最高 ' + r.maxCombo + ' Combo'); prev.c = r.maxCombo; }
  if (stars > (prev.s || 0)) prev.s = stars;
  return { first: false, news: news, t: prev.t };
}
function endBattle(winRes) {
  if (!BT) return;
  if (BT.opt.wb) return wbEndBattle(winRes);
  stopClock(); Sfx.focus('battle', false);
  Sfx.end(winRes);
  var result = BT, page = S.page;
  var comboBest = (S.prog && S.prog.combo && S.prog.combo.all) || 0;
  var hint = winRes ? starHint(result, winRes.stars) : nearMiss(result, comboBest);
  var rec = winRes ? noteStageBest(result, winRes.stars) : null;
  if (noteCombo(result.maxCombo) || rec) save();
  var next = winRes && result.opt.next ? result.opt.next() : null;
  var b = $('cgBattle'); if (b) b.remove(); BT = null; ttLock(false);
  var ov = document.createElement('dialog');
  ov.className = 'battle-result';
  ov.setAttribute('aria-labelledby', 'battleOutcome');
  var stars = '';
  if (winRes) {
    for (var i = 0; i < 3; i++) {
      stars += '<img class="' + (i < winRes.stars ? '' : 'dim') + '" src="assets/cg/star-gold.webp?v=2" alt="">';
    }
  }
  ov.innerHTML = '<div class="result-sheet"><h2 id="battleOutcome">' + (winRes ? '戰鬥勝利' : '戰鬥失敗') + '</h2>' +
    '<div class="result-stage">' + esc(result.opt.name) + '</div>' +
    (winRes ? '<div class="result-stars" role="img" aria-label="' + winRes.stars + ' 星">' + stars + '</div>' :
      '<p>' + esc(hint || '強化卡牌或調整隊伍後再挑戰吧！') + '</p>') +
    '<div class="result-stats">戰鬥回合 <b>' + result.turn + '</b>　｜　最大連擊 <b>' + result.maxCombo + '</b> Combo' +
      (rec && !rec.first ? '　｜　本關最佳 <b>' + rec.t + '</b> 回合' : '') + '</div>' +
    (winRes && (rec && rec.news.length || hint) ? '<div class="result-note">' +
      (rec && rec.news.length ? '<span class="rec-new">NEW RECORD!</span>' + esc(rec.news.join('、')) : '') +
      (rec && rec.news.length && hint ? '　' : '') + (hint ? '💡 ' + esc(hint) : '') + '</div>' : '') +
    (winRes ? '<div class="result-loot" aria-label="通關獎勵">' + winRes.rewards.map(function (text, i) {
      var icon = i===0 ? 'icon-coin' : i===1 && !result.opt.moss ? 'res-cluster' : '';
      return '<span>' + (icon ? '<img alt="" src="assets/cg/' + icon + '.png">' : '✦ ') +
        esc(i === 0 ? text.replace('🪙', '金幣 ') : text) + '</span>';
    }).join('') + '</div>' : '') +
    '<div class="result-btns"><button type="button" class="ok"' + (next ? '' : ' autofocus') + '>確定</button>' +
    (!winRes || winRes.stars < 3 ? '<button type="button" class="retry">' + (winRes ? '再挑戰拿 3★' : '重新挑戰') + '</button>' : '') +
    (next ? '<button type="button" class="next" autofocus>' + esc(next.label) + ' ▶</button>' : '') + '</div></div>';
  ov.querySelector('.ok').onclick = function () { ov.close(); };
  ov.querySelectorAll('.retry,.next').forEach(function (btn) { btn.onclick = function () { ov.close(btn.className); }; });
  ov.onclose = function () {
    ov.remove();
    var act = ov.returnValue;
    if (winRes) go(page); // 先更新關卡頁（星數、解鎖），再接著開下一場
    if (act === 'retry') startBattle(result.opt);
    else if (act === 'next') next.go();
  };
  document.body.appendChild(ov);
  ov.showModal();
}
function win() {
  if (!BT || BT.settled) return;
  var turns = BT.turn, stars = turns <= 6 ? 3 : turns <= 12 ? 2 : 1;
  if (BT.opt.waves) {
    if (BT.wave !== BT.opt.waves.length - 1 || BT.foe.units.length) return;
    BT.settled = true; // 獎勵只發一次
    if (BT.opt.moss) return mossReward(mossGoals().filter(Boolean).length);
    stars = 1 + Number(BT.answers > 0) + Number(turns <= 12 || BT.maxCombo >= 3);
    if (BT.opt.goals) { var gl = BT.opt.goals; stars = 1 + Number(turns <= gl[0]) + Number(gl[1] === 'hp' ? BT.hp * 2 >= BT.hpM : BT.maxCombo >= gl[1]); } // 星域關卡：各關自訂三星條件
  }
  BT.settled = true;
  if (BT.opt.wb) return endBattle({ stars: 0, rewards: [] }); // 世界王：不發一般關卡獎勵，傷害交給雲端
  var opt = BT.opt, coins = ttBoost(opt.waves ? BT.loot.coins : opt.lv * 30, 'clearCoin');
  var rewards = ['🪙+' + coins];
  A.coin.add(coins);
  S.inv.cry.s += 2; rewards.push('小型星光水晶×2');
  if (opt.mat) rewards.push(MATS[opt.mat] + '×1');
  if (opt.onWin) opt.onWin({ stars: stars, rewards: rewards });
  if (opt.waves) grantLoot(rewards);
  if (cloudOn() && !opt.practice) { // 戰鬥結果回報雲端稽核（背景執行，不影響結算畫面）
    try {
      cloudTx('battle', { kind: opt.isle ? 'isle' : opt.tower ? 'tower' : opt.mat || opt.ms ? 'mat' : opt.waves ? 'story' : 'orb',
        stage: opt.name, lv: opt.lv, diff: opt.diff != null ? opt.diff : 1, stars: stars, turns: turns, combo: BT.maxCombo }).catch(function () {});
    } catch (e) {}
  }
  save();
  endBattle({ stars: stars, rewards: rewards });
}
function lose() { if (!BT || BT.settled) return; BT.settled = true; setPhase('over'); endBattle(false); }
/* ---------- 星辰世界王討伐戰：用雲端開戰時鎖定的世界王數值打一場（傷害由 worldboss.js 送回雲端） ---------- */
function wbEndBattle(winRes) {
  stopClock(); Sfx.focus('battle', false); Sfx.end(winRes);
  var r = BT, foeLeft = Math.max(0, (r.foe.units || []).reduce(function (n, u) { return n + Math.max(0, u.hp); }, 0));
  var info = { win: !!winRes, turn: r.turn, combo: r.maxCombo, dmg: Math.max(0, Math.round(r.opt.wb.hp0 - foeLeft)), dead: r.hp <= 0 };
  if (noteCombo(r.maxCombo)) save();
  var b = $('cgBattle'); if (b) b.remove(); BT = null; ttLock(false);
  try { r.opt.wb.done(info); } catch (e) { A.toast('⚠️ ' + e.message); }
}
CG.wbBattle = function (P, done) {
  if (BT) return false;
  var t = activeTeam(); if (!t) { A.toast('請先到「隊伍編成」安排隊伍'); go('team'); return false; }
  var th = TW_TH[MS_TH[P.boss.el] || 5], B = P.boss;
  var spec = { el: B.el, d: B.ph >= 4 ? 3 : 2, sh: B.sh || 0, rh: 0, rcd: B.cd, cd: B.cd, scd0: B.scd || 0, scd: B.scd || 0, sk: B.sk || '', conv: 0, ph: 1, guard: 0, lite: 1 };
  var boss = [th[1], 4, [], null, 'boss', { hp: P.hp, atk: B.atk, cd: B.cd, cd1: B.cd1, fix: 1, name: B.name, msb: spec, face: B.face || B.art || '' }];
  startBattle({ name: '世界王・' + B.name, bg: 'bt-el-' + B.el, el: B.el, lv: 60, boss: true, waves: [[boss]], squad: '世界王', moveT: P.moveT,
    wb: { id: P.id, turns: P.turns, hp0: P.hp, atkX: P.atkX, hpX: P.hpX, recX: P.recX, done: done } });
  return true;
};
/* ---------- 星辰公會魔王：沿用上面的結算流程；血條是全公會共同血量，階段依總血量比例（70%／40%／20%）切換 ----------
   階段只往前不倒退；倍率直接指定，不會累乘：強化 ×1.3、狂暴 ×1.5 且 CD −1（最低 1）。 */
var GBO_PH = [null, ['普通階段', ''], ['覺醒階段', '開始施放屬性技能'], ['強化階段', '攻擊 ×1.3'], ['狂暴階段', '攻擊 ×1.5・CD −1']];
function gboPh(u) { var g = u.hp / u.max; return g <= .2 ? 4 : g <= .4 ? 3 : g <= .7 ? 2 : 1; }
function gboApply(u) {
  var m = u.gbo; m.ph = Math.max(m.ph || 1, gboPh(u)); u.msAtkX = m.ph === 4 ? 1.5 : m.ph === 3 ? 1.3 : 1;
  if (m.ph === 4) { u.cd0 = Math.max(1, m.cd - 1); u.cd = Math.min(u.cd, u.cd0); }
}
function gboCast(u) {
  var m = u.gbo, k = m.sk;
  if (k.k === 'heal') enemyHeal(u, Math.max(0, BT.opt.wb.hp0 - u.hp) * k.n); // 只回復這場受到的傷害，不會超過開戰時的血量
  else if (k.k === 'shield') { m.sh = k.t; }
  else msHaz(k.k, k.n, k.t);
  BT.foe.note = m.skill + '：' + m.desc;
}
function gboTick(f) {
  var u = f.units && f.units[0], m = u && u.gbo; if (!m || u.hp <= 0) return;
  if (m.sh > 0) m.sh--; // 護盾剩餘回合（效果在 foeShield）
  if (gboPh(u) > m.ph) { gboApply(u); m.n = 0; gboWake(u); return gboCast(u); }
  if (m.ph >= 2 && (m.n = (m.n || 0) + 1) % m.sk.every === 0) { msAlert(u.name + '・' + m.skill); gboCast(u); }
}
function gboWake(u) { // 進入新階段：魔王覺醒動畫＋技能提示
  var st = $('cgStage'), p = GBO_PH[u.gbo.ph]; if (!st) return; var old = st.querySelector('.gbo-wake'); if (old) old.remove();
  var d = document.createElement('div'); d.className = 'gbo-wake el-' + BT.foe.el; d.setAttribute('role', 'status');
  d.innerHTML = '<i></i>' + (u.face ? '<img src="' + u.face + '" alt="">' : '') + '<div><small>' + esc(u.name) + '</small><b>' + p[0] + '</b><span>' + p[1] + '・' + esc(u.gbo.skill) + '</span></div>';
  st.appendChild(d); if (u.gbo.ph >= 4) Sfx.rage(); else Sfx.play('magic-circle'); stageShake(10); setTimeout(function () { d.remove(); }, 2400);
}
function gboDesc(u) { var m = u && u.gbo; return m ? GBO_PH[m.ph || 1][0] + '・攻擊 CD ' + u.cd0 + '・' + m.skill + '（血量 70% 以下）：' + m.desc + '・40% 以下攻擊 ×1.3・20% 以下攻擊 ×1.5、CD −1' : ''; }
CG.guildBoss = function (P, done) {
  if (BT) return false;
  if (!activeTeam()) { A.toast('請先到「隊伍編成」安排隊伍'); go('team'); return false; }
  var B = P.boss, th = TW_TH[MS_TH[B.el] || 5];
  startBattle({ name: '公會魔王・' + B.name, bg: 'bt-el-' + B.el, el: B.el, lv: 60, boss: true, squad: '公會魔王',
    waves: [[[th[1], 4, [], null, 'boss', { hp: P.hp, max: P.hp0, atk: B.atk, cd: B.cd, fix: 1, name: B.name, face: B.face || '', gbo: { cd: B.cd, sk: B.sk, skill: B.skill, desc: B.desc } }]]],
    wb: { id: P.id, title: '公會魔王', turns: P.turns, hp0: P.hp, done: done } });
  return true;
};
CG.wbArt = function (el) { try { var th = TW_TH[MS_TH[el] || 5], art = WAVE_ART[th[1]]; return art && /^[a-z]/.test(art) ? 'assets/cg/' + art + '.png' : ''; } catch (e) { return ''; } };
function wbLoad() { if (!S.inv || S.user !== A.user()) load(); }
CG.wbReady = function () { try { wbLoad(); return !!activeTeam(); } catch (e) { return true; } };
CG.wbPower = function () { try { wbLoad(); return teamPower(activeTeam()) || 0; } catch (e) { return 0; } };

/* ---------- 密技：opencards 解鎖所有卡片／money 抽卡資源 ---------- */
var CHEATS = ['opencards', 'money', 'momey'];
CG.cheat = function (code) {
  code = String(code).toLowerCase();
  if (CHEATS.indexOf(code) < 0) return false;
  if (A.cloud && A.cloud.on && !(A.isTeacher && A.isTeacher())) return false; // 雲端模式：只有管理員帳號能用密技
  var now = Date.now(); if (CG._lastCheat && now - CG._lastCheat < 1500) return true; CG._lastCheat = now; // 鍵盤與輸入框同時偵測時只觸發一次
  if (!S.inv || S.user !== A.user()) load();
  if (code === 'money' || code === 'momey') {
    S.inv.tickets += 100; S.inv.frag += 10000; A.coin.add(10000); A.wallet.add('starGem', 5000); save();
    A.toast('💰 密技啟動！獲得 星願券 ×100、星辰碎片 ×10,000、金幣 ×10,000、星鑽 ×5,000');
    var rt = $('cgRoot'); if (rt && rt.classList.contains('open')) render();
    return true;
  }
  var n = 0;
  CARDS.forEach(function (d) { if (!S.cards.some(function (c) { return c.cid === d.id; })) { S.cards.push(newInst(d.id)); n++; } });
  save();
  A.toast(n ? '✨ 密技啟動！解鎖 ' + n + ' 張卡片，全部 ' + CARDS.length + ' 張已收集' : '✨ 所有卡片都已經解鎖囉');
  var root = $('cgRoot'); if (root && root.classList.contains('open')) render();
  return true;
};
(function () {
  var buf = '';
  document.addEventListener('keydown', function (e) {
    // 用實體按鍵（e.code）判斷，中文輸入法（注音、倉頡）開著也能觸發
    var m = /^Key([A-Z])$/.exec(e.code || ''), ch = m ? m[1].toLowerCase() : (e.key && e.key.length === 1 ? e.key.toLowerCase() : '');
    if (!ch) return;
    buf = (buf + ch).slice(-12);
    CHEATS.some(function (c) { if (buf.slice(-c.length) === c) { buf = ''; CG.cheat(c); return true; } });
  });
  document.addEventListener('input', function (e) { // 手機虛擬鍵盤：在任何輸入框打 opencards 也可以
    var t = e.target; if (!t || typeof t.value !== 'string') return;
    var m = t.value.match(/(opencards|money|momey)$/i);
    if (m) { t.value = t.value.slice(0, -m[1].length); CG.cheat(m[1]); }
  });
})();

/* ---------- GM 遊戲設定（卡牌／道具／召喚）----------
   GM 管理中心發布的「覆寫值」套在程式內建資料上：沒改的欄位維持原本設定，
   停用卡片不會從召喚抽到，但玩家已持有的照常使用。進行中的戰鬥不會被中途改變。 */
var GCFG_KEY = 'zodiac_gamecfg', GCFG = { ver: 0 }, GCFG_WAIT = null, GCFG_BASE = null;
function gcClone(o) { return JSON.parse(JSON.stringify(o)); }
function gcSnap() {
  if (GCFG_BASE) return;
  GCFG_BASE = { cards: CARDS.map(gcClone), items: gcClone(ITEMS), rate: {}, ratio: gcClone(ITEM_RATIO), pity: PITY_SSR, gem: GEM_PER_TICKET, ev: EVENT_LIMITED };
  Object.keys(RARITY).forEach(function (k) { GCFG_BASE.rate[k] = RARITY[k].rate; });
}
var GC_TXT = ['zh', 'en', 'race', 'job', 'sentence', 'story', 'word'];
function gcSafe(s) { return String(s).replace(/[<>]/g, ''); }
function gcPath(s) { return /^(assets\/[^"'<>\s]+|https:\/\/[^"'<>\s]+)$/.test(String(s || '')) ? String(s) : ''; }
function gcCard(d, o) {
  GC_TXT.forEach(function (k) { if (typeof o[k] === 'string' && o[k].trim()) d[k] = gcSafe(o[k]); });
  if (ELEMENTS[o.el]) d.el = o.el;
  if (RARITY[o.rar]) d.rar = o.rar;
  if (o.maxRar && RAR_STAGE[o.maxRar] != null) d.maxRar = o.maxRar;
  ['hpM', 'atkM', 'recM', 'cd'].forEach(function (k) { if (+o[k] > 0) d[k] = Math.round(+o[k]); });
  if (o.skillName || o.skillDesc) { d.skill.name = gcSafe(o.skillName || d.skill.name); d.skill.desc = gcSafe(o.skillDesc || d.skill.desc); } // 保留 skill.fx 效果設定
  if (o.leadName || o.leadDesc || +o.leadMult > 0) { d.lead.name = gcSafe(o.leadName || d.lead.name); d.lead.desc = gcSafe(o.leadDesc || d.lead.desc); if (+o.leadMult > 0) d.lead.mult = +o.leadMult; } // 保留 lead.all/hp/time/rec 擴充欄位
  if (gcPath(o.art)) { d.art = gcPath(o.art); d.tiers = null; }
  if (gcPath(o.avatar)) d.avatar = gcPath(o.avatar);
  d.off = !!o.off;
}
function applyGameCfg(c) {
  gcSnap(); c = c || { ver: 0 };
  CARDS.length = 0;
  GCFG_BASE.cards.forEach(function (b) { var d = gcClone(b), o = (c.cards || {})[d.id]; if (o) gcCard(d, o); CARDS.push(d); });
  (c.added || []).forEach(function (a) { // 新增卡牌：以某張內建卡為範本複製
    var t = GCFG_BASE.cards.find(function (b) { return b.id === +a.from; });
    if (!t || !(+a.id > 1000) || cardDef(+a.id)) return;
    var d = gcClone(t); d.id = +a.id; d.added = true; gcCard(d, a); CARDS.push(d);
  });
  Object.keys(ITEMS).forEach(function (k) { if (!GCFG_BASE.items[k]) delete ITEMS[k]; });
  Object.keys(GCFG_BASE.items).forEach(function (k) {
    var it = ITEMS[k] = gcClone(GCFG_BASE.items[k]), o = (c.items || {})[k]; if (!o) return;
    ['zh', 'en', 'desc', 'sen'].forEach(function (f) { if (typeof o[f] === 'string' && o[f].trim()) it[f] = gcSafe(o[f]); });
    if (RARITY[o.rar]) it.rar = o.rar;
    if (o.w !== undefined && o.w !== '' && +o.w >= 0) it.w = +o.w;
  });
  var s = c.summon || {};
  Object.keys(RARITY).forEach(function (k) {
    RARITY[k].rate = s.rate && s.rate[k] >= 0 ? +s.rate[k] : GCFG_BASE.rate[k];
    ITEM_RATIO[k] = s.ratio && s.ratio[k] >= 0 ? +s.ratio[k] : GCFG_BASE.ratio[k];
  });
  PITY_SSR = s.pity > 0 ? Math.round(s.pity) : GCFG_BASE.pity;
  GEM_PER_TICKET = s.gem > 0 ? Math.round(s.gem) : GCFG_BASE.gem;
  EVENT_LIMITED = typeof s.ev === 'boolean' ? s.ev : GCFG_BASE.ev;
  RATE_ROWS.forEach(function (r) { r[3] = (RARITY[r[0].toUpperCase()].rate * 100).toFixed(2) + '%'; });
  applyBattleCfg(c);
  applyImages((c || {}).images);
  if (window.ZLAYOUT) ZLAYOUT.apply(((c || {}).layout || {}).home || null);
  GCFG = c;
}
/* ---------- GM 遊戲設定：轉珠戰鬥數值、森林主線關卡、十二星域、怪物名稱與圖片 ---------- */
var GB = null, FOREST_SKILLS = ['燃燒', '回血', '冰凍', '火盾', '鎖定', '狂暴', '連擊盾', '召喚', '英文封印', '魔法封印', '第二形態',
  '高防禦', '反傷', '復活', '死限', '縮時', '中毒', '暗盤', '屬性盾', '回復盾', '噬能', '第三形態'];
function gbSnap() { if (!GB) GB = { bcfg: gcClone(BCFG), ranks: gcClone(RANKS), drops: gcClone(ENEMY_DROPS), forest: gcClone(FOREST), story: gcClone(STORY), waveArt: gcClone(WAVE_ART), shields: gcClone(SHIELDS), monNames: gcClone(MON_NAMES), isles: gcClone(ISLES) }; }
function gbObj(dst, src) { Object.keys(dst).forEach(function (k) { delete dst[k]; }); Object.keys(src).forEach(function (k) { dst[k] = gcClone(src[k]); }); }
function gbNum(v, d, lo, hi) { v = +v; return v === v && v >= lo && v <= hi && v !== '' ? v : d; }
function applyBattleCfg(c) {
  gbSnap(); c = c || {};
  var o = (c.battle || {}).orb || {}, st = c.stages || {}, mo = c.monsters || {}, rn = mo.rename || {}, ar = mo.art || {}, safe = function (s) { return String(s).replace(/[<>]/g, ''); };
  Object.keys(GB.bcfg).forEach(function (k) {
    var d = GB.bcfg[k], v = o[k];
    BCFG[k] = Array.isArray(d) ? (Array.isArray(v) && v.length === d.length && v.every(function (x) { return +x >= 0; }) ? v.map(Number) : d.slice()) : (v !== undefined && v !== '' && +v >= 0 ? +v : d);
  });
  if (Array.isArray(st.isleLv) && st.isleLv.length === 2 && +st.isleLv[0] >= 1) BCFG.isleLv = st.isleLv.map(Number);
  RANKS.forEach(function (r, i) { var v = (o.ranks || [])[i] || []; r[1] = +v[0] > 0 ? +v[0] : GB.ranks[i][1]; r[2] = +v[1] > 0 ? +v[1] : GB.ranks[i][2]; });
  ENEMY_DROPS.forEach(function (row, i) { row.forEach(function (_, j) { var v = ((o.drops || [])[i] || [])[j]; row[j] = v !== undefined && v !== null && v !== '' && +v >= 0 && +v <= 100 ? +v : GB.drops[i][j]; }); });
  FOREST.forEach(function (s, i) { // 原地修改（第 1 關用物件本身判斷特殊關卡）
    var b = gcClone(GB.forest[i]), ov = (st.forest || {})[i] || {};
    s.length = 0; b.forEach(function (x) { s.push(x); });
    if (ov.name) s[0] = safe(ov.name);
    s[1] = gbNum(ov.lv, s[1], 1, 200); s[2] = Math.max(s[1], gbNum(ov.lvMax, s[2], 1, 200));
    if (Array.isArray(ov.reward) && (ITEMS[ov.reward[0]] || ov.reward[0] === 'ticket' || ELEMENTS[ov.reward[0]]) && +ov.reward[1] > 0) s[3] = [ov.reward[0], Math.round(+ov.reward[1])];
    if (ELEMENTS[ov.el]) s[7] = ov.el;
    if (i > 0) {
      s[4] = Math.round(gbNum(ov.floors, s[4], 3, 10));
      if (Array.isArray(ov.mobs)) { var m = ov.mobs.filter(function (n) { return GB.waveArt[n] !== undefined; }); if (m.length) s[5] = m.slice(0, 6); }
      if (ov.boss && GB.waveArt[ov.boss] !== undefined) s[6] = ov.boss;
      if (Array.isArray(ov.skills)) s[8] = ov.skills.filter(function (k) { return FOREST_SKILLS.indexOf(k) >= 0; });
    }
    s[10] = Math.round(gbNum(ov.pMin, b[10] || 0, 0, 99999999)); s[11] = Math.round(gbNum(ov.pRec, b[11] || 0, 0, 99999999)); // 0 = 依建議等級自動計算戰力門檻
    s[5] = s[5].map(function (n) { return rn[n] || n; }); s[6] = rn[s[6]] || s[6];
  });
  STORY.forEach(function (ch, ci) { // 主線第 2 章起：章名/屬性/背景 + 逐關覆寫（同森林關卡欄位）
    var bc = GB.story[ci], ov = (st.story || {})[ch.key] || {}, so = ov.stages || {};
    ch.name = ov.name ? safe(ov.name) : bc.name;
    ch.el = ELEMENTS[ov.el] ? ov.el : bc.el;
    ch.bg = /^bt-[\w-]+$/.test(ov.bg || '') ? ov.bg : bc.bg;
    ch.stages.forEach(function (s, i) {
      var b = gcClone(bc.stages[i]), o = so[i] || {};
      s.length = 0; b.forEach(function (x) { s.push(x); });
      if (o.name) s[0] = safe(o.name);
      s[1] = gbNum(o.lv, s[1], 1, 300); s[2] = Math.max(s[1], gbNum(o.lvMax, s[2], 1, 300));
      if (Array.isArray(o.reward) && (ITEMS[o.reward[0]] || o.reward[0] === 'ticket' || ELEMENTS[o.reward[0]]) && +o.reward[1] > 0) s[3] = [o.reward[0], Math.round(+o.reward[1])];
      if (ELEMENTS[o.el]) s[7] = o.el;
      s[4] = Math.round(gbNum(o.floors, s[4], 3, 10));
      if (Array.isArray(o.mobs)) { var m = o.mobs.filter(function (n) { return GB.waveArt[n] !== undefined; }); if (m.length) s[5] = m.slice(0, 6); }
      if (o.boss && GB.waveArt[o.boss] !== undefined) s[6] = o.boss;
      if (Array.isArray(o.skills)) s[8] = o.skills.filter(function (k) { return FOREST_SKILLS.indexOf(k) >= 0; });
      s[10] = Math.round(gbNum(o.pMin, b[10] || 0, 0, 99999999)); s[11] = Math.round(gbNum(o.pRec, b[11] || 0, 0, 99999999));
      s[5] = s[5].map(function (n) { return rn[n] || n; }); s[6] = rn[s[6]] || s[6];
    });
  });
  gbObj(WAVE_ART, GB.waveArt);
  Object.keys(GB.waveArt).forEach(function (n) { if (ar[n]) WAVE_ART[n] = ar[n]; if (rn[n]) WAVE_ART[rn[n]] = WAVE_ART[n]; });
  gbObj(SHIELDS, GB.shields); Object.keys(GB.shields).forEach(function (n) { if (rn[n]) SHIELDS[rn[n]] = SHIELDS[n]; });
  gbObj(MON_NAMES, GB.monNames); Object.keys(MON_NAMES).forEach(function (el) { MON_NAMES[el] = rn[MON_NAMES[el]] || MON_NAMES[el]; });
  ISLES.forEach(function (m, i) { var b = GB.isles[i], ov = (st.isles || {})[m[0]] || {}; m[2] = ov.area ? safe(ov.area) : b[2]; m[3] = ELEMENTS[ov.el] ? ov.el : b[3]; });
  if (WQ.cfgApply) WQ.cfgApply(c, GB.monNames);
  TWC = c.tower && typeof c.tower === 'object' ? c.tower : {}; // 星座試煉塔（GM 設定）
  MSC = c.matst && typeof c.matst === 'object' ? c.matst : {}; // 星辰素材關卡（GM 設定）
}
CG.wordBase = function () { return WQ.wordBase(); };
CG.wqLevel = function (r, id) { return WQ.levelOf(r, id); };
/* 我的學習（learning.js）用：讀寫目前帳號的單字紀錄（和單字冒險同一份資料） */
CG.learn = {
  ready: function () { if (!A.user()) return false; if (!S.inv || S.user !== A.user()) load(); return true; },
  words: function () { return CG.learn.ready() ? S.words || {} : {}; },
  level: function (id) { return WQ.levelOf((S.words || {})[id], id); },
  record: function (id, type, ok) { if (!CG.learn.ready()) return 0; var d = WQ.record(id, type, ok); save(); return d; },
  fix: function (id) { // 錯題本練習時答對：待訂正的字馬上算訂正，到期的字前進一格
    if (!CG.learn.ready()) return false; var r = (S.words || {})[id], mb = WQ.mbGet(r), now = Date.now();
    if (!mb || mb.done || (mb.s > 0 && mb.due > now)) return false;
    var ok = WQ.mbStep(r, now); save(); return ok;
  },
  book: function (id) { return WQ.mbGet((S.words || {})[id]); },
  addBook: function (id) { if (!CG.learn.ready()) return false; var ok = WQ.mbAdd(id); save(); return ok; },
  days: function () { return WQ.mbDays.slice(); },
  pic: function (ans) { return WQ.pic(ans); },
  stage: function () { if (!CG.learn.ready()) return null; var n = 0; (window.STAGES || []).some(function (s) { if (!WQ.stars(s.stage) && WQ.unlocked(s.stage)) { n = s.stage; return true; } }); return n ? { n: n, cleared: (window.STAGES || []).filter(function (s) { return WQ.stars(s.stage) > 0; }).length, total: (window.STAGES || []).length } : null; }
};
CG.wordInfo = function (id) { var w = (window.WORDBANK || []).filter(function (x) { return x.id === id; })[0]; return w ? { en: w.en, zh: w.s.map(function (x) { return x[1]; }).join('；') } : null; };
CG.cfgNow = function () { // 目前套用中的關卡／怪物／戰鬥數值（檢查用）
  return gcClone({ bcfg: BCFG, ranks: RANKS, drops: ENEMY_DROPS, forest: FOREST, story: STORY, waveArt: WAVE_ART, shields: SHIELDS, monNames: MON_NAMES, isles: ISLES, wq: WQ.cfgNow() });
};
function battleBase() {
  gbSnap();
  var wb = WQ.cfgBase(), chn = wb.ch, out = [], seen = {}, orb = gcClone(GB.bcfg); delete orb.isleLv;
  orb.ranks = GB.ranks.map(function (r) { return [r[1], r[2]]; }); orb.drops = gcClone(GB.drops);
  function add(n, art, where, kind) {
    if (!n) return;
    if (seen[n]) { if (seen[n].where.indexOf(where) < 0) seen[n].where.push(where); return; }
    seen[n] = { name: n, art: art, where: [where], kind: kind }; out.push(seen[n]);
  }
  var chData = [{ name: CHAPTERS[0][0], stages: GB.forest }].concat(GB.story.map(function (c) { return { name: c.name, stages: c.stages }; })),
    monWhere = {}, monKind = {};
  chData.forEach(function (c) {
    c.stages.forEach(function (s) {
      s[5].concat([s[6]]).forEach(function (n) {
        var w = '主線・' + c.name;
        if ((monWhere[n] = monWhere[n] || []).indexOf(w) < 0) monWhere[n].push(w);
        if (s[6] === n) monKind[n] = '頭目'; else monKind[n] = monKind[n] || '小怪';
      });
    });
  });
  Object.keys(GB.waveArt).forEach(function (n) { (monWhere[n] || ['主線・其他']).forEach(function (w) { add(n, GB.waveArt[n], w, monKind[n] || '小怪'); }); });
  Object.keys(wb.foes).forEach(function (k) { wb.foes[k].forEach(function (f, j) { f.slice(0, -1).forEach(function (n, t) { add(n, f[f.length - 1], '單字冒險・' + chn[k], j === 4 ? '頭目' : t ? '首領' : '小怪'); }); }); });
  [[wb.word, chn[1]]].forEach(function (p) { p[0].forEach(function (w) { w[1].forEach(function (e) { add(e[0], e[1], '單字冒險・' + p[1], e[2] >= 3 ? '頭目' : e[2] ? '首領' : '小怪'); }); }); });
  EKEYS.forEach(function (el) { add(GB.monNames[el], wb.monArt[el], '十二星域・試煉塔・元素試煉', '小怪'); });
  return {
    battle: { orb: orb, wq: wb.wq }, rankNames: GB.ranks.map(function (r) { return r[0]; }), dropItems: DROP_ITEMS.slice(), skills: FOREST_SKILLS.slice(),
    stages: { forestName: CHAPTERS[0][0], forest: GB.forest.map(function (s) { return { name: s[0], lv: s[1], lvMax: s[2], reward: s[3], floors: s[4], mobs: s[5], boss: s[6], el: s[7], skills: s[8], pMin: s[10] || 0, pRec: s[11] || 0 }; }),
      story: GB.story.map(function (c) { return { key: c.key, name: c.name, el: c.el, bg: c.bg,
        stages: c.stages.map(function (s) { return { name: s[0], lv: s[1], lvMax: s[2], reward: s[3], floors: s[4], mobs: s[5], boss: s[6], el: s[7], skills: s[8], pMin: s[10] || 0, pRec: s[11] || 0 }; }) }; }),
      bgs: ['bt-story-forest', 'bt-forest', 'bt-snow', 'bt-desert', 'bt-island', 'bt-castle', 'bt-library', 'bt-throne', 'bt-star', 'bt-meadow', 'bt-garden'],
      isles: GB.isles.map(function (m) { return { k: m[0], star: m[1], area: m[2], el: m[3] }; }), isleLv: GB.bcfg.isleLv.slice(), wqCh: chn.slice() },
    monsters: out
  };
}

/* ---------- GM 遊戲設定：圖片替換（把網站裡的某張圖換成 GM 上傳的圖，不改動原本的檔案） ---------- */
var IMGR = { map: {}, n: 0, obs: null, css: null, hooked: false };
var IMG_OK = /^(https:\/\/[^\s"'()<>\\]+|assets\/[^\s"'()<>\\]+|data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+\/=]+)$/;
/* 放進 CSS 變數的圖片要用完整網址：樣式檔在 css/ 裡，相對路徑會從 css/ 開始找 */
function cssUrl(p) { return 'url(' + new URL(p, document.baseURI).href.replace(/[()'"]/g, function (c) { return '%' + c.charCodeAt(0).toString(16); }) + ')'; }
function imgAbs(p, base) { try { var u = new URL(p, base || location.href); u.search = ''; u.hash = ''; return decodeURI(u.href); } catch (e) { return ''; } }
function imgSwap(p, base) { return IMGR.n && p && !/^data:/.test(p) ? IMGR.map[imgAbs(p, base)] || null : null; }
function imgUrls(txt, base) { // 把 CSS 文字裡的 url(...) 換掉；沒有要換的回傳 null
  var hit = false, out = String(txt).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, function (m, q, p) { var r = imgSwap(p, base); if (!r) return m; hit = true; return 'url("' + r + '")'; });
  return hit ? out : null;
}
function imgFixEl(el) {
  if (el.nodeType !== 1) return;
  if (el.tagName === 'IMG' || el.tagName === 'SOURCE') {
    var s = el.getAttribute('src');
    if (el.dataset.zimg && s === el.dataset.zimgTo) { var r0 = imgSwap(el.dataset.zimg); if (!r0) { el.setAttribute('src', el.dataset.zimg); delete el.dataset.zimg; delete el.dataset.zimgTo; } else if (r0 !== s) { el.dataset.zimgTo = r0; el.setAttribute('src', r0); } }
    else if (s) { var r = imgSwap(s); if (r) { el.dataset.zimg = s; el.dataset.zimgTo = r; el.setAttribute('src', r); } else if (el.dataset.zimg) { delete el.dataset.zimg; delete el.dataset.zimgTo; } }
  }
  var st = el.getAttribute('style');
  if (st && st.indexOf('url(') >= 0) {
    if (el.dataset.zbg && st === el.dataset.zbgTo) { var again = imgUrls(el.dataset.zbg); if (again !== st) { if (again) { el.dataset.zbgTo = again; el.setAttribute('style', again); } else { el.setAttribute('style', el.dataset.zbg); delete el.dataset.zbg; delete el.dataset.zbgTo; } } }
    else { var ns = imgUrls(st); if (ns) { el.dataset.zbg = st; el.dataset.zbgTo = ns; el.setAttribute('style', ns); } }
  }
}
function imgScan(root) {
  if (!root || root.nodeType !== 1) return;
  imgFixEl(root);
  root.querySelectorAll('img,source,[style*="url("]').forEach(imgFixEl);
}
function imgCss() { // CSS 檔裡的背景圖：加一份覆寫規則
  var out = [];
  function walk(rules, base) {
    [].forEach.call(rules || [], function (r) {
      if (r.cssRules && !r.selectorText) return walk(r.cssRules, base);
      if (!r.style || !r.selectorText) return;
      ['background-image', 'background', 'content', 'list-style-image', 'border-image-source', 'mask-image', '-webkit-mask-image'].forEach(function (k) {
        var v = r.style.getPropertyValue(k); if (!v || v.indexOf('url(') < 0) return;
        var nv = imgUrls(v, base); if (nv) out.push(r.selectorText + '{' + (k === 'background' ? 'background-image' : k) + ':' + (k === 'background' ? (nv.match(/url\("[^"]+"\)/g) || []).join(',') : nv) + ' !important}');
      });
    });
  }
  [].forEach.call(document.styleSheets, function (sh) { if (sh.ownerNode === IMGR.css) return; try { walk(sh.cssRules, sh.href || location.href); } catch (e) { } });
  if (!IMGR.css) { IMGR.css = document.createElement('style'); IMGR.css.id = 'zImgCss'; document.head.appendChild(IMGR.css); }
  IMGR.css.textContent = out.join('\n');
}
function imgHook() { // new Image()／img.src = … 也要換（動畫、預先載入）
  if (IMGR.hooked) return; IMGR.hooked = true;
  var d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  if (!d || !d.set) return;
  Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: d.enumerable, get: d.get,
    set: function (v) { var r = imgSwap(String(v)); if (r) { this.dataset.zimg = String(v); this.dataset.zimgTo = r; } d.set.call(this, r || v); } });
}
function applyImages(c) {
  var rep = (c && c.replace) || {}, m = {}, n = 0;
  Object.keys(rep).forEach(function (k) { var v = String(rep[k] || ''); if (/^assets\/[^\s"'()<>\\]+$/.test(k) && IMG_OK.test(v)) { m[imgAbs(k)] = v; n++; } });
  var had = IMGR.n; IMGR.map = m; IMGR.n = n;
  if (!n && !had) return;
  imgHook(); imgScan(document.documentElement); imgCss();
  if (!IMGR.obs) {
    IMGR.obs = new MutationObserver(function (list) {
      if (!IMGR.n) return;
      list.forEach(function (x) { if (x.type === 'childList') x.addedNodes.forEach(imgScan); else imgFixEl(x.target); });
    });
    IMGR.obs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'style'] });
    window.addEventListener('load', imgCss);
  }
}
CG.imgSwap = function (p) { return imgSwap(p) || p; };

function gcUrl() { return (window.ZODIAC_CLOUD && window.ZODIAC_CLOUD.url) || ''; }
function gcStored() { // 雲端模式：上次下載的正式版；本機預覽：GM 管理中心發布在這個瀏覽器的正式版
  try {
    if (!gcUrl()) { var pv = JSON.parse(localStorage.getItem('zodiac_cloud_preview') || '{}'); return (pv.cfg && pv.cfg.pub) || null; }
    return JSON.parse(localStorage.getItem(GCFG_KEY) || 'null');
  } catch (e) { return null; }
}
function gcBusy() { var r = $('cgRoot'); return !!(BT || (WQ.active && WQ.active()) || (r && r.classList.contains('open'))); } // 正在玩星辰守護戰（可能在戰鬥中）
function gcOffer(c) { // 有新版設定：不在遊戲畫面裡就馬上套用，否則等回到首頁
  if (!c || (+c.ver || 0) === (+GCFG.ver || 0)) return;
  if (gcBusy()) { GCFG_WAIT = c; return; }
  GCFG_WAIT = null; applyGameCfg(c); S.inv = null; S.user = '';
}
function gcFetch() {
  if (!gcUrl()) return Promise.resolve();
  return fetch(gcUrl() + '?cfg=1').then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.success) return;
    try { localStorage.setItem(GCFG_KEY, JSON.stringify(j.cfg || { ver: 0 })); } catch (e) { }
    gcOffer(j.cfg || { ver: 0 });
  }).catch(function () { /* 離線：沿用上次的設定 */ });
}
CG.cfgCheck = function (ver) { if ((+ver || 0) !== (+GCFG.ver || 0)) gcFetch(); }; // index.html 的 syncCheck 每 1 分鐘呼叫
CG.cfgVer = function () { return +GCFG.ver || 0; };
CG.baseData = function () { // GM 管理中心用：程式內建的原始資料（不含覆寫）
  gcSnap();
  return { cards: GCFG_BASE.cards.map(function (d) { return { id: d.id, zh: d.zh, en: d.en, race: d.race, job: d.job, el: d.el, rar: d.rar, maxRar: STAGE_RAR[evoCapOf(d)], hpM: d.hpM, atkM: d.atkM, recM: d.recM, cd: d.cd,
      skillName: d.skill.name, skillDesc: d.skill.desc, leadName: d.lead.name, leadDesc: d.lead.desc, leadMult: d.lead.mult, sentence: d.sentence, story: d.story, img: avatarOf(d), art: faceOf(d) }; }),
    items: Object.keys(GCFG_BASE.items).map(function (k) { var it = GCFG_BASE.items[k]; return { k: k, zh: it.zh, en: it.en, desc: it.desc, sen: it.sen, rar: it.rar, w: it.w, cat: it.cat, mat: it.mat || '', lim: !!it.lim, ic: itemFace(k) }; }),
    summon: { rate: gcClone(GCFG_BASE.rate), ratio: gcClone(GCFG_BASE.ratio), pity: GCFG_BASE.pity, gem: GCFG_BASE.gem, ev: GCFG_BASE.ev },
    elements: Object.keys(ELEMENTS).map(function (k) { return { k: k, name: ELEMENTS[k].name }; }), b: battleBase() };
};
if (!window.ZGM) { // GM 管理中心要看原始資料，不套用
  applyGameCfg(gcStored());
  var gcInv = CG.invalidate;
  CG.invalidate = function () { // 回到首頁：套用等待中的新設定；本機預覽重新讀一次
    gcInv();
    if (GCFG_WAIT) gcOffer(GCFG_WAIT);
    else if (!gcUrl()) gcOffer(gcStored() || { ver: 0 });
  };
  gcFetch();
}

/* ---------- 啟動 ---------- */
document.addEventListener('DOMContentLoaded', function () {
  var btn = $('cgEntry'); if (btn) btn.addEventListener('click', function () { open('menu'); });
  document.querySelectorAll('[data-cg]').forEach(function (b) {
    b.addEventListener('click', function () { open(b.dataset.cg); });
  });
});
})();
