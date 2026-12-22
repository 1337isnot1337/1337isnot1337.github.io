const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

function makeFakeAudio(){
  const created=[], oscillators=[];
  class FakeParam {
    constructor(v=0){ this.value=v; }
    setValueAtTime(v){ this.value=v; }
    exponentialRampToValueAtTime(v){ this.value=v; }
    linearRampToValueAtTime(v){ this.value=v; }
    setTargetAtTime(v){ this.value=v; }
    cancelScheduledValues(){}
  }
  class FakeNode {
    connect(dest){ return dest; }
    disconnect(){}
  }
  class FakeAudioContext {
    constructor(){
      this.state='running';
      this.currentTime=0;
      this.sampleRate=44100;
      this.destination=new FakeNode();
      created.push(this);
    }
    resume(){ this.state='running'; return Promise.resolve(); }
    suspend(){ this.state='suspended'; return Promise.resolve(); }
    createGain(){ const n=new FakeNode(); n.gain=new FakeParam(1); return n; }
    createDynamicsCompressor(){
      const n=new FakeNode();
      n.threshold=new FakeParam(); n.knee=new FakeParam(); n.ratio=new FakeParam();
      n.attack=new FakeParam(); n.release=new FakeParam();
      return n;
    }
    createBiquadFilter(){
      const n=new FakeNode();
      n.type='lowpass'; n.frequency=new FakeParam(350); n.Q=new FakeParam(1);
      return n;
    }
    createStereoPanner(){ const n=new FakeNode(); n.pan=new FakeParam(0); return n; }
    createBuffer(ch,len){
      const data=new Float32Array(len);
      return { duration:len/this.sampleRate, getChannelData:()=>data };
    }
    createBufferSource(){
      const n=new FakeNode();
      n.start=()=>{}; n.stop=()=>{};
      return n;
    }
    createOscillator(){
      const n=new FakeNode();
      n.type='sine'; n.frequency=new FakeParam(440);
      n.start=()=>{}; n.stop=()=>{};
      oscillators.push({ctx:this,node:n});
      return n;
    }
  }
  return { FakeAudioContext, created, oscillators };
}

function makePiano(){
  const parts=new Map();
  for(let midi=60;midi<=74;midi++) parts.set('piano-'+midi,{rotation:{x:0}});
  return { copy:{userData:{shelfKind:'keys'},traverse(){}}, parts };
}

test('sound switch has three internal states: untouched preserves shelf instruments, on shares the limited bus, off mutes everything', async () => {
  const html=fs.readFileSync('site/index.html','utf8');
  const { window }=new JSDOM(html,{url:'https://itsdavis.com/'});
  Object.defineProperty(window.document,'hidden',{value:false,configurable:true});
  const fake=makeFakeAudio();
  window.AudioContext=fake.FakeAudioContext;
  window.matchMedia=()=>({matches:false,addEventListener(){}});
  const prev={
    window:global.window, document:global.document, localStorage:global.localStorage,
    matchMedia:global.matchMedia, MutationObserver:global.MutationObserver
  };
  Object.assign(global,{
    window, document:window.document, localStorage:window.localStorage,
    matchMedia:window.matchMedia, MutationObserver:window.MutationObserver
  });
  try{
    const { shelfGems }=await import(pathToFileURL('site/shelf-gems.js').href+'?test=1');
    const { createDeskSound }=await import(pathToFileURL('site/desk-sound.js').href+'?test=1');
    const stage=window.document.querySelector('.desktop-picture');
    const voice=window.document.querySelector('.desk-voice');
    const { copy, parts }=makePiano();
    const keys=shelfGems(copy,parts);

    // State 1: never touched — control shows off, desk foley is silent, zero AudioContext before play.
    assert.equal(voice.getAttribute('aria-pressed'),'false');
    assert.equal(localStorage.getItem('desk-sound-mode'),null);
    assert.equal(stage._sound,undefined);
    assert.equal(fake.created.length,0,'no AudioContext before playing an instrument or enabling sound');
    keys.activate('piano-60');
    assert.equal(fake.created.length,1,'untouched visit plays shelf instruments on their own lazy context');
    assert.equal(fake.oscillators.length,2,'piano note plays fundamental and harmonic');
    const legacyCtx=fake.created[0];

    // State 2: switched on — shared engine takes over both foley and shelf instruments.
    const deskSound=createDeskSound(stage);
    stage.dataset.soundMode='on';
    localStorage.setItem('desk-sound-mode','on');
    deskSound.setEnabled(true,true);
    assert.equal(fake.created.length,2,'enabling desk sound creates the shared engine context');
    const sharedCtx=fake.created[1];
    const oscBefore=fake.oscillators.length;
    keys.activate('piano-64');
    assert.equal(fake.oscillators.length,oscBefore+2,'shelf instruments still play when desk sound is on');
    assert.ok(fake.oscillators.slice(oscBefore).every(o=>o.ctx===sharedCtx),'notes route through the shared engine bus');
    assert.equal(legacyCtx.state,'suspended','legacy shelf context suspends when shared engine takes over');
    stage._sound('marble',1.2);
    assert.ok(fake.oscillators.length>oscBefore+2,'desk foley plays on the shared bus when enabled');

    // State 3: switched off after having been on — everything is silent, including shelf instruments.
    stage.dataset.soundMode='off';
    localStorage.setItem('desk-sound-mode','off');
    deskSound.setEnabled(false);
    assert.equal(stage._sound,undefined,'desk foley hook detaches on mute');
    const oscAfterMute=fake.oscillators.length;
    keys.activate('piano-67');
    assert.equal(fake.oscillators.length,oscAfterMute,'explicit mute silences shelf instruments too');

    // Reload simulation with remembered 'off': zero AudioContexts created even when tapping an instrument.
    const fakeReload=makeFakeAudio();
    window.AudioContext=fakeReload.FakeAudioContext;
    const { shelfGems: shelfGemsReload }=await import(pathToFileURL('site/shelf-gems.js').href+'?test=2');
    delete stage.dataset.soundMode;
    assert.equal(localStorage.getItem('desk-sound-mode'),'off');
    const keysReload=shelfGemsReload(copy,parts);
    keysReload.activate('piano-60');
    assert.equal(fakeReload.created.length,0,'remembered off state creates no AudioContext on instrument play');
    assert.equal(fakeReload.oscillators.length,0,'remembered off state plays no instrument notes');

    // Reduced-motion metronome does not request continuous animation frames.
    const needle={rotation:{z:0}};
    const dial=shelfGemsReload({userData:{shelfKind:'dial',dialLabel:'Metronome'},traverse(){}},new Map([['dial-needle',needle]]));
    dial.activate('dial-needle',true);
    assert.equal(dial.paint(1000,0.016,null,true),false,'reduced-motion metronome stops asking for animation frames');
    dial.stop?.();
  }finally{
    for(const [k,v] of Object.entries(prev)){
      if(v===undefined)delete global[k];
      else global[k]=v;
    }
    window.close();
  }
});

