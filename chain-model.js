// A chain keeps its tonic for ten moves. Changing difficulty does not change
// the key, the player's most recent landing point, or the score.
function makeChainModel({tuning,steps},random=Math.random,now=Date.now){
  const levels=['近邻','斜移','跨弦','跨八度','全指板'];
  const drills=['同弦','同品','斜移','跨弦','八度'];
  const modes=['auto','line','parallel','diagonal','jump','octave'];
  const skills=[...drills,'跨八度','指定弦'];
  const gaps=[1,3,7];
  const day=86400000;
  const cells=Array.from({length:78},(_,i)=>{
    const string=1+Math.floor(i/13),fret=i%13;
    return {i,string,fret,midi:tuning[string]+fret};
  });
  const index=(string,fret)=>(string-1)*13+fret;
  const distance=(a,b)=>cells[b].midi-cells[a].midi;
  const address=i=>cells[i].string+' 弦 '+cells[i].fret+' 品';
  const pick=arr=>arr[Math.floor(random()*arr.length)];
  const validCell=n=>Number.isInteger(n)&&n>=0&&n<78;
  const validLevel=n=>Number.isInteger(n)&&n>=1&&n<=5;
  const validRoute=n=>Number.isInteger(n)&&n>=0&&n<=6;
  const active=session=>session.tracks[session.mode];
  const hits=q=>q.history.filter(Boolean).length;
  function degree(home,i){
    const diff=distance(home,i),octave=Math.floor(diff/12);
    return {num:steps.indexOf(diff-octave*12)+1,octave};
  }
  function root(level,last){
    const options=cells.filter(p=>{
      const middle=p.string>=3&&p.string<=4&&p.fret>=4&&p.fret<=7;
      const wide=p.string>=2&&p.string<=5&&p.fret>=1&&p.fret<=11;
      return (level>=4?wide:middle) && (!validCell(last)||distance(last,p.i)%12!==0);
    });
    return pick(options).i;
  }
  function fits(route,from,i){
    const ds=Math.abs(cells[from].string-cells[i].string);
    const df=Math.abs(cells[from].fret-cells[i].fret);
    switch(route){
      case 0:return ds===0 && df>0 && df<=2;
      case 1:return ds===1 && df===0;
      case 2:return ds===1 && df>0 && df<=2;
      case 3:return ds===2 && df<=3;
      case 4:return Math.abs(distance(from,i))===12;
      default:return true;
    }
  }
  // At level 4 the player chooses the fingering. At level 5 some questions
  // deliberately require another string for a pitch with several positions.
  function correct(q,i){
    return validCell(i) && distance(q.goal,i)===0 &&
      (q.route===6?cells[i].string===cells[q.goal].string:fits(q.route,q.from,i));
  }
  const solutions=q=>cells.filter(p=>correct(q,p.i)).map(p=>p.i);
  function prompt(q){
    const text=['同一根弦，移动 1 或 2 品','同一品，换一根相邻弦','换一根弦，移动 1 或 2 品',
      '隔一根弦，移动不超过 3 品','相差一个八度，弦不限','任选一根弦，注意八度','在 '+cells[q.goal].string+' 弦上找'];
    return (q.review?(q.review.step?'隔天复习 · ':'再练 · '):'')+text[q.route];
  }
  function constraint(q){
    return ['同弦 ±1 或 2 品','同品邻弦','邻弦 ±1 或 2 品','隔弦 ±3 品内',
      '相差一个八度','弦不限',cells[q.goal].string+' 弦'][q.route];
  }
  function error(q){
    const need=distance(q.bad,q.goal);
    if(need===0)return '音高对了，'+['请留在同一根弦','请换到同品的邻弦','试试斜移到邻弦','需要隔一根弦','','','请在 '+cells[q.goal].string+' 弦找'][q.route];
    if(need%12===0)return '级数对了，再'+(need>0?'高':'低')+['','一','两','三'][Math.abs(need/12)]+'个八度';
    return need>0?'偏低了，再往高音找':'偏高了，再往低音找';
  }
  function pool(q,route){
    const from=cells[q.from],start=degree(q.home,q.from);
    return cells.filter(p=>{
      const note=degree(q.home,p.i),delta=Math.abs(p.midi-from.midi);
      if(!delta || !note.num)return false;
      if(route===5)return note.octave!==start.octave && delta>=8 && delta<=21;
      if(route===6)return Math.abs(p.string-from.string)>=2 &&
        Math.abs(p.fret-from.fret)>=4 && delta>=5;
      return fits(route,q.from,p.i);
    }).map(p=>p.i);
  }
  const mix=[
    [0,1],[2,2,2,1,0],[3,3,3,2,4],[5,5,5,4,3],[6,6,6,5,5]
  ];
  const reviewFloor=[1,1,1,2,2,3,4];
  // Re-test an action, not a square. Keep the signed interval and the
  // constraint together. If a string boundary or the key prevents the
  // exact move, let the next question set up a suitable starting note.
  function reviewOptions(q,item){
    return pool(q,item.route).filter(i=>distance(q.from,i)===item.delta);
  }
  const sameSkill=(a,b)=>a.route===b.route && a.delta===b.delta;
  function pending(q){
    return q.weak.filter(m=>m.due<=now() && m.wait===0);
  }
  function choose(q,exclude=null){
    const fixed=modes.indexOf(q.mode)-1;
    // After a drop in level keep distant jumps for later. Leave at
    // least one new question between reviews, even after a long break.
    const upcoming=q.weak.filter(m=>m.due<=now() && m.wait<=1 &&
      (fixed>=0 || q.level>=reviewFloor[m.route])).sort((a,b)=>a.wait-b.wait);
    const ready=upcoming.filter(m=>m.wait===0 && reviewOptions(q,m).length);
    // At the two ends of the neck a three-octave jump has just one
    // possible fingering. Do not leave this item in the queue forever.
    const due=exclude===null && !q.review && ready.find(m=>m.source!==q.from || Math.abs(m.delta)===36);
    const options=fixed>=0?[fixed]:mix[q.level-1];
    let route=due?.route ?? (q.history.length===0?options[0]:pick(options));
    let choices=pool(q,route);
    if(!choices.length){
      route=options.find(r=>pool(q,r).length)??0;
      choices=pool(q,route);
    }
    const prefer=test=>{
      const matches=choices.filter(test);
      if(matches.length)choices=matches;
    };
    if(due){
      choices=reviewOptions(q,due);
    }else{
      const setup=upcoming[0];
      if(setup && !validCell(exclude)){
        prefer(i=>i!==setup.source && reviewOptions({...q,from:i},setup).length);
      }
      if(validCell(exclude))prefer(i=>distance(exclude,i)!==0);
      if(validCell(q.previous))prefer(i=>distance(q.previous,i)!==0);
      prefer(i=>!q.recent.includes(cells[i].midi));
      if(q.history.length===0 && fixed===4)prefer(i=>distance(q.from,i)>0);
      if(route===6 && random()<.55)prefer(i=>Math.abs(distance(q.from,i))>=15);
      if(route===5 && random()<.7)prefer(i=>Math.abs(distance(q.from,i))>12);
    }
    q.route=route;
    q.review=due||null;
    q.goal=pick(choices);
    q.bad=q.hit=null;
    q.octaveMiss=false;
    q.phase='play';
    q.nextLevel=q.level;
    return q;
  }
  function start(mode='auto',level=3,home=index(3,5)){
    return choose({mode,level,home,from:home,previous:null,recent:[],pace:[],history:[],weak:[],
      misses:skills.map(()=>0),last:null,run:0,probe:null,recall:[]});
  }
  function create(){
    return {version:2,mode:'auto',tracks:{auto:start()}};
  }
  // Sample only resolved questions. Many attempts on one note count as one
  // miss. An interruption or slow correct answer can never lower difficulty.
  function adapt(level,pace,score){
    const window=pace.concat(score).slice(-3);
    const up=window.slice(-2).filter(s=>s===2).length===2 ||
      (window.length===3 && window.every(Boolean));
    const down=window.filter(s=>s===0).length>=2;
    const next=Math.min(5,Math.max(1,level+Number(up)-Number(down)));
    return {level:next,pace:next===level?window:[]};
  }
  function schedule(q,clean,elapsed){
    q.weak.forEach(m=>m.wait=Math.max(0,m.wait-1));
    if(q.review){
      const step=q.review.step;
      if(step)q.recall=q.recall.concat(clean).slice(-10);
      q.weak=q.weak.filter(m=>!sameSkill(m,q.review));
      if(clean && step<gaps.length){
        q.weak.push({...q.review,source:q.from,wait:0,step:step+1,due:now()+gaps[step]*day});
      }
    }else if(clean && q.mode==='auto'){
      // A perfect round should still get one later transfer check. Give
      // priority to a considered answer, then to larger register changes.
      const delta=distance(q.from,q.goal);
      const rank=Math.abs(delta)+(Number.isFinite(elapsed) && elapsed>4000?40:0);
      if(!q.probe || rank>q.probe.rank)q.probe={route:q.route,delta,source:q.from,rank};
    }
    if(!clean){
      const octave=q.octaveMiss && q.mode==='auto';
      const route=octave?4:q.route;
      const delta=octave?12*q.octaveMiss:distance(q.from,q.goal);
      const item={route,delta,source:q.from,wait:2,step:0,due:0};
      q.misses[route]++;
      q.weak=q.weak.filter(m=>!sameSkill(m,item));
      q.weak.push(item);
      if(q.weak.length>20)q.weak.shift();
    }
  }
  function submit(q,i,elapsed=Infinity){
    if(q.phase!=='play' || (i!==null && !validCell(i)))return false;
    if(i!==null && !correct(q,i)){
      q.bad=i;
      const diff=distance(i,q.goal);
      if(diff!==0 && diff%12===0)q.octaveMiss=Math.sign(diff);
      return false;
    }
    const clean=i!==null && q.bad===null;
    const score=clean?(elapsed>=0 && elapsed<=4000?2:1):0;
    q.history.push(clean);
    q.run=clean?q.run+1:0;
    if(q.mode==='auto'){
      const result=adapt(q.level,q.pace,score);
      q.nextLevel=result.level;
      q.pace=result.pace;
    }
    schedule(q,clean,elapsed);
    q.hit=i;
    q.phase=i===null?'show':'pass';
    return true;
  }
  function next(q){
    if(q.phase==='play')return q;
    q.level=q.nextLevel;
    q.previous=q.from;
    q.from=q.hit??q.goal;
    q.recent=q.recent.concat(cells[q.previous].midi).slice(-4);
    if(q.history.length===10){
      const worst=Math.max(...q.misses);
      q.last={score:hits(q),focus:worst?q.misses.indexOf(worst):null};
      if(q.last.score===10 && q.probe && q.weak.length<5 && !q.weak.some(m=>sameSkill(m,q.probe))){
        const {route,delta,source}=q.probe;
        q.weak.push({route,delta,source,wait:0,step:1,due:now()+day});
      }
      q.probe=null;
      q.home=q.from=root(q.mode==='auto'?q.level:2,q.home);
      q.previous=null;
      q.history=[];
      q.misses=skills.map(()=>0);
      q.recent=[];
    }
    return choose(q);
  }
  function shift(q,by){
    if(q.mode!=='auto' || q.phase!=='play' || q.bad!==null || ![-1,1].includes(by))return;
    const level=Math.max(1,Math.min(5,q.level+by));
    if(level===q.level)return;
    q.pace=[];
    q.level=level;
    choose(q,q.goal);
  }
  function select(session,mode){
    if(!modes.includes(mode)||session.mode===mode)return;
    const q=active(session);
    if(q.phase==='pass')next(q);
    session.mode=mode;
    session.tracks[mode]??=start(mode);
  }
  function valid(q,mode){
    const list=(arr,max,check)=>Array.isArray(arr)&&arr.length<=max&&arr.every(check);
    const count=n=>Number.isInteger(n)&&n>=0&&n<=10;
    const item=m=>m && validRoute(m.route) && Number.isInteger(m.delta) && m.delta!==0 &&
      Math.abs(m.delta)<=36 && validCell(m.source) && [0,1,2].includes(m.wait) &&
      [0,1,2,3].includes(m.step) && Number.isFinite(m.due);
    return !!q && q.mode===mode && validLevel(q.level) && validLevel(q.nextLevel) &&
      (mode==='auto'||modes.indexOf(mode)-1===q.route) &&
      validRoute(q.route) && [q.from,q.home,q.goal].every(validCell) && distance(q.from,q.goal)!==0 &&
      [q.previous,q.bad,q.hit].every(i=>i===null||validCell(i)) && degree(q.home,q.from).num>0 &&
      degree(q.home,q.goal).num>0 && correct(q,q.goal) && ['play','pass','show'].includes(q.phase) &&
      (q.phase!=='pass'||correct(q,q.hit)) && (q.phase==='play'||q.history?.length>0) &&
      list(q.history,q.phase==='play'?9:10,s=>typeof s==='boolean') &&
      list(q.pace,3,n=>[0,1,2].includes(n)) && list(q.recent,4,Number.isInteger) &&
      list(q.weak,20,item) && (q.review===null||item(q.review)) &&
      list(q.recall,10,s=>typeof s==='boolean') &&
      (q.probe===null || q.probe && validRoute(q.probe.route) && validCell(q.probe.source) &&
        Number.isInteger(q.probe.delta) && Number.isFinite(q.probe.rank)) &&
      Number.isInteger(q.run) && q.run>=0 && [false,1,-1].includes(q.octaveMiss) &&
      list(q.misses,skills.length,count) && q.misses.length===skills.length &&
      (q.last===null||(q.last && count(q.last.score) && (q.last.focus===null||validRoute(q.last.focus))));
  }
  function resume(value){
    if(!value || value.version!==2 || !modes.includes(value.mode) ||
      !valid(value.tracks?.[value.mode],value.mode))return create();
    const session={version:2,mode:value.mode,tracks:{}};
    for(const mode of modes){
      if(!valid(value.tracks[mode],mode))continue;
      const q=session.tracks[mode]=JSON.parse(JSON.stringify(value.tracks[mode]));
      if(q.phase==='pass')next(q);
    }
    return session;
  }
  return {cells,index,levels,modes,drills,degree,address,prompt,constraint,correct,solutions,error,hits,skills,pending,gaps,
    create,active,resume,submit,next,select,shift,adapt};
}
if(typeof module!=='undefined'&&module.exports)module.exports=makeChainModel;
