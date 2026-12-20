(() => {
  const standalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  const button=document.createElement("button");
  button.type="button";
  button.className="pwa-install-button";
  button.textContent="↓ INSTALL RASH REFLEX";
  button.setAttribute("aria-label","Install Rash Reflex");
  Object.assign(button.style,{
    display:"flex",width:"100%",minHeight:"40px",alignItems:"center",
    justifyContent:"center",gap:"8px",margin:"16px 0 0",padding:"9px 12px",
    border:"1px solid rgba(215,255,69,.34)",borderRadius:"9px",
    background:"rgba(215,255,69,.055)",color:"#d7ff45",
    font:"800 9px/1.3 Manrope,system-ui,sans-serif",letterSpacing:".09em",
    cursor:"pointer",boxSizing:"border-box"
  });

  const help=document.createElement("div");
  help.setAttribute("role","status");
  help.setAttribute("aria-live","polite");
  Object.assign(help.style,{
    display:"none",margin:"9px 0 0",padding:"10px 11px",
    border:"1px solid rgba(215,255,69,.25)",borderRadius:"8px",
    background:"#121a17",color:"#dce6db",
    font:"500 11px/1.55 Manrope,system-ui,sans-serif",boxSizing:"border-box"
  });

  const mount=()=>{
    const note=document.querySelector(".identity-panel .privacy-note");
    if(note&&!button.isConnected){
      note.insertAdjacentElement("afterend",button);
      button.insertAdjacentElement("afterend",help);
    }else if(!button.isConnected&&document.body){
      Object.assign(button.style,{
        position:"fixed",right:"16px",bottom:"max(16px, env(safe-area-inset-bottom))",
        zIndex:"1000",width:"auto",margin:"0",padding:"11px 14px",
        boxShadow:"0 8px 28px rgba(0,0,0,.28)"
      });
      document.body.append(button,help);
    }
  };

  const showHelp=()=>{
    const isiOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||
      (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
    help.textContent=isiOS
      ?"On iPhone or iPad: open the Share menu in Safari, choose “Add to Home Screen”, then tap “Add”."
      :"Use your browser’s “Install app” option, usually in the address bar or browser menu (⋮).";
    help.style.display="block";
  };

  let deferredPrompt=null;
  mount();
  if(standalone())button.style.display="none";

  window.addEventListener("beforeinstallprompt",(event)=>{
    event.preventDefault();
    deferredPrompt=event;
  });
  window.addEventListener("appinstalled",()=>{
    deferredPrompt=null;
    button.style.display="none";
    help.style.display="none";
  });

  button.addEventListener("click",async()=>{
    if(!deferredPrompt){showHelp();return;}
    const promptEvent=deferredPrompt;
    deferredPrompt=null;
    help.style.display="none";
    try{
      await promptEvent.prompt();
      const choice=await promptEvent.userChoice;
      if(choice&&choice.outcome==="accepted")button.style.display="none";
    }catch{showHelp();}
  });
  button.addEventListener("mouseenter",()=>{
    button.style.background="rgba(215,255,69,.12)";
    button.style.borderColor="#d7ff45";
  });
  button.addEventListener("mouseleave",()=>{
    button.style.background="rgba(215,255,69,.055)";
    button.style.borderColor="rgba(215,255,69,.34)";
  });

  if("serviceWorker"in navigator&&(location.protocol==="https:"||location.hostname==="localhost")){
    window.addEventListener("load",()=>{
      navigator.serviceWorker.register("/sw.js",{scope:"/"}).catch((error)=>{
        console.warn("Rash Reflex PWA service worker registration failed:",error);
      });
    },{once:true});
  }
})();
