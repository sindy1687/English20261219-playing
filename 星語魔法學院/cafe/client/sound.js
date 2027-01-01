/* 咖啡館的音效音色和音樂場景。播放、音量、開關都在全站共用的 js/audio.js（window.AM）。 */
(function () {
  'use strict';
  var C = window.CAFE, AM = window.AM || new Proxy({}, { get: function (t, k) { return k === 'state' || k === 'prefs' ? function () { return {}; } : function () { }; } }), K = { s: 'sfx', m: 'bgm' }, L = {
    tap: [[620, .05, 'triangle', .25]], order: [[784, .07, 'triangle', .25], [988, .1, 'triangle', .22, .08]], cook: [[300, .12, 'sine', .3, 0, 420]], ready: [[1319, .09, 'sine', .3], [1568, .22, 'sine', .28, .09]], serve: [[1480, .03, 'triangle', .12], [523, .07, 'triangle', .28, .02], [784, .13, 'triangle', .26, .09]],
    pay: [[988, .07, 'square', .1], [1319, .16, 'square', .1, .07]], angry: [[240, .14, 'sawtooth', .13], [180, .2, 'sawtooth', .12, .12]], clean: [[700, .06, 'sine', .22, 0, 1200]], rinse: [[1568, .05, 'sine', .12], [2093, .12, 'sine', .1, .06]], put: [[220, .09, 'triangle', .35], [330, .07, 'triangle', .2, .05]], in: [[1175, .09, 'sine', .1], [880, .16, 'sine', .09, .08]], plate: [[1480, .04, 'triangle', .16], [740, .07, 'triangle', .2, .02]], bell: [[1480, .04, 'triangle', .14], [740, .07, 'triangle', .18, .02], [2093, .3, 'sine', .16, .16], [3136, .22, 'sine', .06, .16]], take: [[587, .05, 'triangle', .22], [1175, .07, 'triangle', .14, .05]],
    grab: [[660, .05, 'triangle', .2], [880, .06, 'triangle', .16, .05]], put1: [[392, .06, 'triangle', .22], [523, .05, 'triangle', .14, .04]], bake: [[260, .18, 'sine', .25, 0, 480]], baked: [[1047, .1, 'sine', .28], [1319, .1, 'sine', .28, .1], [1568, .25, 'sine', .26, .2]], out: [[330, .1, 'square', .07], [262, .16, 'square', .07, .1]],
    land: [[659, .08, 'triangle', .28], [880, .1, 'triangle', .28, .08], [1175, .22, 'triangle', .26, .17]], hammer: [[190, .05, 'square', .06], [900, .03, 'triangle', .05], [190, .05, 'square', .05, .26], [900, .03, 'triangle', .04, .26]], built: [[392, .12, 'triangle', .3], [523, .12, 'triangle', .3, .12], [659, .12, 'triangle', .3, .24], [784, .5, 'triangle', .32, .36], [1047, .5, 'sine', .2, .36]],
    arrive: [[262, .08, 'square', .06], [523, .1, 'triangle', .26, .12], [784, .18, 'triangle', .24, .22]],
    scan: [[1760, .05, 'square', .07], [1760, .05, 'square', .07, .12], [988, .07, 'square', .1, .26], [1319, .16, 'square', .1, .33]], no: [[200, .12, 'square', .12]], open: [[523, .1, 'triangle', .3], [659, .1, 'triangle', .3, .1], [784, .25, 'triangle', .3, .2]], lv: [[523, .1, 'triangle', .3], [659, .1, 'triangle', .3, .1], [784, .1, 'triangle', .3, .2], [1047, .4, 'triangle', .32, .3]]
  };
  var ONE = { ready: 1, bell: 1, plate: 1, take: 1, serve: 1 }, lastAt = {}; // 出餐的聲音：同一種 0.3 秒內只播一次
  function play(n) { var t = Date.now(); if (ONE[n]) { if (t - (lastAt[n] || 0) < 300) return; lastAt[n] = t; } if (L[n]) AM.tones(L[n], .9, 'cafe-' + n); }
  function val(k) { return AM.get('on.' + K[k]) && !AM.get('mute') ? AM.get(K[k]) : 0; }
  function place() { // 現在在做什麼 → 用哪一首（audio-manifest.json 的 cafe-*）
    var a = C.app, v = a && a.vis && a.vis(); if (!a || !a.S) return 'cafe-home';
    return v && v.race ? 'cafe-race' : v && v.co || C.co && C.co.on() ? 'cafe-coop' : v ? 'cafe-visit' : C.build && C.build.on() ? 'cafe-build' : a.S.day && a.S.day.st === 'open' ? 'cafe-open' : 'cafe-home';
  }
  function music() { AM.base(place()); }
  C.snd = { play: play, music: music, vol: { get s() { return val('s'); }, get m() { return val('m'); } }, set: function (k, n) { if (n > 0) { AM.set('mute', false); AM.set(K[k], n); } AM.set('on.' + K[k], n > 0); } };
  music(); setInterval(music, 500);
})();
