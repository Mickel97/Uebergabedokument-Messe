// Abschnitt 06 Mängelliste: Lesekarten mit Priorität, Gewerk, Ort, Beschreibung, Frist, Verantwortlich, erledigt am und Sichtvermerk
// (Spec 5.11). Erfasst und bearbeitet wird im Blatt «Mangel erfassen» (mangel-dialog.js). Fotos je Mangel: js/form/fotos.js.
import { gewerkName } from '../anzeige.js';
import { APP_TEXTE, MANGEL_FELDER, PRIORITAETEN, TEXTE } from '../schema.js';
import { PDF_WARNUNG_BYTES } from '../foto.js';
import { formatBytes } from '../format.js';
import { entferneZeile, fotoUebersicht } from '../protokoll.js';
import { schliesseOffenesBlatt } from './blatt.js';
import { el, symbol } from './dom.js';
import { baueFotos, gibFotoUrlsFrei } from './fotos.js';
import { dialogMoeglich, oeffneMangelDialog } from './mangel-dialog.js';

function legende() {
  return el(
    'div',
    { class: 'prio-legende' },
    el('div', { class: 't', text: TEXTE.prioTitel }),
    ...PRIORITAETEN.map((p) => el('div', {}, el('span', { class: 'pnum', text: p.nr }), el('span', { text: p.text }))),
  );
}

// Eine Zeile «Etikett: Wert» der Karte. Leere Angaben entfallen.
const angabe = (schluessel, wert) => (String(wert ?? '').trim() ? el('p', { class: 'm-angabe' }, el('b', { text: `${MANGEL_FELDER[schluessel]}: ` }), wert) : null);

function karte(ctx, m, nummer) {
  const titelId = `mangel-titel-${m.id}`;
  // Prioritäts-Feld: ohne Priorität ein leeres Feld (nur zur Ausrichtung, für Screenreader nicht da)
  const prio = m.prio
    ? el('span', { class: 'm-prio', role: 'img', 'aria-label': APP_TEXTE.prioNummer.replace('{n}', m.prio), text: m.prio })
    : el('span', { class: 'm-prio leer', 'aria-hidden': 'true' });
  // Nur im Entwurf lässt sich bearbeiten (abgeschlossen oder in einem zweiten Fenster: nur lesen)
  const bearbeiten = ctx.nurLesen || !dialogMoeglich() ? null : el('button', { type: 'button', class: 'symbol m-bearbeiten', 'aria-label': APP_TEXTE.mangelBearbeiten.replace('{n}', String(nummer)) }, symbol('stift'));
  bearbeiten?.addEventListener('click', () => oeffneMangelDialog(ctx, { mangelId: m.id }));
  const ort = [gewerkName(m.gewerk).trim(), String(m.ort ?? '').trim()].filter(Boolean).join(', ');
  const text = String(m.text ?? '').trim();
  return el(
    'article',
    { class: 'mangel', dataset: { id: m.id }, 'aria-labelledby': titelId },
    el('div', { class: 'm-kopf' }, prio, el('h3', { class: 'm-titel', id: titelId, text: `Mangel ${nummer}` }), bearbeiten),
    ort || text ? el('div', { class: 'm-inhalt' }, ort ? el('p', { class: 'm-ort', text: ort }) : null, text ? el('p', { class: 'm-text', text: m.text }) : null) : null,
    el('div', { class: 'm-angaben' }, angabe('frist', m.frist), angabe('verantw', m.verantw), angabe('erledigt', m.erledigt), angabe('visum', m.visum)),
    baueFotos(ctx, m),
  );
}

