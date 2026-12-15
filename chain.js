// The small direction sign and the shaded cells refer to the same motion.
// The cells reflow with their frets. No pixel coordinates are cached.
function drawChainGuide(model,q,enabled,sign,hosts){
  const horizontal='M10 16H3l4-4M3 16l4 4M22 16h7l-4-4M29 16l-4 4';
  const diagonal='M11 11 5 5m0 6V5h6M21 11l6-6m-6 0h6v6M11 21l-6 6m0-6v6h6M21 21l6 6m-6 0h6v-6';
  const across='M16 10V3m-4 4 4-4 4 4M16 22v7m-4-4 4 4 4-4';
  const jump='M10 8l6-5 6 5M10 13l6-5 6 5M10 19l6 5 6-5M10 24l6 5 6-5';
  const octave='M11 9l5-5 5 5M11 23l5 5 5-5M16 13a3 2.4 0 1 0 .01 0m-.01 4.8a3 2.4 0 1 0 .01 0';
  const anywhere='M11 5H5v6M21 5h6v6M5 21v6h6M21 27h6v-6';
  const string='M4 8h24M4 24h24M3 16h26';
  const svg=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
  const icon=svg('svg'),path=svg('path');
  icon.setAttribute('viewBox','0 0 32 32');
  path.setAttribute('d',[horizontal,across,diagonal,jump,octave,anywhere,string][q.route]);
  path.setAttribute('fill','none');
  path.setAttribute('stroke','currentColor');
  path.setAttribute('stroke-width','2.3');
  path.setAttribute('stroke-linecap','round');
  path.setAttribute('stroke-linejoin','round');
  icon.append(path);
  if(q.route!==4){
    const dot=svg('circle');
    for(const a of ['cx','cy'])dot.setAttribute(a,16);
    dot.setAttribute('r',q.route===3?'2.25':'3.2');
    dot.setAttribute('fill','currentColor');
    icon.append(dot);
  }
  sign.toggleAttribute('data-rotate',q.route!==4);
  sign.replaceChildren(icon);
  for(const host of hosts)host.querySelector('.chain-band')?.remove();
  if(!enabled)return;
  for(const {start,end} of model.bands(q)){
    for(let i=start;i<=end;i++){
      const band=document.createElement('span');
      band.className='chain-band';
      band.setAttribute('aria-hidden','true');
      band.toggleAttribute('data-start',i===start);
      band.toggleAttribute('data-end',i===end);
      hosts[i].prepend(band);
    }
  }
}

