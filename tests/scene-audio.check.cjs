const fs = require('fs'), vm = require('vm'), assert = require('assert');
for (const file of ['js/cardgame.js','星語魔法學院/js/cardgame.js']) {
 const source = fs.readFileSync(file,'utf8');
 const listeners = {}, intervals = new Map(); let id=0, starts=0;
 const param = () => ({value:0,setValueAtTime(){},exponentialRampToValueAtTime(v){assert(Number.isFinite(v));},setTargetAtTime(v){assert(Number.isFinite(v));}});
 const node = () => ({gain:param(),frequency:param(),Q:param(),connect(){},disconnect(){},start(){starts++;},stop(){}});
 class AC {
  constructor(){this.currentTime=0;this.sampleRate=100;this.state='running';}
  createGain(){return node();} createConvolver(){return node();}
  createOscillator(){return node();} createBufferSource(){return node();} createBiquadFilter(){return node();}
  createBuffer(ch,n){return {getChannelData:()=>new Float32Array(n)};}
 }
 const context = {window:{AudioContext:AC},document:{hidden:false,addEventListener(k,f){(listeners[k] ||= []).push(f);}},
  localStorage:{getItem(){return null;},setItem(){}},Math,JSON,Number,Object,S:{page:'menu'},BT:null,
  setInterval(f){intervals.set(++id,f);return id;},clearInterval(i){intervals.delete(i);},setTimeout(f){f();}};
 vm.createContext(context);
 vm.runInContext(source.slice(source.indexOf('var Sfx = (function'),source.indexOf('CG.sfxToggle')),context);
 const s=context.Sfx;
 s.scene('menu'); assert.equal(intervals.size,0,'wait for gesture');
 listeners.pointerdown[0](); assert.equal(intervals.size,1); assert(starts>0);
 for(const page of ['summon','shop','adv','isles','tower','mats']) {s.scene(page);assert.equal(intervals.size,1);}
 for(const bg of ['bt-forest','bt-island','bt-snow','bt-desert','bt-throne']) {s.battle(true,{bg});assert.equal(intervals.size,1);}
 s.battle(true,{boss:true}); assert.equal(intervals.size,1);
 s.battle(false);assert.equal(intervals.size,1,'battle exit keeps background music running');
 s.battle(true);s.set('vMusic',0);assert.equal(intervals.size,0);
 s.set('vMusic',.5);assert.equal(intervals.size,1);
 s.toggle();assert.equal(intervals.size,0);s.toggle();assert.equal(intervals.size,1);
 context.document.hidden=true;listeners.visibilitychange[0]();assert.equal(intervals.size,0);
 context.document.hidden=false;listeners.visibilitychange[0]();assert.equal(intervals.size,1);
 s.duck(true);s.duck(false);s.play('match');s.play('navigate');s.play('victory');
 s.stop();assert.equal(intervals.size,0);
 // Exercise the generated WAV path and overlay restoration, not only synthesis.
 let playing=new Set(),lastMedia;
 context.Audio=class {constructor(src){this.src=src;lastMedia=this;}play(){playing.add(this);return Promise.resolve();}pause(){playing.delete(this);}removeAttribute(){}load(){}};
 AC.prototype.createMediaElementSource=function(){throw Error('MP3 must play directly, including file:// pages');};
 s.scene('home');assert.equal(playing.size,1);assert(lastMedia.src.endsWith('/atlasaudio-valentines-day-647989.mp3'));
 s.duck(true);assert.equal(lastMedia.volume,.125);s.duck(false);assert.equal(lastMedia.volume,.5);
 const continuousMedia=lastMedia;continuousMedia.currentTime=37;
 for(const page of ['menu','dex','cards','col','adv','wq','isles','tower','mats','home']){
  s.scene(page);assert.strictEqual(lastMedia,continuousMedia,'navigation retains the same media element');assert.equal(lastMedia.currentTime,37);assert(playing.has(continuousMedia),'navigation never pauses the track');
 }
 for(const page of ['team','power','evolve','ascend','shop','wish','summon']){
  s.scene(page);assert.strictEqual(lastMedia,continuousMedia);assert(!playing.has(continuousMedia),'interactive pages pause BGM');
  s.scene('home');assert.strictEqual(lastMedia,continuousMedia);assert.equal(continuousMedia.currentTime,37);assert(playing.has(continuousMedia),'reading pages resume from original position');
 }
 s.enter('exchange','treasury');assert.strictEqual(lastMedia,continuousMedia);
 s.enter('nested','library');assert.strictEqual(lastMedia,continuousMedia);
 s.leave('exchange');s.leave('nested');assert.strictEqual(lastMedia,continuousMedia);
 s.bgm(true);s.bgm(false);s.battle(true,{boss:true});s.battle(false);
 assert(!playing.has(continuousMedia),'gameplay stays silent even when paused');s.scene('home');
 assert.strictEqual(lastMedia,continuousMedia);assert.equal(continuousMedia.currentTime,37);assert(playing.has(continuousMedia));
 s.scene('summon');assert(!playing.has(continuousMedia),'summon page has no BGM');
 s.bgm(true);s.bgm(false);assert(!playing.has(continuousMedia),'closing a reveal does not enable BGM on summon page');
 s.scene('home');assert.strictEqual(lastMedia,continuousMedia);assert.equal(continuousMedia.currentTime,37);assert(playing.has(continuousMedia),'leaving summon resumes the original track');
 s.bgm(true);assert(!playing.has(continuousMedia),'summon animation independently pauses BGM');s.bgm(false);assert(playing.has(continuousMedia));
 s.focus('listening-question',true);assert(!playing.has(continuousMedia));assert.equal(context.window.StarAudio.musicState().status,'paused');
 s.focus('microphone',true);s.focus('listening-question',false);assert(!playing.has(continuousMedia),'overlapping quiet contexts keep music paused');
 s.scene('dex');assert.strictEqual(lastMedia,continuousMedia);assert(!playing.has(continuousMedia),'navigation cannot override a live quiet context');
 s.focus('microphone',false);assert(playing.has(continuousMedia));assert.equal(continuousMedia.currentTime,37,'resume from the same position');
 s.focus('card-theme',true);s.set('vMusic',0);s.focus('card-theme',false);assert.equal(playing.size,0,'automatic recovery never unmutes the user');
 s.set('vMusic',.5);
 s.scene('team');lastMedia.onerror();assert.equal(playing.size,0);assert.equal(intervals.size,1,'failed WAV falls back to synthesis');
 s.stop();assert.equal(playing.size,0);assert.equal(intervals.size,0);
 s.set('vMusic',0);context.window.StarAudio.startMusic();
 assert.equal(s.get('vMusic'),.5,'explicit play restores a zero music volume');
 assert.equal(context.window.StarAudio.musicState().enabled,true);
 lastMedia.onplaying();assert.equal(context.window.StarAudio.musicState().status,'playing');
 context.window.StarAudio.toggleMusic();assert.equal(context.window.StarAudio.musicState().status,'muted');
 context.window.StarAudio.toggleMusic();assert.equal(context.window.StarAudio.musicState().enabled,true);
 s.stop();
 for(const name of ['home','treasury','library','forge','team','collection']){
  const wav=fs.readFileSync(require('path').join(require('path').dirname(file),'../bgm/generated',name+'.wav'));
  assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.length,wav.readUInt32LE(40)+44);
  assert.equal(wav.readUInt32LE(24),22050);assert(wav.length>400000);
 }
 new vm.Script(source);
 console.log('PASS '+file+': gesture, scenes, single scheduler, pause, mute, volume restart, visibility, ducking, finite notes, stop');
}

