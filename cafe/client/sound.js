/* 音效即時合成；背景音樂在按下開始營業後才下載。音量只存在這台裝置。 */
(function () {
  'use strict';
  var C = window.CAFE, ac = null, bgm = null, last = {}, v = { s: .6, m: .25 }, L = {
    tap: [[620, .05, 'triangle', .25]], order: [[784, .07, 'triangle', .25], [988, .1, 'triangle', .22, .08]], cook: [[300, .12, 'sine', .3, 0, 420]], ready: [[1319, .09, 'sine', .3], [1568, .22, 'sine', .28, .09]], serve: [[523, .07, 'triangle', .28], [659, .1, 'triangle', .28, .07]],
    pay: [[988, .07, 'square', .1], [1319, .16, 'square', .1, .07]], angry: [[240, .14, 'sawtooth', .13], [180, .2, 'sawtooth', .12, .12]], clean: [[700, .06, 'sine', .22, 0, 1200]], put: [[220, .09, 'triangle', .35], [330, .07, 'triangle', .2, .05]], no: [[200, .12, 'square', .12]], open: [[523, .1, 'triangle', .3], [659, .1, 'triangle', .3, .1], [784, .25, 'triangle', .3, .2]], lv: [[523, .1, 'triangle', .3], [659, .1, 'triangle', .3, .1], [784, .1, 'triangle', .3, .2], [1047, .4, 'triangle', .32, .3]]
  };
  try { v = Object.assign(v, JSON.parse(localStorage.getItem('cafe_vol') || '{}')); } catch (e) { }
  function play(n) {
    if (!(v.s > 0) || !L[n] || Date.now() - (last[n] || 0) < 60) return; last[n] = Date.now(); try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { return; }
    L[n].forEach(function (t) { var o = ac.createOscillator(), g = ac.createGain(), a = ac.currentTime + (t[4] || 0); o.type = t[2]; o.frequency.setValueAtTime(t[0], a); if (t[5]) o.frequency.exponentialRampToValueAtTime(t[5], a + t[1]); g.gain.setValueAtTime(t[3] * v.s, a); g.gain.exponentialRampToValueAtTime(.001, a + t[1] + .05); o.connect(g); g.connect(ac.destination); o.start(a); o.stop(a + t[1] + .07); });
  }
  function music(on) { if (!on || !(v.m > 0)) { if (bgm) bgm.pause(); return; } if (!bgm) { bgm = new Audio('../bgm/atlasaudio-upbeat-classical-647994.mp3'); bgm.loop = true; } bgm.volume = v.m; var p = bgm.play(); if (p && p.catch) p.catch(function () { }); }
  C.snd = { play: play, music: music, vol: v, set: function (k, n) { v[k] = n; try { localStorage.setItem('cafe_vol', JSON.stringify(v)); } catch (e) { } if (k === 'm') music(n > 0); } };
})();
