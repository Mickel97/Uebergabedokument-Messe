// Versand des PDF: Dateiname, Betreff, Mailtext, Teilen-Menü und Prüfhinweise. Reine Funktionen ohne DOM,
// damit alles in Node testbar ist. Dateiname, Betreff und Mailtext folgen dem Altformular (fileName() und sendMail()).
import { APP_TEXTE, GEWERKE } from './schema.js';
import { formatDatum, heuteJJMMTT, zerlegeDatum } from './format.js';
import { istBrauchbaresBild } from './bild.js';
import { gewerkImPdf, mangelHatInhalt, zaehler } from './protokoll.js';

const t = (s) => (typeof s === 'string' ? s.trim() : '');

// Baustein eines Dateinamens: verbotene Zeichen weg, Leerraum und Unterstriche werden zu Bindestrichen.
const baustein = (s) => t(s).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-').replace(/_+/g, '-');

// JJMMTT_Messe_Kunde_Übergabeprotokoll.pdf. Das Datum ist das der Übergabe, sonst das lokale Datum von «jetzt».
export function dateiname(felder, jetzt = new Date()) {
  const f = felder ?? {};
  const d = zerlegeDatum(f.datum);
  const datum = d ? `${d.j.slice(2)}${d.m}${d.t}` : heuteJJMMTT(jetzt);
  return [datum, baustein(f.messe) || 'Messe', baustein(t(f.k_firma) || f.standname) || 'Kunde', 'Übergabeprotokoll'].join('_') + '.pdf';
}

export function betreff(felder) {
  const f = felder ?? {};
  return [`Standübergabeprotokoll ${t(f.messe)}`, t(f.standnr) ? `Stand ${t(f.standnr)}` : '', t(f.k_firma)]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');
}

export function mailText(felder) {
  const f = felder ?? {};
  const halle = t(f.halle);
  const stand = t(f.standnr);
  const ort = [halle ? `Halle ${halle}` : '', stand ? `Stand ${stand}` : ''].filter(Boolean).join(', ');
  const datum = formatDatum(f.datum);
  return [
    `Guten Tag${t(f.k_name) ? ` ${t(f.k_name)}` : ''}`,
    '',
    `Im Anhang finden Sie das Standübergabeprotokoll${t(f.messe) ? ` zur ${t(f.messe)}` : ''}${ort ? ` (${ort})` : ''}${datum ? ` vom ${datum}` : ''}.`,
    `Bitte bewahren Sie das Dokument für Ihre Unterlagen auf. Bei Fragen zum Stand während der Messe erreichen Sie uns unter ${t(f.e_notfall) || t(f.e_tel) || 'der bekannten Nummer'}.`,
    '',
    'Freundliche Grüsse',
    t(f.e_pl),
    'EVENOMENT AG',
  ].join('\n');
}

// Outlook auf iOS nimmt beim Teilen die erste Zeile des Textes als Betreff und ignoriert den Titel. Deshalb steht der
// Betreff dort als erste Zeile im geteilten Text, danach eine Leerzeile und der eigentliche Text. Android setzt den
// Betreff aus dem Titel, das Windows-Teilen-Menü nutzt die Zeile nicht: Dort wäre sie nur ein zweites Mal im Text.
export function teilenText(subject, body, { betreffZeile = true } = {}) {
  return betreffZeile ? `${subject}\n\n${body}` : body;
}

// Gehört der Betreff als erste Zeile in den geteilten Text? Nur auf Apple-Geräten (iPhone, iPad, Mac), denn nur dort ist
// der Nutzen belegt (Testmail iPhone-Outlook). Auf Android liefert der Titel den Betreff (Testmail S23), auf dem PC
// ignoriert das Teilen-Menü beides (Testmail Windows), dort hilft der Knopf «Betreff kopieren». iPadOS meldet sich als
// «Macintosh». Alles andere, auch Android im Desktop-Modus (UserAgent «Linux»), bekommt die Zeile nicht.
export function betreffInTextZeile(nav = globalThis.navigator) {
  const ua = typeof nav?.userAgent === 'string' ? nav.userAgent : '';
  return /iPhone|iPad|iPod|Macintosh/i.test(ua);
}

