function setupCaged(){
  const {keys,cycle,shared,location,positions,degree,id}=guitarModel;
  const section=$('#caged-practice'), board=$('#caged-board'), path=$('#shape-path');
  const keySelect=$('#caged-key'), title=$('#caged-title'), status=$('#caged-status');
  const progress=$('#caged-progress'), modes=$('#caged-modes'), layers=$('#caged-layers');
  const next=$('#caged-next'), listen=$('#caged-listen'), hint=$('#caged-hint'), study=$('#caged-study');
  let key=0, mode='root', index=0, direction=1, layer='chord', studyOpen=false;
  let scope=matchMedia('(max-width:680px)').matches?'focus':'all';
  let shapes, shape, neighbor, known, goals, previousGoal, finished, helped, hinted, run=0;
  const found=new Set(), misses=new Set(), clearShapes=new Set();
  const address=p=>p.string+' 弦 '+p.fret+' 品';
  const names=list=>list.map(address).join('、');
  const stringsOf=list=>[...new Set(list.map(p=>p.string))].join('、')+' 弦';
  const landmark=p=>degree(p,key);
  const isLink=()=>mode==='link' && !studyOpen;
  const zoneStart=()=>studyOpen?layer==='chord'?shape.base:shape.start:mode==='degree'?shape.start:shape.base;
  const zoneEnd=()=>isLink()?neighbor.end:shape.end;
  const linkName=()=>direction===1?shape.name+' 型 → '+neighbor.name+' 型':neighbor.name+' 型 → '+shape.name+' 型';
  const layerNotes=()=>layer==='chord'?shape.chord:layer==='scale'?shape.scale:
    shape.scale.filter(p=>[1,2,3,5,6].includes(landmark(p).number));

  keys.forEach((label,i)=>keySelect.add(new Option(label+' 大调',i)));
  try{
    const settings=JSON.parse(localStorage.getItem('caged-settings-v1'));
    if(Number.isInteger(settings?.key)&&keys[settings.key])key=settings.key;
    if(['focus','all'].includes(settings?.scope))scope=settings.scope;
    if(['root','grip','link','degree'].includes(settings?.mode))mode=settings.mode;
  }catch{}
  keySelect.value=String(key);
  function save(){
    try{localStorage.setItem('caged-settings-v1',JSON.stringify({key,scope,mode}));}catch{}
  }

  board.innerHTML=renderFretboard('CAGED 指板',null,{numbers:positions(0,16),focusPicker:true});
  const cells=new Map();
  for(const button of board.querySelectorAll('.fret-key')){
    const p=location(+button.dataset.string,+button.dataset.fret);
    cells.set(id(p),{p,button,cell:button.parentElement});
  }
  const cellFor=p=>cells.get(id(p)).button;
  function scopeView(value){
    scope=board.dataset.scope=value;
    for(const b of board.querySelectorAll('button[data-scope]'))b.setAttribute('aria-pressed',b.dataset.scope===value);
    const current=board.querySelector('[tabindex="0"]');
    if(current && scope==='focus' && current.parentElement.hasAttribute('data-away')){
      current.tabIndex=-1;
      board.querySelector('td:not([data-away]) button').tabIndex=0;
    }
  }
  function displayNote(p,state){
    const button=cellFor(p), {number,octave}=landmark(p);
    button.dataset.mark=state;
    button.replaceChildren(renderDegreeNumber(String(number),octave));
    const oct=octave?(octave>0?'高':'低')+Math.abs(octave)+'个八度':'';
    button.setAttribute('aria-label',address(p)+'，'+oct+number+' 级');
  }
  function displayCross(p){
    const button=cellFor(p);
    button.dataset.mark='miss';
    button.textContent='×';
    button.setAttribute('aria-label',address(p)+'，位置不对');
  }
  function range(){
    const from=zoneStart(), to=zoneEnd();
    const first=Math.max(0,Math.min(10,Math.floor((from+to-6)/2)));
    const away=f=>f<first || f>first+6;
    board.querySelectorAll('thead [data-range]').forEach(h=>{
      const f=Number(h.textContent);
      h.toggleAttribute('data-away',away(f));
      h.toggleAttribute('data-in',f>=from && f<=to);
    });
    for(const {p,button,cell} of cells.values()){
      cell.toggleAttribute('data-away',away(p.fret));
      cell.toggleAttribute('data-in',p.fret>=from && p.fret<=to);
      cell.toggleAttribute('data-link',isLink() && p.fret>=neighbor.base && p.fret<=neighbor.end);
      button.replaceChildren();
      button.removeAttribute('data-mark');
      button.setAttribute('aria-label',address(p));
    }
    scopeView(scope);
  }
  function drawMarks(){
    range();
    for(const row of board.querySelectorAll('tbody tr')){
      const string=Number(row.querySelector('button').dataset.string);
      row.toggleAttribute('data-hint',!studyOpen && hinted && !finished &&
        goals.some(p=>p.string===string&&!found.has(id(p))));
    }
    if(studyOpen){
      for(const p of layerNotes())displayNote(p,landmark(p).number===1?'anchor':'tone');
      return;
    }
    if(mode==='degree'){
      if(finished)for(const p of shape.scale)displayNote(p,'tone');
      displayNote(known,'anchor');
    }else{
      for(const p of (isLink()?[...shape.chord,...neighbor.chord]:shape.chord)){
        if(goals.some(g=>id(g)===id(p)))continue;
        displayNote(p,landmark(p).number===1?'anchor':'tone');
      }
    }
    if(!finished)for(const missed of misses)displayCross(cells.get(missed).p);
    for(const p of goals){
      if(found.has(id(p)))displayNote(p,'found');
      else if(finished)displayNote(p,'answer');
    }
  }
  function labels(){
    for(const b of modes.children)b.setAttribute('aria-pressed',b.dataset.mode===mode);
    for(const b of layers.children)b.setAttribute('aria-pressed',b.dataset.layer===layer);
    for(const [i,b] of [...path.children].entries()){
      const s=isLink()&&index===4&&i===0?neighbor:shapes[i];
      const first=(studyOpen?layer!=='chord':mode==='degree')?s.start:s.base;
      b.querySelector('span').textContent=s.name+' 型';
      b.querySelector('small').textContent=first+'–'+s.end+' 品';
      b.setAttribute('aria-pressed',index===i);
      b.toggleAttribute('data-connected',isLink() && i===(index+1)%5);
      b.toggleAttribute('data-done',clearShapes.has(i));
    }
    layers.hidden=!studyOpen;
    study.setAttribute('aria-pressed',studyOpen);
    study.querySelector('span').textContent=studyOpen?'返回练习':'看指型';
    hint.hidden=studyOpen||finished;
    hint.disabled=hinted;
    next.hidden=studyOpen;
    const name=keys[key];
    title.replaceChildren();
    if(studyOpen){
      title.textContent=name+' 大调 · '+shape.name+' 型';
    }else if(mode==='root'){
      title.textContent=shape.name+' 型，找出 '+goals.length+' 个根音 '+name;
    }else if(mode==='grip'){
      title.textContent='用 '+shape.name+' 型补齐 '+name+' 和弦';
    }else if(isLink()){
      title.textContent=linkName()+'，找出共用的根音 '+name;
    }else{
      const a=landmark(known), b=landmark(goals[0]);
      title.append('从 ',renderDegreeNumber(a.number,a.octave),' 出发，在 '+goals[0].string+' 弦找 ',renderDegreeNumber(b.number,b.octave));
    }
    listen.querySelector('span').textContent=studyOpen?'听分解':mode==='degree'?'连听':mode==='grip'?'听和弦':'听根音';
    if(studyOpen){
      status.textContent=layer==='chord'?'金色是根音 1，其余是 3 和 5。':'金色是根音 1，点任意弦品试听。';
      progress.textContent=shape.name+' 型 · '+zoneStart()+'–'+shape.end+' 品';
    }else{
      progress.textContent=finished?'连对 '+run:'已找到 '+found.size+' / '+goals.length;
    }
  }
  function setStatus(message,type=''){
    status.dataset.result=type;
    status.textContent=message;
  }
  function guide(){
    const table=$('#caged-connections');
    table.replaceChildren();
    for(let i=0;i<5;i++){
      const row=document.createElement('button'), name=document.createElement('b');
      name.textContent=shapes[i].name+' 型 → '+shapes[i+1].name+' 型';
      row.append(name,names(shared(shapes[i],shapes[i+1])));
      row.onclick=()=>{
        table.closest('details').open=false;
        switchMode('link',i);
        section.scrollIntoView({block:'start'});
      };
      table.append(row);
    }
  }
  function replay(){
    if(studyOpen){
      const notes=layerNotes().slice().sort((a,b)=>a.midi-b.midi||b.string-a.string);
      playStrings(notes,{spacing:.27,duration:.65,level:.78,onPick:p=>studio.strike(p.string,p.fret)});
    }else if(mode==='degree')hearPair(known,goals[0],listen,false,'起音',false);
    else if(mode==='grip')playVoicing(shape.chord);
    else playPosition(goals[0],false);
  }
  function makeQuestion(withSound=true){
    clearTimeout(advanceTimer);
    clearFeedback();
    stopSound();
    shapes=cycle(key);
    shape=shapes[index];
    neighbor=shapes[index+1];
    found.clear();misses.clear();
    finished=helped=hinted=false;
    if(mode==='degree'){
      const group=shape.scale;
      const target=shuffled(group.filter(p=>id(p)!==previousGoal))[0];
      previousGoal=id(target);
      goals=[target];
      known=shuffled(group.filter(p=>p.midi!==target.midi))[0];
    }else if(mode==='grip')goals=shape.chord.filter(p=>landmark(p).number!==1);
    else goals=mode==='link'?shared(shape,neighbor):shape.roots;
    setStatus(mode==='degree'?'金色是起音，点出目标音的位置。':
      mode==='grip'?'金色是 1，请补齐 3 和 5。':
      mode==='link'?'找出两个指型共有的 '+goals.length+' 个 1。':'已标出 3 和 5，在高亮区找 1。');
    guide(); labels(); drawMarks();
    if(withSound)replay();
    if(!studyOpen && title.getBoundingClientRect().top<0 && window.scrollY>0){
      section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
    }
  }
  function finish(skip){
    finished=true;
    const clean=!skip&&!misses.size&&!helped;
    if(clean){run++;clearShapes.add(index);}else run=0;
    labels();drawMarks();
    const answer=names(goals);
    if(skip){
      setStatus('答案是 '+answer+'。','incorrect');
      playPosition(goals[0],false);
      next.focus({preventScroll:true});
      studio.showResult(next);
      return;
    }
    const cheer=reward(goals[goals.length-1].midi,run);
    setStatus((clean?cheer:'找到了！')+' '+answer,'correct');
    advanceTimer=setTimeout(advance,isMilestone(run)?1400:1150);
  }
  function advance(){
    if(mode==='link'){
      if(index+direction>4 || index+direction<0)direction=-direction;
      index+=direction;
    }else index=(index+1)%5;
    makeQuestion();
  }
  function pick(p){
    if(studyOpen){
      const d=landmark(p);
      setStatus(address(p)+(d.number?' · '+d.number+' 级':' · 音阶外的音'));
      return;
    }
    if(finished || found.has(id(p)) || !isLink() && cellFor(p).dataset.mark==='anchor')return;
    if(!goals.some(g=>id(g)===id(p))){
      misses.add(id(p));
      run=0;
      displayCross(p);
      const d=landmark(p);
      setStatus(p.fret<zoneStart()||p.fret>zoneEnd()?'试试高亮的把位。':
        mode==='degree'&&p.string!==goals[0].string?'在 '+goals[0].string+' 弦上找。':
        d.number===1&&isLink()?'这是根音，再找两个指型共用的位置。':
        (d.number?'这里是 '+d.number+' 级。':'这里是音阶外的音。')+'再试试。','incorrect');
      return;
    }
    found.add(id(p));
    if(found.size===goals.length){finish(false);return;}
    displayNote(p,'found');
    if(hinted)drawMarks();
    labels();
    setStatus('找对了！还有 '+(goals.length-found.size)+' 个。','correct');
    afterSound(235,()=>chime(p.midi,'fast'));
  }
  function switchMode(value,start=index){
    mode=value;index=start;direction=1;run=0;studyOpen=false;
    clearShapes.clear();save();makeQuestion();
  }
  for(let i=0;i<5;i++){
    const b=document.createElement('button');
    b.innerHTML='<span></span><small></small>';
    b.onclick=()=>{
      if(index===i)return;
      index=i;direction=1;
      if(studyOpen)explore();
      else makeQuestion();
    };
    path.append(b);
  }
  function explore(){
    stopSound();
    shapes=cycle(key);
    shape=shapes[index];neighbor=shapes[index+1];
    status.dataset.result='';
    guide();labels();drawMarks();
  }
  keySelect.onchange=()=>{
    key=Number(keySelect.value);
    if(studyOpen){index=run=0;clearShapes.clear();save();explore();}
    else switchMode(mode,0);
  };
  modes.onclick=e=>{
    const b=e.target.closest('[data-mode]');
    if(b && (b.dataset.mode!==mode||studyOpen))switchMode(b.dataset.mode);
  };
  layers.onclick=e=>{
    const b=e.target.closest('[data-layer]');
    if(!b || layer===b.dataset.layer)return;
    stopSound();layer=b.dataset.layer;labels();drawMarks();
  };
  board.addEventListener('click',e=>{
    const choice=e.target.closest('button[data-scope]');
    if(choice){scopeView(choice.dataset.scope);save();return;}
    const b=e.target.closest('.fret-key');
    if(b)pick(location(+b.dataset.string,+b.dataset.fret));
  });
  listen.onclick=replay;
  hint.onclick=()=>{
    if(hinted||finished)return;
    helped=hinted=true;
    const missing=goals.filter(p=>!found.has(id(p)));
    labels();drawMarks();
    if(mode==='degree'){
      const p=missing[0], diff=p.midi-known.midi;
      setStatus('目标比起音'+(diff>0?'高':'低')+Math.abs(diff)+' 个半音，在 '+p.string+' 弦。');
    }else if(mode==='grip'){
      setStatus(missing.map(p=>p.string+' 弦找 '+landmark(p).number).join('，')+'。');
    }else setStatus('留意 '+stringsOf(missing)+' 的高亮位置。');
  };
  let beforeStudy;
  study.onclick=()=>{
    stopSound();
    if(!studyOpen){
      clearTimeout(advanceTimer);
      beforeStudy={key,index,message:status.textContent,result:status.dataset.result};
      helped=true;studyOpen=true;status.dataset.result='';
    }else{
      studyOpen=false;
      if(key!==beforeStudy.key||index!==beforeStudy.index){makeQuestion(false);return;}
      setStatus(beforeStudy.message,beforeStudy.result);
    }
    labels();drawMarks();
  };
  next.onclick=()=>finished?advance():finish(true);
  function fromChord(bridge){
    key=bridge.key;
    keySelect.value=String(key);
    index=cycle(key).findIndex(s=>s.name===bridge.name);
    mode='grip';run=0;direction=1;studyOpen=false;
    clearShapes.clear();save();
  }
  return {section,next,fromChord,expand:()=>scopeView('all'),enter:makeQuestion,leave:()=>{studyOpen=false;}};
}
