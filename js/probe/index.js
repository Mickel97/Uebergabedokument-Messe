// Technik-Probe: eine Seite mit Abschnitten, die zeigen, was das Gerät kann, und einem kopierbaren Testbericht.
// Wegwerfcode, wird in Phase 5 entfernt.
import { deviceSection } from './device.js';
import { createProbeDb } from './idb.js';
import { pdfSection } from './pdf-section.js';
import { fotosSection, kameraSection } from './photos-section.js';
import { createReport, ladeBericht, speichereBericht } from './report.js';

export const sections = [deviceSection, fotosSection, kameraSection, pdfSection];

function stile() {
  if (document.querySelector('link[data-probe]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('../../css/probe.css', import.meta.url).href;
  link.dataset.probe = '';
  document.head.append(link);
}

function berichtBlock(report) {
  const block = document.createElement('section');
  block.className = 'blatt probe-abschnitt';
  const titel = document.createElement('h2');
  titel.textContent = 'Testbericht';
  const hinweis = document.createElement('p');
  hinweis.textContent = 'Der Bericht bleibt auch nach einem Neustart der App erhalten. Kopieren Sie ihn am Ende und fügen Sie ihn in die Nachricht an den Entwickler ein.';
  const knopf = document.createElement('button');
  knopf.type = 'button';
  knopf.className = 'primary';
  knopf.textContent = 'Testbericht kopieren';
  const status = document.createElement('p');
  status.className = 'status';
  status.setAttribute('role', 'status');
  const text = document.createElement('textarea');
  text.id = 'bericht-text';
  text.readOnly = true;
  text.rows = 10;
  text.hidden = true;
  knopf.addEventListener('click', async () => {
    const json = JSON.stringify(report.get(), null, 2);
    text.value = json;
    text.hidden = false;
    try {
      await navigator.clipboard.writeText(json);
      status.textContent = 'Testbericht kopiert.';
    } catch {
      text.select();
      status.textContent = 'Das Kopieren ging nicht. Bitte den Text unten markieren und kopieren.';
    }
  });
  const zuruecksetzen = document.createElement('button');
  zuruecksetzen.type = 'button';
  zuruecksetzen.className = 'ghost';
  zuruecksetzen.textContent = 'Bericht zurücksetzen';
  zuruecksetzen.addEventListener('click', () => {
    report.reset(['geraet']);
    text.value = '';
    text.hidden = true;
    status.textContent = 'Bericht zurückgesetzt. Die Gerätedaten bleiben.';
  });
  const zeile = document.createElement('div');
  zeile.className = 'knopfzeile';
  zeile.append(knopf, zuruecksetzen);
  block.append(titel, hinweis, zeile, status, text);
  return block;
}

export function mountProbe(el) {
  stile();
  const report = createReport(ladeBericht(), { onChange: (r) => speichereBericht(r) });
  const ctx = { report, db: createProbeDb(), assetUrl: (pfad) => new URL(pfad, document.baseURI).href };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') speichereBericht(report);
  });

  const kopf = document.createElement('div');
  kopf.className = 'blatt';
  const h = document.createElement('h1');
  h.textContent = 'Technik-Probe';
  const p = document.createElement('p');
  p.className = 'sub';
  p.textContent = 'Diese Seite prüft Kamera, Speicher, PDF und Teilen auf Ihrem Gerät.';
  kopf.append(h, p);
  el.append(kopf);

  for (const s of sections) {
    const abschnitt = document.createElement('section');
    abschnitt.className = 'blatt probe-abschnitt';
    abschnitt.id = `probe-${s.id}`;
    const titel = document.createElement('h2');
    titel.textContent = s.titel;
    const koerper = document.createElement('div');
    abschnitt.append(titel, koerper);
    el.append(abschnitt);
    s.mount(koerper, ctx);
  }
  el.append(berichtBlock(report));
}
