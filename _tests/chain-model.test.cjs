const test=require('node:test');
const assert=require('node:assert/strict');
const guitar=require('../guitar-model.js');
const makeChain=require('../chain-model.js');

// Replayable even on different machines. No DOM, real delays or storage.
function generator(seed=42){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32);
}
const day=86400000;
const pitch=i=>[64,59,55,50,45,40][Math.floor(i/13)]+i%13;
const interval=q=>pitch(q.goal)-pitch(q.from);
function right(model,q,elapsed){
  assert.ok(model.submit(q,q.goal,elapsed));
  model.next(q);
}

test('All 78 × 78 degree labels use the exact register and standard tuning',()=>{
  const m=makeChain(guitar);
  for(const p of m.cells){
    assert.equal(pitch(p.i),p.midi);
    assert.equal(m.index(p.string,p.fret),p.i);
    for(const t of m.cells){
      const delta=pitch(t.i)-pitch(p.i);
      const scale=[1,0,2,0,3,4,0,5,0,6,0,7];
      assert.deepEqual(m.degree(p.i,t.i),{num:scale[(delta+36)%12],octave:Math.floor(delta/12)});
    }
  }
  assert.deepEqual(m.degree(m.index(3,5),m.index(2,5)),{num:3,octave:0});
  assert.deepEqual(m.degree(m.index(6,0),m.index(1,12)),{num:1,octave:3});
});

test('Every visual band encodes only the requested geometry, including off-scale and edge cells',()=>{
  const m=makeChain(guitar);
  const marked=q=>m.bands(q).flatMap(({start,end})=>{
    assert.equal(Math.floor(start/13),Math.floor(end/13));
    return Array.from({length:end-start+1},(_,i)=>start+i);
  });
  for(const start of m.cells){
    for(let route=0;route<=6;route++){
      const q={from:start.i,goal:m.index(4,3),route,phase:'play'};
      const visible=marked(q);
      const expected=m.cells.filter(cell=>{
        const s=Math.abs(cell.string-start.string);
        return [!s,cell.fret===start.fret,s===1,s===2,false,false,cell.string===4][route];
      }).map(c=>c.i);
      assert.deepEqual(visible,expected);
      assert.ok(!visible.length || visible.length>=6);
      const other=route===6?m.index(4,9):m.index(6,0);
      assert.deepEqual(marked({...q,goal:other}),expected);
      for(const phase of ['pass','show'])assert.deepEqual(marked({...q,phase}),[]);
    }
  }
});

test('A voluntary peek is scoped to one prompt, earns a correct answer but no promotion, and schedules independent practice',()=>{
  const m=makeChain(guitar,()=>0),s=m.create(),q=m.active(s);
  right(m,q,500);
  assert.equal(q.assisted,false);
  assert.ok(m.peek(q));
  assert.ok(m.peek(q));
  const restored=m.active(m.resume(s));
  assert.ok(restored.assisted);
  m.submit(restored,restored.goal,500);
  assert.equal(restored.nextLevel,3);
  assert.equal(restored.run,2);
  assert.deepEqual(restored.history,[true,true]);
  assert.deepEqual(restored.pace,[]);
  assert.equal(restored.weak.length,1);
  assert.equal(m.peek(restored),false);
  m.next(restored);
  assert.equal(restored.assisted,false);
  assert.equal(restored.weak[0].wait,2);
  for(const route of [4,5]){
    restored.route=route;
    assert.equal(m.peek(restored),false);
    assert.equal(restored.assisted,false);
  }
});

test('Fast pairs and untimed triples promote. Two misses in three demote, with a fresh window',()=>{
  const m=makeChain(guitar);
  for(const level of [1,2,3,4,5]){
    for(const pace of [[2],[1,1],[2,1]]){
      assert.equal(m.adapt(level,pace,pace.length===1?2:1).level,Math.min(5,level+1));
    }
    assert.equal(m.adapt(level,[0,2],0).level,Math.max(1,level-1));
    assert.equal(m.adapt(level,[1],1).level,level);
    assert.equal(m.adapt(level,[2,2],0).level,level);
  }
  const q=m.active(m.create());
  assert.equal(q.level,3);
  right(m,q,4000);
  right(m,q,4000);
  assert.equal(q.level,4);
  assert.deepEqual(q.pace,[]);
  right(m,q,4001);
  right(m,q,Number.POSITIVE_INFINITY);
  assert.equal(q.level,4);
  right(m,q,8000);
  assert.equal(q.level,5);
  for(let count=0;count<3;count++){
    const attempt=q.from;
    for(let i=0;i<7;i++)assert.equal(m.submit(q,attempt,10),false);
    assert.equal(q.phase,'play');
    assert.equal(q.history.length,5+count);
    assert.ok(m.submit(q,count===0?null:q.goal));
    assert.equal(m.submit(q,q.goal),false);
    m.next(q);
    assert.equal(q.level,count===0?5:4);
  }
});

