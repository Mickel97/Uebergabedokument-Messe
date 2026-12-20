// Block «PDF und Versand» im Formular: PDF erstellen, danach als eigener Tipp teilen, herunterladen oder den Mailtext öffnen.
// Das erzeugte PDF liegt nur im Arbeitsspeicher. Ändert sich das Protokoll danach, ist es veraltet und wird nie verschickt.
import { flushMitZeitgrenze } from '../autosave.js';
import { herunterladen } from '../download.js';
import { schliesseAb } from '../abschluss.js';
import { PDF_WARNUNG_BYTES } from '../foto.js';
import { fotosWerdenVerarbeitet } from './fotos.js';
import { describeError } from '../errors.js';
import { formatBytes } from '../format.js';
import { betreff, betreffInTextZeile, dateiname, istComputer, fingerabdruck, mailText, mailtoUrl, pruefHinweise, shareOrDownload, teilenText } from '../versand.js';
import { APP_TEXTE } from '../schema.js';
import { el } from './dom.js';

// Prüfhaken für Tests: globalThis.__uebergabeTest.erzeugePdf ersetzt die PDF-Erzeugung.
async function ladeErzeuger() {
  const ersatz = globalThis.__uebergabeTest?.erzeugePdf;
  if (ersatz) return ersatz;
  return (await import('../pdf/erzeuge.js')).erzeugePdf;
}

const assetUrl = (pfad) => new URL(`../../${pfad}`, import.meta.url).href;

