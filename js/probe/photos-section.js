// Abschnitte «Fotos und Speicher» (20 Testbilder in IndexedDB) und «Kamera» (Foto aufnehmen oder wählen).
import { describeError } from '../errors.js';
import { formatBytes, makeTestPhoto, sha256Hex, shrinkImage } from './photos.js';
import { speichereBericht } from './report.js';

const ANZAHL = 20;
const ZIEL_BYTES = 350 * 1024; // Zielgrösse je Foto, ab 1600 px und Qualität 0.75 sinkt die Qualität stufenweise

function knopf(text, klasse = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  if (klasse) b.className = klasse;
  return b;
}

function absatz(id, rolle) {
  const p = document.createElement('p');
  p.id = id;
  p.className = 'status';
  if (rolle) p.setAttribute('role', rolle);
  return p;
}

export const fotosSection = {
  id: 'fotos',
  titel: 'Fotos im Speicher',
  mount(el, ctx) {
    const hinweis = document.createElement('p');
    hinweis.textContent = 'Speichert 20 Testbilder in der Datenbank des Geräts. Nach einem Neustart prüfen Sie, ob alle unverändert da sind.';
    const zeile = document.createElement('div');
    zeile.className = 'knopfzeile';
    const speichern = knopf(`${ANZAHL} Testbilder erzeugen und speichern`, 'primary');
    const pruefen = knopf('Nach Neustart prüfen');
    const loeschen = knopf('Löschen', 'ghost');
    zeile.append(speichern, pruefen, loeschen);
    const status = absatz('fotos-status', 'status');
    el.append(hinweis, zeile, status);

    const sperre = (an) => [speichern, pruefen, loeschen].forEach((b) => (b.disabled = an));

    speichern.addEventListener('click', async () => {
      sperre(true);
      try {
        const start = performance.now();
        let bytes = 0;
        for (let i = 0; i < ANZAHL; i++) {
          status.textContent = `Bild ${i + 1} von ${ANZAHL}`;
          const daten = await (await makeTestPhoto(i)).arrayBuffer();
          const sha256 = await sha256Hex(daten);
          await ctx.db.putPhoto({ id: `test-${String(i + 1).padStart(2, '0')}`, data: daten, sha256, width: 1600, height: 1200, bytes: daten.byteLength });
          bytes += daten.byteLength;
        }
        const ms = Math.round(performance.now() - start);
        status.textContent = `${ANZAHL} Bilder gespeichert (${formatBytes(bytes)}, ${(ms / 1000).toFixed(1)} s)`;
        ctx.report.set('fotos.gespeichert', { anzahl: ANZAHL, bytes, ms });
      } catch (fehler) {
        status.textContent = describeError(fehler);
        ctx.report.set('fotos.fehler', describeError(fehler));
      } finally {
        sperre(false);
      }
    });

    pruefen.addEventListener('click', async () => {
      sperre(true);
      try {
        const alle = await ctx.db.allPhotos();
        if (!alle.length) {
          status.textContent = 'Keine Testbilder gespeichert.';
          ctx.report.set('fotos.geprueft', { anzahl: 0, unveraendert: 0 });
          return;
        }
        let unveraendert = 0;
        let bytes = 0;
        for (const rec of alle) {
          bytes += rec.data.byteLength;
          if (rec.data.byteLength === rec.bytes && (await sha256Hex(rec.data)) === rec.sha256) unveraendert++;
        }
        status.textContent = `${unveraendert} von ${alle.length} unverändert (${formatBytes(bytes)})`;
        ctx.report.set('fotos.geprueft', { anzahl: alle.length, unveraendert, bytes });
      } catch (fehler) {
        status.textContent = describeError(fehler);
      } finally {
        sperre(false);
      }
    });

    loeschen.addEventListener('click', async () => {
      try {
        await ctx.db.clearPhotos();
        status.textContent = 'Testbilder gelöscht.';
      } catch (fehler) {
        status.textContent = describeError(fehler);
      }
    });
  },
};

function eingabe(text, quelle, capture) {
  const label = document.createElement('label');
  label.className = 'knopf';
  label.append(text);
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.className = 'versteckt';
  input.dataset.quelle = quelle;
  if (capture) input.setAttribute('capture', capture);
  label.append(input);
  return { label, input };
}

export const kameraSection = {
  id: 'kamera',
  titel: 'Kamera',
  mount(el, ctx) {
    const hinweis = document.createElement('p');
    hinweis.textContent = 'Das Foto wird auf 1600 Pixel an der langen Kante verkleinert. Achten Sie darauf, dass keine Personen im Bild sind.';
    const zeile = document.createElement('div');
    zeile.className = 'knopfzeile';
    const aufnehmen = eingabe('Foto aufnehmen', 'aufnehmen', 'environment');
    const waehlen = eingabe('Foto wählen', 'waehlen');
    zeile.append(aufnehmen.label, waehlen.label);
    const fehler = absatz('kamera-fehler', 'alert');
    fehler.hidden = true;
    const platz = document.createElement('div');
    el.append(hinweis, zeile, fehler, platz);

    for (const { label, input } of [aufnehmen, waehlen]) {
      // iOS kann die App während der Kamera beenden: den Bericht vorher sichern
      label.addEventListener('click', () => speichereBericht(ctx.report));
      input.addEventListener('change', async () => {
        const datei = input.files[0];
        input.value = '';
        if (!datei) return;
        platz.replaceChildren();
        fehler.hidden = true;
        const quelle = input.dataset.quelle;
        try {
          const start = performance.now();
          const r = await shrinkImage(datei, { maxEdge: 1600, quality: 0.75, maxBytes: ZIEL_BYTES });
          const ms = Math.round(performance.now() - start);
          const box = document.createElement('div');
          box.id = 'kamera-ergebnis';
          Object.entries({
            breite: r.width, hoehe: r.height, bytes: r.blob.size, methode: r.methode, 'quelle-breite': r.quelle.width, 'quelle-hoehe': r.quelle.height,
            qualitaet: r.qualitaet, versuche: r.versuche, 'ziel-erreicht': r.zielErreicht,
          }).forEach(([k, v]) => box.setAttribute(`data-${k}`, String(v)));
          const bild = document.createElement('img');
          bild.className = 'vorschau';
          bild.alt = 'Vorschau des verkleinerten Fotos';
          bild.src = URL.createObjectURL(r.blob);
          const text = document.createElement('p');
          text.className = 'status';
          text.textContent =
            `Original ${r.quelle.width} x ${r.quelle.height} Pixel, ${formatBytes(datei.size)}. ` +
            `Ergebnis ${r.width} x ${r.height} Pixel, ${formatBytes(r.blob.size)}, ${ms} ms, Methode ${r.methode}. ` +
            `Qualität ${r.qualitaet} nach ${r.versuche} ${r.versuche === 1 ? 'Versuch' : 'Versuchen'}.` +
            (r.zielErreicht ? '' : ` Ziel von ${formatBytes(ZIEL_BYTES)} nicht erreicht.`);
          box.append(bild, text);
          platz.append(box);
          ctx.report.set(`kamera.${quelle}`, { original: { ...r.quelle, bytes: datei.size }, ergebnis: { width: r.width, height: r.height, bytes: r.blob.size, qualitaet: r.qualitaet, versuche: r.versuche, zielErreicht: r.zielErreicht }, ms, methode: r.methode, typ: datei.type });
        } catch (e) {
          fehler.textContent = describeError(e);
          fehler.hidden = false;
          ctx.report.set(`kamera.${quelle}`, { fehler: describeError(e), typ: datei.type, bytes: datei.size });
        }
      });
    }
  },
};
