const test=require('node:test');
const assert=require('node:assert/strict');
const {chords,cycle,id,shared,degree}=require('../guitar-model.js');
const tuning=[null,64,59,55,50,45,40];
const unique=notes=>[...new Set(notes)].sort((a,b)=>a-b);

test('Full-board note and octave searches agree on all 78 roots except for exact unisons',()=>{
  const {neck,matchingPositions}=require('../guitar-model.js');
  assert.equal(neck.length,78);
  for(const root of neck){
    const midi=tuning[root.string]+root.fret;
    const matches=matchingPositions(midi);
    const octaves=matchingPositions(midi,true);
    assert.ok(octaves.length>0);
    assert.deepEqual(matches,matchingPositions(midi%12));
    for(const [i,p] of neck.entries()){
      const delta=tuning[1+Math.floor(i/13)]+i%13-midi;
      assert.equal(matches.includes(p),delta%12===0);
      assert.equal(octaves.includes(p),[12,24,36].includes(Math.abs(delta)));
    }
  }
  assert.ok(matchingPositions(40,true).some(p=>p.string===1 && p.fret===12));
  assert.ok(!matchingPositions(64,true).some(p=>p.string===2 && p.fret===5));
});
const classes=(notes,tonic)=>unique(notes.map(p=>(tuning[p.string]+p.fret-tonic+12)%12));
const pitch=name=>({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[name[0]]+(name[1]==='♯'?1:name[1]==='♭'?-1:0);

test('All five major chord shapes transpose and share physical root positions',()=>{
  const rootStrings={C:[5,2],A:[5,3],G:[6,3,1],E:[6,4,1],D:[4,2]};
  const links={C:[5],A:[3],G:[6,1],E:[4],D:[2]};
  for(let key=0;key<12;key++){
    const route=cycle(key);
    assert.equal(route.length,6);
    assert.equal(route[5].name,route[0].name);
    assert.equal(route[5].base-route[0].base,12);
    assert.equal(new Set(route.slice(0,5).map(s=>s.name)).size,5);
    for(const [i,s] of route.entries()){
      assert.ok(s.base>=0&&s.end<=16);
      assert.deepEqual(classes(s.chord,key),[0,4,7]);
      assert.deepEqual(s.roots.map(p=>p.string),rootStrings[s.name]);
      assert.deepEqual(classes(s.roots,key),[0]);
      if(i<5){
        const other=route[i+1];
        assert.ok(other.base>s.base);
        assert.deepEqual(shared(s,other).map(p=>p.string),links[s.name]);
        assert.deepEqual(shared(s,other).map(id),shared(other,s).map(id));
      }
    }
  }
});

test('Position exercises have one answer for the requested degree on the specified string',()=>{
  for(let key=0;key<12;key++){
    for(const s of cycle(key)){
      const expected=[0,2,4,5,7,9,11];
      assert.deepEqual(classes(s.scale,key),expected);
      const seen=new Set();
      for(const p of s.scale){
        const {number,octave}=degree(p,key);
        assert.equal(p.midi,48+key+expected[number-1]+12*octave);
        const q=p.string+':'+number;
        assert.ok(!seen.has(q),q);
        seen.add(q);
      }
      const notes=s.scale.map(id);
      assert.ok(s.chord.every(p=>notes.includes(id(p))));
    }
  }
});

test('The displayed strings, chord spelling, finger and quality agree',()=>{
  assert.equal(new Set(chords.map(c=>c.name)).size,chords.length);
  for(const c of chords){
    const tonic=pitch(c.name);
    const expected=c.name.endsWith('m')?[0,3,7]:c.name.endsWith('7')?[0,4,7,10]:[0,4,7];
    // Common open C7 (x32310) omits the fifth but retains both guide tones.
    assert.deepEqual(classes(c.notes,tonic),c.name==='C7'?[0,4,10]:expected,c.name);
    assert.deepEqual(c.omitted,c.name==='C7'?['G']:[]);
    assert.deepEqual(c.voices.filter(t=>t!=='×').map(pitch),c.notes.map(p=>p.midi%12));
    assert.deepEqual(c.tones.split(' ').map(t=>(pitch(t)+12-tonic)%12),expected,c.name);
    assert.equal(c.frets.length,6);
    assert.equal(c.fingers.length,6);
    const fretted=new Map();
    for(const [i,fret] of c.frets.entries()){
      const finger=c.fingers[i];
      if(!fret){assert.equal(finger,fret);continue;}
      assert.ok(finger>=1&&finger<=4&&fret<=4);
      if(fretted.has(finger))assert.equal(fretted.get(finger),fret);
      fretted.set(finger,fret);
    }
  }
});

test('Only exact matches to major shapes offer a shortcut from the chord dictionary',()=>{
  const links=chords.filter(c=>c.bridge);
  assert.deepEqual(links.map(c=>c.name),['C','A','G','E','D','F','B♭']);
  for(const c of links){
    const s=cycle(c.bridge.key).find(p=>p.name===c.bridge.name);
    assert.deepEqual(s.chord,c.notes,c.name);
  }
});