test('Pitch, octave and required string are independent constraints. The chosen fingering carries forward',()=>{
  const m=makeChain(guitar,generator());
  const q=m.active(m.create());
  q.route=5;
  q.goal=m.index(4,0); // D3 below middle C
  const same=m.index(5,5),high=m.index(2,3);
  assert.ok(m.correct(q,same));
  assert.ok(!m.correct(q,high));
  q.route=6;
  assert.ok(!m.submit(q,same));
  assert.match(m.error(q),/音高对了.*4 弦/);
  q.route=5;
  assert.ok(!m.submit(q,high));
  assert.match(m.error(q),/级数对了.*低一个八度/);
  assert.ok(m.submit(q,same));
  assert.equal(q.history[0],false);
  assert.equal(q.weak[0].route,4);
  assert.equal(q.weak[0].delta,-12);
  m.next(q);
  assert.equal(q.from,same);
  assert.equal(q.home,m.index(3,5));
  for(let i=0;i<30&&!q.review;i++)right(m,q);
  assert.ok(q.review);
  assert.equal(interval(q),-12);
});

test('Missed moves return at another starting point after two other questions, then after 1, 3 and 7 days',()=>{
  let clock=1000;
  const m=makeChain(guitar,()=>0,()=>clock);
  let s=m.create(),q=m.active(s);
  const start=q.from,delta=interval(q),route=q.route;
  const thisMove=item=>item?.route===route && item.delta===delta;
  m.submit(q,null);
  assert.equal(q.phase,'show');
  assert.equal(q.history[0],false);
  m.next(q);
  for(let i=0;i<2;i++){
    assert.equal(q.review,null);
    right(m,q);
  }
  assert.equal(q.review.step,0);
  assert.notEqual(q.from,start);
  for(const [step,days] of [1,3,7].entries()){
    assert.equal(q.review.step,step);
    assert.equal(q.route,route);
    assert.equal(interval(q),delta);
    right(m,q);
    clock+=days*day-1;
    assert.equal(m.pending(q).some(thisMove),false);
    right(m,q);
    assert.equal(thisMove(q.review),false);
    clock+=1;
    s=m.resume(JSON.parse(JSON.stringify(s)));
    q=m.active(s);
    assert.equal(m.pending(q).filter(thisMove).length,1);
    for(let i=0;i<30&&!thisMove(q.review);i++)right(m,q);
    assert.ok(thisMove(q.review));
    assert.match(m.prompt(q),/隔天复习/);
  }
  assert.equal(q.review.step,3);
  right(m,q);
  assert.equal(q.weak.some(thisMove),false);
});

test('A ten-answer streak picks one considered answer for a transfer check without changing the key',()=>{
  let clock=0;
  const m=makeChain(guitar,generator(25),()=>clock);
  const s=m.create(),q=m.active(s);
  const delta=interval(q),source=q.from;
  right(m,q,5700);
  for(let i=1;i<10;i++)right(m,q,i===5?Infinity:1000);
  assert.equal(q.weak.length,1);
  assert.equal(q.weak[0].delta,delta);
  assert.equal(m.hits(q),10);
  assert.equal(m.questionNumber(q),11);
  assert.equal(q.home,source);
  clock+=day;
  const back=m.active(m.resume(s));
  for(let k=0;k<40&&!back.review;k++)right(m,back,3000);
  assert.equal(back.review.step,1);
  assert.equal(interval(back),delta);
  assert.notEqual(back.from,source);
  right(m,back,3000);
  assert.deepEqual(back.recall,[true]);
});

