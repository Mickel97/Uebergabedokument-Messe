// Abschnitt 05 Einweisung und übergebene Unterlagen: Häkchen in einer Spalte und Bemerkung.
import { UNTERLAGEN } from '../schema.js';
import { setzeUnterlage } from '../protokoll.js';
import { el, feldBlock } from './dom.js';

export function baueEinweisung(ctx) {
  const liste = el('div', { class: 'chk' });
  for (const u of UNTERLAGEN) {
    const eingabe = el('input', { type: 'checkbox', checked: Boolean(ctx.protokoll.unterlagen[u.id]), dataset: { id: u.id } });
    eingabe.addEventListener('change', () => {
      setzeUnterlage(ctx.protokoll, u.id, eingabe.checked);
      ctx.aenderung();
    });
    liste.append(el('label', {}, eingabe, el('span', { text: u.text })));
  }
  return [liste, el('div', { style: 'margin-top:10px' }, feldBlock(ctx, 'einweisung_bem', 12))];
}
