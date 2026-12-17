// Abschnitt «PDF und Teilen»: Muster-PDF erstellen, danach als eigener Tipp teilen, herunterladen oder Mailtext öffnen.
import { describeError } from '../errors.js';
import { createProbePdf, datumText } from './pdf.js';
import { formatBytes } from './photos.js';
import { speichereBericht } from './report.js';
import { mailtoUrl, probeMail, shareOrDownload, teilenText } from './share.js';

let pdfmakeLaden = null;

// pdfmake (rund 900 KB) erst bei Bedarf laden, nicht beim Start der App
function ladePdfmake() {
  if (globalThis.pdfMake) return Promise.resolve(globalThis.pdfMake);
  pdfmakeLaden ??= new Promise((ok, fehl) => {
    const skript = document.createElement('script');
    skript.src = new URL('../../vendor/pdfmake.min.js', import.meta.url).href;
    skript.onload = () => (globalThis.pdfMake ? ok(globalThis.pdfMake) : fehl(new Error('pdfmake nicht verfügbar')));
    skript.onerror = () => {
      pdfmakeLaden = null;
      skript.remove();
      fehl(new Error('pdfmake konnte nicht geladen werden'));
    };
    document.head.append(skript);
  });
  return pdfmakeLaden;
}

function knopf(text, klasse = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  if (klasse) b.className = klasse;
  return b;
}

function dateiname(zeit) {
  const z = (n) => String(n).padStart(2, '0');
  return `${String(zeit.getFullYear()).slice(2)}${z(zeit.getMonth() + 1)}${z(zeit.getDate())}_Probemesse-2027_Muster-AG_Übergabeprotokoll.pdf`;
}

