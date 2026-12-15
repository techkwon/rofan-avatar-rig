// The countdown belongs to the UI, never the canvas being recorded.
export function countdown(){
  const root=document.getElementById('countIn'),number=document.getElementById('countNumber');
  const stop=document.getElementById('cancelCount'),ring=root.querySelector('circle+circle');
  let pending,timer,animation;
  function finish(ok=false){
    if(!pending)return;
    clearTimeout(timer);animation?.cancel();
    root.hidden=true;number.textContent='';
    const done=pending;pending=null;
    done(ok);
  }
  const cancel=()=>finish(false);
  stop.onclick=cancel;
  document.addEventListener('keydown',e=>{
    if(!pending||e.key!=='Escape')return;
    e.preventDefault();e.stopImmediatePropagation();cancel();
  },true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
  document.addEventListener('freeze',cancel);
  window.addEventListener('pagehide',cancel);
  function start(title){
    if(pending||document.hidden)return Promise.resolve(false);
    return new Promise(resolve=>{
      pending=resolve;
      document.getElementById('countTitle').textContent=title;
      root.hidden=false;stop.focus({preventScroll:true});
      function beat(n){
        if(n===0){finish(true);return}
        number.textContent=String(n);
        try{
          animation?.cancel();
          if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
            animation=ring.animate([{strokeDashoffset:0},{strokeDashoffset:100}],{duration:1000,easing:'linear'});
            number.animate([{opacity:.45,transform:'scale(1.17)'},{opacity:1,transform:'scale(1)'}],{duration:220});
          }
        }catch{ /* A missing animation API must not skip a beat. */ }
        timer=setTimeout(()=>beat(n-1),1000);
      }
      beat(3);
    });
  }
  return {start,cancel,get active(){return !!pending}};
}
