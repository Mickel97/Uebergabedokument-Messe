// Service Worker des Standübergabeprotokolls.
// Cache-first für die App-Hülle, damit die App in Messehallen ohne Netz läuft.
// Eine neue Version wartet, bis der Nutzer «Neu laden» tippt (Nachricht SKIP_WAITING).
// Der Block zwischen den Markern wird von tools/build_sw.py geschrieben.

/*PRECACHE-START*/
// Generiert von tools/build_sw.py, nicht von Hand ändern.
const CACHE = 'uebergabe-fee173de';
const FILES = [
  './',
  './assets/LICENSES.md',
  './assets/fonts/Inter-400.ttf',
  './assets/fonts/Inter-400.woff2',
  './assets/fonts/Inter-700.ttf',
  './assets/fonts/Inter-700.woff2',
  './assets/fonts/ReemKufi-700.ttf',
  './assets/fonts/ReemKufi-700.woff2',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/img/briefbogen.jpg',
  './assets/img/konturen.png',
  './assets/img/logo-weiss.png',
  './assets/img/logo.png',
  './assets/img/qr.svg',
  './css/app.css',
  './css/fonts.css',
  './css/form.css',
  './css/rahmen.css',
  './css/seitenleiste.css',
  './index.html',
  './js/abschluss.js',
  './js/aktionsmenue.js',
  './js/anzeige.js',
  './js/app.js',
  './js/austausch.js',
  './js/autosave.js',
  './js/bild.js',
  './js/db.js',
  './js/download.js',
  './js/errors.js',
  './js/form/abnahme.js',
  './js/form/blatt.js',
  './js/form/checkliste.js',
  './js/form/dom.js',
  './js/form/einweisung.js',
  './js/form/foto-blatt.js',
  './js/form/fotos.js',
  './js/form/index.js',
  './js/form/listen.js',
  './js/form/maengel.js',
  './js/form/mangel-dialog.js',
  './js/form/rahmen-regeln.js',
  './js/form/rahmen.js',
  './js/form/standdaten.js',
  './js/form/unterschriften.js',
  './js/form/versand.js',
  './js/format.js',
  './js/foto.js',
  './js/install-hint.js',
  './js/liste.js',
  './js/pdf/bausteine.js',
  './js/pdf/dokument.js',
  './js/pdf/erzeuge.js',
  './js/pdf/masse.js',
  './js/pdf/text.js',
  './js/protokoll.js',
  './js/schema.js',
  './js/signature.js',
  './js/sperre.js',
  './js/update.js',
  './js/versand.js',
  './js/version.js',
  './js/vorlage.js',
  './manifest.webmanifest',
  './robots.txt',
  './vendor/LICENSE-pdfmake.txt',
  './vendor/pdfmake.min.js',
];
/*PRECACHE-END*/

const PREFIX = 'uebergabe-';

// Antworten mit Weiterleitung lehnt Safari bei Navigationen ab, deshalb eine saubere Kopie ablegen.
async function ohneWeiterleitung(antwort) {
  if (!antwort.redirected) return antwort;
  const body = await antwort.blob();
  return new Response(body, { status: antwort.status, statusText: antwort.statusText, headers: antwort.headers });
}

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    FILES.map(async (url) => {
      // cache: 'reload' umgeht den HTTP-Cache (GitHub Pages: max-age=600), sonst landet der alte Stand im neuen Cache.
      const antwort = await fetch(new Request(url, { cache: 'reload' }));
      if (!antwort.ok) throw new Error(`Precache fehlgeschlagen: ${url} (${antwort.status})`);
      await cache.put(url, await ohneWeiterleitung(antwort));
    }),
  );
}

self.addEventListener('install', (event) => {
  // Kein skipWaiting: die neue Version wird erst auf Tipp des Nutzers aktiv.
  event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const namen = await caches.keys();
      await Promise.all(namen.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const anfrage = event.request;
  if (anfrage.method !== 'GET') return;
  const url = new URL(anfrage.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      // Nur im eigenen Cache suchen, damit eine wartende Version die laufende nicht vermischt.
      const cache = await caches.open(CACHE);
      const treffer = await cache.match(anfrage, { ignoreVary: true });
      if (treffer) return treffer;
      if (anfrage.mode === 'navigate') {
        const seite = (await cache.match('./index.html')) || (await cache.match('./'));
        if (seite) return seite;
      }
      return fetch(anfrage);
    })(),
  );
});