// Computer (Windows, Linux, Mac ohne Touch): Das Teilen-Menü des neuen Outlooks setzt den geteilten Text unter die
// Signatur und lässt den Betreff leer (Testmail Windows). Dort ist «PDF laden und Mail öffnen» besser: Betreff, Empfänger und
// Text stehen oben in der Mail, nur das PDF wird von Hand angehängt (wie im Altformular). iPadOS meldet sich als «Macintosh»,
// hat aber Touch. Unbekannte Geräte zählen nicht als Computer, dort bleibt alles wie auf dem Telefon.
export function istComputer(nav = globalThis.navigator) {
  const ua = typeof nav?.userAgent === 'string' ? nav.userAgent : '';
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return false;
  if (/Macintosh/i.test(ua)) return !(nav.maxTouchPoints > 1);
  return /Windows NT|X11|CrOS|Linux/i.test(ua);
}

export function mailtoUrl(an, subject, body) {
  return `mailto:${encodeURIComponent(an)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// share() braucht eine frische Nutzeraktion: nur direkt aus einem Tipp aufrufen, das PDF muss vorher fertig sein.
export async function shareOrDownload({ file, title, text, nav, download }) {
  const files = [file];
  let kannTeilen = false;
  try {
    kannTeilen = typeof nav?.canShare === 'function' && typeof nav?.share === 'function' && nav.canShare({ files }) === true;
  } catch {
    kannTeilen = false;
  }
  if (!kannTeilen) {
    download(file);
    return 'downloaded';
  }
  try {
    await nav.share({ files, title, text });
    return 'shared';
  } catch (fehler) {
    // Abbruch im Teilen-Menü ist kein Fehler. InvalidStateError heisst, dass bereits ein Teilen-Menü offen ist
    // (zweiter Tipp), auch das löst keinen Download aus. Alles andere (NotAllowedError usw.): Datei herunterladen.
    if (fehler?.name === 'AbortError' || fehler?.name === 'InvalidStateError') return 'cancelled';
    download(file);
    return 'downloaded';
  }
}

// Vergleichswert für «hat sich das Protokoll seit dem Erstellen des PDF geändert?». Der Zeitstempel der letzten Änderung
// zählt nicht: Auch ein «change»-Ereignis ohne neuen Inhalt oder das Zurücksetzen auf den alten Wert macht das PDF nicht ungültig.
export function fingerabdruck(p) {
  return JSON.stringify({ ...p, updatedAt: null });
}

// Hinweise vor dem Versand. Sie blockieren nichts, das PDF lässt sich immer erstellen und teilen.
// gewerke: false lässt den Hinweis zu den weggelassenen Gewerken weg (für ein beim Abschliessen gespeichertes PDF, das dieser Regel nicht folgen muss).
export function pruefHinweise(p, { gewerke = true } = {}) {
  const hinweise = [];
  const f = p.fields ?? {};
  const liste = (p.maengel ?? []).filter(mangelHatInhalt);
  const checklistenMaengel = GEWERKE.reduce((summe, g) => summe + zaehler(p, g.code).maengel, 0);

  if (!f.entscheid) hinweise.push(APP_TEXTE.hinweisKeinEntscheid);
  if (!istBrauchbaresBild(p.sigK?.bild)) hinweise.push(APP_TEXTE.hinweisUnterschriftKunde);
  if (!istBrauchbaresBild(p.sigE?.bild)) hinweise.push(APP_TEXTE.hinweisUnterschriftEvenoment);
  if (!t(f.k_mail)) hinweise.push(APP_TEXTE.hinweisKeineMail);
  if (f.entscheid === 'ohne' && (checklistenMaengel > 0 || liste.length > 0)) hinweise.push(APP_TEXTE.hinweisOhneMaengelWiderspruch);
  const ohnePrio = liste.filter((m) => !t(m.prio)).length;
  if (ohnePrio > 0) hinweise.push(APP_TEXTE.hinweisPrioFehlt.replace('{n}', String(ohnePrio)));
  if (checklistenMaengel > liste.length) {
    hinweise.push(APP_TEXTE.hinweisMaengelZuWenig.replace('{a}', String(checklistenMaengel)).replace('{b}', String(liste.length)));
  }
  // Gewerke ganz ohne Auswahl lässt das PDF weg: vor dem Versand sichtbar machen, damit ein vergessenes Gewerk auffällt
  const ohneAuswahl = gewerke ? GEWERKE.filter((g) => gewerkImPdf(p, g.code) === 'leer').map((g) => g.code) : [];
  if (ohneAuswahl.length) hinweise.push(APP_TEXTE.hinweisGewerkeOhneAuswahl.replace('{liste}', ohneAuswahl.join(', ')));
  return hinweise;
}
