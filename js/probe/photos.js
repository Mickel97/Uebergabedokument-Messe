// Testbilder erzeugen, Prüfsummen, Grössenanzeige für die Technik-Probe. Enthält keinen Zugriff auf DOM oder Browser
// beim Laden, damit die reinen Funktionen in Node testbar bleiben. Das Verkleinern selbst liegt in js/foto.js.
import { neueFlaeche } from '../foto.js';

export { encodeToTarget, fitLongEdge, qualitaetsStufen, shrinkImage } from '../foto.js';

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export async function sha256Hex(puffer) {
  const hash = await crypto.subtle.digest('SHA-256', puffer);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Stärke des Bildrauschens (Alpha 0 bis 255). Echte Handyfotos sind durch Sensorrauschen deutlich grösser als glatte Flächen.
const RAUSCHEN = 30;

// Testbild 1600 x 1200 aus Zufallsformen und Rauschen, bei gleichem Index immer gleich.
export function makeTestPhoto(index) {
  let zustand = (index + 1) * 2654435761;
  const zufall = () => {
    zustand = (zustand * 1664525 + 1013904223) >>> 0;
    return zustand / 4294967296;
  };
  const flaeche = neueFlaeche(1600, 1200);
  const { ctx } = flaeche;
  ctx.fillStyle = `hsl(${Math.round(zufall() * 360)}, 40%, 85%)`;
  ctx.fillRect(0, 0, 1600, 1200);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `hsla(${Math.round(zufall() * 360)}, 70%, 50%, 0.8)`;
    const x = zufall() * 1600;
    const y = zufall() * 1200;
    const g = 40 + zufall() * 240;
    if (i % 2) ctx.fillRect(x, y, g, g * 0.7);
    else {
      ctx.beginPath();
      ctx.arc(x, y, g / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const kachel = neueFlaeche(256, 256);
  const rauschen = kachel.ctx.createImageData(256, 256);
  for (let i = 0; i < rauschen.data.length; i += 4) {
    rauschen.data[i] = rauschen.data[i + 1] = rauschen.data[i + 2] = zufall() * 255;
    rauschen.data[i + 3] = RAUSCHEN;
  }
  kachel.ctx.putImageData(rauschen, 0, 0);
  ctx.fillStyle = ctx.createPattern(kachel.bild, 'repeat');
  ctx.fillRect(0, 0, 1600, 1200);
  ctx.fillStyle = '#101011';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText(`Testfoto ${index + 1}`, 60, 120);
  return flaeche.toBlob(0.75);
}
