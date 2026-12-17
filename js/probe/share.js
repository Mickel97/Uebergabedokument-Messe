// Teilen des PDF über das Teilen-Menü, mit Rückfall auf Download und mailto.
// share() braucht eine frische Nutzeraktion: diese Funktion nur direkt aus einem Klick aufrufen,
// das PDF muss vorher fertig sein («PDF erstellen», danach «Teilen»).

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

// Outlook auf iOS nimmt beim Teilen die erste Zeile des Textes als Betreff und ignoriert den Titel.
// Deshalb steht der Betreff als erste Zeile im geteilten Text, danach eine Leerzeile und der eigentliche Text.
export function teilenText(subject, body) {
  return `${subject}\n\n${body}`;
}

// Betreff und Text nach dem Muster des Altformulars, mit erfundenen Probedaten.
export function probeMail({ messe = 'Probemesse 2027', halle = '5', stand = 'C 117', firma = 'Muster AG', datum = '16.12.2026', notfall = '+41 00 000 00 00' } = {}) {
  const subject = [`Standübergabeprotokoll ${messe}`, `Stand ${stand}`, firma].join(', ');
  const body = [
    'Guten Tag',
    '',
    `Im Anhang finden Sie das Standübergabeprotokoll zur ${messe} (Halle ${halle}, Stand ${stand}) vom ${datum}.`,
    `Bitte bewahren Sie das Dokument für Ihre Unterlagen auf. Bei Fragen zum Stand während der Messe erreichen Sie uns unter ${notfall}.`,
    '',
    'Freundliche Grüsse',
    'EVENOMENT AG',
  ].join('\n');
  return { subject, body };
}

export function mailtoUrl(an, subject, body) {
  return `mailto:${encodeURIComponent(an)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
