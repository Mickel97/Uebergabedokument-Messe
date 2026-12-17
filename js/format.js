// Anzeigeformate für Datum und Uhrzeit. Kein Date-Parsing von «yyyy-mm-dd»: Das würde als UTC gelesen
// und je nach Zeitzone auf den Vortag fallen.

const ISO_DATUM = /^(\d{4})-(\d{2})-(\d{2})$/;
const UHRZEIT = /^([01]\d|2[0-3]):[0-5]\d$/;

// Zerlegt «2026-12-17» in {j, m, t} als Texte. Gibt null zurück, wenn das Format oder der Wertebereich nicht stimmt.
export function zerlegeDatum(iso) {
  const treffer = ISO_DATUM.exec(typeof iso === 'string' ? iso : '');
  if (!treffer) return null;
  const [, j, m, t] = treffer;
  const jahr = Number(j);
  const schalt = (jahr % 4 === 0 && jahr % 100 !== 0) || jahr % 400 === 0;
  const tage = [31, schalt ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (Number(m) < 1 || Number(m) > 12 || Number(t) < 1 || Number(t) > tage[Number(m) - 1]) return null;
  return { j, m, t };
}

export function formatDatum(iso) {
  const d = zerlegeDatum(iso);
  return d ? `${d.t}.${d.m}.${d.j}` : '';
}

export function formatZeit(zeit) {
  return typeof zeit === 'string' && UHRZEIT.test(zeit) ? zeit : '';
}

// Lokales Datum als JJMMTT (für Dateinamen).
export function heuteJJMMTT(jetzt = new Date()) {
  const zwei = (n) => String(n).padStart(2, '0');
  return `${zwei(jetzt.getFullYear() % 100)}${zwei(jetzt.getMonth() + 1)}${zwei(jetzt.getDate())}`;
}

// Dateigrösse für die Anzeige: «512 B», «312 KB», «1.3 MB».
export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
