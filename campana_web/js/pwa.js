// Registro de la PWA y control de instalación.
(function(){
  let deferredPrompt = null;

  if('serviceWorker' in navigator && location.protocol !== 'file:'){
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    window.dispatchEvent(new CustomEvent('kv-installable'));
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    window.dispatchEvent(new CustomEvent('kv-installed'));
  });

  window.KV_PWA = {
    canInstall: () => !!deferredPrompt,
    isStandalone: () => {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone === true;
    },
    promptInstall: async () => {
      if(!deferredPrompt) return false;
      const prompt = deferredPrompt;
      deferredPrompt = null;
      try {
        const started = prompt.prompt();
        if(started && typeof started.then === 'function') await started;
        const result = await prompt.userChoice;
        return result && result.outcome === 'accepted';
      } catch(e){
        return false;
      }
    }
  };
})();
