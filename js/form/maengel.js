// Abschnitt 06 Mängelliste: Karten mit Gewerk, Ort, Beschreibung, Priorität, Frist, Verantwortlich, erledigt, Visum.
// Fotos je Mangel: js/form/fotos.js.
import { APP_TEXTE, GEWERKE, MANGEL_FELDER, PERSONEN_EVENOMENT, PRIORITAETEN, TEXTE, personAnzeige, verantwortlichOptionen } from '../schema.js';
import { PDF_WARNUNG_BYTES } from '../foto.js';
import { formatBytes } from '../format.js';
import { entferneZeile, fotoUebersicht, fuegeZeileHinzu, setzeZeile } from '../protokoll.js';
import { auswahlMitHandeingabe, bindeEingabe, el } from './dom.js';
import { baueFotos, gibFotoUrlsFrei } from './fotos.js';

function legende() {
  return el(
    'div',
    { class: 'prio-legende' },
    el('div', { class: 't', text: TEXTE.prioTitel }),
    ...PRIORITAETEN.map((p) => el('div', {}, el('span', { class: 'pnum', text: p.nr }), el('span', { text: p.text }))),
  );
}

function feld(ctx, m, schluessel, spanne, art) {
  const id = `m-${m.id}-${schluessel}`;
  const etikett = el('label', { for: id, text: MANGEL_FELDER[schluessel] });
  const schreibe = (wert) => setzeZeile(ctx.protokoll, 'maengel', m.id, schluessel, wert);
  if (art === 'select') {
    // Auswahl, die sich auch von Hand ausfüllen lässt (Gewerk, Verantwortlich)
    const optionen = schluessel === 'gewerk' ? [['', ''], ...GEWERKE.map((g) => [g.code, `${g.code} ${g.titel}`])] : verantwortlichOptionen().map((v) => [v, v]);
    const { wurzel, auswahl } = auswahlMitHandeingabe(ctx, {
      id,
      optionen,
      aktuell: m[schluessel] ?? '',
      beschriftung: MANGEL_FELDER[schluessel],
      schreibe,
      auswahlAttribute: { 'data-feld': schluessel },
      textAttribute: { 'data-feld': `${schluessel}-text`, autocapitalize: 'sentences' },
    });
    if (schluessel !== 'verantw') return el('div', { class: `f c${spanne}` }, etikett, wurzel);
    // Eine Person mit Mobilnummer: Das schmale Auswahlfeld zeigt die Nummer auf dem Telefon nicht immer ganz, darum steht
    // der Wert, der ins PDF kommt, darunter.
    const imPdf = el('p', { class: 'status verantw-pdf', role: 'status' });
    const zeigeImPdf = () => {
      const person = PERSONEN_EVENOMENT.map(personAnzeige).includes(m.verantw);
      imPdf.textContent = person ? APP_TEXTE.verantwortlichImPdf.replace('{wert}', m.verantw) : '';
      imPdf.hidden = !person;
    };
    auswahl.addEventListener('change', zeigeImPdf);
    zeigeImPdf();
    return el('div', { class: `f c${spanne}` }, etikett, wurzel, imPdf);
  }
  let eingabe;
  if (art === 'textarea') {
    eingabe = el('textarea', { id, 'data-feld': schluessel, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'enter' });
  } else {
    eingabe = el('input', { id, type: 'text', 'data-feld': schluessel, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'next' });
  }
  eingabe.value = m[schluessel] ?? '';
  bindeEingabe(ctx, eingabe, schreibe);
  return el('div', { class: `f c${spanne}` }, etikett, eingabe);
}

function karte(ctx, m, nummer, neuZeichnen) {
  const entfernen = el('button', { type: 'button', class: 'small ghost', text: TEXTE.knopfEntfernen });
  entfernen.addEventListener('click', async () => {
    const fotoIds = (m.fotos ?? []).map((f) => f.id);
    if (fotoIds.length && !window.confirm(APP_TEXTE.rueckfrageMangelMitFotos)) return;
    entferneZeile(ctx.protokoll, 'maengel', m.id);
    if (!ctx.aenderung()) return; // Rückfrage zu den Unterschriften abgebrochen: Mangel und Fotos bleiben
    neuZeichnen();
    ctx.markenAktualisieren(); // die Position in der Checkliste zeigt wieder «Mangel erfassen»
    // Die Bilder erst löschen, wenn das Protokoll ohne den Mangel gesichert ist
    if (fotoIds.length && (await ctx.flush()) === 'fertig') for (const id of fotoIds) await ctx.db.loescheFoto(id).catch(() => {});
  });
  const prio = el('div', { class: 'prio', role: 'radiogroup' });
  for (const p of PRIORITAETEN) {
    const eingabe = el('input', { type: 'radio', name: `p_${m.id}`, value: p.nr, checked: m.prio === p.nr });
    eingabe.addEventListener('change', () => {
      setzeZeile(ctx.protokoll, 'maengel', m.id, 'prio', p.nr);
      ctx.aenderung();
    });
    prio.append(el('label', {}, eingabe, p.nr));
  }
  return el(
    'div',
    { class: 'mangel', dataset: { id: m.id } },
    el('div', { class: 'head' }, el('b', { text: `Mangel ${nummer}` }), el('span', {}, entfernen)),
    el(
      'div',
      { class: 'grid' },
      feld(ctx, m, 'gewerk', 4, 'select'),
      feld(ctx, m, 'ort', 8),
      feld(ctx, m, 'text', 12, 'textarea'),
      el('div', { class: 'f c4' }, el('label', { text: MANGEL_FELDER.prio }), prio),
      feld(ctx, m, 'frist', 8),
      // eigene Zeile: «Name, Mobilnummer» passt sonst auf Tablet und Computer nicht in die Auswahl
      feld(ctx, m, 'verantw', 12, 'select'),
      feld(ctx, m, 'erledigt', 6),
      feld(ctx, m, 'visum', 6),
    ),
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
  ctx.zeichneMaengel = (fokusId) => zeichne(fokusId);
  const zeichne = (fokusId) => {
    gibFotoUrlsFrei(ctx);
    liste.replaceChildren(...ctx.protokoll.maengel.map((m, i) => karte(ctx, m, i + 1, zeichne)));
    if (fokusId) liste.querySelector(`.mangel[data-id="${fokusId}"] [data-feld="ort"]`)?.focus();
    ctx.fotoSummeAktualisieren();
  };
  const hinzufuegen = el('button', { type: 'button', class: 'small zeilenknopf', text: TEXTE.knopfMangel });
  const neuerMangel = () => {
    const m = fuegeZeileHinzu(ctx.protokoll, 'maengel');
    if (!ctx.aenderung()) return; // Rückfrage zu den Unterschriften abgebrochen: das Formular ist neu gezeichnet
    zeichne(m.id);
  };
  hinzufuegen.addEventListener('click', neuerMangel);
  ctx.neuerMangel = neuerMangel; // auch die Fussleiste legt so einen Mangel an
  zeichne();
  return [legende(), liste, hinzufuegen, gesamt, warnung];
}
