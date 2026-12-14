function setupChords(){
  const {groups,chords,location}=guitarModel;
  const section=$('#chord-practice'), select=$('#chord-group'), modes=$('#chord-modes');
  const title=$('#chord-title'), diagram=$('#chord-board'), choices=$('#chord-choices');
  const status=$('#chord-status'), count=$('#chord-count'), study=$('#chord-study');
  const compare=$('#chord-compare'), next=$('#chord-next');
  const fingerNames=['空弦','食指','中指','无名指','小指'];
  let mode='read', group=0, card, example, missing, options=[], deck=[], wrong, run=0;
  let finished, assisted, studyOpen=false, message='', result='', review=[];
  const solved=new Set(), crosses=new Set();
  const visible=()=>studyOpen?example:card;
  const pool=(category=group)=>chords.filter(c=>category===groups.length||c.group===category);
  const stopText=f=>f===-1?'不弹':f===0?'空弦':f+' 品';
  const fingerText=(c,i)=>c.frets[i]===null?'不弹':c.frets[i]===0?'空弦':c.frets[i]+' 品 · '+fingerNames[c.fingers[i]];
  const code=(string,f)=>string+':'+f;
  const omission=c=>c.omitted.length?'（此按法省去 '+c.omitted.join('、')+'）':'';
  const shapeName=c=>c.name+' · '+c.quality+' · '+c.tones+omission(c);
  [...groups,'全部和弦'].forEach((name,i)=>select.add(new Option(name,i)));
  try{
    const saved=JSON.parse(localStorage.getItem('chord-settings-v1'));
    if(['read','fill','build'].includes(saved?.mode))mode=saved.mode;
    if(Number.isInteger(saved?.group)&&saved.group>=0&&saved.group<=groups.length)group=saved.group;
  }catch{}
  select.value=String(group);
  function reset(){
    try{localStorage.setItem('chord-settings-v1',JSON.stringify({mode,group}));}catch{}
    run=0;deck=[];review=[];studyOpen=false;
    makeQuestion();
  }
  function updateStatus(text,type=''){
    message=text; result=type;
    status.dataset.result=type;
    status.textContent=text;
    count.textContent=mode==='build'&&!finished?solved.size+' / 6':'连对 '+run;
  }
  function lightString(p){
    if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
    const b=diagram.querySelector('[data-string="'+p.string+'"][data-stop="'+p.fret+'"]');
    b?.animate([{backgroundColor:'rgba(36,177,133,.32)'},{backgroundColor:'transparent'}],{duration:345});
  }
  function hear(broken=false){
    const light=studyOpen||mode==='read'||finished;
    playVoicing(visible().notes,broken,light?lightString:undefined);
  }
  async function contrast(){
    const guessed=wrong;
    if(!guessed)return;
    if(mode==='fill'){
      await hearPair(guessed,location(6-missing,card.frets[missing]),compare,true,'',false);
      return;
    }
    if(!await playVoicing(guessed.notes))return;
    compare.dataset.listening='你的和弦';
    afterSound(1100,async()=>{
      if(!await playVoicing(card.notes))return;
      compare.dataset.listening='正确和弦';
      afterSound(950,()=>delete compare.dataset.listening);
    });
  }
  const rowLabel=text=>{
    const label=document.createElement('span');
    label.className='chord-label';
    label.textContent=text;
    return label;
  };
  function buildGrid(){
    diagram.append(rowLabel(''));
    for(let s=6;s>=1;s--){
      const name=rowLabel(s+' 弦');
      name.dataset.chordString=s;
      diagram.append(name);
    }
    for(let f=-1;f<=4;f++){
      const label=rowLabel(f===-1?'不弹':f===0?'空弦':f+' 品');
      label.dataset.row=f;
      diagram.append(label);
      for(let s=6;s>=1;s--){
        const b=document.createElement('button');
        b.className='chord-key';
        b.dataset.stop=f;
        b.dataset.string=s;
        b.tabIndex=s===6&&f===0?0:-1;
        b.type='button';
        b.onclick=()=>pick(s,f);
        diagram.append(b);
      }
    }
  }
  buildGrid();
  diagram.onfocusin=e=>{
    if(!e.target.matches('.chord-key'))return;
    const old=diagram.querySelector('[tabindex="0"]');
    if(old)old.tabIndex=-1;
    e.target.tabIndex=0;
  };
  diagram.onkeydown=e=>{
    const offset={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[1,0],ArrowRight:[-1,0]}[e.key];
    if(!offset||!e.target.matches('.chord-key'))return;
    e.preventDefault();
    const s=Number(e.target.dataset.string)+offset[0],f=Number(e.target.dataset.stop)+offset[1];
    const b=diagram.querySelector('[data-string="'+s+'"][data-stop="'+f+'"]');
    if(b&&!b.hidden)b.focus();
  };
  function drawGrid(){
    const c=visible();
    const building=!studyOpen && mode==='build';
    const blank=i=>!studyOpen&&!finished&&((mode==='fill'&&missing===i)||(building&&!solved.has(i)));
    const barre=c.group===2 && !c.fingers.some((n,i)=>n===1&&blank(i));
    const first=c.fingers.indexOf(1), last=c.fingers.lastIndexOf(1);
    diagram.querySelector('[data-row="-1"]').hidden=!building;
    diagram.querySelector('[data-row="0"]').textContent=building?'空弦':'弦枕';
    for(const h of diagram.querySelectorAll('[data-chord-string]')){
      const i=6-Number(h.dataset.chordString);
      h.toggleAttribute('data-ask',blank(i));
      h.textContent=(6-i)+' 弦';
      if(studyOpen){
        const tone=document.createElement('b');
        tone.textContent=c.voices[i];
        h.append(tone);
      }
    }
    for(const b of diagram.querySelectorAll('.chord-key')){
      const s=Number(b.dataset.string),i=6-s,f=Number(b.dataset.stop);
      const stop=c.frets[i]??(building?-1:0);
      const shown=!blank(i) && f===stop;
      const mute=shown && c.frets[i]===null;
      const showError=!studyOpen&&crosses.has(code(s,f));
      const asked=blank(i);
      b.hidden=f===-1&&!building;
      b.toggleAttribute('data-ask',asked&&mode==='fill');
      b.toggleAttribute('data-empty',asked);
      b.toggleAttribute('data-pressed',shown);
      b.toggleAttribute('data-miss',showError);
      b.toggleAttribute('data-solved',shown&&!studyOpen&&solved.has(i));
      b.toggleAttribute('data-reveal',shown&&!studyOpen&&finished&&result==='incorrect'&&(building&&!solved.has(i)||i===missing));
      const bar=barre&&i>=first&&i<=last&&f===c.frets[first];
      if(bar)b.dataset.bar=i===first?'start':i===last?'end':'mid';
      else delete b.dataset.bar;
      const symbol=shown?(mute?'×':f===0?'○':String(c.fingers[i])):
        showError?'×':asked&&f===-1?'×':asked&&f===0?'○':'';
      b.replaceChildren();
      if(symbol){
        const dot=document.createElement('span');
        dot.textContent=symbol;
        b.append(dot);
      }
      b.setAttribute('aria-label',s+' 弦，'+(shown?fingerText(c,i):stopText(f))+(shown?'，已标出':showError?'，位置不对':''));
    }
    const tab=diagram.querySelector('[tabindex="0"]');
    if(tab?.hidden){
      tab.tabIndex=-1;
      diagram.querySelector('[data-stop="0"]').tabIndex=0;
    }
  }
  function render(){
    const c=visible();
    for(const b of modes.children)b.setAttribute('aria-pressed',b.dataset.mode===mode);
    study.setAttribute('aria-pressed',studyOpen);
    study.querySelector('span').textContent=studyOpen?'返回练习':'和弦表';
    next.hidden=studyOpen;
    compare.hidden=studyOpen||!wrong;
    count.hidden=studyOpen;
    $('#chord-to-caged').hidden=!studyOpen||!c.bridge;
    if(studyOpen&&c.bridge)$('#chord-to-caged span').textContent='到 CAGED 练 '+c.name+' 和弦 · '+c.bridge.name+' 型';
    title.textContent=studyOpen?c.name+' · '+c.quality:
      mode==='read'?'这是哪个和弦？':
      mode==='fill'?'补齐 '+c.name+' 和弦，'+(6-missing)+' 弦按哪里？':
      '拼出 '+c.name+' 和弦，每弦选一次';
    drawGrid();
    choices.replaceChildren();
    choices.hidden=!studyOpen && mode!=='read';
    choices.classList.toggle('library',studyOpen);
    for(const option of (studyOpen?pool(Number(select.value)):mode==='read'?options:[])){
      const b=document.createElement('button');
      b.textContent=option.name;
      if(studyOpen){
        b.setAttribute('aria-pressed',c===option);
        b.onclick=()=>{
          example=option;
          render();
          hear();
          choices.querySelector('[aria-pressed=true]').focus({preventScroll:true});
        };
      }else{
        b.disabled=finished;
        if(finished&&option===card)b.className='correct';
        if(option===wrong)b.className='incorrect';
        b.onclick=()=>{if(!finished)finish(option===card,option===card?null:option);};
      }
      choices.append(b);
    }
    if(studyOpen){
      status.dataset.result='';
      status.textContent=c.tones+'　·　'+c.formula+omission(c);
    }else updateStatus(message,result);
  }
  function nextCard(){
    // Bring a missed diagram back after two intervening exercises.
    for(const retry of review)retry.wait--;
    const retry=review.find(item=>item.wait<=0 && item.card!==card);
    if(retry){
      review.splice(review.indexOf(retry),1);
      return retry.card;
    }
    if(!deck.length)deck=shuffled(pool());
    if(deck[0]===card){
      if(deck.length===1)deck=shuffled(pool());
      if(deck[0]===card)deck.push(deck.shift());
    }
    return deck.shift();
  }
  function makeQuestion(withSound=true){
    clearTimeout(advanceTimer);clearFeedback();stopSound();
    card=nextCard();example=card;wrong=null;
    assisted=finished=studyOpen=false;
    solved.clear();crosses.clear();
    const strings=card.frets.map((f,i)=>({f,i})).filter(p=>p.f!==null);
    const candidates=Math.random()<.8?strings.filter(p=>p.f>0):strings;
    missing=mode==='fill'?shuffled(candidates)[0].i:-1;
    const others=shuffled(pool().filter(item=>item!==card));
    others.sort((a,b)=>Number(b.name[0]===card.name[0])-Number(a.name[0]===card.name[0]));
    options=shuffled([card,...others.slice(0,3)]);
    updateStatus(mode==='read'?'看按法，选出和弦名。':mode==='fill'?'点亮起的弦，空弦选 ○。':'按和弦表的指型，别漏掉 ○ 和 ×。');
    render();
    if(withSound)hear();
    if(title.getBoundingClientRect().top<0 && window.scrollY>0)
      section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  }
  function finish(right,guess=null){
    if(finished)return;
    finished=true;wrong=guess;
    const clean=right&&!assisted&&!crosses.size;
    run=clean?run+1:0;
    if(!clean && !review.some(item=>item.card===card))review.push({card,wait:3});
    let feedback=mode==='fill'?(6-missing)+' 弦'+fingerText(card,missing):shapeName(card);
    if(right){
      hear();
      feedback=(clean?reward(card.notes[0].midi,run):'完成了！')+' '+feedback;
    }else{
      feedback=(wrong?'正确答案是 ':'未完成，答案是 ')+feedback;
      if(wrong)contrast();else hear();
    }
    updateStatus(feedback,right?'correct':'incorrect');
    render();
    next.focus({preventScroll:true});
    if(right)advanceTimer=setTimeout(makeQuestion,isMilestone(run)?1550:1300);
    else studio.showResult(next);
  }
  function pick(s,f){
    const i=6-s,c=visible();
    if(studyOpen||finished||mode==='read'||mode==='fill'&&i!==missing||solved.has(i)){
      if(f>=0&&!(f===0&&c.frets[i]===null))playPosition(location(s,f),false);
      return;
    }
    const expected=c.frets[i]??-1;
    if(f===expected){
      solved.add(i);
      for(let k=-1;k<=4;k++)crosses.delete(code(s,k));
      if(mode==='fill'||solved.size===6){finish(true);return;}
      if(f>=0)playPosition(location(s,f),false);else chime(60,'tick');
      updateStatus('找对了！还剩 '+(6-solved.size)+' 根弦。','correct');
    }else{
      crosses.add(code(s,f));
      if(mode==='fill'){finish(false,location(s,f));return;}
      run=0;assisted=true;
      if(f>=0)playPosition(location(s,f),false);
      updateStatus(s+' 弦再试一次，其他弦保留。','incorrect');
    }
    drawGrid();
  }
  modes.onclick=e=>{
    const b=e.target.closest('[data-mode]');
    if(b && (b.dataset.mode!==mode || studyOpen)){mode=b.dataset.mode;group=Number(select.value);reset();}
  };
  select.onchange=()=>{
    if(studyOpen){
      example=pool(Number(select.value))[0];
      render();hear();return;
    }
    group=Number(select.value);reset();
  };
  $('#chord-to-caged').onclick=()=>{
    if(!studyOpen||!example.bridge)return;
    labs.caged.fromChord(example.bridge);
    $('a[data-module=caged]').click();
    $('#caged-practice').scrollIntoView({block:'nearest'});
  };
  $('#chord-strum').onclick=()=>hear();
  $('#chord-pick').onclick=()=>hear(true);
  compare.onclick=contrast;
  study.onclick=()=>{
    clearTimeout(advanceTimer);stopSound();
    studyOpen=!studyOpen;
    if(studyOpen){assisted=true;example=card;}
    else select.value=String(group);
    render();
  };
  next.onclick=()=>finished?makeQuestion():finish(false);
  return {section,next,enter:makeQuestion,leave:()=>{studyOpen=false;select.value=String(group);}};
}
