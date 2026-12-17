// Prüft, ob eine Daten-URL ein Bild ist, das sich im PDF einbetten lässt. Format und Anfangsbytes müssen zusammenpassen:
// gültiges Base64 ohne Bildinhalt würde pdfmake sonst mit einem Fehler abbrechen lassen.
const MUSTER = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]{16,}={0,2})$/;
const ANFANG = { png: '\x89PNG\r\n\x1a\n', jpeg: '\xff\xd8\xff' };

export function istBrauchbaresBild(dataUrl) {
  if (typeof dataUrl !== 'string') return false;
  const treffer = MUSTER.exec(dataUrl);
  if (!treffer) return false;
  try {
    return atob(treffer[2].slice(0, 12)).startsWith(ANFANG[treffer[1]]);
  } catch {
    return false;
  }
}