test('Failed recall returns to short spacing without duplicate records, including reload and manual level changes',()=>{
  let clock=0;
  const m=makeChain(guitar,()=>0,()=>clock);
  const s=m.create(),q=m.active(s);
  m.submit(q,q.from);
  m.shift(q,1);
  assert.equal(q.level,3);
  right(m,q);
  right(m,q);
  right(m,q);
  assert.ok(q.review);
  const next=m.resume(s);
  const r=m.active(next);
  assert.deepEqual(r,q);
  m.shift(r,1);
  assert.equal(r.weak.length,1);
  assert.equal(r.history.length,q.history.length);
  for(let i=0;i<100&&!q.review;i++)right(m,q);
  right(m,q);
  clock+=day;
  for(let i=0;i<100&&!q.review;i++)right(m,q);
  assert.equal(q.review.step,1);
  m.submit(q,null);
  assert.equal(q.weak.length,1);
  assert.equal(q.weak[0].step,0);
  assert.equal(q.weak[0].wait,2);
  assert.deepEqual(q.recall,[false]);
});

test('Practice switches and reloads preserve first tries and missed notes, with a single advance for a solved question',()=>{
  const m=makeChain(guitar,generator());
  const s=m.create(),q=m.active(s);
  m.shift(q,1);
  assert.equal(q.level,4);
  m.submit(q,q.from);
  m.select(s,'octave');
  const other=m.active(s);
  for(let i=0;i<35;i++)right(m,other,1);
  assert.equal(other.history.length,10);
  assert.equal(other.total,35);
  assert.equal(other.run,35);
  assert.equal(m.questionNumber(other),36);
  m.select(s,'auto');
  assert.equal(q.bad,q.from);
  const landing=q.goal;
  m.submit(q,landing);
  const resumed=m.active(m.resume(s));
  assert.equal(resumed.from,landing);
  assert.equal(resumed.phase,'play');
  assert.deepEqual(resumed.history,[false]);
  m.submit(resumed,null);
  assert.equal(m.active(m.resume({...s,tracks:{auto:resumed}})).phase,'show');
  for(const corrupt of [null,{}, {version:2,mode:'auto',tracks:{auto:{...q,home:999}}},
    {version:2,mode:'auto',tracks:{auto:{...q,weak:[null]}}}]){
    assert.equal(m.active(m.resume(corrupt)).level,3);
  }
});

test('The chain continues at the landing position, except for a fresh octave pair, over 1,200 questions per drill',()=>{
  let clock=123;
  const random=generator(571),m=makeChain(guitar,random,()=>clock);
  for(const mode of m.modes){
    const s=m.create();
    m.select(s,mode);
    const q=m.active(s);
    const routes=new Set(),registers=new Set();
    for(let k=0;k<1200;k++){
      const home=q.home,source=q.from,goal=q.goal;
      if(mode!=='auto')assert.equal(q.route,m.modes.indexOf(mode)-1);
      assert.equal(m.questionNumber(q),k+1);
      assert.equal(q.total,k);
      assert.equal(q.history.length,Math.min(k,10));
      assert.notEqual(pitch(source),pitch(goal));
      assert.ok(m.degree(home,goal).num);
      registers.add(m.degree(home,goal).octave);
      routes.add(q.route);
      const allowed=m.solutions(q);
      assert.ok(allowed.includes(goal));
      if(![4,5].includes(q.route)){
        assert.ok(allowed.every(i=>m.bands(q).some(b=>b.start<=i && i<=b.end)));
      }
      const picked=allowed[Math.floor(random()*allowed.length)];
      const strings=Math.abs(Math.floor(source/13)-Math.floor(picked/13));
      const frets=Math.abs(source%13-picked%13);
      assert.equal(pitch(goal),pitch(picked));
      if(q.route===0)assert.ok(strings===0 && frets>0 && frets<=2);
      if(q.route===1)assert.ok(strings===1 && frets===0);
      if(q.route===2)assert.ok(strings===1 && frets>0 && frets<=2);
      if(q.route===3)assert.ok(strings===2 && frets<=3);
      if(q.route===4)assert.equal(Math.abs(interval(q)),12);
      if(q.route===5)assert.notEqual(m.degree(home,picked).octave,m.degree(home,source).octave);
      if(q.route===6)assert.ok(strings>=2 && frets>=4 && allowed.length===1);
      if(k%150<8 || random()<.13)m.submit(q,source);
      const skip=k%23===0;
      assert.ok(m.submit(q,skip?null:picked,5000*random()));
      assert.equal(m.questionNumber(q),k+1);
      m.next(q);
      assert.equal(q.home,home);
      const newPair=mode==='octave' && k%71%2===1;
      assert.equal(m.newOctaveStart(q),newPair);
      if(newPair)assert.notEqual(pitch(q.from)%12,pitch(source)%12);
      else assert.equal(q.from,skip?goal:picked);
      assert.equal(m.questionNumber(q),k+2);
      if(k%71===70){
        const history=q.history.slice(),level=q.level,weak=structuredClone(q.weak);
        m.rekey(q);
        assert.notEqual((pitch(q.home)-pitch(home))%12,0);
        assert.equal(q.from,q.home);
        assert.equal(q.level,level);
        assert.equal(q.total,k+1);
        assert.deepEqual(q.history,history);
        assert.deepEqual(q.weak,weak);
      }
      if(k%17===0){
        clock+=day;
        assert.deepEqual(m.active(m.resume(s)),q);
      }
    }
    if(mode==='auto'){
      assert.equal(routes.size,7);
      assert.ok(registers.size>=5);
    }
  }
});

