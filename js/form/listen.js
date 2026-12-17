// Tabellen mit Zeilen: Anwesende, Schlüssel, Nachbestellungen. Zeilen werden über feste IDs angesprochen.
import { entferneZeile, fuegeZeileHinzu, setzeZeile } from '../protokoll.js';
import { autoWachsen, bindeEingabe, el, tastaturAttribute } from './dom.js';

const ZEILEN_FELDER = {
  anz: { type: 'number', min: '0', inputmode: 'numeric' },
  was: { textarea: true },
};

function zelle(ctx, liste, zeile, feld, beschriftung) {
  const art = ZEILEN_FELDER[feld] ?? {};
  const gemeinsam = { 'data-feld': feld, 'aria-label': beschriftung, ...tastaturAttribute(`zeile_${feld}`, art.textarea ? 'textarea' : 'input') };
  const eingabe = art.textarea
    ? el('textarea', { ...gemeinsam, rows: '1', class: 'mitwachsen' })
    : el('input', { ...gemeinsam, type: art.type ?? 'text', min: art.min, inputmode: art.inputmode, autocapitalize: art.type ? undefined : 'sentences' });
  eingabe.value = zeile[feld] ?? '';
  bindeEingabe(ctx, eingabe, (wert) => {
    setzeZeile(ctx.protokoll, liste, zeile.id, feld, wert);
    if (art.textarea) autoWachsen(eingabe);
  });
  return el('td', { 'data-label': beschriftung }, eingabe);
}

// Rückgabe: [Tabelle, Knopf zum Hinzufügen]
export function baueListe(ctx, { liste, felder, kopf, breiten, knopf }) {
  const tbody = el('tbody');
  const tabelle = el(
    'table',
    { class: 'liste' },
    el('thead', {}, el('tr', {}, ...kopf.map((k, i) => el('th', { text: k, style: breiten[i] ? `width:${breiten[i]}` : undefined })), el('th', { class: 'aktion', style: 'width:48px' }))),
    tbody,
  );
  function zeichne(fokusId) {
    tbody.replaceChildren(
      ...ctx.protokoll[liste].map((zeile) => {
        const entfernen = el('button', { type: 'button', class: 'small ghost', 'aria-label': 'Zeile entfernen', title: 'Zeile entfernen', text: '×' });
        entfernen.addEventListener('click', () => {
          entferneZeile(ctx.protokoll, liste, zeile.id);
          ctx.aenderung();
          zeichne();
        });
        return el('tr', { dataset: { id: zeile.id } }, ...felder.map((f, i) => zelle(ctx, liste, zeile, f, kopf[i])), el('td', { class: 'aktion' }, entfernen));
      }),
    );
    tbody.querySelectorAll('textarea.mitwachsen').forEach(autoWachsen);
    if (fokusId) tbody.querySelector(`tr[data-id="${fokusId}"] input, tr[data-id="${fokusId}"] textarea`)?.focus();
  }
  const hinzufuegen = el('button', { type: 'button', class: 'small zeilenknopf', text: knopf });
  hinzufuegen.addEventListener('click', () => {
    const zeile = fuegeZeileHinzu(ctx.protokoll, liste);
    ctx.aenderung();
    zeichne(zeile.id);
  });
  zeichne();
  ctx.nachDemEinfuegen.push(() => tbody.querySelectorAll('textarea.mitwachsen').forEach(autoWachsen));
  return [tabelle, hinzufuegen];
}
