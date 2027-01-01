// Keep the curtain optional. Deep links, history, and motion preferences win.
export function setupWelcome(root: HTMLElement) {
  const find = <T extends HTMLElement=HTMLElement>(selector:string) => root.querySelector<T>(selector)!;
  const html = document.documentElement;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const skip = find<HTMLButtonElement>(".arrival-skip");
  const arrival = find(".arrival"), seal = find(".arrival-seal");
  const curtain = find(".arrival-paper"), badge = document.querySelector<HTMLElement>(".signature")!;
  const controller = new AbortController();
  const {signal} = controller;
  let running: AbortController | undefined;
  const stop = () => { running?.abort(); };
  const syncMotion = () => {
    if(reduced.matches) stop();
    if(reduced.matches) delete html.dataset.arriving;
  };
  syncMotion();
  reduced.addEventListener("change",syncMotion,{signal});
  function play() {
    stop();
    if(reduced.matches || !seal.animate || !badge) { delete html.dataset.arriving; return; }
    const local = running = new AbortController();
    const scope = local.signal;
    const jobs:Animation[]=[];
    const surface = document.querySelector<HTMLElement>(".exhibition")!;
    const before = surface.inert;
    const safeEnd = window.setTimeout(stop, 4600);
    scope.addEventListener("abort",()=>{
      clearTimeout(safeEnd);
      delete html.dataset.arriving;
      arrival.classList.remove("in-motion");
      surface.inert=before;
      jobs.forEach(anim=>anim.cancel());
      running=undefined;
    },{once:true});
    try {
      html.dataset.arriving="yes";
      surface.inert=true;
      skip.addEventListener("click",stop,{signal:scope});
      arrival.addEventListener("click",stop,{signal:scope});
      window.addEventListener("keydown",e=>{
        if(e.key==="Escape" || e.key==="Tab") stop();
      },{signal:scope});
      window.addEventListener("pagehide",stop,{signal:scope});
      window.addEventListener("popstate",stop,{signal:scope});
      window.addEventListener("wheel",stop,{signal:scope,passive:true});
      const smooth="cubic-bezier(.22,.68,.23,1)";
      const animate = (el:Element,frames:Keyframe[],duration:number,delay=0,easing=smooth,iterations=1) => {
        const anim=el.animate(frames,{duration:duration,delay:delay,easing,iterations,fill:"both"});
        jobs.push(anim);
        return anim;
      };
      animate(find(".orbit i"),[{transform:"rotate(-110deg)"},{transform:"rotate(250deg)"}],970,0,"linear",Infinity);
      animate(find(".orbit"),[{opacity:0},{opacity:1}],310);
      animate(find(".halo"),[{transform:"scale(.65) rotate(-22deg)",opacity:0},{transform:"scale(1) rotate(0)",opacity:1}],1250,120);
      const opening:Record<string,[number,number,number,number]> = {
        heart:[0,.38,.46,0],top:[0,.45,.54,85],high:[23,.27,.52,150],
        inner:[40,.22,.45,212],wing:[60,.24,.46,280],side:[85,.2,.35,364],
        base:[110,.15,.42,413],root:[0,.18,.18,320],
      };
      for(const part of root.querySelectorAll<SVGGElement>("[data-petal]")){
        const key=part.dataset.petal!;
        const [degrees,width,height,delay]=opening[key.replace(/[LR]$/,"")];
        const turn=degrees*(key.endsWith("R")?-1:1);
        animate(part,[
          {opacity:0,transform:"rotate("+turn+"deg) scale("+width+","+height+")"},
          {opacity:1,offset:.21},
          {transform:"rotate("+(-turn*.027)+"deg) scale(1.015,1.012)",offset:.78},
          {opacity:1,transform:"rotate(0) scale(1)"}
        ],key==="heart"?595:825,delay,"cubic-bezier(.29,.04,.19,1)");
      }
      animate(find("[data-crest]"),[{opacity:0,transform:"translateY(28px)"},{opacity:1,transform:"translateY(0)"}],395,175);
      animate(find("[data-lettering]"),[{opacity:0,transform:"translateY(27px)"},{opacity:1,transform:"translateY(0)"}],490,748);
      const ready=()=>{
        const lead=document.querySelector<HTMLImageElement>(".frontispiece img");
        const logo=badge.querySelector("img");
        return (lead?.complete || document.querySelector(".blank:not(.pending-page),.image-failure")) && logo?.complete;
      };
      arrival.classList.add("in-motion");
      const start=performance.now();
      function reveal() {
        if(scope.aborted)return;
        if(!ready() && performance.now()-start<2900){
          window.setTimeout(reveal,65);
          return;
        }
        const from=seal.getBoundingClientRect(),to=badge.querySelector("img")!.getBoundingClientRect();
        const x=to.left+to.width/2-(from.left+from.width/2);
        const y=to.top+to.height/2-(from.top+from.height/2);
        const target="translate("+x+"px,"+y+"px) scale("+to.height/from.height+")";
        animate(find(".halo"),[{opacity:1},{opacity:0}],235);
        animate(find(".orbit"),[{opacity:1},{opacity:0}],155);
        animate(skip,[{opacity:1},{opacity:0}],145);
        animate(curtain,[{opacity:1},{opacity:0}],550,72,"cubic-bezier(.55,0,.34,1)");
        animate(badge,[{opacity:0},{opacity:1}],160,558,"linear");
        animate(seal,[
          {transform:"translate(0,0) scale(1)",opacity:1},
          {transform:target,opacity:1,offset:.83},
          {transform:target,opacity:0}
        ],738,0,"cubic-bezier(.6,.01,.21,1)").onfinish=()=>local.abort();
      }
      window.setTimeout(reveal,1430);
    } catch { local.abort(); }
  }
  if(html.dataset.arriving && !reduced.matches) {
    play();
    // Strict mode can mount, clean up and immediately mount again in development.
    queueMicrotask(()=>{if(!signal.aborted)try { sessionStorage.setItem("studio-welcome-jan","seen"); } catch {}});
  }
  return ()=>{
    const wasActive=!!running;
    stop();controller.abort();
    if(wasActive && root.isConnected) html.dataset.arriving="yes";
  };
}
