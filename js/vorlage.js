// Leere Druckvorlage: entsteht aus derselben Quelle wie das ausgefüllte PDF (js/pdf), auf dem Gerät und ohne Netz.
// Zwei Schritte wie beim PDF eines Protokolls: erst erstellen, danach als eigener Tipp teilen oder laden
// (share() braucht eine frische Nutzeraktion, das PDF muss dann schon fertig sein).
import { herunterladen } from './download.js';
import { describeError } from './errors.js';
import { el } from './form/dom.js';
import { formatBytes } from './format.js';
import { APP_TEXTE } from './schema.js';
import { shareOrDownload } from './versand.js';

export const VORLAGE_DATEINAME = 'Standuebergabeprotokoll_EVENOMENT_leer.pdf';

const assetUrl = (pfad) => new URL(`../${pfad}`, import.meta.url).href;

// Prüfhaken für Tests: globalThis.__uebergabeTest.erzeugeVorlagePdf ersetzt die PDF-Erzeugung.
async function ladeErzeuger() {
  const ersatz = globalThis.__uebergabeTest?.erzeugeVorlagePdf;
  if (ersatz) return ersatz;
  return (await import('./pdf/erzeuge.js')).erzeugeVorlagePdf;
}

// Baut den Block mit Hinweis, «Leere Druckvorlage», Status, Fehler und (nach dem Erstellen) «Teilen» und «PDF herunterladen».
export function baueVorlage() {
  let datei = null;
  let laeuft = false;
  let teilenLaeuft = false;

  const erstellen = el('button', { type: 'button', id: 'vorlage', class: 'ghost', text: APP_TEXTE.knopfVorlage });
  const status = el('p', { id: 'vorlage-status', class: 'status', role: 'status' });
  const fehler = el('p', { id: 'vorlage-fehler', class: 'speicherfehler', role: 'alert', hidden: true });
  const info = el('p', { id: 'vorlage-info' });
  const teilen = el('button', { type: 'button', id: 'vorlage-teilen', class: 'primary', text: APP_TEXTE.knopfTeilen });
  const laden = el('button', { type: 'button', id: 'vorlage-laden', text: APP_TEXTE.knopfPdfHerunterladen });
  const karte = el('div', { id: 'vorlage-karte', class: 'pdfkarte', hidden: true }, info, el('div', { class: 'knopfzeile' }, teilen, laden));
  const element = el(
    'div',
    { class: 'vorlage' },
    el('p', { class: 'hint', text: APP_TEXTE.vorlageHinweis }),
    el('div', { class: 'knopfzeile' }, erstellen),
    status,
    fehler,
    karte,
  );

  erstellen.addEventListener('click', async () => {
    if (laeuft) return;
    laeuft = true;
    erstellen.disabled = true;
    fehler.hidden = true;
    karte.hidden = true;
    datei = null;
    status.textContent = APP_TEXTE.pdfWirdErstellt;
    try {
      const erzeuge = await ladeErzeuger();
      const r = await erzeuge({ assetUrl, jetzt: new Date() });
      datei = new File([r.blob], VORLAGE_DATEINAME, { type: 'application/pdf' });
      info.textContent = APP_TEXTE.pdfErstellt.replace('{gr}', formatBytes(r.bytes)).replace('{n}', String(r.seiten));
      karte.hidden = false;
      status.textContent = APP_TEXTE.vorlageBereit;
    } catch (e) {
      status.textContent = '';
      fehler.textContent = APP_TEXTE.vorlageFehler.replace('{grund}', describeError(e));
      fehler.hidden = false;
    } finally {
      laeuft = false;
      erstellen.disabled = false;
    }
  });

  teilen.addEventListener('click', async () => {
    if (!datei || teilenLaeuft) return;
    teilenLaeuft = true;
    fehler.hidden = true;
    try {
      const res = await shareOrDownload({ file: datei, title: APP_TEXTE.knopfVorlage, nav: navigator, download: herunterladen });
      status.textContent = { shared: APP_TEXTE.teilenOk, cancelled: APP_TEXTE.teilenAbgebrochen, downloaded: APP_TEXTE.teilenNichtMoeglich }[res];
    } catch (e) {
      fehler.textContent = describeError(e);
      fehler.hidden = false;
    } finally {
      teilenLaeuft = false;
    }
  });

  laden.addEventListener('click', () => {
    if (!datei) return;
    try {
      herunterladen(datei);
      status.textContent = APP_TEXTE.pdfHeruntergeladen;
    } catch (e) {
      fehler.textContent = describeError(e);
      fehler.hidden = false;
    }
  });

  return element;
}

// Eigene Ansicht für das Menü (#vorlage)
export function mountVorlage(host) {
  host.append(el('div', { class: 'blatt' }, el('h1', { text: APP_TEXTE.knopfVorlage }), baueVorlage()));
}