// Submode of relative degrees. The shared fretboard already plays each
// tapped string; only target playback and feedback are triggered here.
function setupDegreeChain(){
  const model=makeChainModel(guitarModel);
  const key='noteMatchChain-v3';
  const board=$('#chain-board'), picker=$('#chain-mode'), listen=$('#chain-listen');
  const easier=$('#chain-easier'), harder=$('#chain-harder'), status=$('#chain-status');
  const title=$('#chain-title'), nextButton=$('#chain-next'), insight=$('#chain-insight');
  const hints=$('#chain-hints'),sign=$('#chain-direction');
  let session,keys,hosts,hintTimer,startedAt=null,active=false;
  const current=()=>model.active(session);
  const note=i=>model.degree(current().home,i);
  const formats=$('#chain-format');
  let format='degree';
  const pitch=i=>pitches[model.cells[i].midi%12]+octaveOf(model.cells[i].midi);
  const symbol=i=>format==='pitch'?renderDegreeNumber(pitch(i),0):renderDegreeNumber(note(i).num,note(i).octave);
  function spoken(i){
    if(format==='pitch')return pitch(i);
    const {num,octave}=note(i);
    const register=octave?(octave>0?'高':'低')+Math.abs(octave)+'个八度的':'';
    return register+num+' 级';
  }
  function save(){
    try{
      localStorage.setItem(key,JSON.stringify(session));
    }catch{
      insight.hidden=false;
      insight.textContent='当前浏览器无法保存进度，关闭页面后会重置';
    }
  }
  function interrupt(){startedAt=null;}
  document.addEventListener('visibilitychange',interrupt);
  window.addEventListener('blur',interrupt);
  menuToggle.addEventListener('click',interrupt);

  function drawBoard(q){
    const reveal=q.phase==='show';
    const answers=reveal?model.solutions(q):[];
    keys.forEach((button,i)=>{
      const home=i===q.home, start=i===q.from;
      const correct=q.hit===i || answers.includes(i);
      const miss=q.bad===i && !correct;
      const visible=home || start || correct || (reveal && note(i).num);
      const cellLabel=home?'主音':start?'起音':correct?'正确位置':'';
      let description=model.address(i);
      button.classList.toggle('missed',miss&&!visible);
      button.toggleAttribute('data-chain-start',start);
      button.toggleAttribute('data-chain-miss',miss&&!!visible);
      if(correct)button.dataset.degreeState='correct';
      else if(home)button.dataset.degreeState='root';
      else delete button.dataset.degreeState;
      if(visible){
        button.replaceChildren(symbol(i));
        description+='，'+cellLabel+spoken(i);
      }else button.textContent=miss?'×':'';
      if(miss)description+='，选错了';
      button.setAttribute('aria-label',description);
    });
  }
  function drawScore(q){
    $('#chain-progress').textContent='第 '+model.questionNumber(q)+' 题';
    $('#chain-pace').textContent=model.paceLabel(q);
    $('#chain-rekey').disabled=q.phase!=='play' || q.bad!==null;
    insight.textContent=model.insight(q);
    insight.hidden=!insight.textContent;
  }
  function displayGuide(show=false){
    clearTimeout(hintTimer);
    const q=current();
    hints.hidden=!model.bands(q).length;
    hints.textContent=show?'收起':q.assisted?'再看':'看范围';
    hints.setAttribute('aria-pressed',String(show));
    drawChainGuide(model,q,show,sign,hosts);
    if(show)hintTimer=setTimeout(()=>displayGuide(),1800);
  }
  function draw(){
    const q=current();
    const auto=q.mode==='auto',change=auto && q.bad===null && q.phase==='play';
    picker.value=q.mode;
    $('.chain-level').hidden=!auto;
    easier.disabled=!change || q.level<=1;
    harder.disabled=!change || q.level>=5;
    $('#chain-level').textContent=q.level+' / 5 · '+model.levels[q.level-1];
    for(const b of formats.children){
      b.setAttribute('aria-pressed',b.dataset.format===format);
      b.disabled=q.phase==='pass';
    }
    $('#chain-practice').dataset.format=format;
    $('#chain-origin').textContent=(format==='pitch'?pitch(q.home):'1')+' 在 '+model.address(q.home);
    const blind=format==='ear' && q.phase==='play';
    title.replaceChildren(symbol(q.from),' → ',blind?renderDegreeNumber('?',0):symbol(q.goal));
    title.setAttribute('aria-label','从'+spoken(q.from)+(blind?'出发，听第二个音找位置':'到'+spoken(q.goal)));
    status.dataset.state=q.phase==='play' && q.bad!==null?'retry':q.phase;
    const shift=q.level===q.nextLevel?'':(q.level<q.nextLevel?' · 升至 ':' · 回到 ')+q.nextLevel+' 档';
    if(q.phase==='pass'){
      const praise=reward(model.cells[q.hit].midi,q.run);
      status.textContent=(q.bad!==null?'找到了！':q.assisted?'答对了，稍后再练':q.review?'复习答对了！':praise)+shift;
    }else if(q.phase==='show'){
      status.textContent='答案在 '+model.address(q.goal)+(model.solutions(q).length>1?' 等绿色位置':'')+shift;
    }else if(q.bad!==null){
      status.textContent=model.error(q);
    }else status.textContent=(format==='ear' && !q.total?'听第二个音 · ':'')+model.prompt(q);
    $('#chain-reminder').hidden=status.dataset.state!=='retry';
    $('#chain-reminder').textContent=model.constraint(q);
    drawBoard(q);
    displayGuide();
    drawScore(q);
    save();
  }
  function present(withSound,canTime=true){
    clearTimeout(advanceTimer);
    clearFeedback();
    const q=current();
    setFindRange(board,'all');
    draw();
    if(withSound && q.phase==='play'){
      if(format==='ear' || model.newOctaveStart(q))listen.click();
      else playPosition(model.cells[q.goal],false);
    }
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      title.animate([{opacity:.48,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:180});
    }
    startedAt=canTime && !document.hidden?performance.now():null;
  }
  function advance(){
    if(!active || !chainMode() || current().phase==='play')return;
    model.next(current());
    present(true);
  }
  function answer(i){
    if(!active || !chainMode() || current().phase!=='play')return;
    const q=current();
    const elapsed=startedAt===null?Infinity:performance.now()-startedAt;
    model.submit(q,i,elapsed);
    if(q.phase==='show'){
      setFindRange(board,'all');
      playPosition(model.cells[q.goal],false);
    }
    draw();
    if(q.phase==='pass')scheduleAdvance(advance,isMilestone(q.run)?1250:1050);
  }
  function enter(withSound){
    if(active)return;
    active=true;
    let saved;
    if(!session){
      try{saved=JSON.parse(localStorage.getItem(key)??localStorage.getItem('noteMatchChain-v2'));}catch{}
      session=model.resume(saved);
      board.innerHTML=renderFretboard('接龙指板',null,{grading:true});
      keys=Array.from(board.querySelectorAll('.fret-key'));
      hosts=keys.map(b=>b.parentElement);
    }else saved=session;
    if(location.hash==='#ear-training')format='ear';
    if(location.hash==='#fretboard'||location.hash==='#same-note')format='pitch';
    present(withSound,!saved);
  }
  function leave(){
    if(!active)return;
    active=false;
    clearTimeout(advanceTimer);
    clearTimeout(hintTimer);
    interrupt();
    if(current().phase==='pass')model.next(current());
    save();
  }
  formats.onclick=event=>{
    const value=event.target.closest('[data-format]')?.dataset.format;
    if(!value || value===format || current().phase==='pass')return;
    format=value;
    if(['#ear-training','#fretboard','#same-note'].includes(location.hash))history.replaceState(null,'','#degree-chain');
    draw();
    if(current().phase==='play')listen.click();
  };
  picker.onchange=()=>{
    model.select(session,picker.value);
    present(true);
  };
  hints.onclick=()=>{
    if(hints.getAttribute('aria-pressed')==='true')return displayGuide();
    if(!model.peek(current()))return;
    displayGuide(true);
    save();
  };
  $('#chain-rekey').onclick=()=>{
    model.rekey(current());
    present(false);
    listen.click();
  };
  for(const [button,by] of [[easier,-1],[harder,1]]){
    button.onclick=()=>{
      model.shift(current(),by);
      present(true);
    };
  }
  board.addEventListener('click',event=>{
    const button=event.target.closest('.fret-key');
    if(button)answer(model.index(Number(button.dataset.string),Number(button.dataset.fret)));
    const range=event.target.closest('[data-find-range]')?.dataset.findRange;
    if(range && current().phase==='play'){
      const inView=range==='all' || model.solutions(current()).some(i=>fretRange(model.cells[i].fret)===range);
      status.textContent=inView?(current().bad===null?model.prompt(current()):model.error(current())):'目标在另一区域，切回全指板试试';
    }
  });
  listen.onclick=()=>{
    const q=current();
    hearPair(model.cells[q.from],model.cells[q.goal],listen,false,'起音',false);
  };
  nextButton.onclick=()=>current().phase==='play'?answer(null):advance();
  function record(){
    let saved;
    if(!session){
      try{saved=JSON.parse(localStorage.getItem(key)??localStorage.getItem('noteMatchChain-v2'));}catch{}
    }
    const state=session || model.resume(saved);
    const total=Object.values(state.tracks).reduce((sum,q)=>sum+q.total,0);
    const q=model.active(state);
    $('#chain-record').textContent='指板接龙 · '+(q.mode==='auto'?'动态难度':model.drills[model.modes.indexOf(q.mode)-1]+'专项');
    $('#chain-completed').textContent=total+' 题';
    $('#chain-difficulty').textContent=q.mode==='auto'?q.level+' / 5':'固定';
    $('#chain-first').textContent=q.history.length?model.hits(q)+' / '+q.history.length:'—';
    $('#chain-streak').textContent=q.bad===null?q.run:0;
    $('#chain-review').textContent=model.insight(q) || '累计包含所有接龙题，首答统计当前模式最近 10 题。';
  }
  return {enter,leave,record};
}
