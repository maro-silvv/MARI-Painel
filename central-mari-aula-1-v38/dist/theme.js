(() => {
  const key='central-mari-theme';
  const root=document.documentElement;
  try{
    if(localStorage.getItem(key)==='light')root.dataset.theme='light';
  }catch{}

  document.addEventListener('DOMContentLoaded',()=>{
    const toggle=document.getElementById('theme-toggle');
    const icon=toggle.querySelector('span');
    const update=()=>{
      const light=root.dataset.theme==='light';
      const label=light?'Ativar modo escuro':'Ativar modo claro';
      toggle.setAttribute('aria-label',label);
      toggle.title=label;
      icon.textContent=light?'☾':'☀';
    };
    toggle.addEventListener('click',()=>{
      root.dataset.theme=root.dataset.theme==='light'?'dark':'light';
      try{localStorage.setItem(key,root.dataset.theme);}catch{}
      update();
    });
    window.addEventListener('storage',event=>{
      if(event.key!==key&&event.key!==null)return;
      root.dataset.theme=event.newValue==='light'?'light':'dark';
      update();
    });
    update();
  });
})();