function herunterladen(datei) {
  const url = URL.createObjectURL(datei);
  const a = document.createElement('a');
  a.href = url;
  // Chromium (zumindest headless) verwirft einen download-Namen mit Umlaut und speichert als «download» ohne Endung
  a.download = datei.name.replace(/Ü/g, 'Ue').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/ä/g, 'ae').replace(/Ö/g, 'Oe').replace(/ö/g, 'oe');
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const pdfSection = {
  id: 'pdf',
  titel: 'PDF und Teilen',
  mount(el, ctx) {
    const hinweis = document.createElement('p');
    hinweis.textContent = 'Erstellt ein Muster-PDF mit Briefbogen, Schriften, den gespeicherten Testbildern und einer Unterschrift.';
    const hinweis2 = document.createElement('p');
    hinweis2.textContent = 'Tippen Sie zuerst auf «PDF erstellen». Danach können Sie das PDF teilen.';

    const feldLabel = document.createElement('label');
    feldLabel.htmlFor = 'pdf-name';
    feldLabel.textContent = 'Name für die Probe';
    const feld = document.createElement('input');
    feld.type = 'text';
    feld.id = 'pdf-name';
    feld.autocomplete = 'off';
    const feldHinweis = document.createElement('p');
    feldHinweis.className = 'status';
    feldHinweis.textContent = 'Leer lassen für den Musternamen.';

    const zeile = document.createElement('div');
    zeile.className = 'knopfzeile';
    const erstellen = knopf('PDF erstellen', 'primary');
    const teilen = knopf('Teilen');
    const laden = knopf('PDF herunterladen');
    teilen.disabled = true;
    laden.disabled = true;
    zeile.append(erstellen, teilen, laden);

    const mailZeile = document.createElement('div');
    mailZeile.className = 'knopfzeile';
    const mail = knopf('Mail mit Text öffnen', 'ghost');
    mail.id = 'pdf-mail';
    mailZeile.append(mail);
    const mailHinweis = document.createElement('p');
    mailHinweis.className = 'status';
    mailHinweis.textContent = 'Der Anhang muss von Hand angefügt werden.';

    const status = document.createElement('p');
    status.id = 'pdf-status';
    status.className = 'status';
    status.setAttribute('role', 'status');
    const ergebnis = document.createElement('div');
    ergebnis.id = 'pdf-ergebnis';
    ergebnis.hidden = true;
    const fehler = document.createElement('p');
    fehler.id = 'pdf-fehler';
    fehler.setAttribute('role', 'alert');
    fehler.hidden = true;

    el.append(hinweis, hinweis2, feldLabel, feld, feldHinweis, zeile, status, ergebnis, fehler, mailZeile, mailHinweis);

    const { subject, body } = probeMail({ datum: datumText(new Date()) });
    mail.dataset.href = mailtoUrl('', subject, body);
    let datei = null;

    const zeigeFehler = (e) => {
      fehler.textContent = describeError(e);
      fehler.hidden = false;
    };

    erstellen.addEventListener('click', async () => {
      erstellen.disabled = true;
      teilen.disabled = true;
      laden.disabled = true;
      fehler.hidden = true;
      status.textContent = 'PDF wird erstellt.';
      try {
        const pdfMake = await ladePdfmake();
        const zeit = new Date();
        const r = await createProbePdf({ ...ctx, pdfMake, name: feld.value.trim(), zeit });
        datei = new File([r.blob], dateiname(zeit), { type: 'application/pdf' });
        ergebnis.dataset.bytes = String(r.bytes);
        ergebnis.dataset.ms = String(r.ms);
        ergebnis.dataset.seiten = String(r.seiten);
        ergebnis.textContent = `PDF erstellt: ${formatBytes(r.bytes)}, ${(r.ms / 1000).toFixed(1)} s, ${r.seiten} Seiten.` +
          (r.ersetzt.length ? ` Ersetzte Zeichen: ${r.ersetzt.join(' ')}` : '');
        ergebnis.hidden = false;
        status.textContent = 'Jetzt können Sie das PDF teilen oder herunterladen.';
        ctx.report.set('pdf', { bytes: r.bytes, ms: r.ms, seiten: r.seiten, ersetzt: r.ersetzt });
        let kann;
        try {
          kann = typeof navigator.canShare === 'function' ? navigator.canShare({ files: [datei] }) : 'fehlt';
        } catch (e) {
          kann = `Fehler: ${describeError(e)}`;
        }
        ctx.report.set('share.canShare', kann);
        teilen.disabled = false;
        laden.disabled = false;
      } catch (e) {
        status.textContent = '';
        zeigeFehler(e);
        ctx.report.set('pdf.fehler', describeError(e));
      } finally {
        erstellen.disabled = false;
      }
    });

    // Eigener Tipp, damit share() eine frische Nutzeraktion hat
    teilen.addEventListener('click', async () => {
      if (!datei || teilen.disabled) return;
      teilen.disabled = true; // ein zweiter Tipp während des Teilens würde sonst einen Download auslösen
      fehler.hidden = true;
      speichereBericht(ctx.report);
      try {
        const res = await shareOrDownload({ file: datei, title: subject, text: teilenText(subject, body), nav: navigator, download: herunterladen });
        ctx.report.set('share.ergebnis', res);
        status.textContent = { shared: 'PDF an das Teilen-Menü übergeben.', cancelled: 'Teilen abgebrochen.', downloaded: 'Teilen ist hier nicht möglich. Das PDF wurde heruntergeladen.' }[res];
      } catch (e) {
        zeigeFehler(e);
        ctx.report.set('share.fehler', describeError(e));
      } finally {
        teilen.disabled = false;
      }
      speichereBericht(ctx.report);
    });

    laden.addEventListener('click', () => {
      if (!datei) return;
      try {
        herunterladen(datei);
        status.textContent = 'PDF heruntergeladen.';
      } catch (e) {
        zeigeFehler(e);
      }
    });

    mail.addEventListener('click', () => {
      speichereBericht(ctx.report);
      window.location.href = mail.dataset.href;
    });
  },
};
