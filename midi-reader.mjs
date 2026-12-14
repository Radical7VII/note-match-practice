// Decode locally, off the UI thread. Keep only data needed for melody practice.
import midiLibrary from './vendor/midi.mjs';

export function readMidi(bytes){
  const file=new midiLibrary.Midi(bytes);
  const {ppq,tempos,keySignatures}=file.header;
  if(!ppq)throw Error('仅支持以节拍计时的 MIDI。');
  const tracks=file.tracks.filter(t=>t.channel!==9 && t.notes.length).map(t=>({
    name:t.name.slice(0,60),
    notes:t.notes.map(({midi,ticks,durationTicks})=>({midi,ticks,durationTicks}))
  }));
  if(!tracks.length)throw Error('文件中没有可用的旋律轨。');
  const keys=['Cb','Gb','Db','Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#'];
  const fifths=keys.indexOf(keySignatures[0]?.key);
  const tonic=fifths<0?0:((fifths-7)*7+60)%12;
  return {tracks,ppq,tonic,bpm:Math.round(tempos[0]?.bpm || 120)};
}

if(typeof self!=='undefined')self.onmessage=({data})=>{
  try{ self.postMessage(readMidi(data)); }
  catch(error){ self.postMessage({error:error.message || '无法读取，请检查 MIDI 文件。'}); }
};
