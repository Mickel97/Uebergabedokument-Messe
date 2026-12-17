// Abschnitt 06 Mängelliste: Karten mit Gewerk, Ort, Beschreibung, Priorität, Frist, Verantwortlich, erledigt, Visum.
// Fotos folgen in Phase 3.
import { GEWERKE, MANGEL_FELDER, PRIORITAETEN, TEXTE, VERANTWORTLICH } from '../schema.js';
import { entferneZeile, fuegeZeileHinzu, setzeZeile } from '../protokoll.js';
import { bindeEingabe, el } from './dom.js';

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
  let eingabe;
  if (art === 'select') {
    const optionen = schluessel === 'gewerk' ? [['', ''], ...GEWERKE.map((g) => [g.code, `${g.code} ${g.titel}`])] : VERANTWORTLICH.map((v) => [v, v]);
    eingabe = el('select', { id, 'data-feld': schluessel }, ...optionen.map(([w, t]) => el('option', { value: w, text: t })));
  } else if (art === 'textarea') {
    eingabe = el('textarea', { id, 'data-feld': schluessel, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'enter' });
  } else {
    eingabe = el('input', { id, type: 'text', 'data-feld': schluessel, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'next' });
  }
  eingabe.value = m[schluessel] ?? '';
  bindeEingabe(ctx, eingabe, (wert) => setzeZeile(ctx.protokoll, 'maengel', m.id, schluessel, wert));
  return el('div', { class: `f c${spanne}` }, etikett, eingabe);
}

function karte(ctx, m, nummer, neuZeichnen) {
  const entfernen = el('button', { type: 'button', class: 'small ghost', text: TEXTE.knopfEntfernen });
  entfernen.addEventListener('click', () => {
    entferneZeile(ctx.protokoll, 'maengel', m.id);
    ctx.aenderung();
    neuZeichnen();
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
      feld(ctx, m, 'frist', 4),
      feld(ctx, m, 'verantw', 4, 'select'),
      feld(ctx, m, 'erledigt', 4),
      feld(ctx, m, 'visum', 4),
    ),
  );
}

export function baueMaengel(ctx) {
  const liste = el('div', { id: 'maengelliste' });
  const zeichne = (fokusId) => {
    liste.replaceChildren(...ctx.protokoll.maengel.map((m, i) => karte(ctx, m, i + 1, zeichne)));
    if (fokusId) liste.querySelector(`.mangel[data-id="${fokusId}"] [data-feld="ort"]`)?.focus();
  };
  const hinzufuegen = el('button', { type: 'button', class: 'small zeilenknopf', text: TEXTE.knopfMangel });
  hinzufuegen.addEventListener('click', () => {
    const m = fuegeZeileHinzu(ctx.protokoll, 'maengel');
    ctx.aenderung();
    zeichne(m.id);
  });
  zeichne();
  return [legende(), liste, hinzufuegen];
}
