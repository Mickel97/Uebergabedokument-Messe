// Update-Ablauf des Service Workers.
// Eine neue Version wird nie von selbst aktiv: Der neue Worker wartet, die App zeigt einen Hinweis,
// und erst der Tipp auf «Neu laden» schickt SKIP_WAITING und lädt nach controllerchange einmal neu.
// Beim allerersten Start (noch kein Controller) gibt es nichts zu aktualisieren, also keinen Hinweis.

export function createUpdater({ registration, serviceWorker, onUpdateAvailable, reload }) {
  const gemeldet = new WeakSet();
  const beobachtet = new WeakSet();
  let angefordert = false;
  let neugeladen = false;

  function melden(worker) {
    // Ohne Controller ist das die Erstinstallation, kein Update.
    if (!worker || !serviceWorker.controller || gemeldet.has(worker)) return;
    gemeldet.add(worker);
    onUpdateAvailable(worker);
  }

  function beobachten(worker) {
    if (!worker || beobachtet.has(worker)) return;
    beobachtet.add(worker);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') melden(worker);
    });
  }

  if (registration.waiting) melden(registration.waiting);
  beobachten(registration.installing);
  registration.addEventListener('updatefound', () => beobachten(registration.installing));

  serviceWorker.addEventListener('controllerchange', () => {
    // Nur neu laden, wenn der Nutzer es verlangt hat, und nur einmal.
    if (!angefordert || neugeladen) return;
    neugeladen = true;
    reload();
  });

  return {
    async checkNow() {
      try {
        await registration.update();
      } catch {
        // Offline oder Server nicht erreichbar: still weiter mit der vorhandenen Version.
      }
      if (registration.waiting) melden(registration.waiting);
      beobachten(registration.installing);
    },

    applyUpdate() {
      angefordert = true;
      const wartend = registration.waiting;
      if (wartend) {
        wartend.postMessage({ type: 'SKIP_WAITING' });
      } else if (!neugeladen) {
        // Der neue Worker ist schon aktiv (zum Beispiel über einen anderen Tab): einfach neu laden.
        neugeladen = true;
        reload();
      }
    },
  };
}
