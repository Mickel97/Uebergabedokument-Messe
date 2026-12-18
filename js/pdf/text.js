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

// Schweizer Mobilnummern «079 333 21 16» mit festen Leerzeichen: Ein Zeilenumbruch trennt die Nummer nie mitten durch
export const nummernZusammen = (s) => String(s).replace(/(\d{3}) (\d{3}) (\d{2}) (\d{2})/g, '$1\u00A0$2\u00A0$3\u00A0$4');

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
