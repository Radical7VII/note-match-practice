/* Standard tuning. All fingerings and string arrays run from the low sixth
   string to the high first string. A null fret means "do not play". */
const guitarModel=(()=>{
  const keys=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
  const tuning=[null,64,59,55,50,45,40];
  const steps=[0,2,4,5,7,9,11];
  const pc=n=>((n%12)+12)%12;
  const id=p=>p.string+':'+p.fret;
  const location=(string,fret)=>({string,fret,midi:tuning[string]+fret});
  const positions=(first,last)=>Array.from({length:last-first+1},(_,i)=>first+i);
  const neck=positions(1,6).flatMap(string=>positions(0,12).map(fret=>location(string,fret)));
  // A pitch-class search accepts unisons. An octave search excludes every
  // fingering of the original pitch, including those on other strings.
  function matchingPositions(midi,octavesOnly=false){
    return neck.filter(p=>pc(p.midi-midi)===0 && (!octavesOnly || p.midi!==midi));
  }
  const read=digits=>[...digits].map(x=>x==='x'?null:Number(x));
  const shapes=[
    ['C',0,'x32010',0],['A',9,'x02220',-1],['G',7,'320003',0],
    ['E',4,'022100',-1],['D',2,'xx0232',-1]
  ];
  function degree(p,key){
    const distance=p.midi-(48+key);
    return {number:steps.indexOf(pc(distance))+1,octave:Math.floor(distance/12)};
  }
  function shapeAt(key,[name,open,grip,reach],base){
    const chord=read(grip).flatMap((n,i)=>n===null?[]:[location(6-i,base+n)]);
    const roots=chord.filter(p=>pc(p.midi)===key);
    const end=Math.max(...chord.map(p=>p.fret));
    const start=Math.max(0,base+reach);
    const scale=positions(start,end).flatMap(f=>positions(1,6).map(s=>location(s,f)))
      .filter(p=>degree(p,key).number);
    return {name,base,end,start,chord,roots,scale};
  }
  function cycle(key){
    // Transposing each open shape keeps the shared roots in physical order.
    // Repeat the first grip one octave higher for the last connection.
    const five=shapes.map(shape=>shapeAt(key,shape,pc(key-shape[1]))).sort((a,b)=>a.base-b.base);
    const first=five[0];
    return [...five,shapeAt(key,shapes.find(s=>s[0]===first.name),first.base+12)];
  }
  const shared=(a,b)=>a.roots.filter(p=>b.roots.some(q=>id(q)===id(p)));
  const openChords=[
    // Name, strings, suggested fingers, chord tones in root order.
    ['C','x32010','x32010','C E G'],['A','x02220','x01230','A C♯ E'],
    ['G','320003','210003','G B D'],['E','022100','023100','E G♯ B'],
    ['D','xx0232','xx0132','D F♯ A'],['Am','x02210','x02310','A C E'],
    ['Em','022000','023000','E G B'],['Dm','xx0231','xx0231','D F A']
  ];
  const sevenths=[
    ['A7','x02020','x01020','A C♯ E G'],['B7','x21202','x21304','B D♯ F♯ A'],
    ['C7','x32310','x32410','C E G B♭'],['D7','xx0212','xx0213','D F♯ A C'],
    ['E7','020100','020100','E G♯ B D'],['G7','320001','320001','G B D F']
  ];
  const barres=[
    ['F','133211','134211','F A C'],['Fm','133111','134111','F A♭ C'],
    ['Bm','x24432','x13421','B D F♯'],['B♭','x13331','x12341','B♭ D F']
  ];
  const groups=['常用开放','属七和弦','横按和弦'];
  const chords=[openChords,sevenths,barres].flatMap((items,group)=>items.map(([name,grip,digits,tones])=>{
    const frets=read(grip), fingers=read(digits);
    const notes=frets.flatMap((f,i)=>f===null?[]:[location(6-i,f)]);
    const quality=name.endsWith('m')?'小三和弦':name.endsWith('7')?'属七和弦':'大三和弦';
    const formula=name.endsWith('m')?'1 ♭3 5':name.endsWith('7')?'1 3 5 ♭7':'1 3 5';
    const tonic=keys.indexOf(name.replace(/[m7]$/,''));
    const intervals=name.endsWith('m')?[0,3,7]:name.endsWith('7')?[0,4,7,10]:[0,4,7];
    const spelling=tones.split(' ');
    const voices=frets.map((f,i)=>f===null?'×':spelling[intervals.indexOf(pc(tuning[6-i]+f-tonic))]);
    const omitted=spelling.filter(tone=>!voices.includes(tone));
    // Only link a diagram when the playable strings AND frets match a
    // complete major shape. A minor or seventh chord must keep its quality.
    const shape=cycle(tonic).slice(0,5).find(s=>s.chord.map(id).join()===notes.map(id).join());
    const bridge=shape?{key:tonic,name:shape.name}:null;
    return {name,grip,frets,fingers,tones,notes,group,quality,formula,voices,omitted,bridge};
  }));
  return {keys,steps,tuning,pc,id,location,positions,neck,matchingPositions,degree,cycle,shared,groups,chords};
})();
// Also usable by the dependency-free music theory checks in _tests.
if(typeof module!=='undefined'&&module.exports)module.exports=guitarModel;
