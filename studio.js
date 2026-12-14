// The interface is deliberately independent of scoring and playback.
const studio=(()=>{
  const icons={
    grid:'M4 3h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM15 3h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1V4q0-1 1-1ZM4 14h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1v-5q0-1 1-1ZM15 14h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1v-5q0-1 1-1Z',
    chevron:'m6 9 6 6 6-6',
    close:'M5.5 5.5l13 13m0-13-13 13',
    sliders:'M3 7h6m4 0h8M3 17h10m4 0h4M9 4v6m8 4v6',
    bell:'M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7Zm5 10q2 3 4 0',
    quiet:'M4 4l16 16M5 10c0 5-2 5-2 7h13M9 4a7 7 0 0 1 10 6v4m-9 6q2 3 4 0',
    moon:'M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z',
    sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    chart:'M4 20V11h3v9H4Zm7 0V4h3v16h-3Zm7 0v-6h3v6h-3Z',
    notes:'M9 17.5a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0Zm0 0V6l11-2v11.5M9 10l11-2m0 7.5a3 2.5 0 1 1-6 0 3 2.5 0 0 1 6 0Z',
    layers:'M2.5 7 12 2l9.5 5L12 12 2.5 7Zm0 5 9.5 5 9.5-5M2.5 17l9.5 5 9.5-5',
    chord:'M5 3v18M12 3v18M19 3v18M3 5h18M3 13h18M5 7a2 2 0 1 1 0 4 2 2 0 1 1 0-4ZM12 15a2 2 0 1 1 0 4 2 2 0 1 1 0-4Z',
    neck:'M3 5h18v14H3zM8 5v14m8-14v14M3 10h18M3 14h18',
    strings:'M3 6h9m5 0h4M3 12h18M3 18h4m5 0h9M17 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM12 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
    steps:'M3 19h6v-5h6V9h6M4 10l7-7m-5 0h5v5',
    octave:'M16 8a4 3.5 0 1 1-8 0 4 3.5 0 0 1 8 0Zm1 8a5 4 0 1 1-10 0 5 4 0 0 1 10 0Zm3-13v4m-2-2h4',
    wave:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
    flame:'M12 2c1 6-7 8-7 13a7 7 0 1 0 14-1c0-2-1-4-2-5 0 2-1 3-2 3 1-4-1-8-3-10ZM10 21q-2-3 2-7 4 4 2 7',
    timer:'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM10 2h4m-2 0v4m6 2 2-2m-8 8 3-3',
    listen:'M11 5 6 9H3v6h3l5 4zM15 9a4.2 4.2 0 0 1 0 6m3-8a7 7 0 0 1 0 10',
    skip:'M6 5v14l10-7zM19 5v14',
    arrow:'M4 12h16m-6-6 6 6-6 6',
    edit:'M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM15 5l4 4',
    import:'M12 15V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5',
    play:'M6 4v16l14-8z',
    pause:'M8 5v14m8-14v14',
    rewind:'M5 5v14M19 5v14L9 12Z',
    metronome:'M9 3h5l5 18H4ZM11 17l9-15M4.8 17H18M15 8l3 2',
    book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14',
    lamp:'M8.5 16c0-3-3.5-3-3.5-8a7 7 0 0 1 14 0c0 5-3.5 5-3.5 8zM9 19h6m-5 3h4'
  };
  document.querySelectorAll('[data-icon]').forEach(el=>{
    el.setAttribute('aria-hidden','true');
    el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[el.dataset.icon]+'"/></svg>';
  });
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function question(){
    if(layout==='vertical' && window.scrollY>0)keepQuestionVisible();
    if(reduced.matches)return;
    const node=document.querySelector('#practice-view[data-active=solfege] #symbol') ||
      document.querySelector('#question:not([hidden]) #instruction') || document.getElementById('degree-instructions');
    node.animate([{opacity:.55,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],
      {duration:190,easing:'ease-out'});
  }
  function strike(string,fret){
    if(reduced.matches)return;
    const deck=document.getElementById('practice-view');
    const button=deck.querySelector('#question:not([hidden]) #listen');
    if(button)button.animate([{opacity:.5},{opacity:1}],{duration:260});
    // Don't give away the string or fret during an ear-only question.
    if(earMode() && !document.querySelector('#degree-result').textContent)return;
    for(const key of deck.querySelectorAll('.fret-key[data-string="'+string+'"][data-fret="'+fret+'"]')){
      if(!key.offsetWidth)continue;
      key.animate([{backgroundColor:'rgba(39,174,138,.28)'},{backgroundColor:'transparent'}],{duration:320});
    }
  }
  // Change only the visual grid. The same 78 buttons keep their focus,
  // note bindings, answer states, and positions throughout a rotation.
  const layoutKey='noteMatchNeckLayout';
  const html=document.documentElement;
  let layout='horizontal';
  try{ if(localStorage.getItem(layoutKey)==='vertical')layout='vertical'; }catch{}
  html.dataset.neck=layout;
  function setLayout(value){
    if(value===layout)return;
    layout=html.dataset.neck=value;
    for(const button of document.querySelectorAll('[data-neck-option]'))
      button.setAttribute('aria-pressed',button.dataset.neckOption===layout);
    try{ localStorage.setItem(layoutKey,layout); }catch{}
  }
  // A full portrait neck may be taller than the space above the answer keys.
  // If the next position is offscreen, bring just that part of the neck back.
  function keepQuestionVisible(){
    const deck=document.getElementById('practice-view');
    const board=deck.querySelector('#question:not([hidden]) #board:not([hidden]), #degree-practice:not([hidden]) #degree-board');
    if(!board || earMode())return;
    const prompt=board.closest('section').querySelector('.display');
    const margin=(getComputedStyle(prompt).position==='sticky'?prompt.offsetHeight:0)+12;
    const target=board.querySelector('.note.target, [data-degree-state=target]');
    const known=board.querySelector('.note.anchor, [data-degree-state=root]');
    const rect=node=>(node.closest('button')||node).getBoundingClientRect();
    const main=rect(target || known || board.querySelector('.fret-scroll'));
    let top=main.top, bottom=main.bottom;
    if(target && known){
      const anchor=rect(known);
      if(Math.max(bottom,anchor.bottom)-Math.min(top,anchor.top)<innerHeight-margin-16){
        top=Math.min(top,anchor.top);
        bottom=Math.max(bottom,anchor.bottom);
      }
    }
    const shift=top<margin?top-margin:target && bottom>innerHeight?bottom-innerHeight+12:0;
    if(shift)window.scrollBy({top:shift,behavior:reduced.matches?'instant':'smooth'});
  }
  function fretDirection(key){
    const horizontal={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};
    const vertical={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    return (layout==='vertical'?vertical:horizontal)[key];
  }
  function boardTools(focusPicker=false){
    const ranges=focusPicker?'<div class="caged-ranges lab-tabs" role="group" aria-label="显示范围">'+
      '<button type="button" data-scope="focus">当前把位</button><button type="button" data-scope="all">全指板</button></div>':
      '<div class="find-ranges" role="group" aria-label="显示品位">'+
      '<button type="button" data-find-range="all" aria-pressed="true">全指板</button>'+
      '<button type="button" data-find-range="low" aria-pressed="false">0–6 品</button>'+
      '<button type="button" data-find-range="high" aria-pressed="false">7–12 品</button></div>';
    return '<div class="board-tools">'+ranges+
      '<div class="layout-pick" role="group" aria-label="指板方向">'+
      '<button type="button" data-neck-option="horizontal" aria-pressed="'+(layout==='horizontal')+'">横排</button>'+
      '<button type="button" data-neck-option="vertical" aria-pressed="'+(layout==='vertical')+'">竖排</button></div></div>';
  }
  function fitPair(board,anchor,target){
    // Both marks must stay in view, including when a pair straddles the sixth fret.
    const range=fretRange(anchor);
    const zoom=board.dataset.range && board.dataset.range!=='all';
    setFindRange(board,zoom && range===fretRange(target)?range:'all');
  }
  function keyLabel(button,label){
    const parts=label.split(' / ');
    button.textContent=parts[0];
    if(parts.length===2){
      const second=document.createElement('span');
      second.className='equivalent';
      second.textContent=parts[1];
      button.setAttribute('aria-label',label);
      button.append(second);
    }
  }
  function fretLabel(note){
    if(note.textContent.length<3)return;
    const pieces=note.textContent.match(/^([A-Za-z]+|[♯♭][0-9])(.+)$/);
    if(!pieces)return;
    note.classList.add('long');
    const suffix=document.createElement('span');
    suffix.className='suffix';
    suffix.textContent=pieces[2];
    note.replaceChildren(pieces[1],suffix);
  }
  function showResult(button){
    if(button.getBoundingClientRect().bottom>window.innerHeight-8)
      button.scrollIntoView({block:'nearest',behavior:reduced.matches?'instant':'smooth'});
  }
  return {strike,question,keyLabel,fretLabel,boardTools,setLayout,fretDirection,fitPair,showResult};
})();
