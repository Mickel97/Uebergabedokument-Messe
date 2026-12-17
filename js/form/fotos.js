// Fotos eines Mangels: Kamera und Galerie, Verkleinern, Vorschau, Bildunterschrift, Entfernen.
// Das Bild liegt im Foto-Store der Datenbank, das Protokoll trägt nur die Metadaten (m.fotos).
//
// Der Zustand der Verarbeitung gehört zum Mangel und zum Formular (ctx.fotoLaeufe), nicht zur Karte: Wird die Mängelliste
// neu gezeichnet oder die Ansicht gewechselt, läuft die Verarbeitung weiter, ohne dass die Anzeige oder die Daten
// auseinanderlaufen. Die Liste der Vorschauen wird nur ergänzt oder gekürzt, nie komplett ersetzt (sonst verlöre ein
// Eingabefeld mitten im Tippen den Fokus).
import { describeError } from '../errors.js';
import { bereiteFotoVor } from '../foto.js';
import { entferneFoto, fuegeFotoHinzu, setzeFotoText } from '../protokoll.js';
import { APP_TEXTE } from '../schema.js';
import { bindeEingabe, el } from './dom.js';

const neueId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// Läuft oder wartet irgendwo noch eine Foto-Verarbeitung? Dann darf das Protokoll nicht abgeschlossen werden.
export const fotosWerdenVerarbeitet = (ctx) => [...ctx.fotoLaeufe.values()].some((l) => l.offen > 0);

// Gibt alle Vorschau-URLs frei (beim Neuzeichnen der Mängelliste und beim Verlassen).
export function gibFotoUrlsFrei(ctx) {
  for (const url of ctx.fotoUrls.values()) URL.revokeObjectURL(url);
  ctx.fotoUrls.clear();
}

function gibUrlFrei(ctx, fotoId) {
  const url = ctx.fotoUrls.get(fotoId);
  if (url) URL.revokeObjectURL(url);
  ctx.fotoUrls.delete(fotoId);
}

function holeLauf(ctx, mangelId) {
  let lauf = ctx.fotoLaeufe.get(mangelId);
  if (!lauf) {
    lauf = { kette: Promise.resolve(), fortschritt: '', meldungen: [], offen: 0 };
    ctx.fotoLaeufe.set(mangelId, lauf);
  }
  return lauf;
}

const ansicht = (ctx, mangelId) => ctx.fotoAnsichten.get(mangelId);

// Dateien eines Mangels nacheinander verarbeiten. Nach jedem Foto wird die aktuell sichtbare Karte des Mangels aktualisiert.
async function verarbeite(ctx, mangelId, dateien) {
  const lauf = holeLauf(ctx, mangelId);
  const protokollId = ctx.protokoll.id;
  lauf.meldungen = [];
  lauf.fortschritt = '';
  ansicht(ctx, mangelId)?.zeichneStatus();
  let n = 0;
  for (const datei of dateien) {
    // Beim Verlassen des Formulars wird das laufende Foto noch fertig gespeichert, die übrigen entfallen
    if (ctx.beendet) break;
    n += 1;
    lauf.fortschritt = dateien.length > 1 ? APP_TEXTE.fotoWirdVerarbeitetN.replace('{i}', String(n)).replace('{n}', String(dateien.length)) : APP_TEXTE.fotoWirdVerarbeitet;
    ansicht(ctx, mangelId)?.zeichneStatus();
    const id = neueId();
    let imSpeicher = false;
    let verweis = false;
    try {
      const pause = globalThis.__uebergabeTest?.fotoVerzoegerungMs; // Prüfhaken: Verarbeitung verlangsamen
      if (pause) await new Promise((ok) => setTimeout(ok, pause));
      const foto = await bereiteFotoVor(datei);
      const testFehler = globalThis.__uebergabeTest?.speichereFotoFehler; // Prüfhaken: Speicher voll
      if (testFehler) throw new DOMException('Speicher voll', testFehler);
      await ctx.db.speichereFoto({ id, protokollId, mangelId, data: foto.data, bytes: foto.bytes, typ: foto.typ });
      imSpeicher = true;
      globalThis.__uebergabeTest?.nachFotoGespeichert?.(); // Prüfhaken: etwas geschieht zwischen Bild und Verweis
      // Inzwischen kann der Mangel entfernt oder das Formular geleert worden sein: dann kein Verweis, Bild wieder löschen
      if (ctx.protokoll.id !== protokollId || !ctx.protokoll.maengel.some((x) => x.id === mangelId)) break;
      fuegeFotoHinzu(ctx.protokoll, mangelId, { id, bytes: foto.bytes, breite: foto.breite, hoehe: foto.hoehe });
      verweis = true;
      // Wird die Rückfrage zu den Unterschriften abgebrochen, ist die Änderung zurückgenommen: das Foto entfällt samt Bild
      if (!ctx.aenderung()) {
        verweis = false;
        break;
      }
      ctx.fotoSummeAktualisieren();
      ansicht(ctx, mangelId)?.zeichneListe();
      await ctx.flush();
    } catch (fehler) {
      lauf.meldungen.push(APP_TEXTE.fotoFehler.replace('{grund}', describeError(fehler)));
      ansicht(ctx, mangelId)?.zeichneStatus();
      if (fehler?.name === 'QuotaExceededError') break;
    } finally {
      if (imSpeicher && !verweis) await ctx.db.loescheFoto(id).catch(() => {});
    }
  }
  lauf.fortschritt = '';
  ansicht(ctx, mangelId)?.zeichneStatus();
}

