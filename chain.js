// Submode of relative degrees. The shared fretboard already plays each
// tapped string; only target playback and feedback are triggered here.
function setupDegreeChain(){
  const model=makeChainModel(guitarModel);
  const key='noteMatchChain-v2';
  const board=$('#chain-board'), picker=$('#chain-mode'), listen=$('#chain-listen');
  const easier=$('#chain-easier'), harder=$('#chain-harder'), status=$('#chain-status');
  const title=$('#chain-title'), nextButton=$('#chain-next'), insight=$('#chain-insight');
  let session,keys,startedAt=null,active=false;
  const current=()=>model.active(session);
  const note=i=>model.degree(current().home,i);
  const symbol=i=>renderDegreeNumber(note(i).num,note(i).octave);
  function spoken(i){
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
    const n=q.history.length;
    $('#chain-progress').textContent='第 '+Math.min(10,n+Number(q.phase==='play'))+' / 10 题';
    $('#chain-pace').textContent='一次答对 '+model.hits(q)+' · 连对 '+(q.bad!==null?0:q.run);
    $('#chain-track').replaceChildren(...Array.from({length:10},(_,i)=>{
      const bar=document.createElement('span');
      bar.dataset.step=i<n?(q.history[i]?'hit':'retry'):i===n?'current':'idle';
      return bar;
    }));
    const parts=[];
    if(q.last){
      parts.push('上轮首答 '+q.last.score+'/10');
      if(q.last.focus!==null)parts.push('多练'+model.skills[q.last.focus]);
    }
    const today=q.weak.filter(t=>t.step===0 || t.due<=Date.now()).length;
    const later=q.weak.length-today;
    if(today)parts.push(today+' 项待巩固');
    if(q.recall.length)parts.push('隔天首答 '+q.recall.filter(Boolean).length+'/'+q.recall.length);
    else if(later)parts.push(later+' 项隔天复习');
    insight.hidden=!parts.length;
    insight.textContent=parts.join(' · ');
  }
  function draw(){
    const q=current();
    const auto=q.mode==='auto',change=auto && q.bad===null && q.phase==='play';
    picker.value=q.mode;
    $('.chain-level').hidden=!auto;
    easier.disabled=!change || q.level<=1;
    harder.disabled=!change || q.level>=5;
    $('#chain-level').textContent=q.level+' / 5 · '+model.levels[q.level-1];
    $('#chain-origin').textContent='1 在 '+model.address(q.home);
    title.replaceChildren(symbol(q.from),' → ',symbol(q.goal));
    title.setAttribute('aria-label','从'+spoken(q.from)+'到'+spoken(q.goal));
    status.dataset.state=q.phase==='play' && q.bad!==null?'retry':q.phase;
    const shift=q.level===q.nextLevel?'':(q.level<q.nextLevel?' · 升至 ':' · 回到 ')+q.nextLevel+' 档';
    if(q.phase==='pass'){
      const praise=reward(model.cells[q.hit].midi,q.run);
      status.textContent=(q.bad!==null?'找到了！':q.review?'复习答对了！':praise)+shift;
    }else if(q.phase==='show'){
      status.textContent='答案在 '+model.address(q.goal)+(model.solutions(q).length>1?' 等绿色位置':'')+shift;
    }else if(q.bad!==null){
      status.textContent=model.error(q);
    }else status.textContent=model.prompt(q);
    $('#chain-reminder').hidden=status.dataset.state!=='retry';
    $('#chain-reminder').textContent=model.constraint(q);
    drawBoard(q);
    drawScore(q);
    save();
  }
  function present(withSound,canTime=true){
    clearTimeout(advanceTimer);
    clearFeedback();
    const q=current();
    setFindRange(board,'all');
    draw();
    if(withSound && q.phase==='play')playPosition(model.cells[q.goal],false);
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
      try{saved=JSON.parse(localStorage.getItem(key));}catch{}
      session=model.resume(saved);
      board.innerHTML=renderFretboard('接龙指板',null,{grading:true});
      keys=Array.from(board.querySelectorAll('.fret-key'));
    }else saved=session;
    present(withSound,!saved);
  }
  function leave(){
    if(!active)return;
    active=false;
    clearTimeout(advanceTimer);
    interrupt();
    if(current().phase==='pass')model.next(current());
    save();
  }
  picker.onchange=()=>{
    model.select(session,picker.value);
    present(true);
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
  return {enter,leave};
}
