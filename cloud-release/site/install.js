addEventListener('beforeinstallprompt',event=>{event.preventDefault();window.afPrompt=event;dispatchEvent(new Event('afinstall'))})
 addEventListener('appinstalled',()=>{window.afPrompt=null;window.afInstalled=true;dispatchEvent(new Event('afinstall'))})
 try{const start=localStorage.getItem('af-launch')
 if(!location.hash&&/^#t=[a-f0-9-]{36}$/.test(start)&&(navigator.standalone||matchMedia('(display-mode: standalone)').matches))history.replaceState(null,'',start)}catch{}
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>console.warn('Offline installation unavailable'))