// Fotos verkleinern, Testbilder erzeugen, Prüfsummen. Enthält keinen Zugriff auf DOM oder Browser beim Laden,
// damit die reinen Funktionen in Node testbar bleiben.

export function fitLongEdge(w, h, max) {
  const faktor = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * faktor), h: Math.round(h * faktor) };
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export async function sha256Hex(puffer) {
  const hash = await crypto.subtle.digest('SHA-256', puffer);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Zeichenfläche: OffscreenCanvas, wo vorhanden, sonst ein normales Canvas-Element.
function neueFlaeche(breite, hoehe) {
  if (typeof OffscreenCanvas === 'function') {
    const flaeche = new OffscreenCanvas(breite, hoehe);
    return { bild: flaeche, ctx: flaeche.getContext('2d'), toBlob: (q) => flaeche.convertToBlob({ type: 'image/jpeg', quality: q }) };
  }
  const flaeche = document.createElement('canvas');
  flaeche.width = breite;
  flaeche.height = hoehe;
  return {
    bild: flaeche,
    ctx: flaeche.getContext('2d'),
    toBlob: (q) =>
      new Promise((ok, fehl) =>
        flaeche.toBlob((b) => (b ? ok(b) : fehl(new Error('Das Bild konnte nicht erzeugt werden.'))), 'image/jpeg', q),
      ),
  };
}

// Bild laden: zuerst createImageBitmap mit Ausrichtung aus den Bilddaten, sonst über ein Image-Element.
async function ladeBild(datei) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(datei, { imageOrientation: 'from-image' });
      return { quelle: bitmap, breite: bitmap.width, hoehe: bitmap.height, methode: 'bitmap', frei: () => bitmap.close?.() };
    } catch {
      /* weiter mit dem Image-Element */
    }
  }
  const url = URL.createObjectURL(datei);
  try {
    const bild = new Image();
    bild.src = url;
    await bild.decode();
    return { quelle: bild, breite: bild.naturalWidth, hoehe: bild.naturalHeight, methode: 'image', frei: () => URL.revokeObjectURL(url) };
  } catch (fehler) {
    URL.revokeObjectURL(url);
    throw fehler;
  }
}

// Qualitätsstufen von der Startqualität in Zehnerschritten abwärts bis mindestens 0.45.
export function qualitaetsStufen(start, minimum = 0.45, schritt = 0.1) {
  const stufen = [];
  for (let q = start; q >= minimum - 1e-9; q = Math.round((q - schritt) * 100) / 100) stufen.push(Math.round(q * 100) / 100);
  return stufen.length ? stufen : [start];
}

// Kodiert mit der ersten Stufe, die höchstens maxBytes ergibt. Passt keine, bleibt die kleinste Datei (letzte Stufe).
// Ohne maxBytes gibt es genau einen Versuch. Safari erzeugt bei gleicher Qualität deutlich grössere Dateien als Chrome.
export async function encodeToTarget(encode, { qualities, maxBytes }) {
  let letzter = null;
  let versuche = 0;
  for (const qualitaet of qualities) {
    const blob = await encode(qualitaet);
    versuche += 1;
    letzter = { blob, qualitaet };
    if (maxBytes === undefined || blob.size <= maxBytes) return { ...letzter, versuche, zielErreicht: true };
  }
  return { ...letzter, versuche, zielErreicht: false };
}

export async function shrinkImage(datei, { maxEdge, quality, maxBytes }) {
  const bild = await ladeBild(datei);
  try {
    const { w, h } = fitLongEdge(bild.breite, bild.hoehe, maxEdge);
    const flaeche = neueFlaeche(w, h);
    flaeche.ctx.imageSmoothingQuality = 'high';
    flaeche.ctx.drawImage(bild.quelle, 0, 0, w, h);
    const stufen = maxBytes === undefined ? [quality] : qualitaetsStufen(quality);
    const kodiert = await encodeToTarget((q) => flaeche.toBlob(q), { qualities: stufen, maxBytes });
    return { ...kodiert, width: w, height: h, methode: bild.methode, quelle: { width: bild.breite, height: bild.hoehe } };
  } finally {
    bild.frei();
  }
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
