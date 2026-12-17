// Fotos eines Mangels: Kamera und Galerie, Verkleinern, Vorschau, Bildunterschrift, Entfernen.
// Das Bild liegt im Foto-Store der Datenbank, das Protokoll trägt nur die Metadaten (m.fotos).
import { describeError } from '../errors.js';
import { bereiteFotoVor } from '../foto.js';
import { entferneFoto, fuegeFotoHinzu, setzeFotoText } from '../protokoll.js';
import { APP_TEXTE } from '../schema.js';
import { bindeEingabe, el } from './dom.js';

const neueId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// Gibt alle Vorschau-URLs frei (beim Neuzeichnen der Mängelliste und beim Verlassen).
export function gibFotoUrlsFrei(ctx) {
  for (const url of ctx.fotoUrls) URL.revokeObjectURL(url);
  ctx.fotoUrls.clear();
}

export function baueFotos(ctx, m) {
  const liste = el('ul', { class: 'fotoliste' });
  const status = el('p', { class: 'foto-status status', role: 'status' });
  const kamera = el('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'foto-feld', tabindex: '-1', 'aria-hidden': 'true' });
  const galerie = el('input', { type: 'file', accept: 'image/*', multiple: true, class: 'foto-feld', tabindex: '-1', 'aria-hidden': 'true' });
  const aufnehmen = el('button', { type: 'button', class: 'foto-aufnehmen', text: APP_TEXTE.knopfFotoAufnehmen });
  const waehlen = el('button', { type: 'button', class: 'foto-waehlen', text: APP_TEXTE.knopfFotoWaehlen });
  const wurzel = el(
    'div',
    { class: 'fotos' },
    el('div', { class: 'foto-kopf' }, el('b', { text: APP_TEXTE.fotosTitel }), el('span', { class: 'foto-hinweis', text: APP_TEXTE.fotoHinweisPersonen })),
    el('div', { class: 'knopfzeile' }, aufnehmen, waehlen, kamera, galerie),
    status,
    liste,
  );

  const meldung = (fehler) => {
    status.textContent = APP_TEXTE.fotoFehler.replace('{grund}', describeError(fehler));
  };

  function zeichneListe() {
    if (!wurzel.isConnected) return;
    liste.replaceChildren(
      ...(m.fotos ?? []).map((f, i) => {
        const bild = el('div', { class: 'foto-bild' });
        // Das Bild kommt aus dem Speicher. Fehlt es, steht ein Hinweis da statt eines leeren Rahmens.
        ctx.db
          .ladeFoto(f.id)
          .then((r) => {
            if (!r) throw new Error('fehlt');
            const url = URL.createObjectURL(new Blob([r.data], { type: r.typ || 'image/jpeg' }));
            ctx.fotoUrls.add(url);
            bild.replaceChildren(el('img', { src: url, alt: f.bildtext || `${APP_TEXTE.fotosTitel} ${i + 1}`, width: f.breite, height: f.hoehe }));
          })
          .catch(() => bild.replaceChildren(el('span', { class: 'foto-fehlt', text: APP_TEXTE.fotoFehlt })));
        const text = el('input', { type: 'text', class: 'bildtext', maxlength: '200', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', 'aria-label': `${APP_TEXTE.labelBildtext} ${i + 1}` });
        text.value = f.bildtext ?? '';
        bindeEingabe(ctx, text, (wert) => setzeFotoText(ctx.protokoll, m.id, f.id, wert));
        const weg = el('button', { type: 'button', class: 'small ghost foto-entfernen', text: APP_TEXTE.knopfFotoEntfernen, 'aria-label': `${APP_TEXTE.knopfFotoEntfernen} ${i + 1}` });
        weg.addEventListener('click', () => entfernen(f));
        return el('li', { class: 'foto', dataset: { id: f.id } }, bild, el('label', { class: 'bildtext-etikett', text: APP_TEXTE.labelBildtext }), text, weg);
      }),
    );
  }

  async function entfernen(f) {
    entferneFoto(ctx.protokoll, m.id, f.id);
    ctx.aenderung();
    ctx.fotoSummeAktualisieren();
    zeichneListe();
    try {
      // Das Bild erst löschen, wenn das Protokoll ohne Verweis gesichert ist
      if ((await ctx.flush()) === 'fertig') await ctx.db.loescheFoto(f.id);
    } catch (fehler) {
      meldung(fehler);
    }
  }

  // Dateien nacheinander verarbeiten, auch wenn zwischendurch weitere gewählt werden
  let kette = Promise.resolve();
  async function verarbeite(dateien) {
    const protokollId = ctx.protokoll.id;
    status.textContent = '';
    let n = 0;
    let gescheitert = false;
    for (const datei of dateien) {
      n += 1;
      status.textContent = dateien.length > 1 ? APP_TEXTE.fotoWirdVerarbeitetN.replace('{i}', String(n)).replace('{n}', String(dateien.length)) : APP_TEXTE.fotoWirdVerarbeitet;
      const id = neueId();
      let imSpeicher = false;
      let verweis = false;
      try {
        const foto = await bereiteFotoVor(datei);
        const testFehler = globalThis.__uebergabeTest?.speichereFotoFehler; // Prüfhaken: Speicher voll
        if (testFehler) throw new DOMException('Speicher voll', testFehler);
        await ctx.db.speichereFoto({ id, protokollId, mangelId: m.id, data: foto.data, bytes: foto.bytes, typ: foto.typ });
        imSpeicher = true;
        globalThis.__uebergabeTest?.nachFotoGespeichert?.(); // Prüfhaken: etwas geschieht zwischen Bild und Verweis
        // Inzwischen kann der Mangel entfernt oder das Formular geleert worden sein: dann kein Verweis, Bild wieder löschen
        if (ctx.protokoll.id !== protokollId || !ctx.protokoll.maengel.some((x) => x.id === m.id)) break;
        fuegeFotoHinzu(ctx.protokoll, m.id, { id, bytes: foto.bytes, breite: foto.breite, hoehe: foto.hoehe });
        verweis = true;
        ctx.aenderung();
        ctx.fotoSummeAktualisieren();
        zeichneListe();
        await ctx.flush();
      } catch (fehler) {
        gescheitert = true;
        meldung(fehler);
        if (fehler?.name === 'QuotaExceededError') break;
      } finally {
        if (imSpeicher && !verweis) await ctx.db.loescheFoto(id).catch(() => {});
      }
    }
    if (!gescheitert) status.textContent = '';
  }

  const nimm = (eingabe) => () => {
    const dateien = [...eingabe.files];
    eingabe.value = ''; // dieselbe Datei lässt sich danach erneut wählen
    if (dateien.length) kette = kette.then(() => verarbeite(dateien));
  };
  kamera.addEventListener('change', nimm(kamera));
  galerie.addEventListener('change', nimm(galerie));

  // Der Entwurf wird vor dem Öffnen des Dateidialogs gesichert: iOS kann die App während der Kamera beenden.
  const oeffne = (eingabe) => () => {
    ctx.flush().catch(() => {});
    eingabe.click();
  };
  aufnehmen.addEventListener('click', oeffne(kamera));
  waehlen.addEventListener('click', oeffne(galerie));

  // Die Liste wird gezeichnet, sobald die Karte im Dokument steht (isConnected)
  queueMicrotask(zeichneListe);
  return wurzel;
}