export function baueFotos(ctx, m) {
  const fortschritt = el('p', { class: 'foto-fortschritt' });
  const meldungen = el('div', { class: 'foto-meldungen' });
  const status = el('div', { class: 'foto-status status', role: 'status' }, fortschritt, meldungen);
  const liste = el('ul', { class: 'fotoliste' });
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
  const eintraege = new Map(); // Foto-ID -> li

  function zeichneStatus() {
    const lauf = holeLauf(ctx, m.id);
    fortschritt.textContent = lauf.fortschritt;
    meldungen.replaceChildren(...lauf.meldungen.map((t) => el('p', { text: t })));
  }

  function baueEintrag(f) {
    const bild = el('div', { class: 'foto-bild' });
    const li = el('li', { class: 'foto', dataset: { id: f.id } });
    // Das Bild kommt aus dem Speicher. Fehlt es, steht ein Hinweis da statt eines leeren Rahmens.
    ctx.db
      .ladeFoto(f.id)
      .then((r) => {
        if (!r) throw new Error('fehlt');
        if (!li.isConnected && !eintraege.has(f.id)) return; // inzwischen entfernt
        const url = URL.createObjectURL(new Blob([r.data], { type: r.typ || 'image/jpeg' }));
        gibUrlFrei(ctx, f.id);
        ctx.fotoUrls.set(f.id, url);
        bild.replaceChildren(el('img', { src: url, alt: li.dataset.beschreibung || APP_TEXTE.fotosTitel, width: f.breite, height: f.hoehe }));
      })
      .catch(() => bild.replaceChildren(el('span', { class: 'foto-fehlt', text: APP_TEXTE.fotoFehlt })));
    const feldId = `bt-${f.id}`;
    const text = el('input', { type: 'text', id: feldId, class: 'bildtext', maxlength: '200', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done' });
    text.value = f.bildtext ?? '';
    bindeEingabe(ctx, text, (wert) => setzeFotoText(ctx.protokoll, m.id, f.id, wert));
    const weg = el('button', { type: 'button', class: 'small ghost foto-entfernen', text: APP_TEXTE.knopfFotoEntfernen });
    weg.addEventListener('click', () => entfernen(f));
    li.append(bild, el('label', { class: 'bildtext-etikett', for: feldId, text: APP_TEXTE.labelBildtext }), text, weg);
    return li;
  }

  // Gleicht die Liste mit m.fotos ab: Neues anhängen, Entferntes herausnehmen, Vorhandenes unberührt lassen.
  function zeichneListe() {
    if (!wurzel.isConnected) return;
    const aktuell = m.fotos ?? [];
    const ids = new Set(aktuell.map((f) => f.id));
    for (const [id, li] of eintraege) {
      if (ids.has(id)) continue;
      gibUrlFrei(ctx, id);
      li.remove();
      eintraege.delete(id);
    }
    aktuell.forEach((f, i) => {
      let li = eintraege.get(f.id);
      if (!li) {
        li = baueEintrag(f);
        eintraege.set(f.id, li);
      }
      if (liste.children[i] !== li) liste.insertBefore(li, liste.children[i] ?? null);
      // Nummer für Screenreader und Bildbeschreibung
      li.dataset.beschreibung = f.bildtext || `${APP_TEXTE.fotosTitel} ${i + 1}`;
      li.querySelector('.foto-entfernen').setAttribute('aria-label', `${APP_TEXTE.knopfFotoEntfernen} ${i + 1}`);
      const img = li.querySelector('img');
      if (img) img.alt = li.dataset.beschreibung;
    });
  }

  async function entfernen(f) {
    entferneFoto(ctx.protokoll, m.id, f.id);
    if (!ctx.aenderung()) return; // Rückfrage zu den Unterschriften abgebrochen: Foto und Bild bleiben
    ctx.fotoSummeAktualisieren();
    zeichneListe();
    try {
      // Das Bild erst löschen, wenn das Protokoll ohne Verweis wirklich gesichert ist. Sonst bliebe im gespeicherten
      // Stand ein Verweis ohne Bild. Ein liegengebliebenes Bild räumt das Öffnen später auf.
      if ((await ctx.flush()) === 'fertig') await ctx.db.loescheFoto(f.id);
    } catch (fehler) {
      const lauf = holeLauf(ctx, m.id);
      lauf.meldungen.push(APP_TEXTE.fotoFehler.replace('{grund}', describeError(fehler)));
      zeichneStatus();
    }
  }

  const nimm = (eingabe) => () => {
    const dateien = [...eingabe.files];
    eingabe.value = ''; // dieselbe Datei lässt sich danach erneut wählen
    if (!dateien.length) return;
    const lauf = holeLauf(ctx, m.id);
    lauf.offen += 1;
    lauf.kette = lauf.kette.then(() => verarbeite(ctx, m.id, dateien)).finally(() => {
      lauf.offen -= 1;
    });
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

  // Diese Karte ist ab jetzt die sichtbare Ansicht des Mangels (eine neu gezeichnete Mängelliste ersetzt die alte)
  ctx.fotoAnsichten.set(m.id, { zeichneListe, zeichneStatus });
  // Gezeichnet wird, sobald die Karte im Dokument steht (isConnected)
  queueMicrotask(() => {
    zeichneListe();
    zeichneStatus();
  });
  return wurzel;
}