test('corner sound button remembers three states across visits without touching localStorage until clicked', () => {
  const html=fs.readFileSync('site/index.html','utf8');
  const studioSource=fs.readFileSync('site/studio.js','utf8')
    .replace(/import\(['"]\.\/desk-moths\.js\?v=\d+['"]\)/,'Promise.resolve()')
    .replace(/import\(['"]\.\/desk-sound\.js\?v=\d+['"]\)/,'Promise.resolve({createDeskSound:()=>({setEnabled(){}})})');
  const boot=(stored)=>{
    const { window }=new JSDOM(html,{url:'https://itsdavis.com/',runScripts:'dangerously',
      beforeParse(win){
        win.matchMedia=()=>({matches:false,addEventListener(){}});
        win.IntersectionObserver=class{observe(){}};
        win.ResizeObserver=class{observe(){}};
        if(stored!==undefined)win.localStorage.setItem('desk-sound-mode',stored);
      }});
    window.eval(studioSource);
    return window;
  };

  // Untouched visit: button shows off, no stored choice, no data-sound-mode.
  const first=boot();
  const stage1=first.document.querySelector('.desktop-picture');
  const btn1=first.document.querySelector('.desk-voice');
  assert.equal(btn1.getAttribute('aria-pressed'),'false');
  assert.equal(first.localStorage.getItem('desk-sound-mode'),null);
  assert.equal(stage1.dataset.soundMode,undefined);
  // First click -> on
  btn1.click();
  assert.equal(btn1.getAttribute('aria-pressed'),'true');
  assert.equal(first.localStorage.getItem('desk-sound-mode'),'on');
  assert.equal(stage1.dataset.soundMode,'on');
  // Second click -> explicitly off (remembered)
  btn1.click();
  assert.equal(btn1.getAttribute('aria-pressed'),'false');
  assert.equal(first.localStorage.getItem('desk-sound-mode'),'off');
  assert.equal(stage1.dataset.soundMode,'off');
  first.close();

  // Reload with remembered 'off': button shows off and stage marks explicit 'off'.
  const second=boot('off');
  assert.equal(second.document.querySelector('.desk-voice').getAttribute('aria-pressed'),'false');
  assert.equal(second.document.querySelector('.desktop-picture').dataset.soundMode,'off');
  second.close();

  // Reload with remembered 'on': button shows on and stage marks 'on'.
  const third=boot('on');
  assert.equal(third.document.querySelector('.desk-voice').getAttribute('aria-pressed'),'true');
  assert.equal(third.document.querySelector('.desktop-picture').dataset.soundMode,'on');
  third.close();
});
