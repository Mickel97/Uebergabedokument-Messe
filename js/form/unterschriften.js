// Abschnitt 09 Unterschriften: EVENOMENT links, Kunde rechts. Name, Ort, Datum und gezeichnete Unterschrift.
import { TEXTE } from '../schema.js';
import { setzeUnterschrift } from '../protokoll.js';
import { createSignaturePad } from '../signature.js';
import { el, feldBlock } from './dom.js';

function box(ctx, art) {
  const vorsatz = art === 'E' ? 'sig_e' : 'sig_k';
  const canvas = el('canvas', { class: 'pad', 'data-sig': art, 'aria-label': `Unterschrift ${art === 'E' ? TEXTE.sigEvenoment : TEXTE.sigKunde}` });
  const pad = createSignaturePad(canvas, {
    onChange: (dataUrl) => {
      setzeUnterschrift(ctx.protokoll, art, dataUrl);
      ctx.aenderung();
    },
  });
  ctx.pads.push(pad);
  ctx.nachDemEinfuegen.push(() => pad.load(ctx.protokoll[`sig${art}`]?.bild ?? null).catch(() => {}));
  const loeschen = el('button', { type: 'button', class: 'small ghost', text: TEXTE.knopfUnterschriftLoeschen });
  loeschen.addEventListener('click', () => pad.clear());
  return el(
    'div',
    { class: 'sigbox' },
    el('h3', { text: art === 'E' ? TEXTE.sigEvenoment : TEXTE.sigKunde }),
    feldBlock(ctx, `${vorsatz}_name`, 12),
    el('div', { class: 'grid', style: 'margin-top:6px' }, feldBlock(ctx, `${vorsatz}_ort`, 6), feldBlock(ctx, `${vorsatz}_datum`, 6)),
    el('div', { style: 'margin-top:8px' }, canvas),
    el('div', { class: 'row' }, loeschen),
  );
}

export function baueUnterschriften(ctx) {
  return el('div', { class: 'sig' }, box(ctx, 'E'), box(ctx, 'K'));
}
