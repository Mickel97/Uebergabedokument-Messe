// Übersetzt technische Fehler in verständliche Meldungen für die Oberfläche.

const MELDUNGEN = {
  QuotaExceededError: 'Speicher voll. Bitte Platz schaffen und erneut versuchen.',
  NotAllowedError: 'Der Zugriff wurde nicht erlaubt.',
  AbortError: 'Abgebrochen.',
  EncodingError: 'Das Bild konnte nicht gelesen werden.',
  VersionError: 'Die gespeicherten Daten stammen von einer neueren Version der App. Bitte die App ganz beenden und neu öffnen.',
};

export function describeError(fehler) {
  if (fehler && Object.hasOwn(MELDUNGEN, fehler.name)) return MELDUNGEN[fehler.name];
  return (fehler && fehler.message) || 'Unbekannter Fehler';
}
