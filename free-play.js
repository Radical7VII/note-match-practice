// The score stores intervals from the selected 1. Durations are in sixteenths.
const scaleSteps=[0,2,4,5,7,9,11];
function readScore(source){
  const events=[];
  const pattern=/[\s|｜]+|(-|[♯#♭b]?[1-7]['’,，]*|0)(\/{0,2})/gy;
  let start=0;
  while(start<source.length){
    const match=pattern.exec(source);
    if(!match)throw Error('第 '+(start+1)+' 个字符「'+source[start]+'」无法识别，请检查简谱。');
    start=pattern.lastIndex;
    const [,token,slashes]=match;
    if(!token){
      if(events.length && /[|｜]/.test(match[0]))events.at(-1).bar=true;
      continue;
    }
    const length=4>>slashes.length;
    if(token==='-'){
      if(!events.length)throw Error('延音线前需要一个音符或休止符。');
      events.at(-1).length+=length;
      continue;
    }
    if(events.length>=3000)throw Error('一次最多练习 3000 个音符，请分段输入。');
    const [,acc,num,marks]=token.match(/^([♯#♭b]?)(\d)(.*)$/);
    const sign=acc ? ('#♯'.includes(acc)?1:-1) : 0;
    if(marks.length>4)throw Error('八度点过多，请检查第 '+(events.length+1)+' 个音符。');
    const octave=[...marks].reduce((n,c)=>n+("'’".includes(c)?1:-1),0);
    const offset=num==='0'?null:scaleSteps[num-1]+sign+12*octave;
    events.push({label:(sign===1?'♯':sign===-1?'♭':'')+num,octave,offset,length});
  }
  return events;
}

function melodyText(notes,ppq,tonic){
  // Reduce simultaneous attacks to the highest pitch before shortening overlaps.
  const byTime=new Map();
  for(const note of notes){
    const at=Math.round(4*note.ticks/ppq);
    const end=Math.round(4*(note.ticks+note.durationTicks)/ppq);
    if(!Number.isSafeInteger(at) || at<0 || end<at || note.midi>127)throw Error('MIDI 音符数据有误。');
    if(!byTime.has(at) || note.midi>byTime.get(at).midi)
      byTime.set(at,{at,end:Math.max(at+1,end),midi:note.midi});
  }
  if(!byTime.size || byTime.size>3000)throw Error('请选取包含 1 至 3000 个音符的旋律轨。');
  const melody=[...byTime.values()].sort((a,b)=>a.at-b.at);
  const values=melody.map(n=>n.midi);
  const low=Math.min(...values), high=Math.max(...values);
  // Prefer the octave containing the lowest note for typical one-octave tunes.
  const root=tonic+12*Math.floor((Math.max(low,(high+low)/2-6)-tonic)/12);
  const parts=[];
  let units=0;
  function emit(ch,length){
    units+=length;
    if(!Number.isSafeInteger(units) || units>24000)throw Error('乐曲过长，请先截取练习片段。');
    if(units>length && (units-length)%16===0)parts.push('|');
    while(length>0){
      const width=length>=4?4:length>=2?2:1;
      parts.push(ch+(width===4?'':width===2?'/':'//'));
      length-=width;
      ch='-';
    }
  }
  let cursor=melody[0].at;
  for(const [i,note] of melody.entries()){
    if(note.at>cursor)emit('0',note.at-cursor);
    const distance=note.midi-root, octave=Math.floor(distance/12);
    if(Math.abs(octave)>4)throw Error('音域太宽，请选择单独的旋律轨。');
    const label=degreeLabels[(distance%12+12)%12].split(' / ')[0].replace('♯','#');
    cursor=Math.min(note.end,melody[i+1]?.at??Infinity);
    emit(label+(octave<0?',':"'").repeat(Math.abs(octave)),cursor-note.at);
  }
  const result=parts.join(' ');
  if(result.length>30000)throw Error('简谱太长，请先截取练习片段。');
  readScore(result);
  return result;
}

function setupFreePlay(){
  const board=$('#free-board'), choose=$('#choose-root'), status=$('#free-status');
  const text=$('#score-text'), preview=$('#score-preview'), error=$('#score-error');
  const play=$('#play-score'), tempo=$('#score-tempo'), reset=$('#restart-score');
  const editor=$('#score-editor'), edit=$('#edit-score'), hint=$('#score-hint');
  const compare=$('#root-compare');
  const storageKey='free-score-v1';
  let root=null, lastPosition=null, choosing=true, events=[], buttons=[], current=-1, timer=null;
  board.innerHTML=renderFretboard('自由弹奏指板');
  const keys=[...board.querySelectorAll('.fret-key')];
  const address=p=>p.string+' 弦 '+p.fret+' 品';
  const pitch=p=>pitches[p.midi%12]+octaveOf(p.midi);
  const octaveName=n=>n?(n>0?'高':'低')+Math.abs(n)+'个八度':'';
  const within=midi=>midi>=40 && midi<=76;

  function draw(){
    $('#root-name').textContent=choosing?'点任意弦品设为 1':'1 = '+pitch(root)+' · '+address(root);
    choose.hidden=!root;
    compare.hidden=true;
    choose.textContent=choosing?'取消':'重选 1';
    status.textContent=choosing?'点任意位置，包括空弦和空白处。':'金色是选定的 1。上下点表示八度，空白处也能弹。';
    board.classList.toggle('choosing',choosing);
    keys.forEach((button,i)=>{
      const p=degreePositions[i], distance=p.midi-(root?.midi??0);
      const label=scale[(distance%12+12)%12];
      const octave=Math.floor(distance/12);
      button.replaceChildren();
      if(label)button.append(root?renderDegreeNumber(label,octave):pitch(p));
      button.classList.toggle('tonic',!!root && label==='1');
      button.classList.toggle('origin',p===root);
      button.setAttribute('aria-label',address(p)+'，'+pitch(p)+(root && label?'，'+octaveName(octave)+label:'')+(choosing?'，设为 1':''));
    });
    renderScore();
  }
  function light(midi){
    keys.forEach((key,i)=>key.classList.toggle('sounding',degreePositions[i].midi===midi));
  }
  function stop(){
    if(timer!==null){
      clearTimeout(timer);
      timer=null;
      stopSound();
    }
    play.querySelector('span').textContent='播放';
    play.classList.remove('playing');
  }
  function rewind(){
    stop();
    buttons[current]?.removeAttribute('aria-current');
    current=-1;
    light(null);
    compare.hidden=true;
    preview.scrollTop=0;
  }
  function pick(string,fret){
    const p=degreePositions.find(n=>n.string===string && n.fret===fret);
    if(choosing){
      root=p;
      choosing=false;
      draw();
    }else{
      stop();
      buttons[current]?.removeAttribute('aria-current');
      light(p.midi);
      lastPosition=p;
      compare.hidden=p.midi===root.midi;
      status.textContent=address(p)+' · '+pitch(p)+'　已标出相同音高的位置。';
    }
  }
  compare.onclick=()=>{
    if(!root || !lastPosition)return;
    stop();
    hearPair(root,lastPosition,compare);
  };
  choose.onclick=()=>{
    stopSound();
    choosing=!choosing;
    setFindRange(board,'all');
    draw();
  };

  function renderScore(){
    rewind();
    preview.replaceChildren();
    buttons=[];
    error.textContent='';
    events=[];
    try{ events=readScore(text.value); }
    catch(e){ error.textContent=e.message; }
    reset.disabled=play.disabled=!events.length || choosing;
    let outside=0;
    for(const [i,note] of events.entries()){
      const button=document.createElement('button');
      const invalid=root && note.offset!==null && !within(root.midi+note.offset);
      if(invalid){
        outside++;
        button.className='outside';
      }
      button.disabled=choosing;
      button.setAttribute('aria-label',octaveName(note.octave)+(note.offset===null?'休止':note.label)+'，'+note.length/4+' 拍'+(invalid?'，超出指板音域':''));
      button.append(renderDegreeNumber(note.label,note.octave));
      if(note.length<4)button.dataset.short=note.length===1?'2':'1';
      if(note.length>=8)button.append(' '+(note.length>=20?'×'+Math.floor(note.length/4):'–'.repeat(Math.floor(note.length/4)-1)));
      if(note.length===3)button.append('·');
      else if(note.length>4 && note.length%4)button.append('（'+(note.length/4)+'拍）');
      button.onclick=()=>{ stop(); sound(i); };
      preview.append(button);
      if(note.bar)preview.append('│');
      buttons.push(button);
    }
    if(!events.length)hint.textContent=error.textContent?'':'写一段简谱或导入 MIDI，换一个 1 就能移调。';
    else if(choosing)hint.textContent='选定 1 后，点简谱试听或播放整段。';
    else hint.textContent=outside?outside+' 个音超出指板音域，红色音符会移到最近的可弹八度。可重选 1 调整音域。':'点简谱试听，指板同步显示可弹位置。';
  }
  function sound(i){
    buttons[current]?.removeAttribute('aria-current');
    current=i;
    const button=buttons[i], note=events[i];
    button.setAttribute('aria-current','true');
    if(button.offsetTop<preview.scrollTop || button.offsetTop+button.offsetHeight>preview.scrollTop+preview.clientHeight)
      preview.scrollTop=button.offsetTop-12;
    const seconds=note.length*15/Math.min(240,Math.max(30,Number(tempo.value)||90));
    if(note.offset===null){
      light(null);
      compare.hidden=true;
      status.textContent='休止 · '+note.length/4+' 拍';
      stopSound();
    }else{
      let midi=root.midi+note.offset;
      while(midi<40)midi+=12;
      while(midi>76)midi-=12;
      light(midi);
      const positions=degreePositions.filter(p=>p.midi===midi);
      const closest=positions.sort((a,b)=>Math.abs(a.fret-root.fret)-Math.abs(b.fret-root.fret))[0];
      status.textContent=pitch(closest)+' · '+positions.map(address).join('、');
      if(!positions.some(p=>keys[degreePositions.indexOf(p)].offsetWidth))setFindRange(board,fretRange(closest.fret));
      lastPosition=closest;
      compare.hidden=closest.midi===root.midi;
      playFret(closest.string,closest.fret,seconds);
    }
    return seconds;
  }
  function step(i){
    if(i===events.length){ stop(); return; }
    const seconds=sound(i);
    timer=setTimeout(()=>step(i+1),seconds*1000);
  }
  play.onclick=()=>{
    if(timer!==null){ stop(); return; }
    play.querySelector('span').textContent='暂停';
    play.classList.add('playing');
    step(current===events.length-1?0:current+1);
  };
  reset.onclick=()=>{
    rewind();
    status.textContent='已回到开头。';
  };
  function showEditor(show){
    editor.hidden=!show;
    edit.setAttribute('aria-expanded',String(show));
    edit.querySelector('span').textContent=show?'收起编辑':'写简谱';
    if(show)text.focus();
  }
  edit.onclick=()=>showEditor(editor.hidden);
  text.oninput=()=>{
    renderScore();
    try{ localStorage.setItem(storageKey,text.value); }catch{}
  };
  for(const value of ['1','2','3','4','5','6','7','0','#','b',"'",',','/','-','|']){
    const key=document.createElement('button');
    key.textContent=({'#':'♯',b:'♭',"'":'高',',':'低'})[value]??value;
    key.onclick=()=>{
      const insert=value==='|'?' | ':value;
      if(text.value.length+insert.length>text.maxLength)return;
      text.setRangeText(insert,text.selectionStart,text.selectionEnd,'end');
      text.focus();
      text.oninput();
    };
    $('#score-keys').append(key);
  }
  const input=$('#midi-file'), options=$('#midi-options'), track=$('#melody-track'), tonic=$('#source-tonic');
  pitches.forEach((name,i)=>tonic.add(new Option(name,i)));
  let midi;
  $('#open-midi').onclick=()=>input.click();
  $('#cancel-midi').onclick=()=>{ options.hidden=true; midi=null; };
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    input.value='';
    stop();
    options.hidden=true;
    $('#open-midi').disabled=true;
    error.textContent='';
    let reader,timeout;
    try{
      if(file.size<14)throw Error('文件过短，请选择完整的 MIDI 文件。');
      if(file.size>4*1024*1024)throw Error('请选择 4 MB 以内的 MIDI 文件。');
      const bytes=await file.arrayBuffer();
      if(new DataView(bytes).getUint32(0)!==0x4d546864)throw Error('请选择标准 MIDI 文件（.mid 或 .midi）。');
      reader=new Worker('./midi-reader.mjs',{type:'module'});
      midi=await new Promise((resolve,reject)=>{
        timeout=setTimeout(()=>reject(Error('读取超时，请换一个较短的 MIDI 文件。')),10000);
        reader.onerror=()=>reject(Error('MIDI 读取器加载失败，请刷新重试。'));
        reader.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
        reader.postMessage(bytes,[bytes]);
      });
      track.replaceChildren();
      midi.tracks.forEach((t,i)=>track.add(new Option((i+1)+' · '+(t.name || '旋律')+'（'+t.notes.length+' 音）',i)));
      tonic.value=midi.tonic;
      options.hidden=false;
    }catch(e){ error.textContent=e.message; }
    finally{
      clearTimeout(timeout);
      reader?.terminate();
      $('#open-midi').disabled=false;
    }
  };
  $('#apply-midi').onclick=()=>{
    try{
      text.value=melodyText(midi.tracks[track.value].notes,midi.ppq,Number(tonic.value));
      tempo.value=Math.max(30,Math.min(240,midi.bpm));
      text.oninput();
      options.hidden=true;
      midi=null;
    }catch(e){ error.textContent=e.message; }
  };
  try{ text.value=localStorage.getItem(storageKey)??''; }catch{}
  draw();
  return {pick,stop};
}