export function baueVersand(ctx, { flush, gespeichertesPdf = null, pdfLesefehler = false, nurLesen = false }) {
  const abgeschlossen = Boolean(gespeichertesPdf) || ctx.protokoll.status === 'abgeschlossen';
  let pdf = null; // { datei, bytes, seiten, ersetzt, hinweise, felder, abdruck, betreff, text }
  let veraltet = false;
  let laeuft = false;
  let teilenLaeuft = false;
  let teilenTimer = null;

  const knopf = (id, text, klasse = '') => el('button', { type: 'button', id, class: klasse, text });
  const erstellen = knopf('pdf-erstellen', APP_TEXTE.knopfPdfErstellen, 'primary');
  const abschliessen = knopf('abschliessen', APP_TEXTE.knopfAbschliessen, 'ghost');
  const computer = istComputer();
  const teilen = knopf('pdf-teilen', APP_TEXTE.knopfTeilen, computer ? 'ghost' : 'primary');
  const laden = knopf('pdf-laden', APP_TEXTE.knopfPdfHerunterladen);
  const mail = knopf('pdf-mail', computer ? APP_TEXTE.knopfMailComputer : APP_TEXTE.knopfMailOeffnen, computer ? 'primary' : 'ghost');
  const kopieren = knopf('pdf-adresse-kopieren', APP_TEXTE.knopfAdresseKopieren, 'ghost small');
  const betreffKopieren = knopf('pdf-betreff-kopieren', APP_TEXTE.knopfBetreffKopieren, 'ghost small');

  const status = el('p', { id: 'pdf-status', class: 'status', role: 'status' });
  const fehler = el('p', { id: 'pdf-fehler', class: 'speicherfehler', role: 'alert', hidden: true });
  const info = el('p', { id: 'pdf-info' });
  const name = el('p', { id: 'pdf-name', class: 'status' });
  const veraltetHinweis = el('p', { id: 'pdf-veraltet', class: 'speicherfehler', role: 'status', text: APP_TEXTE.pdfVeraltet, hidden: true });
  const ersetztHinweis = el('p', { id: 'pdf-ersetzt', class: 'hinweisbox', role: 'status', hidden: true });
  const fotosFehlenHinweis = el('p', { id: 'pdf-fotos-fehlen', class: 'hinweisbox', role: 'status', hidden: true });
  const grossHinweis = el('p', { id: 'pdf-gross', class: 'hinweisbox', role: 'status', text: APP_TEXTE.fotosZuGross, hidden: true });
  const hinweisListe = el('ul', { id: 'pdf-hinweise', class: 'pruefhinweise' });
  const adresse = el('span', { id: 'pdf-adresse' });
  const adressZeile = el('p', { class: 'empfaenger' }, el('b', { text: `${APP_TEXTE.empfaenger}: ` }), adresse, ' ', kopieren);
  // Der PC-Teilen-Dialog übernimmt den Betreff nicht: Er steht hier zum Kopieren bereit.
  const betreffAnzeige = el('span', { id: 'pdf-betreff' });
  const betreffZeile = el('p', { class: 'empfaenger' }, el('b', { text: `${APP_TEXTE.betreffLabel}: ` }), betreffAnzeige, ' ', betreffKopieren);
  const empfaengerHinweis = el('p', { class: 'status', text: APP_TEXTE.empfaengerHinweis });
  const kopierStatus = el('span', { class: 'status', role: 'status' });
  const mailHinweis = el('p', { class: 'status', text: computer ? APP_TEXTE.mailAnhangHinweisComputer : APP_TEXTE.mailAnhangHinweis });
  const teilenHinweis = el('p', { class: 'status', text: APP_TEXTE.teilenHinweisComputer, hidden: !computer });
  const karte = el(
    'div',
    { id: 'pdf-karte', class: 'pdfkarte', hidden: true, dataset: { geraet: computer ? 'computer' : 'telefon' } },
    info,
    name,
    veraltetHinweis,
    ersetztHinweis,
    fotosFehlenHinweis,
    grossHinweis,
    hinweisListe,
    betreffZeile,
    adressZeile,
    kopierStatus,
    empfaengerHinweis,
    el('div', { class: 'knopfzeile' }, teilen, laden),
    teilenHinweis,
    el('div', { class: 'knopfzeile' }, mail),
    mailHinweis,
  );

  const element = el(
    'div',
    { id: 'versand', class: 'versand' },
    el('h2', { class: 'versandtitel', text: APP_TEXTE.versandTitel }),
    el('p', { class: 'hint', text: abgeschlossen ? (gespeichertesPdf ? APP_TEXTE.pdfAbgeschlossenHinweis : pdfLesefehler ? APP_TEXTE.pdfLesefehler : APP_TEXTE.pdfFehltImSpeicher) : APP_TEXTE.versandHinweis }),
    // Abgeschlossen oder nur lesbar: nichts zu erstellen oder abzuschliessen, das gespeicherte PDF wird verwendet
    ...(abgeschlossen || nurLesen ? [] : [el('div', { class: 'knopfzeile' }, erstellen, abschliessen)]),
    status,
    fehler,
    karte,
  );

  function zeichne() {
    erstellen.disabled = laeuft;
    abschliessen.disabled = laeuft;
    karte.hidden = !pdf;
    karte.dataset.veraltet = String(veraltet);
    veraltetHinweis.hidden = !veraltet;
    const gesperrt = !pdf || veraltet || laeuft;
    teilen.disabled = gesperrt || teilenLaeuft;
    laden.disabled = gesperrt;
    mail.disabled = gesperrt;
    // Betreff und Adresse stammen vom Stand beim Erstellen: bei veraltetem PDF sind sie überholt
    betreffKopieren.disabled = gesperrt;
    kopieren.disabled = gesperrt;
  }

  // Die Sperre während des Teilens ist nur ein Zusatzschutz (ein zweiter Aufruf gilt ohnehin als Abbruch). Kommt share()
  // nie zurück, löst sie sich bei der Rückkehr in die App, bei einem neuen PDF und nach einer Minute.
  function entsperreTeilen() {
    clearTimeout(teilenTimer);
    teilenTimer = null;
    if (!teilenLaeuft) return;
    teilenLaeuft = false;
    if (element.isConnected) zeichne();
  }
  const beiSichtbar = () => {
    if (document.visibilityState === 'visible') entsperreTeilen();
  };
  document.addEventListener('visibilitychange', beiSichtbar);

  function zeigeFehler(text) {
    fehler.textContent = text;
    fehler.hidden = false;
  }

  // Setzt das PDF und füllt die Karte. stand: Protokoll, aus dem das PDF stammt (Fingerabdruck, Betreff, Text, Adresse).
  // gespeichert: das beim Abschliessen erzeugte PDF. Es stammt aus der damaligen App-Version, der Hinweis zu den weggelassenen
  // Gewerken beschreibt den Bau des PDF und gilt dafür nicht.
  function zeigePdf({ datei, bytes, seiten, ersetzt, stand, fehlend, gespeichert = false }) {
    const betr = betreff(stand.fields);
    pdf = {
      datei,
      bytes,
      seiten,
      ersetzt,
      felder: stand.fields,
      abdruck: fingerabdruck(stand),
      betreff: betr,
      text: mailText(stand.fields),
    };
    // Während der Erstellung weitergetippt: das neue PDF ist beim Erscheinen schon veraltet.
    veraltet = abgeschlossen ? false : fingerabdruck(ctx.protokoll) !== pdf.abdruck;
    info.textContent = APP_TEXTE.pdfErstellt.replace('{gr}', formatBytes(bytes)).replace('{n}', String(seiten));
    grossHinweis.hidden = bytes <= PDF_WARNUNG_BYTES;
    fotosFehlenHinweis.hidden = fehlend === 0;
    fotosFehlenHinweis.textContent = fehlend ? APP_TEXTE.pdfFotosFehlen.replace('{n}', String(fehlend)) : '';
    info.dataset.bytes = String(bytes);
    info.dataset.seiten = String(seiten);
    name.textContent = datei.name;
    ersetztHinweis.hidden = ersetzt.length === 0;
    ersetztHinweis.textContent = ersetzt.length ? APP_TEXTE.pdfErsetzt.replace('{zeichen}', ersetzt.join(' ')) : '';
    hinweisListe.replaceChildren(...pruefHinweise(stand, { gewerke: !gespeichert }).map((h) => el('li', { text: h })));
    const mailAn = (stand.fields.k_mail ?? '').trim();
    adressZeile.hidden = !mailAn;
    kopierStatus.textContent = '';
    adresse.textContent = mailAn;
    betreffAnzeige.textContent = betr;
    mail.dataset.href = mailtoUrl(mailAn, betr, pdf.text);
  }

  async function erstelle() {
    if (laeuft) return;
    laeuft = true;
    fehler.hidden = true;
    entsperreTeilen();
    status.textContent = APP_TEXTE.pdfWirdErstellt;
    zeichne();
    try {
      // Entwurf zuerst sichern. Scheitert das, meldet es der Speicherstatus des Formulars. Hängt das Speichern, wird nach
      // der Zeitgrenze trotzdem aus dem Stand auf dem Bildschirm erstellt: das PDF ist dann der Weg, das Protokoll zu retten.
      const gespeichert = await flushMitZeitgrenze({ flush }, globalThis.__uebergabeTest?.flushMs ?? 3000);
      const stand = structuredClone(ctx.protokoll);
      const jetzt = new Date();
      const erzeuge = await ladeErzeuger();
      const r = await erzeuge(stand, { assetUrl, jetzt, ladeFoto: async (id) => (await ctx.db.ladeFoto(id))?.data ?? null });
      zeigePdf({ datei: new File([r.blob], dateiname(stand.fields, jetzt), { type: 'application/pdf' }), bytes: r.bytes, seiten: r.seiten, ersetzt: r.ersetzt ?? [], stand, fehlend: r.fehlendeFotos?.length ?? 0 });
      status.textContent = veraltet ? '' : `${APP_TEXTE.pdfBereit}${gespeichert === 'fertig' ? '' : ` ${gespeichert === 'fehler' ? APP_TEXTE.pdfOhneSpeichernFehler : APP_TEXTE.pdfOhneSpeichern}`}`;
    } catch (e) {
      pdf = null;
      veraltet = false;
      status.textContent = '';
      zeigeFehler(`${APP_TEXTE.pdfFehler} ${describeError(e)}`);
    } finally {
      laeuft = false;
      if (element.isConnected) zeichne();
    }
  }


  // Abschliessen: Rückfrage mit den Prüfhinweisen, Protokoll einfrieren, PDF aus dem eingefrorenen Stand erzeugen und beides
  // in einer Transaktion ablegen. Scheitert etwas, bleibt das Protokoll ein Entwurf (nichts ist halb abgeschlossen).
  // Das Formular ist von Anfang an gesperrt (auch «Formular leeren» und neue Fotos): Was abgeschlossen wird, ist genau
  // das, was der Nutzer bestätigt hat.
  async function schliesseProtokollAb() {
    if (laeuft || abgeschlossen || ctx.leert) return;
    laeuft = true;
    fehler.hidden = true;
    zeichne();
    let erfolg = false;
    ctx.setzeBearbeitbar(false);
    try {
      // Ein Foto, das noch verarbeitet wird, gehört noch nicht zum Protokoll: erst abwarten lassen
      if (fotosWerdenVerarbeitet(ctx)) {
        zeigeFehler(APP_TEXTE.abschliessenFotosLaufen);
        return;
      }
      // Hängt oder scheitert das Speichern, wird nicht abgeschlossen (der Entwurf bleibt wie er ist)
      if ((await flushMitZeitgrenze({ flush }, globalThis.__uebergabeTest?.flushMs ?? 3000)) !== 'fertig') {
        zeigeFehler(APP_TEXTE.abschliessenSpeichernFehler);
        return;
      }
      const hinweise = pruefHinweise(ctx.protokoll);
      const frage = [...(hinweise.length ? [APP_TEXTE.abschliessenHinweiseKopf, ...hinweise.map((h) => `- ${h}`), ''] : []), APP_TEXTE.abschliessenFrage].join('\n');
      if (!window.confirm(frage)) return;
      status.textContent = APP_TEXTE.abschliessenLaeuft;
      const jetzt = new Date();
      const zu = schliesseAb(ctx.protokoll, jetzt);
      const erzeuge = await ladeErzeuger();
      const r = await erzeuge(zu, { assetUrl, jetzt, ladeFoto: async (id) => (await ctx.db.ladeFoto(id))?.data ?? null });
      // Fehlende Bilder und ersetzte Zeichen bleiben für immer im PDF: vorher ausdrücklich bestätigen lassen
      const fehlend = r.fehlendeFotos?.length ?? 0;
      const ersetzt = r.ersetzt ?? [];
      if (fehlend || ersetzt.length) {
        const zeilen = [APP_TEXTE.abschliessenHinweiseKopf];
        if (fehlend) zeilen.push(`- ${APP_TEXTE.pdfFotosFehlen.replace('{n}', String(fehlend))}`);
        if (ersetzt.length) zeilen.push(`- ${APP_TEXTE.pdfErsetzt.replace('{zeichen}', ersetzt.join(' '))}`);
        if (!window.confirm([...zeilen, '', APP_TEXTE.abschliessenTrotzdem].join('\n'))) {
          status.textContent = '';
          return;
        }
      }
      const daten = await r.blob.arrayBuffer();
      await ctx.db.speichereAbschluss(zu, { data: daten, name: dateiname(zu.fields, jetzt), bytes: r.bytes, seiten: r.seiten, erstellt: zu.lockedAt, fehlend, ersetzt });
      erfolg = true;
      laeuft = false;
      await ctx.neuLaden(); // das Formular schreibgeschützt neu aufbauen
      document.querySelector('.sperrbox')?.focus({ preventScroll: true }); // der Knopf ist weg: der Fokus geht an den Sperrvermerk
      return;
    } catch (e) {
      status.textContent = '';
      zeigeFehler(APP_TEXTE.abschliessenFehler.replace('{grund}', describeError(e)));
    } finally {
      if (!erfolg) {
        ctx.setzeBearbeitbar(true);
        if (status.textContent === APP_TEXTE.abschliessenLaeuft) status.textContent = '';
      }
      laeuft = false;
      if (element.isConnected) zeichne();
    }
  }
  abschliessen.addEventListener('click', schliesseProtokollAb);

  erstellen.addEventListener('click', erstelle);

  // Eigener Tipp, damit share() eine frische Nutzeraktion hat. Ein zweiter Tipp während des Teilens würde sonst einen Download auslösen.
  teilen.addEventListener('click', async () => {
    if (!pdf || veraltet || teilenLaeuft) return;
    teilenLaeuft = true;
    teilenTimer = setTimeout(entsperreTeilen, 60000);
    zeichne();
    fehler.hidden = true;
    try {
      const res = await shareOrDownload({
        file: pdf.datei,
        title: pdf.betreff,
        text: teilenText(pdf.betreff, pdf.text, { betreffZeile: betreffInTextZeile() }),
        nav: navigator,
        download: herunterladen,
      });
      status.textContent = { shared: APP_TEXTE.teilenOk, cancelled: APP_TEXTE.teilenAbgebrochen, downloaded: APP_TEXTE.teilenNichtMoeglich }[res];
    } catch (e) {
      zeigeFehler(describeError(e));
    } finally {
      teilenLaeuft = false;
      clearTimeout(teilenTimer);
      teilenTimer = null;
      if (element.isConnected) zeichne();
    }
  });

  laden.addEventListener('click', () => {
    if (!pdf || veraltet) return;
    try {
      herunterladen(pdf.datei);
      status.textContent = APP_TEXTE.pdfHeruntergeladen;
    } catch (e) {
      zeigeFehler(describeError(e));
    }
  });

  mail.addEventListener('click', () => {
    if (!pdf || veraltet) return;
    // Am Computer zuerst das PDF laden (Ablauf wie im Altformular), danach die Mail mit Empfänger, Betreff und Text öffnen.
    if (computer) {
      try {
        herunterladen(pdf.datei);
        status.textContent = APP_TEXTE.pdfHeruntergeladen;
      } catch (e) {
        zeigeFehler(describeError(e));
      }
    }
    const link = document.createElement('a');
    link.href = mail.dataset.href;
    document.body.append(link);
    link.click();
    link.remove();
  });

  // Kopieren in die Zwischenablage. Ohne Zwischenablage oder bei Ablehnung steht eine Meldung da, der Rest bleibt bedienbar.
  async function kopiereText(text, erfolg) {
    try {
      await navigator.clipboard.writeText(text);
      kopierStatus.textContent = erfolg;
    } catch {
      kopierStatus.textContent = APP_TEXTE.kopierenNichtMoeglich;
    }
  }
  kopieren.addEventListener('click', () => kopiereText(adresse.textContent, APP_TEXTE.adresseKopiert));
  betreffKopieren.addEventListener('click', () => kopiereText(betreffAnzeige.textContent, APP_TEXTE.betreffKopiert));

  if (gespeichertesPdf) {
    // Abgeschlossenes Protokoll: das beim Abschliessen erzeugte PDF, nie ein neu erzeugtes (Sperrzeitpunkt bleibt fest)
    const daten = gespeichertesPdf.data;
    zeigePdf({ datei: new File([daten], gespeichertesPdf.name, { type: 'application/pdf' }), bytes: gespeichertesPdf.bytes, seiten: gespeichertesPdf.seiten || '?', ersetzt: gespeichertesPdf.ersetzt ?? [], stand: ctx.protokoll, fehlend: gespeichertesPdf.fehlend ?? 0, gespeichert: true });
  }
  zeichne();

  return {
    element,
    // Wie ein Klick auf «Protokoll abschliessen» (die Fussleiste löst es bei den Unterschriften aus)
    abschliessen: () => schliesseProtokollAb(),
    // Nach jeder Änderung des Protokolls: veraltet, sobald sich der Inhalt vom PDF unterscheidet.
    geaendert() {
      if (!pdf || abgeschlossen) return;
      const jetztVeraltet = fingerabdruck(ctx.protokoll) !== pdf.abdruck;
      if (jetztVeraltet === veraltet) return;
      veraltet = jetztVeraltet;
      status.textContent = veraltet ? '' : APP_TEXTE.pdfBereit;
      zeichne();
    },
    // Beim Verlassen der Ansicht aufräumen.
    zerstoere() {
      document.removeEventListener('visibilitychange', beiSichtbar);
      clearTimeout(teilenTimer);
    },
    // Wenn das Protokoll ersetzt wird (Formular leeren), gibt es kein passendes PDF mehr.
    verwerfePdf() {
      pdf = null;
      veraltet = false;
      status.textContent = '';
      fehler.hidden = true;
      zeichne();
    },
  };
}
