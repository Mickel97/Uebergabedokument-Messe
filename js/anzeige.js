// Anzeige-Texte zu einem Protokoll: Titel und Standzeile. Gebraucht in der Liste «Meine Protokolle» und im Protokoll-Kopf.
// Die Funktionen nehmen die Felder eines Protokolls oder einen Eintrag aus db.uebersicht() (gleiche Schlüssel).
import { APP_TEXTE } from './schema.js';

const text = (wert) => String(wert ?? '').trim();
const standTeil = (f) => (text(f?.standnr) ? APP_TEXTE.listeStand.replace('{nr}', text(f.standnr)) : '');

// «Stand C 117, Muster AG»: Standnummer und Kunde, die Firma des Kunden vor dem Standnamen
export function standZeile(f) {
  return [standTeil(f), text(f?.k_firma) || text(f?.standname)].filter(Boolean).join(', ');
}

// «Probemesse 2027, Stand C 117, Muster AG», ohne Angaben «Ohne Angaben»
export function titelZeile(f) {
  return [text(f?.messe), standZeile(f)].filter(Boolean).join(', ') || APP_TEXTE.listeOhneTitel;
}

// Zwei Zeilen für den Protokoll-Kopf: Messe als Titel, darunter der Stand. Fehlt die Messe, steht der Stand im Titel.
export function kopfZeilen(f) {
  const messe = text(f?.messe);
  const stand = standZeile(f);
  if (messe) return { titel: messe, stand };
  return { titel: stand || APP_TEXTE.listeOhneTitel, stand: '' };
}