test('Fixed octave pairs rotate through every degree without changing the tonic or losing a saved landing',()=>{
  const m=makeChain(guitar,generator(315));
  const s=m.create();
  m.select(s,'octave');
  const home=m.active(s).home;
  const last=[];
  for(let n=0;n<70;n++){
    const q=m.active(s);
    assert.equal(q.total,n*2);
    assert.equal(q.home,home);
    assert.equal(m.newOctaveStart(q),n>0);
    const num=m.degree(home,q.from).num;
    assert.ok(num>=1 && num<=7 && !last.includes(num));
    if(n)assert.match(m.prompt(q),/新起音/);
    last.push(num);
    if(last.length===7)last.shift();
    const goal=m.solutions(q).at(-1);
    assert.equal(Math.abs(interval(q)),12);
    assert.ok(m.submit(q,goal,1500));
    m.next(q);
    assert.equal(q.from,goal);
    assert.equal(m.newOctaveStart(q),false);
    assert.equal(Math.abs(interval(q)),12);
    assert.equal(m.degree(home,q.goal).num,num);
    right(m,q);
    assert.deepEqual(m.resume(s),s);
  }
});

test('Auto avoids immediate reversals if another motion in the level is possible',()=>{
  const m=makeChain(guitar,generator(42));
  for(let level=1;level<=5;level++){
    const q=m.active(m.create());
    for(let i=0;i<400;i++){
      const previous=q.from;
      m.submit(q,q.goal);
      q.nextLevel=level;
      m.next(q);
      assert.notEqual(pitch(q.goal),pitch(previous));
      assert.ok(m.solutions(q).length);
    }
  }
});

test('Old partial rounds migrate without resetting the current prompt, mistakes, or delayed reviews',()=>{
  const m=makeChain(guitar,generator(88));
  const s=m.create(),q=m.active(s);
  right(m,q,1000);
  m.submit(q,null);
  m.next(q);
  m.submit(q,q.from);
  const saved=structuredClone(s);
  saved.version=2;
  delete saved.tracks.auto.total;
  saved.tracks.auto.last={score:8,focus:4};
  saved.tracks.auto.misses=[0,0,0,1,0,0,0];
  const migrated=m.resume(saved);
  assert.equal(migrated.version,3);
  assert.deepEqual(m.active(migrated),{...q,total:12});
  assert.equal(m.questionNumber(m.active(migrated)),13);
  assert.deepEqual(m.resume(migrated),migrated);
});

test('A three-octave jump with a unique fingering returns even without a new tonic',()=>{
  const m=makeChain(guitar,generator(17));
  const q=m.active(m.create());
  q.level=5;
  q.route=6;
  q.from=m.index(6,0);
  q.goal=m.index(1,12);
  m.submit(q,null);
  m.next(q);
  for(let n=0;n<30 && !q.review;n++)right(m,q,3500);
  assert.equal(q.review.delta,36);
  assert.equal(q.from,m.index(6,0));
  assert.equal(q.goal,m.index(1,12));
  assert.ok(q.total>=8);
});

test('The first answer drops out of the rolling score only after the eleventh answer',()=>{
  const m=makeChain(guitar,generator(87));
  const s=m.create(),q=m.active(s);
  m.submit(q,null);
  m.next(q);
  for(let i=0;i<9;i++)right(m,q);
  assert.equal(m.hits(q),9);
  assert.match(m.paceLabel(q),/90%/);
  const sameHome=q.home,land=q.goal;
  m.submit(q,land);
  const restored=m.active(m.resume(s));
  assert.equal(restored.home,sameHome);
  assert.equal(restored.from,land);
  assert.equal(m.questionNumber(restored),12);
  assert.match(m.paceLabel(restored),/100%.*连对 10/);
});