export function baueMaengel(ctx) {
  const liste = el('div', { id: 'maengelliste' });
  // Gesamtgrösse aller Fotos mit Warnung ab 15 MB (so gross wird auch das PDF)
  const gesamt = el('p', { id: 'fotos-gesamt', class: 'status', hidden: true });
  const warnung = el('p', { id: 'fotos-warnung', class: 'hinweisbox', role: 'status', text: APP_TEXTE.fotosZuGross, hidden: true });
  ctx.fotoSummeAktualisieren = () => {
    const u = fotoUebersicht(ctx.protokoll);
    gesamt.hidden = u.anzahl === 0;
    gesamt.textContent = u.anzahl ? APP_TEXTE.fotosGesamt.replace('{n}', String(u.anzahl)).replace('{gr}', formatBytes(u.bytes)) : '';
    warnung.hidden = u.bytes <= PDF_WARNUNG_BYTES;
  };
  const zeichne = () => {
    gibFotoUrlsFrei(ctx);
    liste.replaceChildren(...ctx.protokoll.maengel.map((m, i) => karte(ctx, m, i + 1)));
    ctx.fotoSummeAktualisieren();
  };
  ctx.zeichneMaengel = zeichne;
  // Fokus auf den Stift der Karte (nach dem Schliessen eines Blatts), die Karte kommt dabei in den Blick
  ctx.fokusMangel = (id) => liste.querySelector(`.mangel[data-id="${id}"] .m-bearbeiten`)?.focus();
  const hinzufuegen = ctx.nurLesen || !dialogMoeglich() ? null : el('button', { type: 'button', id: 'knopf-neuer-mangel', class: 'small zeilenknopf', text: TEXTE.knopfMangel });
  // «+ Mangel erfassen» (Liste und Fussleiste): das Blatt ohne Position. Erst «Mangel übernehmen» legt etwas an.
  const neuerMangel = () => {
    oeffneMangelDialog(ctx, { neu: true });
  };
  hinzufuegen?.addEventListener('click', neuerMangel);
  ctx.neuerMangel = neuerMangel; // auch die Fussleiste öffnet so das Blatt

  // Mangel entfernen (aus dem Blatt). Liest die Foto-Kennungen erst jetzt aus dem Protokoll. Gibt 'abgelehnt' (Rückfrage zu Fotos mit
  // «Abbrechen» beantwortet, das Blatt bleibt offen), 'zurueck' (Rückfrage zu den Unterschriften abgebrochen) oder 'ok' zurück.
  ctx.entferneMangel = async (id) => {
    const m = ctx.protokoll.maengel.find((x) => x.id === id);
    if (!m) {
      schliesseOffenesBlatt();
      return 'ok';
    }
    const stelle = ctx.protokoll.maengel.indexOf(m);
    const fotoIds = (m.fotos ?? []).map((f) => f.id);
    if (fotoIds.length && !window.confirm(APP_TEXTE.rueckfrageMangelMitFotos)) return 'abgelehnt';
    entferneZeile(ctx.protokoll, 'maengel', id);
    const gilt = ctx.aenderung(); // bei abgebrochener Rückfrage ist der Stand zurück und das Formular neu gezeichnet (das Blatt schliesst dabei)
    schliesseOffenesBlatt();
    if (!gilt) {
      ctx.fokusMangel(id);
      return 'zurueck';
    }
    zeichne();
    ctx.markenAktualisieren(); // die Position in der Checkliste zeigt wieder «Mangel erfassen»
    // Fokus: der Stift der Karte an derselben Stelle, sonst der vorherigen, sonst «+ Mangel erfassen»
    const karten = [...liste.querySelectorAll('.mangel')];
    const ziel = karten[Math.min(stelle, karten.length - 1)]?.querySelector('.m-bearbeiten') ?? document.getElementById('knopf-neuer-mangel');
    ziel?.focus();
    // Die Bilder erst löschen, wenn das Protokoll ohne den Mangel gesichert ist
    try {
      if (fotoIds.length && (await ctx.flush()) === 'fertig') for (const fid of fotoIds) await ctx.db.loescheFoto(fid).catch(() => {});
    } catch {
      /* ein liegengebliebenes Bild räumt das Öffnen später auf */
    }
    return 'ok';
  };
  zeichne();
  return [legende(), liste, hinzufuegen, gesamt, warnung];
}
