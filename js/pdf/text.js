// Textaufbereitung für das PDF: Normalform, Ersatz von Zeichen ausserhalb der Schrift, Versalien, Datum und Uhrzeit.
// pdfmake hat keinen Schrift-Fallback und setzt fehlende Glyphen still als leere Kästchen. Deshalb wird jeder Text
// vorher in Normalform NFC gebracht (ein zerlegtes «ü» wird sonst zu «u?») und Unbekanntes durch «?» ersetzt.

// Zeichen der eingebetteten Inter-Teilmenge (tools/make_assets.py, UNICODES), ohne U+00AD und U+0149,
// für die Inter keine Glyphe hat. Prüfung gegen die Schrift: tests/py/test_pdf_inhalt.py
export const UNTERSTUETZTE_BEREICHE = [
  [0x20, 0x7E],
  [0xA0, 0xAC],
  [0xAE, 0x148],
  [0x14A, 0x17F],
  [0x2013, 0x2014],
  [0x2018, 0x201E],
  [0x2022, 0x2022],
  [0x2026, 0x2026],
  [0x20AC, 0x20AC],
];

export function istUnterstuetzt(zeichen) {
  const p = zeichen.codePointAt(0);
  return UNTERSTUETZTE_BEREICHE.some(([von, bis]) => p >= von && p <= bis);
}

// NFC, Zeilenenden vereinheitlicht (\r\n und \r werden \n), Tabulator wird Leerzeichen
export function normalisiere(s) {
  if (s == null) return '';
  return String(s).normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
}

// Zeichen ausserhalb von Inter werden «?», Zeilenumbrüche bleiben. Jedes ersetzte Zeichen wird einmal gemeldet.
export function ersetzeUnbekannte(s) {
  let text = '';
  const ersetzt = [];
  for (const zeichen of String(s)) {
    if (zeichen === '\n' || istUnterstuetzt(zeichen)) {
      text += zeichen;
    } else {
      text += '?';
      if (!ersetzt.includes(zeichen)) ersetzt.push(zeichen);
    }
  }
  return { text, ersetzt };
}

// Sammelt die ersetzten Zeichen eines ganzen Dokuments. t(s) liefert den setzbaren Text.
export function textSammler() {
  const ersetzt = [];
  const t = (s) => {
    const r = ersetzeUnbekannte(normalisiere(s));
    for (const z of r.ersetzt) if (!ersetzt.includes(z)) ersetzt.push(z);
    return r.text;
  };
  return { t, ersetzt };
}

// pdfmake kennt kein text-transform, Versalien deshalb im Code
export const gross = (s) => normalisiere(s).toLocaleUpperCase('de-CH');

// Datum ISO yyyy-mm-dd zu dd.mm.yyyy durch Zerlegen, nie über new Date(...) (UTC-Falle). Ungültig oder leer gibt ''.
// Gleichwertig zu formatDatum in js/format.js (Task 1), wird nach dem Zusammenführen durch den Import ersetzt.
export function formatDatum(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof iso === 'string' ? iso : '');
  if (!m) return '';
  const [, j, mo, t] = m;
  const jahr = Number(j);
  const monat = Number(mo);
  const tag = Number(t);
  const schalt = (jahr % 4 === 0 && jahr % 100 !== 0) || jahr % 400 === 0;
  const tage = [31, schalt ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (monat < 1 || monat > 12 || tag < 1 || tag > tage[monat - 1]) return '';
  return `${t}.${mo}.${j}`;
}

// Uhrzeit nur im Format HH:MM (00:00 bis 23:59), sonst ''
export function formatZeit(z) {
  return typeof z === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(z) ? z : '';
}
