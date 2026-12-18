// Regeln für den Rahmen des Protokolls (Kopf, Abschnitts-Leiste, Fussleiste). Ohne Seitenzugriff, damit sie sich prüfen lassen.

// Aktion rechts in der Fussleiste, je nach aktuellem Abschnitt: 'mangel' in der Mängelliste, 'abschliessen' bei den
// Unterschriften, sonst 'pdf'. Ein abgeschlossenes oder nur lesbares Protokoll bietet nichts zum Bearbeiten: immer 'pdf'.
export function fussAktion(abschnittId, { gesperrt = false, nurLesen = false } = {}) {
  if (gesperrt || nurLesen) return 'pdf';
  if (abschnittId === 'maengel') return 'mangel';
  if (abschnittId === 'unterschriften') return 'abschliessen';
  return 'pdf';
}

// Welcher der Abschnitte ist gerade «aktuell»? tops: Oberkanten der Abschnitte im Fenster (px, in Reihenfolge), linie: Unterkante
// der klebenden Leisten plus etwas Luft. Gewählt wird der letzte Abschnitt, dessen Oberkante die Linie erreicht hat, ohne Treffer
// der erste. Am Seitenende (amEnde) gilt mindestens der letzte Abschnitt, der im Fenster (Höhe hoehe) beginnt: Auf kurzen Seiten
// erreicht sonst nie ein späterer Abschnitt die Linie.
export function aktuellerAbschnitt(tops, { linie, hoehe, amEnde = false }) {
  let aktuell = 0;
  tops.forEach((top, i) => {
    if (top <= linie) aktuell = i;
  });
  if (amEnde) {
    tops.forEach((top, i) => {
      if (top < hoehe && i > aktuell) aktuell = i;
    });
  }
  return aktuell;
}

// Soll sich die Fussleiste ausblenden? Nur wenn ein Textfeld den Fokus hat, das Gerät Touch meldet und die Tastatur das Fenster
// messbar verkleinert hat (Android; auf iOS liegt die Tastatur über der Seite und die Leiste ohnehin dahinter). Ein sichtbarer
// Speicherfehler bleibt immer stehen.
export const TASTATUR_MINDESTHOEHE = 120;
export function tastaturVerdeckt({ coarse, textfeld, innenHoehe, grundHoehe, fehlerSichtbar }) {
  if (!coarse || !textfeld || fehlerSichtbar) return false;
  return grundHoehe - innenHoehe > TASTATUR_MINDESTHOEHE;
}
