/* =====================================================================
   閱讀管理（GM 管理中心 → 學習 → 📚 閱讀管理）：閱讀探索第二階段
   - 文章管理：新增／修改／上架文章（英文原文、中文翻譯、重點單字、5W1H、閱讀測驗、封面、難度、適用年級、獎勵）
     內建 40 課可以下架、改獎勵和適用年級（只有超級GM）
   - 閱讀統計：學生的閱讀時間、正確率、錯題（教師只看得到自己負責的班級，由伺服器過濾）
   - 指定閱讀：開「班級學習管理」的新增任務，種類＝閱讀探索
   - 班級挑戰（第三階段）：全班在期間內讀完 N 篇；達成後由老師按「發放獎勵」寄到有參加的學生信箱（只能發一次）
   - 第六階段：自動出題題型（故事排序、克漏字、句意配對）每篇可選、閱讀護照主題、班級共讀（指定 1～5 篇＋喜歡星星）、課文朗讀統計
   權限一律由伺服器檢查（GAS 的 gm()、tScope()）；這裡只負責畫面。teacher.js 呼叫 ZReadAdmin.paint(body, api)
   ===================================================================== */
(function () {
  'use strict';
  var LV = { 1: '初階（5 題）', 2: '基礎（8 題）', 3: '中階（10 題）', 4: '進階（15 題）', 5: '大師（20 題）' };
  var LVQ = { 1: 5, 2: 8, 3: 10, 4: 15, 5: 20 };
  var W5 = ['Who', 'What', 'Where', 'When', 'Why', 'How'];
  var W5Z = { Who: '誰', What: '什麼', Where: '哪裡', When: '何時', Why: '為什麼', How: '如何' };
  var DEF = { first: [100, 30], three: [50, 20] };
  var QTS = [['tf', '是非題'], ['fill', '填空題'], ['order', '句子排序'], ['seq', '故事排序'], ['cloze', '克漏字'], ['match', '句意配對']]; // 系統自動出題的題型（和雲端 RD_QT 相同）
  var THS = [['A', '🐾 動物寵物'], ['F', '🏠 家人家庭'], ['S', '🎒 學校朋友'], ['H', '🎨 興趣嗜好'], ['D', '🍎 食物健康'], ['N', '🔬 自然科學'], ['W', '🌏 世界文化'], ['X', '📚 綜合閱讀']]; // 閱讀護照主題（和雲端 RP_TH 相同）
  var QTN = { mc: '選擇', tf: '是非', fill: '填空', order: '排序', seq: '故事排序', cloze: '克漏字', match: '配對' };
  function qtHtml(qt) { qt = Array.isArray(qt) && qt.length ? qt : QTS.map(function (x) { return x[0]; }); return '<h6>🧩 系統自動出題的題型 <small>選擇題以外的題目由系統從課文自動出（每次題目都不一樣）；都不勾＝全部題型</small></h6><div class="cr-chips">' + QTS.map(function (x) { var on = qt.indexOf(x[0]) >= 0; return '<label class="cr-ck' + (on ? ' on' : '') + '"><input type="checkbox" data-qt="' + x[0] + '"' + (on ? ' checked' : '') + '> ' + x[1] + '</label>'; }).join('') + '</div>'; }
  function readQt(b) { var o = []; b.querySelectorAll('[data-qt]').forEach(function (i) { if (i.checked) o.push(i.dataset.qt); }); return o.length && o.length < QTS.length ? o : null; }
  function qtBind(b, f) { b.querySelectorAll('[data-qt]').forEach(function (i) { i.addEventListener('change', function () { i.parentNode.classList.toggle('on', i.checked); if (f) f.qt = readQt(b); X.dirty(true); }); }); }
  var GRADES = ['國小一年級', '國小二年級', '國小三年級', '國小四年級', '國小五年級', '國小六年級', '國小三～四年級', '國小五～六年級', '國中一年級', '國中二年級', '國中三年級'];
  var R = { sub: 'list', lv: 'all', src: 'all', q: '', j: null, err: '', edit: null, bi: '', st: null, stErr: '', stCls: '', stDays: 30, stStu: '', stLoading: false, ch: null, chErr: '', chEd: null, chBusy: false, ev: null, evErr: '', evEd: null, evBusy: false };
  var X = null; // teacher.js 傳進來的工具：call、toast、esc、body、isT、can、user、dirty、kpi、csvDown、assign
  function esc(s) { return X.esc(s); }
  function E() { return X.body(); }

  /* ---------- 資料 ---------- */
  function builtins() { return (window.ZREAD || []).map(function (u) { var id = 'b' + u.n, o = (R.j && R.j.ov[id]) || {}; return { id: id, n: u.n, zt: u.zt, t: u.t, lv: u.lv || 1, c: u.c || '', q: u.q || [], tr: u.tr || [], v: u.v || [], w: u.w || [], gr: o.gr || '', rw: o.rw || DEF, qt: o.qt || null, on: o.on !== false, builtin: true, mine: !X.isT(), cls: [], by: '內建教材' }; }); }
  function all() { return R.j ? builtins().concat(R.j.arts) : []; }
  function load() {
    return X.call('adminReadList', {}).then(function (j) { R.j = j; DEF = j.def || DEF; R.err = ''; }).catch(function (e) { R.err = e.message; });
  }
  function ready(fn) { if (R.j) return fn(); load().then(fn); }

  /* ---------- 主畫面 ---------- */
  function paint(body, api) {
    if (api) X = api;
    if (!R.j && !R.err) { E().innerHTML = '<p class="tc-wait">讀取閱讀文章中…</p>'; load().then(function () { paint(); }); return; }
    if (R.err && !R.j) { E().innerHTML = '<p class="tc-err">⚠️ ' + esc(R.err) + '</p><p><button class="tc-btn ghost gm-sm" data-rre>↻ 重新讀取</button></p>'; E().querySelector('[data-rre]').onclick = function () { R.err = ''; paint(); }; return; }
    var subs = [['list', '📚 文章管理'], ['stats', '📈 閱讀統計'], ['note', '💬 讀後心得'], ['ch', '🏆 班級挑戰'], ['ev', '🌟 主題活動']];
    var h = R.sub === 'note' ? noteHtml() : R.sub === 'ch' ? chHtml() : R.sub === 'ev' ? evHtml() : R.sub === 'stats' ? statsHtml() : R.edit ? editHtml() : R.bi ? biHtml() : listHtml();
    E().innerHTML = '<div class="gm-subtabs">' + subs.map(function (x) { return '<button type="button" data-rsub="' + x[0] + '" class="' + (R.sub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') +
      '<button type="button" class="tc-btn ghost gm-sm" data-rre style="margin-left:auto">↻ 重新整理</button></div>' + h;
    var b = E();
    b.querySelectorAll('[data-rsub]').forEach(function (x) { x.onclick = function () { if (!leave()) return; R.sub = x.dataset.rsub; R.edit = null; R.bi = ''; R.evErr = ''; R.chErr = ''; paint(); }; });
    b.querySelector('[data-rre]').onclick = function () { if (!leave()) return; R.j = null; R.st = null; R.ch = null; R.chEd = null; R.ev = null; R.evEd = null; R.evErr = ''; R.chErr = ''; R.nt = null; R.edit = null; R.bi = ''; paint(); };
    if (R.sub === 'note') return noteBind(b);
    if (R.sub === 'ch') return chBind(b);
    if (R.sub === 'ev') return evBind(b);
    if (R.sub === 'stats') return statsBind(b);
    if (R.edit) return editBind(b);
    if (R.bi) return biBind(b);
    listBind(b);
  }
  function leave() { if (X.dirty() && !confirm('還沒儲存，確定要離開嗎？')) return false; X.dirty(false); return true; }

  /* ---------- 文章列表 ---------- */
  function listHtml() {
    var q = R.q.trim().toLowerCase(), L = all().filter(function (a) {
      return (R.lv === 'all' || String(a.lv) === R.lv) && (R.src === 'all' || (R.src === 'b') === !!a.builtin) && (!q || (a.zt + ' ' + a.t + ' ' + (a.gr || '') + ' ' + (a.by || '')).toLowerCase().indexOf(q) >= 0);
    });
    var nC = R.j.arts.length, nOn = all().filter(function (a) { return a.on; }).length;
    return '<section class="tc-sec"><h5>📚 閱讀文章<small>上架的文章會出現在學生的「我的學習 → 閱讀探索（魔法圖書館）」' + (X.isT() ? '；你新增的文章只會發給你負責的班級' : '') + '</small></h5>' +
      '<div class="gm-kpis">' + X.kpi('📖', '內建教材', (window.ZREAD || []).length) + X.kpi('✍️', 'GM／教師新增', nC) + X.kpi('✅', '上架中', nOn) + '</div>' +
      '<div class="tc-bar"><button class="tc-btn" data-radd>＋ 新增文章</button>' +
      '<select class="gm-mw" data-rlv><option value="all">全部難度</option>' + Object.keys(LV).map(function (k) { return '<option value="' + k + '"' + (R.lv === k ? ' selected' : '') + '>' + LV[k] + '</option>'; }).join('') + '</select>' +
      '<select class="gm-mw" data-rsrc><option value="all">全部來源</option><option value="b"' + (R.src === 'b' ? ' selected' : '') + '>內建教材</option><option value="c"' + (R.src === 'c' ? ' selected' : '') + '>GM／教師新增</option></select>' +
      '<input class="gm-mq" data-rq placeholder="🔍 找標題、年級、建立者" value="' + esc(R.q) + '"></div>' +
      '<div class="tc-table-wrap"><table class="tc-table rda-tbl"><thead><tr><th></th><th>篇章</th><th>難度</th><th>適用年級</th><th>內容</th><th>對象</th><th>獎勵（首通／三星）</th><th>狀態</th><th></th></tr></thead><tbody>' +
      L.map(function (a) {
        var rw = a.rw || DEF;
        return '<tr class="' + (a.on ? '' : 'off') + '"><td>' + (a.c ? '<img class="rda-cv" src="' + esc(a.c) + '" alt="" loading="lazy">' : '<span class="rda-cv">📖</span>') + '</td>' +
          '<td><b>' + esc(a.zt) + '</b><br><small>' + esc(a.t) + '</small><br><small class="rda-src">' + (a.builtin ? '內建 Unit ' + a.n : '✍️ ' + esc(a.by)) + '</small></td>' +
          '<td>' + esc(LV[a.lv] || '') + '</td><td>' + esc(a.gr || '—') + '</td>' +
          '<td><small>' + a.tr.length + ' 句・' + a.v.length + ' 個單字<br>5W1H ' + a.w.length + ' 題・選擇題 ' + a.q.length + ' 題</small></td>' +
          '<td><small>' + (a.builtin || !a.cls.length ? '全部學生' : esc(a.cls.join('、'))) + '</small></td>' +
          '<td><small>🪙' + rw.first[0] + '・EXP ' + rw.first[1] + '<br>＋🪙' + rw.three[0] + '・EXP ' + rw.three[1] + '</small></td>' +
          '<td>' + (a.on ? '<span class="cr-st g">上架中</span>' : '<span class="cr-st">已下架</span>') + '</td>' +
          '<td class="cr-acts">' + (a.builtin ? (X.isT() ? '' : '<button class="tc-btn ghost gm-sm" data-rbi="' + a.id + '">設定</button>') : a.mine ? '<button class="tc-btn ghost gm-sm" data-red="' + a.id + '">編輯</button><button class="tc-btn ghost gm-sm" data-rdel="' + a.id + '">刪除</button>' : '<button class="tc-btn ghost gm-sm" data-rview="' + a.id + '">查看</button>') +
          (a.on && X.can('learn') ? '<button class="tc-btn ghost gm-sm" data-rasg="' + a.id + '">📌 指定閱讀</button>' : '') + '</td></tr>';
      }).join('') + (L.length ? '' : '<tr><td colspan="9" class="tc-tip">沒有符合的文章</td></tr>') + '</tbody></table></div></section>';
  }
  function listBind(b) {
    b.querySelector('[data-radd]').onclick = function () { R.edit = blank(); paint(); };
    b.querySelector('[data-rlv]').onchange = function () { R.lv = this.value; paint(); };
    b.querySelector('[data-rsrc]').onchange = function () { R.src = this.value; paint(); };
    var q = b.querySelector('[data-rq]'); q.oninput = function () { R.q = q.value; clearTimeout(R.t); R.t = setTimeout(function () { paint(); var n = E().querySelector('[data-rq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    b.querySelectorAll('[data-rbi]').forEach(function (x) { x.onclick = function () { R.bi = x.dataset.rbi; paint(); }; });
    b.querySelectorAll('[data-red],[data-rview]').forEach(function (x) { x.onclick = function () { var a = find(x.dataset.red || x.dataset.rview); if (!a) return; R.edit = toForm(a); R.edit.ro = !!x.dataset.rview; paint(); }; });
    b.querySelectorAll('[data-rdel]').forEach(function (x) {
      x.onclick = function () {
        var a = find(x.dataset.rdel); if (!a || !confirm('確定要刪除「' + a.zt + '」嗎？學生就看不到這篇了（已經得到的星星和獎勵會保留）。')) return;
        X.call('adminReadDel', { id: a.id }).then(function () { X.toast('已刪除文章'); R.j = null; paint(); }).catch(function (e) { X.toast('⚠️ ' + e.message); });
      };
    });
    b.querySelectorAll('[data-rasg]').forEach(function (x) { x.onclick = function () { var a = find(x.dataset.rasg); if (a) X.assign([a.id], '閱讀：' + a.zt); }; });
  }
  function find(id) { return all().filter(function (a) { return a.id === id; })[0] || null; }

  /* ---------- 內建篇章設定（超級GM） ---------- */
  function biHtml() {
    var a = find(R.bi); if (!a) { R.bi = ''; return listHtml(); }
    var rw = a.rw || DEF;
    return '<section class="tc-sec"><h5><button type="button" class="tc-btn ghost gm-sm" data-rback>← 文章列表</button> ⚙️ 內建 Unit ' + a.n + '：' + esc(a.zt) + '<small>' + esc(a.t) + '・內建教材的內容不能修改，可以設定上架、適用年級和獎勵</small></h5>' +
      '<label class="cr-chk"><input type="checkbox" data-bf="on"' + (a.on ? ' checked' : '') + '> 上架（取消勾選＝學生看不到這一篇）</label>' +
      '<div class="cr-f4"><label>適用年級<input class="gm-mq" data-bf="gr" maxlength="30" list="rdaGr" value="' + esc(a.gr) + '" placeholder="例如：國小三年級"></label></div>' + grList() +
      qtHtml(a.qt) + rwHtml(rw) +
      '<div class="tc-bar"><button class="tc-btn" data-bsave>💾 儲存設定</button><button class="tc-btn ghost" data-rback>取消</button></div></section>';
  }
  function biBind(b) {
    b.querySelectorAll('[data-rback]').forEach(function (x) { x.onclick = function () { if (!leave()) return; R.bi = ''; paint(); }; });
    b.querySelectorAll('input').forEach(function (i) { i.addEventListener('input', function () { X.dirty(true); }); i.addEventListener('change', function () { X.dirty(true); }); });
    qtBind(b, null);
    b.querySelector('[data-bsave]').onclick = function () {
      var btn = this, o = { on: b.querySelector('[data-bf="on"]').checked, gr: b.querySelector('[data-bf="gr"]').value, rw: readRw(b), qt: readQt(b) };
      btn.disabled = true;
      X.call('adminReadSave', { id: R.bi, a: o }).then(function () { X.toast('已儲存 Unit ' + R.bi.slice(1) + ' 的設定'); X.dirty(false); R.bi = ''; R.j = null; paint(); }).catch(function (e) { btn.disabled = false; X.toast('⚠️ ' + e.message); });
    };
  }
  function grList() { return '<datalist id="rdaGr">' + GRADES.map(function (g) { return '<option value="' + g + '">'; }).join('') + '</datalist>'; }
  function rwHtml(rw) {
    var n = function (k, i, lab, max) { return '<label>' + lab + '<input class="gm-mq" type="number" min="0" max="' + max + '" data-rw="' + k + i + '" value="' + rw[k][i] + '"></label>'; };
    return '<h6>🎁 獎勵 <small>每位學生每篇只發一次；金幣由伺服器發放（稱號加成照規則計算），GM 補發不受影響</small></h6><div class="cr-f4">' +
      n('first', 0, '首次完成：🪙 金幣（0–500）', 500) + n('first', 1, '首次完成：冒險經驗（0–200）', 200) + n('three', 0, '第一次三星：🪙 金幣（0–300）', 300) + n('three', 1, '第一次三星：冒險經驗（0–100）', 100) + '</div>';
  }
  function readRw(b) { var g = function (k) { var x = b.querySelector('[data-rw="' + k + '"]'); return x ? +x.value || 0 : 0; }; return { first: [g('first0'), g('first1')], three: [g('three0'), g('three1')] }; }

  /* ---------- 新增／編輯文章 ---------- */
  function blank() { return { id: '', t: '', zt: '', lv: 1, gr: '', th: 'X', qt: null, c: '', on: true, cls: [], en: '', zh: '', vt: '', w: [], q: [{ q: '', o: ['', '', '', ''], a: 0 }], rw: JSON.parse(JSON.stringify(DEF)) }; }
  function toForm(a) {
    return { id: a.id, t: a.t, zt: a.zt, lv: a.lv, gr: a.gr || '', th: a.th || 'X', qt: a.qt || null, c: a.c || '', on: a.on !== false, cls: (a.cls || []).slice(), en: a.tr.map(function (x) { return x[1]; }).join('\n'), zh: a.tr.map(function (x) { return x[0]; }).join('\n'),
      vt: a.v.map(function (v) { return v[0] + ' = ' + v[1]; }).join('\n'), w: JSON.parse(JSON.stringify(a.w || [])), q: JSON.parse(JSON.stringify(a.q.length ? a.q : [{ q: '', o: ['', '', '', ''], a: 0 }])), rw: JSON.parse(JSON.stringify(a.rw || DEF)) };
  }
  function lines(t) { return String(t || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(String); }
  function splitEn(t) { return String(t || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9])/).map(function (x) { return x.trim(); }).filter(String); }
  function splitZh(t) { // 句號、驚嘆號、問號後面分句；在引號「」裡面的不分
    var out = [], cur = '', q = 0;
    String(t || '').replace(/\s+/g, '').split('').forEach(function (ch, i, A) {
      cur += ch; if (/[「『“（(]/.test(ch)) q++; else if (/[」』”）)]/.test(ch)) q = Math.max(0, q - 1);
      if ((/[。！？!?]/.test(ch) && !q && !/[。！？!?」』”）)]/.test(A[i + 1] || '')) || (/[」』”]/.test(ch) && !q && /[。！？!?]/.test(A[i - 1] || ''))) { out.push(cur); cur = ''; }
    });
    if (cur) out.push(cur);
    return out.filter(String);
  }
  function pairs(f) { var en = lines(f.en), zh = lines(f.zh); return en.map(function (e, i) { return [zh[i] || '', e]; }); }
  function vocab(f) { return lines(f.vt).map(function (l) { var m = /^(.+?)\s*[=＝:：\t]\s*(.+)$/.exec(l); return m ? [m[1].trim(), m[2].trim()] : null; }).filter(Boolean); }
  function editHtml() {
    var f = R.edit, ro = !!f.ro, P = pairs(f), en = lines(f.en), zh = lines(f.zh), my = R.j.my, dis = ro ? ' disabled' : '';
    var autoN = Math.max(0, LVQ[f.lv] - f.q.length), words = en.join(' ').split(/\s+/).filter(String).length;
    var sOpts = function (sel) { return '<option value="">（不指定）</option>' + en.map(function (s, i) { return '<option value="' + i + '"' + (sel === s ? ' selected' : '') + '>' + (i + 1) + '. ' + esc(s.length > 60 ? s.slice(0, 60) + '…' : s) + '</option>'; }).join(''); };
    return '<section class="tc-sec rda-edit"><h5><button type="button" class="tc-btn ghost gm-sm" data-rback>← 文章列表</button> ' + (ro ? '👁 查看文章（不是你新增的，不能修改）' : f.id ? '✏️ 編輯文章' : '＋ 新增閱讀文章') + '<small>學生在「閱讀探索 → 魔法圖書館」閱讀；儲存後馬上生效</small></h5>' +
      '<fieldset' + dis + '>' +
      '<h6>① 基本資料</h6><div class="rda-f3"><label>英文標題<input class="gm-mq" data-ef="t" maxlength="80" value="' + esc(f.t) + '" placeholder="例如：My Best Friend"></label>' +
      '<label>中文標題（卡片上的大字）<input class="gm-mq" data-ef="zt" maxlength="30" value="' + esc(f.zt) + '" placeholder="例如：我最好的朋友"></label>' +
      '<label>閱讀難度<select class="gm-mq" data-ef="lv">' + Object.keys(LV).map(function (k) { return '<option value="' + k + '"' + (String(f.lv) === k ? ' selected' : '') + '>' + LV[k] + '</option>'; }).join('') + '</select></label>' +
      '<label>適用年級<input class="gm-mq" data-ef="gr" maxlength="30" list="rdaGr" value="' + esc(f.gr) + '" placeholder="例如：國小三年級"></label>' +
      '<label>閱讀護照主題<select class="gm-mq" data-ef="th">' + THS.map(function (x) { return '<option value="' + x[0] + '"' + (f.th === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></label></div>' + grList() +
      '<label class="cr-chk"><input type="checkbox" data-ef="on"' + (f.on ? ' checked' : '') + '> 上架（學生看得到）</label>' +
      '<div class="cr-chips"><b class="rda-lb">對象班級：</b>' + my.classes.map(function (c) { var on = f.cls.indexOf(c) >= 0; return '<label class="cr-ck' + (on ? ' on' : '') + '"><input type="checkbox" data-ecls="' + esc(c) + '"' + (on ? ' checked' : '') + '> 🏫 ' + esc(c) + '</label>'; }).join('') +
      '<span class="tc-tip">' + (X.isT() ? '都不勾＝你負責的全部班級' : '都不勾＝全部學生') + '</span></div>' +
      '<h6>② 故事封面 <small>建議橫式圖片（3:2），會自動裁成 480×320；插圖集中在封面，閱讀時以文字為主</small></h6>' +
      '<div class="rda-cover"><div class="rda-cvbig">' + (f.c ? '<img src="' + esc(f.c) + '" alt="">' : '<span>📖<small>還沒有封面</small></span>') + '</div><div>' +
      '<p><label class="tc-btn ghost gm-sm rda-up">🖼️ 上傳封面圖片<input type="file" accept="image/png,image/jpeg,image/webp" data-ecv hidden></label> ' + (f.c ? '<button type="button" class="tc-btn ghost gm-sm" data-ecvx>移除封面</button>' : '') + '</p>' +
      '<label>或貼上圖片網址（https://）<input class="gm-mq" data-ef="c" value="' + esc(/^data:/.test(f.c) ? '' : f.c) + '" placeholder="https://…"></label></div></div>' +
      '<h6>③ 英文原文和中文翻譯 <small>一句一行，英文第幾行對應中文第幾行；學生閱讀時一段一段出現，可以點「看中文」</small></h6>' +
      '<div class="tc-bar"><button type="button" class="tc-btn ghost gm-sm" data-esplit>✂️ 自動分句（把整段文字拆成一句一行）</button><span class="tc-tip">英文 ' + en.length + ' 句・' + words + ' 個字　中文 ' + zh.length + ' 句' + (en.length !== zh.length ? '　<b class="cr-r">⚠️ 句數不一樣，請對齊</b>' : en.length ? '　✓ 已對齊' : '') + '</span></div>' +
      '<div class="rda-two"><label>英文原文<textarea class="gm-mq" rows="10" data-ef="en" placeholder="Tom has a dog.&#10;The dog is brown.">' + esc(f.en) + '</textarea></label><label>中文翻譯<textarea class="gm-mq" rows="10" data-ef="zh" placeholder="湯姆有一隻狗。&#10;這隻狗是棕色的。">' + esc(f.zh) + '</textarea></label></div>' +
      (P.length ? '<details class="cr-det"><summary>對照預覽（' + P.length + ' 句）</summary><table class="tc-table rda-pv"><tbody>' + P.map(function (p, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(p[1]) + '</td><td' + (p[0] ? '' : ' class="cr-r"') + '>' + (p[0] ? esc(p[0]) : '⚠️ 沒有中文') + '</td></tr>'; }).join('') + '</tbody></table></details>' : '') +
      '<h6>④ 重點單字 <small>一行一個，例如「brave = 勇敢的」；學生閱讀前先認識，課文裡的單字可以點開看中文</small></h6>' +
      '<textarea class="gm-mq rda-full" rows="5" data-ef="vt" placeholder="brave = 勇敢的&#10;forest = 森林">' + esc(f.vt) + '</textarea>' +
      '<h6>⑤ 5W1H 引導問題 <small>' + f.w.length + ' / 6 題；學生閱讀後回答，答錯會用「線索句」提示</small></h6>' +
      f.w.map(function (w, i) {
        return '<div class="rda-w"><select class="gm-mw" data-ew="' + i + '" data-k="k">' + W5.map(function (k) { return '<option value="' + k + '"' + (w.k === k ? ' selected' : '') + '>' + k + '（' + W5Z[k] + '）</option>'; }).join('') + '</select>' +
          '<input class="gm-mq" data-ew="' + i + '" data-k="q" maxlength="150" value="' + esc(w.q) + '" placeholder="英文問題，例如 Who helped the cat?">' +
          '<input class="gm-mq" data-ew="' + i + '" data-k="z" maxlength="80" value="' + esc(w.z) + '" placeholder="中文提示（可以不填）">' +
          '<input class="gm-mq ok" data-ew="' + i + '" data-k="o0" maxlength="80" value="' + esc((w.o || [])[0]) + '" placeholder="✓ 正確答案">' +
          '<input class="gm-mq" data-ew="' + i + '" data-k="o1" maxlength="80" value="' + esc((w.o || [])[1]) + '" placeholder="✗ 錯誤選項 1">' +
          '<input class="gm-mq" data-ew="' + i + '" data-k="o2" maxlength="80" value="' + esc((w.o || [])[2]) + '" placeholder="✗ 錯誤選項 2">' +
          '<select class="gm-mq" data-ew="' + i + '" data-k="e" title="線索句：答錯時把這句標出來">' + sOpts(w.e) + '</select>' +
          '<button type="button" class="tc-btn ghost gm-sm" data-ewx="' + i + '" title="刪除這題">✕</button></div>';
      }).join('') + (f.w.length < 6 ? '<p><button type="button" class="tc-btn ghost gm-sm" data-ewadd>＋ 新增 5W1H 問題</button></p>' : '') +
      '<h6>⑥ 閱讀理解測驗（選擇題） <small>' + f.q.length + ' / 20 題；點圓圈設定正確答案。這個難度一次考 ' + LVQ[f.lv] + ' 題' + (autoN ? '，其餘 ' + autoN + ' 題由系統從課文自動出（題型在下面「🧩 系統自動出題的題型」選）' : '') + '</small></h6>' +
      f.q.map(function (q, i) {
        return '<div class="rda-q"><div class="rda-qh"><b>' + (i + 1) + '.</b><input class="gm-mq" data-eq="' + i + '" data-k="q" maxlength="200" value="' + esc(q.q) + '" placeholder="題目，例如 Where does Tom live?"><button type="button" class="tc-btn ghost gm-sm" data-eqx="' + i + '" title="刪除這題">✕</button></div><div class="rda-qo">' +
          [0, 1, 2, 3].map(function (k) { return '<label class="' + (q.a === k ? 'on' : '') + '"><input type="radio" name="rdaq' + i + '" data-eqa="' + i + '" value="' + k + '"' + (q.a === k ? ' checked' : '') + '> ' + 'ABCD'[k] + '<input class="gm-mq" data-eq="' + i + '" data-k="o' + k + '" maxlength="120" value="' + esc(q.o[k]) + '" placeholder="選項 ' + 'ABCD'[k] + '"></label>'; }).join('') + '</div></div>';
      }).join('') + (f.q.length < 20 ? '<p><button type="button" class="tc-btn ghost gm-sm" data-eqadd>＋ 新增選擇題</button></p>' : '') +
      qtHtml(f.qt) + rwHtml(f.rw) + '</fieldset>' +
      '<div class="tc-bar">' + (ro ? '' : '<button class="tc-btn" data-esave>💾 ' + (f.id ? '儲存修改' : '新增並上架') + '</button>') + '<button class="tc-btn ghost" data-rback>' + (ro ? '返回' : '取消') + '</button>' +
      (f.id && f.on && X.can('learn') ? '<button class="tc-btn ghost" data-easg>📌 指定給班級／學生閱讀</button>' : '') + '</div></section>';
  }
  function editBind(b) {
    var f = R.edit, keep = function () { X.dirty(true); };
    b.querySelectorAll('[data-rback]').forEach(function (x) { x.onclick = function () { if (!f.ro && !leave()) return; R.edit = null; paint(); }; });
    var ea = b.querySelector('[data-easg]'); if (ea) ea.onclick = function () { if (!leave()) return; X.assign([f.id], '閱讀：' + f.zt); };
    if (f.ro) return;
    var re = function () { var y = E().closest('.gm-main') || document.scrollingElement, top = y.scrollTop; paint(); y.scrollTop = top; };
    b.querySelectorAll('[data-ef]').forEach(function (i) {
      var k = i.dataset.ef;
      i.addEventListener(i.tagName === 'SELECT' || i.type === 'checkbox' ? 'change' : 'input', function () {
        f[k] = i.type === 'checkbox' ? i.checked : k === 'lv' ? +i.value : i.value; keep();
        if (k === 'lv') re();
        if (k === 'en' || k === 'zh') { clearTimeout(R.tt); R.tt = setTimeout(function () { var a = document.activeElement, pos = a && a.selectionStart; re(); var n = E().querySelector('[data-ef="' + k + '"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } } }, 700); }
        if (k === 'c') { clearTimeout(R.tc); R.tc = setTimeout(re, 700); }
      });
    });
    qtBind(b, f);
    b.querySelectorAll('[data-ecls]').forEach(function (i) { i.onchange = function () { var c = i.dataset.ecls, p = f.cls.indexOf(c); if (i.checked && p < 0) f.cls.push(c); if (!i.checked && p >= 0) f.cls.splice(p, 1); keep(); re(); }; });
    b.querySelector('[data-esplit]').onclick = function () {
      var en = splitEn(lines(f.en).join(' ')), zh = splitZh(lines(f.zh).join(''));
      f.en = en.join('\n'); f.zh = zh.join('\n'); keep(); re();
      if (en.length !== zh.length) X.toast('英文 ' + en.length + ' 句、中文 ' + zh.length + ' 句，請手動對齊');
    };
    b.querySelectorAll('[data-ew]').forEach(function (i) {
      i.addEventListener(i.tagName === 'SELECT' ? 'change' : 'input', function () {
        var w = f.w[+i.dataset.ew], k = i.dataset.k; w.o = w.o || ['', '', ''];
        if (/^o\d$/.test(k)) w.o[+k.slice(1)] = i.value; else if (k === 'e') w.e = i.value === '' ? '' : lines(f.en)[+i.value] || ''; else w[k] = i.value; keep();
      });
    });
    b.querySelectorAll('[data-ewx]').forEach(function (x) { x.onclick = function () { f.w.splice(+x.dataset.ewx, 1); keep(); re(); }; });
    var wa = b.querySelector('[data-ewadd]'); if (wa) wa.onclick = function () { var used = f.w.map(function (w) { return w.k; }); f.w.push({ k: W5.filter(function (k) { return used.indexOf(k) < 0; })[0] || 'What', q: '', z: '', o: ['', '', ''], e: '' }); keep(); re(); };
    b.querySelectorAll('[data-eq]').forEach(function (i) { i.addEventListener('input', function () { var q = f.q[+i.dataset.eq], k = i.dataset.k; if (/^o\d$/.test(k)) q.o[+k.slice(1)] = i.value; else q[k] = i.value; keep(); }); });
    b.querySelectorAll('[data-eqa]').forEach(function (i) { i.onchange = function () { f.q[+i.dataset.eqa].a = +i.value; keep(); i.closest('.rda-qo').querySelectorAll('label').forEach(function (l) { l.classList.toggle('on', l.contains(i)); }); }; });
    b.querySelectorAll('[data-eqx]').forEach(function (x) { x.onclick = function () { f.q.splice(+x.dataset.eqx, 1); keep(); re(); }; });
    var qa = b.querySelector('[data-eqadd]'); if (qa) qa.onclick = function () { f.q.push({ q: '', o: ['', '', '', ''], a: 0 }); keep(); re(); };
    var cvx = b.querySelector('[data-ecvx]'); if (cvx) cvx.onclick = function () { f.c = ''; keep(); re(); };
    b.querySelector('[data-ecv]').onchange = function () {
      var file = this.files && this.files[0]; if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return X.toast('封面只能用 PNG、JPG、WebP 圖片');
      X.toast('封面處理中…');
      shrink(file).then(function (o) { return X.call('adminReadCover', { name: file.name, mime: o.mime, data: o.data }); })
        .then(function (j) { f.c = j.url; keep(); re(); X.toast(j.warn ? '⚠️ ' + j.warn : '封面已上傳'); })
        .catch(function (e) { X.toast('⚠️ ' + e.message); });
    };
    b.querySelector('[data-esave]').onclick = function () {
      var btn = this, P = pairs(f), en = lines(f.en), zh = lines(f.zh);
      if (en.length !== zh.length && !confirm('英文 ' + en.length + ' 句、中文 ' + zh.length + ' 句，句數不一樣。確定要儲存嗎？')) return;
      var bad = f.q.filter(function (q) { return !q.q.trim() || q.o.some(function (o) { return !String(o).trim(); }); }).length;
      if (bad && !confirm('有 ' + bad + ' 題選擇題沒有填完整，儲存時會略過。確定要儲存嗎？')) return;
      var wb = f.w.filter(function (w) { return !String(w.q || '').trim() || (w.o || []).filter(function (o) { return String(o).trim(); }).length < 3; }).length;
      if (wb && !confirm('有 ' + wb + ' 題 5W1H 問題沒有填完整，儲存時會略過。確定要儲存嗎？')) return;
      var a = { t: f.t, zt: f.zt, lv: f.lv, gr: f.gr, th: f.th, qt: f.qt, c: f.c, on: f.on, cls: f.cls, tr: P, v: vocab(f), w: f.w, q: f.q, rw: readRw(b) };
      btn.disabled = true;
      X.call('adminReadSave', { id: f.id, a: a }).then(function (j) { X.toast(f.id ? '已儲存文章' : '已新增文章' + (f.on ? '，學生打開魔法圖書館就看得到' : '')); X.dirty(false); R.edit = null; R.j = null; R.lastId = j.id; paint(); })
        .catch(function (e) { btn.disabled = false; X.toast('⚠️ ' + e.message); });
    };
  }
  function shrink(file) { // 封面裁成 3:2、最大 480×320，存成 WebP（瀏覽器不支援就用 JPG）
    return new Promise(function (ok, no) {
      var rd = new FileReader();
      rd.onerror = function () { no(new Error('讀不到這張圖片')); };
      rd.onload = function () {
        var im = new Image();
        im.onerror = function () { no(new Error('這張圖片打不開')); };
        im.onload = function () {
          var W = 480, H = 320, r = Math.min(im.width / W, im.height / H), sw = W * r, sh = H * r, cv = document.createElement('canvas');
          if (im.width < W || im.height < H) { var k = Math.min(im.width / W, im.height / H); W = Math.max(120, Math.round(W * k)); H = Math.round(W * 2 / 3); r = Math.min(im.width / W, im.height / H); sw = W * r; sh = H * r; }
          cv.width = W; cv.height = H; cv.getContext('2d').drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, W, H);
          var url = cv.toDataURL('image/webp', 0.82), mime = 'image/webp';
          if (!/^data:image\/webp/.test(url)) { url = cv.toDataURL('image/jpeg', 0.85); mime = 'image/jpeg'; }
          ok({ mime: mime, data: url.split(',')[1] });
        };
        im.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }

  /* ---------- 班級閱讀挑戰 ---------- */
  function day(t) { return new Date((t || Date.now()) + 8 * 3600000).toISOString().slice(0, 10); }
  function chLoad() {
    R.chBusy = true;
    X.call('adminReadCh', {}).then(function (j) { R.ch = j; R.chErr = ''; }).catch(function (e) { R.chErr = e.message; }).then(function () { R.chBusy = false; if (R.sub === 'ch') paint(); });
  }
  function chHtml() {
    if (!R.ch) { if (!R.chBusy && !R.chErr) chLoad(); return R.chErr ? '<p class="tc-err">⚠️ ' + esc(R.chErr) + '</p>' : '<p class="tc-wait">讀取班級挑戰中…</p>'; }
    var my = R.ch.my || {}, cls = my.classes || [];
    if (R.chEd) {
      var c = R.chEd;
      return '<section class="tc-sec"><h5>' + (c.id ? '✏️ 修改班級閱讀挑戰／共讀' : '➕ 新增班級閱讀挑戰／共讀') + '</h5><p class="tc-tip">全班在挑戰期間讀完的篇數加起來達到目標就算成功（同一位學生同一篇只算一次）。達成後由你按「發放獎勵」，獎勵寄到期間內有讀完文章的學生信箱。</p>' +
        '<div class="rda-f3"><label>班級<select class="gm-mq" data-cf="cls">' + (cls.length ? cls.map(function (k) { return '<option' + (k === c.cls ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') : '<option value="">（你還沒有負責的班級）</option>') + '</select></label>' +
        '<label>挑戰名稱<input class="gm-mq" data-cf="title" maxlength="40" value="' + esc(c.title) + '" placeholder="例如：寒假閱讀馬拉松"></label>' +
        '<label>全班要讀完幾篇<input class="gm-mq" data-cf="goal" type="number" min="1" max="2000" value="' + esc(c.goal) + '"></label>' +
        '<label>開始日期<input class="gm-mq" data-cf="start" type="date" value="' + esc(c.start) + '"></label><label>結束日期（當天也算）<input class="gm-mq" data-cf="end" type="date" value="' + esc(c.end) + '"></label>' +
        '<label>每人獎勵：星幣（0～500）<input class="gm-mq" data-cf="coin" type="number" min="0" max="500" value="' + esc(c.coin) + '"></label><label>每人獎勵：星鑽（0～10）<input class="gm-mq" data-cf="gem" type="number" min="0" max="10" value="' + esc(c.gem) + '"></label></div>' +
        '<h6>📖 班級共讀（選填）<small>指定 1～5 篇共讀文章，就變成「班級共讀」：只有這幾篇算進全班篇次（同一位學生同一篇算一次）；學生讀完可以投「喜歡」星星，不開放留言</small></h6>' +
        '<div class="cr-chips">' + c.ids.map(function (id, i) { return '<span class="cr-ck on">📖 ' + esc(name(id)) + ' <button type="button" class="rda-x" data-cidx="' + i + '" title="移除">✕</button></span>'; }).join('') +
        (c.ids.length < 5 ? '<select class="gm-mw" data-cpick><option value="">＋ 加入共讀文章…</option>' + all().filter(function (a) { return a.on && c.ids.indexOf(a.id) < 0 && (a.builtin || !a.cls.length || a.cls.indexOf(c.cls) >= 0); }).map(function (a) { return '<option value="' + esc(a.id) + '">' + esc((a.builtin ? 'Unit ' + a.n + '・' : '✍️ ') + a.zt + '（' + LV[a.lv].slice(0, 2) + '）') + '</option>'; }).join('') + '</select>' : '') +
        '<span class="tc-tip">' + (c.ids.length ? '目標篇數＝全班讀完共讀文章的篇次，例如 30 人×' + c.ids.length + ' 篇＝' + 30 * c.ids.length : '不加文章＝一般閱讀挑戰，任何文章都算') + '</span></div>' +
        '<p class="rda-acts"><button class="tc-btn" data-csave>💾 儲存挑戰</button> <button class="tc-btn ghost" data-ccancel>取消</button></p></section>';
    }
    var L = R.ch.list || [];
    return '<section class="tc-sec"><div class="rda-bar"><h5>🏆 班級閱讀挑戰・📖 班級共讀</h5><button class="tc-btn" data-cadd' + (cls.length ? '' : ' disabled title="你還沒有負責的班級"') + '>➕ 新增挑戰</button></div>' +
      '<p class="tc-tip">' + (my.all ? '超級GM 看得到所有班級的挑戰。' : '只顯示你負責班級的挑戰；只能修改、刪除自己建立的挑戰。') + '學生在「閱讀探索 → 閱讀星數 → 🏆 班級」看得到進度和本週排行（只顯示角色名稱）。</p>' +
      '<div class="tc-scroll"><table class="tc-table rda-tbl"><thead><tr><th>班級</th><th>挑戰</th><th>期間</th><th>進度</th><th>參加</th><th>獎勵</th><th>狀態</th><th></th></tr></thead><tbody>' +
      L.map(function (c) {
        var pct = Math.min(100, Math.round(c.prog / Math.max(1, c.goal) * 100)), done = c.prog >= c.goal, over = day() > c.end;
        var rw = (c.rw || []).map(function (r) { return (r.k === 'starGem' ? '💎 ' : '🪙 ') + r.n; }).join('　') || '—';
        var st = c.st === '已發放' ? '<span class="cr-st g">已發放（' + (c.paidN || 0) + ' 人）</span>' : done ? '<span class="cr-st g">已達成</span>' : over ? '<span class="cr-st">未達成</span>' : '<span class="cr-st">進行中</span>';
        var co = (c.ids || []).length ? '<br><small class="rda-co">📖 共讀：' + c.ids.map(function (id) { return esc(name(id)) + '（' + ((c.done || {})[id] || 0) + ' 人讀完・⭐ ' + ((c.likes || {})[id] || 0) + '）'; }).join('、') + '</small>' : '';
        return '<tr><td>' + esc(c.cls) + '</td><td>' + (co ? '<span class="cr-st g">共讀</span> ' : '') + '<b>' + esc(c.title) + '</b><br><small>建立：' + esc(c.by) + '</small>' + co + '</td><td>' + esc(c.start) + '<br>～' + esc(c.end) + '</td>' +
          '<td style="min-width:140px"><div class="rda-pbar"><u style="width:' + pct + '%"></u></div><small>' + c.prog + ' / ' + c.goal + ((c.ids || []).length ? ' 篇次' : ' 篇') + '（' + pct + '%）</small></td><td>' + c.joined + ' / ' + (c.n || 0) + ' 人</td><td>' + rw + '</td><td>' + st + '</td>' +
          '<td class="cr-acts">' + (c.st !== '已發放' && done && c.mine ? '<button class="tc-btn gm-sm" data-cpay="' + c.id + '">🎁 發放獎勵</button>' : '') +
          (c.st !== '已發放' && c.mine ? '<button class="tc-btn ghost gm-sm" data-ced="' + c.id + '">修改</button>' : '') + (c.mine ? '<button class="tc-btn ghost gm-sm" data-cdel="' + c.id + '">刪除</button>' : '') + '</td></tr>';
      }).join('') + (L.length ? '' : '<tr><td colspan="8" class="tc-tip">還沒有班級閱讀挑戰</td></tr>') + '</tbody></table></div></section>';
  }
  function chFind(id) { return ((R.ch && R.ch.list) || []).filter(function (c) { return c.id === id; })[0]; }
  function chBind(b) {
    var q = function (k) { return b.querySelector('[data-cf="' + k + '"]'); };
    if (R.chEd) {
      b.querySelector('[data-ccancel]').onclick = function () { R.chEd = null; paint(); };
      var grab = function () { ['cls', 'title', 'goal', 'start', 'end', 'coin', 'gem'].forEach(function (k) { R.chEd[k] = q(k).value; }); };
      q('cls').addEventListener('change', function () { grab(); paint(); });
      var pk = b.querySelector('[data-cpick]'); if (pk) pk.onchange = function () { if (!pk.value) return; grab(); R.chEd.ids.push(pk.value); paint(); };
      b.querySelectorAll('[data-cidx]').forEach(function (x) { x.onclick = function () { grab(); R.chEd.ids.splice(+x.dataset.cidx, 1); paint(); }; });
      b.querySelector('[data-csave]').onclick = function () {
        var c = { cls: q('cls').value, title: q('title').value.trim(), goal: q('goal').value, start: q('start').value, end: q('end').value, coin: q('coin').value, gem: q('gem').value, ids: R.chEd.ids.slice() };
        R.chEd = Object.assign({}, R.chEd, c); var btn = this; btn.disabled = true;
        X.call('adminReadChSave', { id: R.chEd.id || '', c: c }).then(function () { X.toast('已儲存班級閱讀挑戰'); R.chEd = null; R.ch = null; paint(); }).catch(function (e) { X.toast('⚠️ ' + e.message); btn.disabled = false; });
      };
      return;
    }
    var add = b.querySelector('[data-cadd]'); if (add) add.onclick = function () { var cl = (R.ch.my || {}).classes || []; R.chEd = { id: '', cls: cl[0] || '', title: '', goal: 20, start: day(), end: day(Date.now() + 13 * 864e5), coin: 100, gem: 0, ids: [] }; paint(); };
    b.querySelectorAll('[data-ced]').forEach(function (x) { x.onclick = function () { var c = chFind(x.dataset.ced); if (!c) return; var rw = {}; (c.rw || []).forEach(function (r) { rw[r.k] = r.n; }); R.chEd = { id: c.id, cls: c.cls, title: c.title, goal: c.goal, start: c.start, end: c.end, coin: rw.starCoin || 0, gem: rw.starGem || 0, ids: (c.ids || []).slice() }; paint(); }; });
    b.querySelectorAll('[data-cdel]').forEach(function (x) { x.onclick = function () { var c = chFind(x.dataset.cdel); if (!c || !confirm('確定要刪除挑戰「' + c.title + '」嗎？')) return; X.call('adminReadChDel', { id: c.id }).then(function () { X.toast('已刪除挑戰'); R.ch = null; paint(); }).catch(function (e) { X.toast('⚠️ ' + e.message); }); }; });
    b.querySelectorAll('[data-cpay]').forEach(function (x) {
      x.onclick = function () {
        var c = chFind(x.dataset.cpay); if (!c) return;
        var rw = (c.rw || []).map(function (r) { return (r.k === 'starGem' ? '星鑽 ×' : '星幣 ×') + r.n; }).join('、');
        if (!confirm('「' + c.title + '」全班已達成！\n要把獎勵（' + (rw || '沒有附件，只寄恭喜信') + '）寄給 ' + c.joined + ' 位有參加的學生嗎？獎勵只能發一次。')) return;
        x.disabled = true;
        X.call('adminReadChPay', { id: c.id }).then(function (j) { X.toast('🎁 已寄給 ' + (j.n || 0) + ' 位學生'); R.ch = null; paint(); }).catch(function (e) { X.toast('⚠️ ' + e.message); x.disabled = false; });
      };
    });
  }

  /* ---------- 主題閱讀活動：活動期間讀完指定主題的文章；進度由伺服器用閱讀紀錄計算（教師只能為自己負責的班級辦；限定稱號只有超級GM 能設定） ---------- */
  function evLoad() {
    R.evBusy = true;
    X.call('adminReadEv', {}).then(function (j) { R.ev = j; R.evErr = ''; }).catch(function (e) { R.evErr = e.message; }).then(function () { R.evBusy = false; if (R.sub === 'ev') paint(); });
  }
  function evThn(th) { var t = THS.filter(function (x) { return x[0] === th; })[0]; return t ? t[1] : '📚 全部主題'; }
  function evHtml() {
    if (!R.ev) { if (!R.evBusy && !R.evErr) evLoad(); return R.evErr ? '<p class="tc-err">⚠️ ' + esc(R.evErr) + '</p>' : '<p class="tc-wait">讀取主題閱讀活動中…</p>'; }
    var my = R.ev.my || {}, cls = my.classes || [], tts = R.ev.tts || [];
    if (R.evEd) {
      var e = R.evEd;
      return '<section class="tc-sec"><h5>' + (e.id ? '✏️ 修改主題閱讀活動' : '➕ 新增主題閱讀活動') + '</h5><p class="tc-tip">活動期間讀完指定主題的文章（同一篇只算一次）達到篇數，學生就能在圖書館領獎；進度由伺服器用閱讀紀錄計算。獎勵寄到學生信箱' + (my.all ? '，限定稱號由伺服器發放並記錄建立活動的管理員' : '') + '。</p>' +
        '<div class="rda-f3"><label>活動名稱<input class="gm-mq" data-ef2="title" maxlength="40" value="' + esc(e.title) + '" placeholder="例如：一月動物閱讀月"></label>' +
        '<label>主題<select class="gm-mq" data-ef2="th"><option value="">📚 全部主題（任何文章都算）</option>' + THS.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === e.th ? ' selected' : '') + '>' + esc(t[1]) + '</option>'; }).join('') + '</select></label>' +
        '<label>每位學生要讀完幾篇（1～30）<input class="gm-mq" data-ef2="goal" type="number" min="1" max="30" value="' + esc(e.goal) + '"></label>' +
        '<label>開始日期<input class="gm-mq" data-ef2="start" type="date" value="' + esc(e.start) + '"></label><label>結束日期（當天也算）<input class="gm-mq" data-ef2="end" type="date" value="' + esc(e.end) + '"></label>' +
        '<label>每人獎勵：星幣（0～500）<input class="gm-mq" data-ef2="coin" type="number" min="0" max="500" value="' + esc(e.coin) + '"></label><label>每人獎勵：星鑽（0～10）<input class="gm-mq" data-ef2="gem" type="number" min="0" max="10" value="' + esc(e.gem) + '"></label>' +
        (my.all ? '<label>限定稱號（選填）<select class="gm-mq" data-ef2="tt"><option value="">（不發稱號）</option>' + tts.map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === e.tt ? ' selected' : '') + '>' + esc((t.icon || '') + ' ' + t.name) + '</option>'; }).join('') + '</select></label>' : '') + '</div>' +
        '<h6>🏫 參加的班級<small>' + (my.all ? '都不勾＝全部班級（包含還沒分班的學生）' : '教師只能選自己負責的班級，至少選一個') + '</small></h6><div class="cr-chips">' + (cls.length ? cls.map(function (c) { return '<label class="cr-ck' + (e.cls.indexOf(c) >= 0 ? ' on' : '') + '"><input type="checkbox" data-ecl="' + esc(c) + '"' + (e.cls.indexOf(c) >= 0 ? ' checked' : '') + '> ' + esc(c) + '</label>'; }).join('') : '<span class="tc-tip">還沒有班級</span>') + '</div>' +
        (my.all ? '<p class="tc-tip">限定稱號只能選「活動」類、由 GM 發放的稱號；可以先到「稱號管理」新增。</p>' : '') +
        '<p class="rda-acts"><button class="tc-btn" data-esave>💾 儲存活動</button> <button class="tc-btn ghost" data-ecancel>取消</button></p></section>';
    }
    var L = R.ev.list || [], td = day();
    return '<section class="tc-sec"><div class="rda-bar"><h5>🌟 主題閱讀活動</h5><button class="tc-btn" data-eadd' + (cls.length || my.all ? '' : ' disabled title="你還沒有負責的班級"') + '>➕ 新增活動</button></div>' +
      '<p class="tc-tip">' + (my.all ? '超級GM 看得到全部活動。' : '只顯示你負責班級的活動；只能修改、刪除自己建立的活動。') + '學生在「閱讀探索」圖書館最上面看到活動卡片和自己的進度，達成後自己按「領取」（結束後 3 天內可以領）。</p>' +
      '<div class="tc-scroll"><table class="tc-table rda-tbl"><thead><tr><th>活動</th><th>主題</th><th>期間</th><th>班級</th><th>目標</th><th>達成／學生</th><th>已領獎</th><th>獎勵</th><th>狀態</th><th></th></tr></thead><tbody>' +
      L.map(function (e) {
        var rw = (e.rw || []).map(function (r) { return (r.k === 'starGem' ? '💎 ' : '🪙 ') + r.n; }).join('　') + (e.ttn ? (e.rw.length ? '<br>' : '') + '🎖️ ' + esc(e.ttn) : '');
        var st = td < e.start ? '<span class="cr-st">未開始</span>' : td > e.end ? '<span class="cr-st">已結束</span>' : '<span class="cr-st g">進行中</span>';
        var pct = e.stu ? Math.round(e.done / e.stu * 100) : 0;
        return '<tr><td><b>' + esc(e.title) + '</b><br><small>建立：' + esc(e.by) + '</small></td><td>' + esc(evThn(e.th)) + '</td><td>' + esc(e.start) + '<br>～' + esc(e.end) + '</td><td><small>' + (e.cls.length ? esc(e.cls.join('、')) : '全部班級') + '</small></td><td>' + e.goal + ' 篇</td>' +
          '<td style="min-width:120px"><div class="rda-pbar"><u style="width:' + pct + '%"></u></div><small>' + e.done + ' / ' + e.stu + ' 人</small></td><td>' + e.got + ' 人</td><td>' + (rw || '—') + '</td><td>' + st + '</td>' +
          '<td class="cr-acts">' + (e.mine ? '<button class="tc-btn ghost gm-sm" data-eed="' + esc(e.id) + '">修改</button><button class="tc-btn ghost gm-sm" data-edel="' + esc(e.id) + '">刪除</button>' : '') + '</td></tr>';
      }).join('') + (L.length ? '' : '<tr><td colspan="10" class="tc-tip">還沒有主題閱讀活動</td></tr>') + '</tbody></table></div></section>';
  }
  function evFind(id) { return ((R.ev && R.ev.list) || []).filter(function (e) { return e.id === id; })[0]; }
  function evBind(b) {
    var q = function (k) { return b.querySelector('[data-ef2="' + k + '"]'); };
    if (R.evEd) {
      b.querySelector('[data-ecancel]').onclick = function () { R.evEd = null; paint(); };
      b.querySelectorAll('[data-ecl]').forEach(function (x) { x.onchange = function () { x.parentNode.classList.toggle('on', x.checked); }; });
      b.querySelector('[data-esave]').onclick = function () {
        var e = { title: q('title').value.trim(), th: q('th').value, goal: q('goal').value, start: q('start').value, end: q('end').value, coin: q('coin').value, gem: q('gem').value, tt: q('tt') ? q('tt').value : '', cls: [] };
        b.querySelectorAll('[data-ecl]').forEach(function (x) { if (x.checked) e.cls.push(x.dataset.ecl); });
        R.evEd = Object.assign({}, R.evEd, e); var btn = this; btn.disabled = true;
        X.call('adminReadEvSave', { id: R.evEd.id || '', e: e }).then(function () { X.toast('已儲存主題閱讀活動'); R.evEd = null; R.ev = null; paint(); }).catch(function (er) { X.toast('⚠️ ' + er.message); btn.disabled = false; });
      };
      return;
    }
    var add = b.querySelector('[data-eadd]'); if (add) add.onclick = function () { var my = R.ev.my || {}; R.evEd = { id: '', title: '', th: 'A', goal: 5, start: day(), end: day(Date.now() + 29 * 864e5), coin: 150, gem: 0, tt: '', cls: my.all ? [] : (my.classes || []).slice(0, 1) }; paint(); };
    b.querySelectorAll('[data-eed]').forEach(function (x) { x.onclick = function () { var e = evFind(x.dataset.eed); if (!e) return; var rw = {}; (e.rw || []).forEach(function (r) { rw[r.k] = r.n; }); R.evEd = { id: e.id, title: e.title, th: e.th, goal: e.goal, start: e.start, end: e.end, coin: rw.starCoin || 0, gem: rw.starGem || 0, tt: e.tt || '', cls: (e.cls || []).slice() }; paint(); }; });
    b.querySelectorAll('[data-edel]').forEach(function (x) { x.onclick = function () { var e = evFind(x.dataset.edel); if (!e || !confirm('確定要刪除活動「' + e.title + '」嗎？學生就看不到這個活動了。')) return; X.call('adminReadEvSave', { id: e.id, del: true }).then(function () { X.toast('已刪除活動'); R.ev = null; paint(); }).catch(function (er) { X.toast('⚠️ ' + er.message); }); }; });
  }

  /* ---------- 閱讀統計 ---------- */
  function stLoad() {
    R.stLoading = true;
    X.call('adminReadStats', {}).then(function (j) { R.st = j; R.stErr = ''; }).catch(function (e) { R.stErr = e.message; }).then(function () { R.stLoading = false; if (R.sub === 'stats') paint(); });
  }
  function artName(id) { var a = find(id); return a ? a.zt : id; }
  function agg() {
    var j = R.st, cut = R.stDays ? Date.now() - R.stDays * 864e5 : 0, S = {}, A = {}, W = {};
    var stu = j.students.filter(function (s) { return !R.stCls || s.cls === R.stCls; });
    stu.forEach(function (s) { S[s.name] = { s: s, n: 0, sec: 0, sum: 0, ids: {}, last: 0, wrong: 0, al: {}, rv: 0, rvn: 0 }; });
    (j.rv || []).forEach(function (x) { if (S[x.name] && (!cut || x.day >= day(cut))) { S[x.name].rv++; S[x.name].rvn += x.n; } }); // 智慧複習：有複習的天數、題數
    (j.al || []).forEach(function (x) { if (S[x.name] && x.at >= cut) S[x.name].al[x.id] = 1; }); // 課文朗讀：完成的不同篇數
    var L = j.logs.filter(function (x) { return S[x.name] && x.at >= cut; });
    L.forEach(function (x) {
      var o = S[x.name]; o.n++; o.sec += x.sec; o.sum += x.sc; o.ids[x.id] = 1; o.last = Math.max(o.last, x.at); o.wrong += (x.w || []).length;
      var a = A[x.id] = A[x.id] || { id: x.id, n: 0, who: {}, sum: 0, sec: 0, w: {} }; a.n++; a.who[x.name] = 1; a.sum += x.sc; a.sec += x.sec;
      (x.w || []).forEach(function (q) { var k = x.id + '|' + q.q; a.w[q.q] = (a.w[q.q] || 0) + 1; var g = W[k] = W[k] || { id: x.id, q: q.q, t: q.t, n: 0, who: {} }; g.n++; g.who[x.name] = 1; });
    });
    return { L: L, stu: stu, S: S, A: Object.keys(A).map(function (k) { return A[k]; }).sort(function (p, q) { return q.n - p.n; }), W: Object.keys(W).map(function (k) { return W[k]; }).sort(function (p, q) { return q.n - p.n; }), L: L };
  }
  /* 閱讀能力：各題型答對率（從第四階段開始記錄題型） */
  var ABN = [['mc', '細節理解'], ['tf', '是非判斷'], ['fill', '字詞語境'], ['order', '句子結構'], ['w5', '5W1H 找線索'], ['seq', '故事順序'], ['cloze', '克漏字'], ['match', '句意配對']];
  function abSum(L) { var o = {}; ABN.forEach(function (a) { o[a[0]] = [0, 0]; }); (L || []).forEach(function (x) { var t = x.ty || {}; Object.keys(t).forEach(function (k) { if (o[k] && Array.isArray(t[k])) { o[k][0] += +t[k][0] || 0; o[k][1] += +t[k][1] || 0; } }); }); return o; }
  function abHtml(O, sub) {
    O = O || {}; var has = ABN.filter(function (a) { return O[a[0]] && O[a[0]][1] >= 3; }), low = has.slice().sort(function (p, q) { return O[p[0]][0] / O[p[0]][1] - O[q[0]][0] / O[q[0]][1]; })[0];
    return '<section class="tc-sec"><h5>🧠 閱讀能力<small>' + esc(sub || '各題型的答對率（5W1H 算第一次就選對）') + '</small></h5>' + (has.length ? '<table class="tc-table rda-ab"><tbody>' + ABN.map(function (a) {
      var v = O[a[0]] || [0, 0], p = v[1] ? Math.round(v[0] / v[1] * 100) : 0, few = v[1] < 3;
      return '<tr' + (low && low[0] === a[0] && has.length > 1 ? ' class="low"' : '') + '><th>' + a[1] + '</th><td><div class="rda-pbar"><u style="width:' + (few ? 0 : p) + '%"></u></div></td><td>' + (few ? '<small>資料不夠</small>' : '<b>' + p + '%</b>') + '</td><td><small>' + v[0] + ' / ' + v[1] + ' 題</small></td></tr>';
    }).join('') + '</tbody></table>' + (low && has.length > 1 ? '<p class="tc-tip">🎯 最需要加強：<b>' + low[1] + '</b></p>' : '') : '<p class="tc-tip">還沒有題型資料（學生更新到新版後，每讀完一篇就會記錄）</p>') + '</section>';
  }
  function mins(sec) { return Math.round(sec / 60); }
  function statsHtml() {
    if (!R.st) { if (!R.stLoading && !R.stErr) stLoad(); return R.stErr ? '<p class="tc-err">⚠️ ' + esc(R.stErr) + '</p>' : '<p class="tc-wait">讀取閱讀紀錄中…</p>'; }
    var G = agg(), cls = [], QT = QTN;
    R.st.students.forEach(function (s) { if (s.cls && cls.indexOf(s.cls) < 0) cls.push(s.cls); }); cls.sort();
    var act = G.stu.filter(function (s) { return G.S[s.name].n; }), tot = G.L.length, sec = G.L.reduce(function (t, x) { return t + x.sec; }, 0), avg = tot ? Math.round(G.L.reduce(function (t, x) { return t + x.sc; }, 0) / tot) : null;
    if (R.stStu) return stuHtml(G);
    return '<section class="tc-sec"><h5>📈 閱讀統計<small>' + (X.isT() ? '你負責班級的學生' : '全部學生') + '在魔法圖書館的閱讀時間、正確率和錯題（每讀完一篇記一筆）</small></h5>' +
      '<div class="tc-bar"><label>班級 <select class="gm-mw" data-scls><option value="">全部</option>' + cls.map(function (c) { return '<option' + (R.stCls === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label>期間 <select class="gm-mw" data-sdays>' + [[7, '最近 7 天'], [30, '最近 30 天'], [90, '最近 90 天'], [0, '全部']].map(function (d) { return '<option value="' + d[0] + '"' + (R.stDays === d[0] ? ' selected' : '') + '>' + d[1] + '</option>'; }).join('') + '</select></label>' +
      '<button class="tc-btn ghost gm-sm" data-scsv>⬇ 學生統計 CSV</button><button class="tc-btn ghost gm-sm" data-slog>⬇ 每次閱讀明細 CSV</button><button class="tc-btn gm-sm" data-sprint>🖨️ 列印閱讀週報</button></div>' +
      '<div class="gm-kpis">' + X.kpi('🧑‍🎓', '有閱讀的學生', act.length + ' / ' + G.stu.length) + X.kpi('📖', '讀完篇數（人次）', tot) + X.kpi('⏱️', '閱讀時間（分鐘）', mins(sec)) + X.kpi('🎯', '平均正確率', avg === null ? '—' : avg + '%') + '</div>' + abHtml(abSum(G.L), '這段期間全部學生加起來的各題型答對率（5W1H 算第一次就選對）') +
      '<div class="cr-cols"><div><section class="tc-sec"><h5>🧑‍🎓 學生<small>點名字看每一次的成績和錯題</small></h5><table class="tc-table"><thead><tr><th>學生</th><th>班級</th><th>讀完篇數</th><th>閱讀星數</th><th>次數</th><th>時間（分）</th><th>平均正確率</th><th>🎤 朗讀</th><th>🧠 複習</th><th>最近閱讀</th></tr></thead><tbody>' +
      G.stu.slice().sort(function (p, q) { return G.S[q.name].n - G.S[p.name].n; }).map(function (s) {
        var o = G.S[s.name];
        return '<tr><td><button type="button" class="cr-nm" data-sstu="' + esc(s.name) + '">' + esc(s.cn || s.name) + '</button></td><td>' + esc(s.cls || '—') + '</td><td>' + Object.keys(o.ids).length + '</td><td>⭐ ' + (R.st.stars[s.name] || 0) + '</td><td>' + o.n + '</td><td>' + mins(o.sec) + '</td><td>' + (o.n ? Math.round(o.sum / o.n) + '%' : '—') + '</td><td>' + (Object.keys(o.al).length || '—') + '</td><td>' + (o.rv ? o.rv + ' 天' : '—') + '</td><td>' + (o.last ? X.tstr(new Date(o.last).toISOString()) : '—') + '</td></tr>';
      }).join('') + (G.stu.length ? '' : '<tr><td colspan="10" class="tc-tip">沒有學生</td></tr>') + '</tbody></table></section></div>' +
      '<div><section class="tc-sec"><h5>📚 各篇章<small>這段期間有人讀過的篇章</small></h5><table class="tc-table"><thead><tr><th>篇章</th><th>次數</th><th>學生</th><th>平均正確率</th><th>平均時間</th></tr></thead><tbody>' +
      G.A.slice(0, 40).map(function (a) { return '<tr><td>' + esc(artName(a.id)) + '</td><td>' + a.n + '</td><td>' + Object.keys(a.who).length + '</td><td>' + Math.round(a.sum / a.n) + '%</td><td>' + Math.max(1, mins(a.sec / a.n)) + ' 分</td></tr>'; }).join('') +
      (G.A.length ? '' : '<tr><td colspan="5" class="tc-tip">這段期間還沒有閱讀紀錄</td></tr>') + '</tbody></table></section>' +
      '<section class="tc-sec"><h5>😵 最常答錯的題目<small>可以在課堂上一起討論</small></h5>' + (G.W.length ? '<table class="tc-table"><thead><tr><th>題目</th><th>篇章</th><th>答錯人次</th></tr></thead><tbody>' +
        G.W.slice(0, 15).map(function (w) { return '<tr><td><small class="rda-qt">' + (QT[w.t] || '') + '</small> ' + esc(w.q) + '</td><td><small>' + esc(artName(w.id)) + '</small></td><td>' + w.n + '（' + Object.keys(w.who).length + ' 人）</td></tr>'; }).join('') + '</tbody></table>' : '<p class="tc-tip">還沒有錯題</p>') + '</section></div></div></section>';
  }
  function stuHtml(G) {
    var s = R.st.students.filter(function (x) { return x.name === R.stStu; })[0] || { name: R.stStu, cn: '', cls: '' }, L = R.st.logs.filter(function (x) { return x.name === s.name; }).slice().reverse(), QT = QTN, AL = (R.st.al || []).filter(function (x) { return x.name === s.name; }).slice().reverse();
    var o = G.S[s.name] || { n: 0, sec: 0, sum: 0, ids: {} }, wq = {};
    L.forEach(function (x) { (x.w || []).forEach(function (q) { var k = x.id + '|' + q.q; wq[k] = wq[k] || { id: x.id, q: q.q, t: q.t, n: 0 }; wq[k].n++; }); });
    var WQ = Object.keys(wq).map(function (k) { return wq[k]; }).sort(function (p, q) { return q.n - p.n; });
    return '<div class="tc-bar"><button type="button" class="tc-btn ghost gm-sm" data-sback>← 閱讀統計</button><h4 class="cr-who">🧑‍🎓 ' + esc(s.cn || s.name) + ' <small>' + esc(s.name) + '・' + esc(s.cls || '未分班') + '</small></h4></div>' +
      '<div class="gm-kpis">' + X.kpi('📖', '讀完篇數', Object.keys(o.ids).length) + X.kpi('⭐', '閱讀星數', R.st.stars[s.name] || 0) + X.kpi('⏱️', '閱讀時間（分鐘）', mins(o.sec)) + X.kpi('🎯', '平均正確率', o.n ? Math.round(o.sum / o.n) + '%' : '—') + X.kpi('🎤', '課文朗讀（篇）', Object.keys((function () { var m = {}; AL.forEach(function (x) { m[x.id] = 1; }); return m; })()).length) + X.kpi('🧠', '智慧複習（天）', (R.st.rv || []).filter(function (x) { return x.name === s.name; }).length) + '</div>' + abHtml(abSum(L)) +
      '<div class="cr-cols"><div><section class="tc-sec"><h5>📋 每一次的閱讀<small>全部期間，最新的在上面</small></h5><table class="tc-table"><thead><tr><th>時間</th><th>篇章</th><th>分數</th><th>星數</th><th>用時</th><th>答錯</th></tr></thead><tbody>' +
      L.slice(0, 60).map(function (x) { return '<tr><td>' + X.tstr(new Date(x.at).toISOString()) + '</td><td>' + esc(artName(x.id)) + '</td><td>' + x.sc + '</td><td>' + '★'.repeat(x.s) + '</td><td>' + Math.max(1, mins(x.sec)) + ' 分</td><td><small>' + (x.w || []).length + ' 題</small></td></tr>'; }).join('') +
      (L.length ? '' : '<tr><td colspan="6" class="tc-tip">還沒有閱讀紀錄</td></tr>') + '</tbody></table></section></div>' +
      '<div>' + (AL.length ? '<section class="tc-sec"><h5>🎤 課文朗讀<small>瀏覽器語音辨識的結果，不是發音分數；不錄音、不存聲音</small></h5><table class="tc-table"><thead><tr><th>時間</th><th>篇章</th><th>辨識成功</th><th>部分辨識</th><th>句數</th></tr></thead><tbody>' + AL.slice(0, 30).map(function (x) { return '<tr><td>' + X.tstr(new Date(x.at).toISOString()) + '</td><td>' + esc(artName(x.id)) + '</td><td>' + x.ok + '</td><td>' + x.mid + '</td><td>' + x.n + '</td></tr>'; }).join('') + '</tbody></table></section>' : '') + '<section class="tc-sec"><h5>😵 答錯的題目</h5>' + (WQ.length ? '<ul class="rda-wl">' + WQ.slice(0, 30).map(function (w) { return '<li><small class="rda-qt">' + (QT[w.t] || '') + '</small> ' + esc(w.q) + '<small>' + esc(artName(w.id)) + (w.n > 1 ? '・錯 ' + w.n + ' 次' : '') + '</small></li>'; }).join('') + '</ul>' : '<p class="tc-tip">沒有錯題</p>') + '</section></div></div>';
  }
  function statsBind(b) {
    var sb = b.querySelector('[data-sback]'); if (sb) sb.onclick = function () { R.stStu = ''; paint(); };
    b.querySelectorAll('[data-sstu]').forEach(function (x) { x.onclick = function () { R.stStu = x.dataset.sstu; paint(); }; });
    var c = b.querySelector('[data-scls]'); if (c) c.onchange = function () { R.stCls = this.value; paint(); };
    var d = b.querySelector('[data-sdays]'); if (d) d.onchange = function () { R.stDays = +this.value; paint(); };
    var cv = b.querySelector('[data-scsv]'); if (cv) cv.onclick = function () {
      var G = agg();
      X.csvDown('閱讀統計', [['帳號', '角色', '班級', '讀完篇數', '閱讀星數', '次數', '閱讀時間（分）', '平均正確率', '答錯題數'].concat(ABN.map(function (a) { return a[1] + '答對率'; }), ['最近閱讀', '連續閱讀天數', '課文朗讀篇數', '智慧複習天數', '複習題數'])].concat(G.stu.map(function (s) {
        var o = G.S[s.name], ab = abSum(G.L.filter(function (x) { return x.name === s.name; }));
        return [s.name, s.cn, s.cls, Object.keys(o.ids).length, R.st.stars[s.name] || 0, o.n, mins(o.sec), o.n ? Math.round(o.sum / o.n) : '', o.wrong].concat(ABN.map(function (a) { var v = ab[a[0]]; return v && v[1] ? Math.round(v[0] / v[1] * 100) : ''; }), [o.last ? day(o.last) : '', stStreak(s.name), Object.keys(o.al).length, o.rv, o.rvn]);
      })));
    };
    var lg = b.querySelector('[data-slog]'); if (lg) lg.onclick = function () { // 每讀完一篇一列
      var G = agg(); X.csvDown('閱讀明細', [['時間', '帳號', '角色', '班級', '篇章', '分數', '星數', '答對', '題數', '閱讀時間（秒）', '答錯的題目']].concat(G.L.slice().sort(function (p, q) { return p.at - q.at; }).map(function (x) { var st = G.S[x.name].s; return [X.tstr(new Date(x.at).toISOString()), x.name, st.cn, st.cls, artName(x.id), x.sc, x.s, x.ok, x.n, x.sec, (x.w || []).map(function (q) { return q.q; }).join('／')]; })));
    };
    var pr = b.querySelector('[data-sprint]'); if (pr) pr.onclick = printReport;
  }

  function stStreak(n) { // 連續閱讀天數（今天還沒讀就從昨天算）
    var D = {}; R.st.logs.forEach(function (x) { if (x.name === n) D[day(x.at)] = 1; });
    var t = Date.now(), k = 0; if (!D[day(t)]) t -= 864e5; while (D[day(t)]) { k++; t -= 864e5; } return k;
  }
  function printReport() { // 閱讀週報：開一個新視窗，用瀏覽器列印（可以存成 PDF）；資料只在這台電腦
    var G = agg(), tot = G.L.length, sec = G.L.reduce(function (t, x) { return t + x.sec; }, 0), avg = tot ? Math.round(G.L.reduce(function (t, x) { return t + x.sc; }, 0) / tot) + '%' : '—', act = G.stu.filter(function (s) { return G.S[s.name].n; }).length, ab = abSum(G.L);
    var per = R.stDays ? day(Date.now() - (R.stDays - 1) * 864e5) + ' ～ ' + day() : '全部期間', e = esc;
    var w = window.open('', '_blank'); if (!w) return X.toast('瀏覽器擋住了新視窗，請允許彈出視窗');
    var rowsH = G.stu.slice().sort(function (p, q) { return G.S[q.name].n - G.S[p.name].n; }).map(function (s) { var o = G.S[s.name], a = abSum(G.L.filter(function (x) { return x.name === s.name; })), low = ABN.filter(function (k) { var v = a[k[0]]; return v && v[1] >= 3 && v[0] / v[1] < .6; }).map(function (k) { return k[1]; });
      return '<tr><td>' + e(s.cn || s.name) + '</td><td>' + e(s.cls || '—') + '</td><td>' + Object.keys(o.ids).length + '</td><td>' + o.n + '</td><td>' + mins(o.sec) + '</td><td>' + (o.n ? Math.round(o.sum / o.n) + '%' : '—') + '</td><td>' + stStreak(s.name) + '</td><td>' + Object.keys(o.al).length + '</td><td>' + (o.rv || 0) + ' 天</td><td>' + (low.length ? e(low.join('、')) : o.n ? '—' : '<i>本期未閱讀</i>') + '</td></tr>'; }).join('');
    w.document.write('<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>閱讀週報</title><style>body{font-family:"Microsoft JhengHei",sans-serif;margin:24px;color:#222}h1{font-size:22px;margin:0 0 4px}p.s{margin:0 0 14px;color:#666}.k{display:flex;gap:10px;margin-bottom:14px}.k div{flex:1;border:1px solid #ccc;border-radius:8px;padding:8px;text-align:center}.k b{display:block;font-size:22px}table{width:100%;border-collapse:collapse;margin-bottom:16px;font-size:13px}th,td{border:1px solid #bbb;padding:4px 6px;text-align:center}th{background:#f1ecfa}h2{font-size:16px;margin:12px 0 6px}i{color:#999}@media print{button{display:none}}</style></head><body>' +
      '<button onclick="print()" style="float:right;padding:6px 14px">🖨️ 列印</button><h1>📖 魔法圖書館・閱讀週報</h1><p class="s">期間：' + e(per) + '　班級：' + e(R.stCls || '全部') + '　產生時間：' + e(X.tstr(new Date().toISOString())) + '</p>' +
      '<div class="k"><div>有閱讀的學生<b>' + act + ' / ' + G.stu.length + '</b></div><div>讀完篇數（人次）<b>' + tot + '</b></div><div>閱讀時間<b>' + mins(sec) + ' 分</b></div><div>平均正確率<b>' + avg + '</b></div></div>' +
      '<h2>閱讀能力（各題型答對率）</h2><table><tr>' + ABN.map(function (a) { return '<th>' + a[1] + '</th>'; }).join('') + '</tr><tr>' + ABN.map(function (a) { var v = ab[a[0]]; return '<td>' + (v && v[1] ? Math.round(v[0] / v[1] * 100) + '%（' + v[1] + ' 題）' : '—') + '</td>'; }).join('') + '</tr></table>' +
      '<h2>學生閱讀情形</h2><table><tr><th>學生</th><th>班級</th><th>讀完篇數</th><th>次數</th><th>時間（分）</th><th>平均正確率</th><th>連續天數</th><th>課文朗讀</th><th>智慧複習</th><th>需要加強（答對率低於 60%）</th></tr>' + (rowsH || '<tr><td colspan="10">沒有學生</td></tr>') + '</table>' +
      '<h2>最常答錯的題目</h2><table><tr><th>題目</th><th>篇章</th><th>答錯人次</th></tr>' + (G.W.slice(0, 10).map(function (x) { return '<tr><td style="text-align:left">' + e(x.q) + '</td><td>' + e(artName(x.id)) + '</td><td>' + x.n + '</td></tr>'; }).join('') || '<tr><td colspan="3">沒有錯題</td></tr>') + '</table></body></html>');
    w.document.close();
  }
  /* ---------- 讀後心得：學生讀完文章寫的一句英文；老師按讚、寫評語（教師只看得到自己負責班級的學生） ---------- */
  function ntLoad() {
    R.ntBusy = true;
    X.call('adminReadNotes', {}).then(function (j) { R.nt = j; R.ntErr = ''; }).catch(function (e) { R.ntErr = e.message; }).then(function () { R.ntBusy = false; if (R.sub === 'note') paint(); });
  }
  function noteHtml() {
    if (!R.nt) { if (!R.ntBusy && !R.ntErr) ntLoad(); return R.ntErr ? '<p class="tc-err">⚠️ ' + esc(R.ntErr) + '</p>' : '<p class="tc-wait">讀取讀後心得中…</p>'; }
    var cls = [], L = R.nt.list.filter(function (x) { if (x.cls && cls.indexOf(x.cls) < 0) cls.push(x.cls); return (!R.ntCls || x.cls === R.ntCls) && (!R.ntTodo || (!x.like && !x.cmt)) && (!R.ntSh || (x.share && !x.pub)); }); cls.sort();
    var todo = R.nt.list.filter(function (x) { return !x.like && !x.cmt; }).length;
    return '<section class="tc-sec"><h5>💬 讀後心得<small>學生讀完文章用英文寫的一句話；按讚或寫評語後，學生會在「閱讀探索 → 💬 心得」看到</small></h5>' +
      '<div class="tc-bar"><label>班級 <select class="gm-mw" data-ntcls><option value="">全部</option>' + cls.map(function (c) { return '<option' + (R.ntCls === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label class="gm-ck"><input type="checkbox" data-nttodo' + (R.ntTodo ? ' checked' : '') + '> 只看還沒回覆的（' + todo + '）</label><label class="gm-ck"><input type="checkbox" data-ntsh' + (R.ntSh ? ' checked' : '') + '> 只看等待核准分享的（' + R.nt.list.filter(function (x) { return x.share && !x.pub; }).length + '）</label></div><p class="tc-tip">🌈 班級分享牆：學生寫心得時勾選「願意分享」，你按「放上班級分享牆」後，同班同學才看得到（只顯示角色名稱，只能按喜歡、不能留言）；隨時可以下架。</p>' +
      (L.length ? '<ul class="rda-nl">' + L.map(function (x) {
        return '<li data-nid="' + esc(x.id) + '"><div class="rda-nh"><b>' + esc(x.cn || x.name) + '</b><small>' + esc(x.cls || '未分班') + '・' + X.tstr(x.at) + '・《' + esc(x.title) + '》</small></div><p class="rda-nt">' + esc(x.text) + '</p>' +
          '<div class="rda-na"><button type="button" class="tc-btn ghost gm-sm' + (x.like ? ' on' : '') + '" data-nlike>' + (x.like ? '👍 已按讚' : '👍 按讚') + '</button><input class="gm-mq" maxlength="150" data-ncmt placeholder="寫一句鼓勵或建議（最多 150 字）" value="' + esc(x.cmt) + '"><button type="button" class="tc-btn gm-sm" data-nsend>' + (x.cmt ? '更新評語' : '送出評語') + '</button></div>' +
          (x.share ? '<div class="rda-ns">' + (x.pub === '上牆' ? '<span class="cr-st g">🌈 已放上班級分享牆・⭐ ' + (x.likes || 0) + '</span><button type="button" class="tc-btn ghost gm-sm" data-npub="0">從分享牆下架</button>' : '<span class="cr-st">🌈 學生同意分享' + (x.pub === '下架' ? '（已下架）' : '') + '</span><button type="button" class="tc-btn gm-sm" data-npub="1">放上班級分享牆</button>') + (x.pby ? '<small>（' + esc(x.pby) + '）</small>' : '') + '</div>' : '') +
          (x.by ? '<small class="rda-nby">最後回覆：' + esc(x.by) + (x.cat ? '・' + X.tstr(x.cat) : '') + (x.read ? '・學生已讀' : '') + '</small>' : '') + '</li>';
      }).join('') + '</ul>' : '<p class="tc-tip">' + (R.nt.list.length ? '沒有符合條件的心得' : '學生還沒有寫讀後心得') + '</p>') + '</section>';
  }
  function noteBind(b) {
    var c = b.querySelector('[data-ntcls]'); if (c) c.onchange = function () { R.ntCls = this.value; paint(); };
    var t = b.querySelector('[data-nttodo]'); if (t) t.onchange = function () { R.ntTodo = this.checked; paint(); };
    var sh = b.querySelector('[data-ntsh]'); if (sh) sh.onchange = function () { R.ntSh = this.checked; paint(); };
    b.querySelectorAll('[data-nid]').forEach(function (li) {
      var id = li.dataset.nid, x = R.nt.list.filter(function (n) { return n.id === id; })[0]; if (!x) return;
      var go = function (data, btn) { btn.disabled = true; data.id = id; X.call('adminReadNoteDo', data).then(function (j) { x.like = j.like; x.cmt = j.cmt; x.by = X.user ? X.user() : x.by; x.cat = new Date().toISOString(); x.read = false; X.toast('已更新'); paint(); }).catch(function (e) { btn.disabled = false; X.toast('⚠️ ' + e.message); }); };
      li.querySelector('[data-nlike]').onclick = function () { go({ like: !x.like }, this); };
      var pb = li.querySelector('[data-npub]'); if (pb) pb.onclick = function () { var on = pb.dataset.npub === '1', btn = this; if (!on && !confirm('把這則心得從班級分享牆下架？')) return; btn.disabled = true; X.call('adminReadNoteDo', { id: id, pub: on }).then(function (j) { x.pub = j.pub; x.pby = X.user ? X.user() : ''; X.toast(on ? '🌈 已放上班級分享牆' : '已從分享牆下架'); paint(); }).catch(function (e) { btn.disabled = false; X.toast('⚠️ ' + e.message); }); };
      li.querySelector('[data-nsend]').onclick = function () { var v = li.querySelector('[data-ncmt]').value.trim(); if (!v && !x.cmt) return X.toast('請輸入評語'); go({ cmt: v }, this); };
    });
  }

  /* ---------- 給班級任務用：可以指定的篇章 ---------- */
  function pickList(cb) { // [{ id, zt, t, lv, src }]（只列上架的）
    ready(function () { cb(all().filter(function (a) { return a.on; }).map(function (a) { return { id: a.id, zt: a.zt, t: a.t, lv: a.lv, src: a.builtin ? 'Unit ' + a.n : a.by, c: a.c }; })); });
  }
  function name(id) { var a = find(id); return a ? a.zt : id; }

  /* ---------- 樣式 ---------- */
  var css = document.createElement('style');
  css.textContent = '.rda-ab th{width:120px;text-align:left;color:#5a3a88}.rda-ab td:nth-child(2){width:55%}.rda-ab tr.low th,.rda-ab tr.low b{color:#c2410c}.rda-ab tr.low .rda-pbar u{background:linear-gradient(90deg,#fdba74,#ea580c)}' +
    '.rda-bar{display:flex;align-items:center;justify-content:space-between;gap:10px}.rda-bar h5{margin:0}.rda-acts{margin-top:14px}.rda-pbar{height:10px;border-radius:6px;background:#eee3cc;overflow:hidden;margin-bottom:4px}.rda-pbar u{display:block;height:100%;background:linear-gradient(90deg,#a78bfa,#7c3aed);border-radius:6px}' +
    '.rda-tbl td{vertical-align:middle}.rda-tbl tr.off{opacity:.55}.rda-tbl .rda-cv{max-width:none;max-height:none;width:72px;height:48px;object-fit:cover;border-radius:8px;display:grid;place-items:center;background:#f5ecd7;font-size:24px}' +
    '.rda-src{color:#8a7ab8}.rda-f3{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}.rda-f3 label,.cr-f4 label,.rda-two label{display:flex;flex-direction:column;gap:4px;font-weight:700;color:#5a3a88;font-size:13px}' +
    '.rda-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.rda-two textarea,.rda-full{width:100%;box-sizing:border-box;resize:vertical;font-family:inherit;line-height:1.6}' +
    '.rda-edit fieldset{border:0;padding:0;margin:0;min-width:0}.rda-lb{align-self:center;color:#5a3a88}.rda-cover{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}.rda-cover>div:last-child{flex:1;min-width:240px}' +
    '.rda-cvbig{width:240px;height:160px;border-radius:12px;overflow:hidden;background:#f5ecd7;display:grid;place-items:center;border:1px solid #e5cf9f}.rda-cvbig img{width:100%;height:100%;object-fit:cover}.rda-cvbig span{font-size:40px;text-align:center}.rda-cvbig small{display:block;font-size:13px;color:#8a7ab8}' +
    '.rda-up{cursor:pointer;display:inline-block}.rda-pv td:first-child{color:#8a7ab8;width:32px}' +
    '.rda-w{display:grid;grid-template-columns:130px 2fr 1.2fr 1fr 1fr 1fr 1.6fr auto;gap:6px;margin:6px 0;align-items:center}.rda-w .gm-mq{min-width:0}.rda-w .gm-mq.ok{border-color:#16a34a;background:#f0fdf4}' +
    '.rda-q{border:1px solid #e9dcff;border-radius:12px;padding:8px 10px;margin:8px 0;background:#fcfaff}.rda-qh{display:flex;gap:8px;align-items:center}.rda-qh .gm-mq{min-width:0}' +
    '.rda-qo{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}.rda-qo label{display:flex;align-items:center;gap:6px;padding:2px 6px;border-radius:9px;font-weight:800;color:#5a3a88}.rda-qo label.on{background:#dcfce7;color:#15803d}.rda-qo .gm-mq{min-width:0}' +
    '.rda-qt{display:inline-block;padding:0 6px;border-radius:6px;background:#ede4ff;color:#6b45c8;font-weight:700}.rda-wl{list-style:none;margin:0;padding:0}.rda-wl li{padding:6px 0;border-bottom:1px dashed #e9dcff}.rda-wl li>small:last-child{display:block;color:#8a7ab8}' +
    '.rda-nl{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}.rda-nl li{border:1px solid #e9dcff;border-radius:12px;padding:10px 12px;background:#fcfaff}.rda-nh small{margin-left:8px;color:#8a7ab8}.rda-nt{margin:4px 0 8px;font-size:17px;font-weight:700;color:#2d1f3e}' +
    '.rda-ns{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}.rda-ns small{color:#888}' +
    '.rda-na{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.rda-na .gm-mq{flex:1;min-width:200px}.rda-na .on{background:#dcfce7;border-color:#16a34a;color:#15803d}.rda-nby{display:block;margin-top:4px;color:#8a7ab8}' +
    '.rda-co{display:block;color:#7c3aed;margin-top:2px}.rda-x{border:0;background:transparent;color:#a3369a;cursor:pointer;font-weight:900;padding:0 2px}' +
    '@media(max-width:900px){.rda-two,.rda-qo{grid-template-columns:1fr}.rda-w{grid-template-columns:1fr 1fr}}';
  document.head.appendChild(css);

  window.ZReadAdmin = { paint: paint, pickList: pickList, name: name, abHtml: abHtml, reset: function () { R.j = null; R.st = null; R.ch = null; R.chEd = null; R.ev = null; R.evEd = null; R.nt = null; } };
})();
