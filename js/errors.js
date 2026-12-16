// Übersetzt technische Fehler in verständliche Meldungen für die Oberfläche.

const MELDUNGEN = {
  QuotaExceededError: 'Speicher voll. Bitte Platz schaffen und erneut versuchen.',
  NotAllowedError: 'Der Zugriff wurde nicht erlaubt.',
  AbortError: 'Abgebrochen.',
  EncodingError: 'Das Bild konnte nicht gelesen werden.',
};

export function describeError(fehler) {
  if (fehler && Object.hasOwn(MELDUNGEN, fehler.name)) return MELDUNGEN[fehler.name];
  return (fehler && fehler.message) || 'Unbekannter Fehler';
}
