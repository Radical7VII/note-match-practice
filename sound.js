// The 78 CC0 nylon-guitar samples (Meta Open Sound, Vel02Pick) are ordered
// by string, then fret. Preserve the original take for each position.
let audio, guitarBytes, guitarBuffer, voice, audioRequest=0;
const sampleDuration=1.5;
const samplesPerString=13; // Audio file layout, independent of the displayed frets.
const sampleGain=[];
const soundingStrings=new Set(), pluckTimers=new Set();
let nextSound, effectBus;
const audioSettingsKey='noteMatchFeedback';
let effectsEnabled=true;
try{effectsEnabled=localStorage.getItem(audioSettingsKey)!=='off';}catch{}

function loadGuitarAudio(){
  guitarBytes ??=fetch('./audio/nylon-guitar.mp3').then(response=>{
    if(!response.ok)throw Error('Guitar samples could not be loaded');
    return response.arrayBuffer();
  }).catch(error=>{
    guitarBytes=undefined;
    throw error;
  });
  return guitarBytes;
}
function prepareSamples(){
  guitarBuffer ??=loadGuitarAudio().then(bytes=>audio.decodeAudioData(bytes.slice(0))).then(buffer=>{
    const channel=buffer.getChannelData(0);
    for(let i=0;i<78;i++){
      const start=Math.round(i*sampleDuration*buffer.sampleRate);
      const end=start+Math.round(.35*buffer.sampleRate);
      let power=0, peak=0;
      for(let j=start;j<end;j++){
        power+=channel[j]**2;
        peak=Math.max(peak,Math.abs(channel[j]));
      }
      const rms=Math.sqrt(power/(end-start));
      // Partial leveling keeps the string timbres and some playing dynamics.
      sampleGain[i]=Math.min(2.7,.84/(peak||1),(.078/(rms||1))**.78);
    }
    return buffer;
  }).catch(error=>{
    guitarBuffer=guitarBytes=undefined;
    throw error;
  });
  return guitarBuffer;
}
function unlockAudio(){
  const Audio=window.AudioContext || window.webkitAudioContext;
  if(!Audio)throw Error('Web Audio unavailable');
  if(!audio || audio.state==='closed')audio=new Audio({latencyHint:'interactive'});
  return audio.state==='running'?Promise.resolve():audio.resume();
}
function warmUp(){
  try{ unlockAudio().then(prepareSamples).catch(()=>{}); }catch{}
}
document.addEventListener('pointerdown',warmUp,{once:true,capture:true});
document.addEventListener('keydown',warmUp,{once:true,capture:true});

function fadeGuitar(){
  if(!soundingStrings.size)return;
  const now=audio.currentTime;
  for(const part of soundingStrings){
    part.gain.gain.cancelScheduledValues(now);
    part.gain.gain.setTargetAtTime(0,now,.007);
    // Cancel scheduled picks before their attack, even halfway through a chord.
    part.source.stop(part.start>now?now:now+.036);
  }
  soundingStrings.clear();
}
function stopEffect(){
  if(effectBus){
    effectBus.gain.setTargetAtTime(0,audio.currentTime,.004);
    effectBus=undefined;
  }
}
function cancelSound(){
  audioRequest++;
  clearTimeout(nextSound);
  for(const timer of pluckTimers)clearTimeout(timer);
  pluckTimers.clear();
  document.querySelectorAll('[data-listening]').forEach(e=>delete e.dataset.listening);
  stopEffect();
}
function stopSound(){
  cancelSound();
  fadeGuitar();
}
function scheduleString(samples,position,start,duration,level){
  const {string,fret,transpose=0}=position;
  // The connected CAGED cycle ends as far up as fret 16. Move the same
  // string's 12th-fret recording for these four notes, never the next string.
  const recorded=Math.min(fret,samplesPerString-1);
  const slot=(string-1)*samplesPerString+recorded;
  const rate=2**((transpose+fret-recorded)/12);
  const length=Math.min(duration,sampleDuration/rate);
  const end=start+length;
  const volume=sampleGain[slot]*level;
  const source=audio.createBufferSource(), gain=audio.createGain();
  source.buffer=samples;
  source.playbackRate.value=rate;
  source.connect(gain).connect(audio.destination);
  gain.gain.setValueAtTime(volume,start);
  gain.gain.setValueAtTime(volume,end-Math.min(.04,length*.2));
  gain.gain.linearRampToValueAtTime(0,end);
  const part={source,gain,start};
  soundingStrings.add(part);
  voice=part;
  source.onended=()=>{
    soundingStrings.delete(part);
    if(voice===part)voice=undefined;
    source.disconnect();
    gain.disconnect();
  };
  source.start(start,slot*sampleDuration,length*rate);
}
async function playStrings(positions,{spacing=0,duration=sampleDuration,level=1,onPick}={}){
  cancelSound();
  const request=audioRequest;
  try{
    await unlockAudio();
    const samples=await prepareSamples();
    if(request!==audioRequest)return false;
    fadeGuitar();
    const now=audio.currentTime;
    positions.forEach((p,i)=>{
      scheduleString(samples,p,now+i*spacing,duration,level);
      if(!onPick)return;
      if(i===0){onPick(p);return;}
      const timer=setTimeout(()=>{
        pluckTimers.delete(timer);
        if(request===audioRequest&&!document.hidden)onPick(p);
      },i*spacing*1000);
      pluckTimers.add(timer);
    });
    document.getElementById('audio-error').hidden=true;
    return true;
  }catch{
    if(request===audioRequest)document.getElementById('audio-error').hidden=false;
    return false;
  }
}
// Call directly from the preview gesture, including after a mobile interruption.
async function previewPitch(midi){
  try{
    if(typeof navigator!=='undefined' && navigator.audioSession)
      navigator.audioSession.type='playback';
  }catch{ /* Optional on WebKit. */ }
  const ok=await playStrings([pitchPosition(midi)],{duration:1.3});
  return ok && audio.state==='running';
}
function playFret(string,fret,duration=sampleDuration,transpose=0,light=true){
  return playStrings([{string,fret,transpose}],{duration,onPick:light?()=>studio.strike(string,fret):null});
}
function playVoicing(positions,arpeggio=false,onPick){
  return playStrings(positions,{spacing:arpeggio ? .33 : .035,
    level:arpeggio ? .63 : .88/Math.sqrt(positions.length),onPick});
}
// Prefer the requested string, then the shortest reach. Only an explicitly
// selected octave outside the 0–12 range needs a transposed boundary sample.
function pitchPosition(midi,preferred){
  const inRange=Math.min(76,Math.max(40,midi));
  const choices=guitarModel.neck.filter(p=>p.midi===inRange);
  const p=choices.find(p=>p.string===preferred) || choices[0];
  return inRange===midi?p:{...p,midi,transpose:midi-inRange};
}
function nearestPitch(pitchClass,reference){
  const distance=((pitchClass-reference)%12+18)%12-6;
  const note=reference+distance;
  return note<40?note+12:note>76?note-12:note;
}
function playPosition(p,light=true){
  return playFret(p.string,p.fret,sampleDuration,p.transpose||0,light);
}
function afterSound(delay,callback){
  const request=audioRequest;
  clearTimeout(nextSound);
  nextSound=setTimeout(()=>{
    if(request===audioRequest && !document.hidden)callback();
  },delay);
}
async function hearPair(first,second,button,comparison=false,firstLabel='1',light=true){
  if(!await playPosition(first,light))return;
  const firstPart=comparison?'你的音':firstLabel;
  const secondPart=comparison?'正确音':'目标音';
  button.dataset.listening=firstPart;
  afterSound(720,async()=>{
    if(!await playPosition(second,light))return;
    button.dataset.listening=secondPart;
    afterSound(820,()=>delete button.dataset.listening);
  });
}

