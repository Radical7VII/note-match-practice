const setupTheme=(()=>{
  const themeKey='noteMatchTheme';
  const systemTheme=matchMedia('(prefers-color-scheme: dark)');
  let chosenTheme;
  try{
    const saved=localStorage.getItem(themeKey);
    if(saved==='light' || saved==='dark')chosenTheme=saved;
  }catch{}
  const activeTheme=()=>chosenTheme ?? (systemTheme.matches?'dark':'light');
  document.documentElement.dataset.theme=activeTheme();
  return function setupTheme(onChange=()=>{}){
    function renderTheme(){
      const theme=activeTheme();
      const dark=theme==='dark';
      document.documentElement.dataset.theme=theme;
      const button=document.querySelector('#theme-toggle');
      const label=dark?'切换到浅色模式':'切换到暗色模式';
      button.title=label;
      button.setAttribute('aria-label',label);
      document.querySelector('meta[name="theme-color"]').setAttribute('content',getComputedStyle(document.documentElement).getPropertyValue('--page').trim());
      onChange();
    }
    document.querySelector('#theme-toggle').onclick=()=>{
      chosenTheme=activeTheme()==='dark'?'light':'dark';
      try{localStorage.setItem(themeKey,chosenTheme);}catch{}
      renderTheme();
    };
    systemTheme.addEventListener('change',()=>{
      if(!chosenTheme)renderTheme();
    });
    window.addEventListener('storage',event=>{
      if(event.key!==themeKey && event.key!==null)return;
      chosenTheme=event.newValue==='light' || event.newValue==='dark'?event.newValue:undefined;
      renderTheme();
    });
    renderTheme();
  };
})();
