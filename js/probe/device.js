// Abschnitt «Gerät und Speicher»: Installationsstatus, Version, dauerhafter Speicher, Teilen mit Dateien.

function zeile(tabelle, name, wert) {
  const tr = document.createElement('tr');
  const th = document.createElement('th');
  th.textContent = name;
  const td = document.createElement('td');
  td.textContent = wert;
  tr.append(th, td);
  tabelle.append(tr);
  return td;
}

function jaNein(wert) {
  return wert === null ? 'nicht unterstützt' : wert ? 'ja' : 'nein';
}

export const deviceSection = {
  id: 'geraet',
  titel: 'Gerät und Speicher',
  mount(el, ctx) {
    const ua = navigator.userAgent;
    const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    const istIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const iosVersion = /OS (\d+)[_.](\d+)/.exec(ua);
    const pdfDatei = new File([new Uint8Array([37, 80, 68, 70, 45])], 'probe.pdf', { type: 'application/pdf' });
    const kannTeilen = typeof navigator.canShare === 'function' ? navigator.canShare({ files: [pdfDatei] }) : null;
    const geraet = {
      standalone,
      userAgent: ua,
      maxTouchPoints: navigator.maxTouchPoints || 0,
      bildschirm: `${screen.width}x${screen.height}@${devicePixelRatio}`,
      ios: iosVersion ? `${iosVersion[1]}.${iosVersion[2]}` : null,
      online: navigator.onLine,
      serviceWorkerAktiv: Boolean(navigator.serviceWorker?.controller),
      canShareFiles: kannTeilen,
    };

    if (istIOS && !standalone) {
      const box = document.createElement('div');
      box.className = 'hinweisbox';
      const p = document.createElement('p');
      p.textContent = 'Sie sind im Browser. Für den Test bitte die installierte App öffnen.';
      box.append(p);
      el.append(box);
    }

    const tabelle = document.createElement('table');
    tabelle.className = 'werte';
    el.append(tabelle);
    const version = zeile(tabelle, 'Version', '…');
    zeile(tabelle, 'Als App installiert', jaNein(standalone));
    zeile(tabelle, 'iOS-Version', geraet.ios ?? 'nicht erkannt');
    zeile(tabelle, 'Bildschirm', geraet.bildschirm);
    zeile(tabelle, 'Mit Netz verbunden', jaNein(geraet.online));
    zeile(tabelle, 'Service Worker aktiv', jaNein(geraet.serviceWorkerAktiv));
    zeile(tabelle, 'Teilen mit Dateien möglich', jaNein(kannTeilen));
    const dauerhaft = zeile(tabelle, 'Dauerhafter Speicher', '…');
    const belegt = zeile(tabelle, 'Speicher belegt', '…');

    import('../version.js').then(
      (modul) => {
        version.textContent = modul.VERSION;
        ctx.report.set('geraet.version', modul.VERSION);
      },
      () => {
        version.textContent = 'unbekannt';
      },
    );

    const persistiert = navigator.storage?.persist ? navigator.storage.persist() : Promise.resolve(null);
    persistiert
      .then((gewaehrt) => {
        dauerhaft.textContent = gewaehrt === null ? 'nicht unterstützt' : gewaehrt ? 'gewährt' : 'nicht gewährt';
        ctx.report.set('geraet.persistiert', gewaehrt);
      })
      .catch(() => {
        dauerhaft.textContent = 'Anfrage fehlgeschlagen';
      });
    const schaetzung = navigator.storage?.estimate ? navigator.storage.estimate() : Promise.resolve(null);
    schaetzung
      .then((s) => {
        belegt.textContent = s ? `${Math.round(s.usage / 1024 / 1024)} MB von ${Math.round(s.quota / 1024 / 1024)} MB` : 'nicht unterstützt';
        ctx.report.set('geraet.speicher', s ? { nutzung: s.usage, kontingent: s.quota } : null);
      })
      .catch(() => {
        belegt.textContent = 'nicht lesbar';
      });

    ctx.report.set('geraet', { ...ctx.report.get().geraet, ...geraet, zeit: new Date().toISOString() });
  },
};