// Feedback is on a separate, optional bus. A soft attack leaves the actual
// pluck exposed. The bright overtones follow the pitch that was just played.
async function chime(midi,kind){
  if(!effectsEnabled)return;
  const request=audioRequest;
  try{
    await unlockAudio();
    if(request!==audioRequest || !effectsEnabled)return;
    stopEffect();
    const bus=audio.createGain();
    effectBus=bus;
    bus.connect(audio.destination);
    const now=audio.currentTime;
    const base=440*2**((midi-69)/12);
    const harmonic=base*2**Math.ceil(Math.log2(420/base));
    const quick=kind==='tick'||kind==='fast';
    const tones=kind==='tick'?[360]:kind==='fast'?[harmonic,harmonic*1.5]:
      kind==='combo'?[harmonic,harmonic*1.5,harmonic*2]:[harmonic,harmonic*1.5];
    let remaining=tones.length*2;
    tones.forEach((hz,i)=>{
      const start=now+i*(quick ? .055 : .098);
      for(const partial of [1,2.006]){
        const end=start+(kind==='tick' ? .032 : quick ? .1 : partial===1 ? .26 : .11);
        const osc=audio.createOscillator(),gain=audio.createGain();
        const level=(kind==='tick' ? .025 : quick ? .042 : .071)*(partial===1?1:.16);
        osc.frequency.setValueAtTime(hz*partial*1.008,start);
        osc.frequency.exponentialRampToValueAtTime(hz*partial,start+.025);
        gain.gain.setValueAtTime(.0001,start);
        gain.gain.exponentialRampToValueAtTime(level,start+.005);
        gain.gain.exponentialRampToValueAtTime(.0001,end);
        osc.connect(gain).connect(bus);
        osc.onended=()=>{
          gain.disconnect();
          if(!--remaining){
            bus.disconnect();
            if(effectBus===bus)effectBus=undefined;
          }
        };
        osc.start(start);
        osc.stop(end);
      }
    });
  }catch{ /* Text and color feedback remain independent of audio. */ }
}
function setupEffects(){
  const toggle=document.getElementById('effects-toggle');
  function sync(){
    toggle.setAttribute('aria-pressed',String(effectsEnabled));
    toggle.title=effectsEnabled?'关闭答题音效，保留吉他声':'开启答题音效';
    toggle.setAttribute('aria-label',toggle.title);
  }
  sync();
  toggle.onclick=()=>{
    effectsEnabled=!effectsEnabled;
    sync();
    if(!effectsEnabled)stopEffect();
    else chime(60,'fast');
    try{ localStorage.setItem(audioSettingsKey,effectsEnabled?'on':'off'); }catch{}
  };
  document.addEventListener('click',e=>{
    if(e.target.closest('.board-tools button,#history-toggle,#theme-toggle,.history-filter button, #choose-root, #edit-score, #score-keys button, summary'))
      chime(60,'tick');
  });
}
