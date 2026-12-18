// Abschnitt 09 Unterschriften: EVENOMENT links, Kunde rechts. Name, Ort, Datum und gezeichnete Unterschrift.
import { APP_TEXTE, TEXTE } from '../schema.js';
import { setzeUnterschrift } from '../protokoll.js';
import { createSignaturePad } from '../signature.js';
import { el, feldBlock } from './dom.js';

function box(ctx, art) {
  const vorsatz = art === 'E' ? 'sig_e' : 'sig_k';
  // role img: ohne Rolle fehlt eine Zeichenfläche im Accessibility-Baum, der Name wäre für Screenreader nicht erreichbar
  const canvas = el('canvas', { class: 'pad', role: 'img', 'data-sig': art, 'aria-label': `Unterschrift ${art === 'E' ? TEXTE.sigEvenoment : TEXTE.sigKunde}` });
  // «Hier unterschreiben» steht auf der leeren Fläche und verschwindet beim ersten Strich (Spec 5.10)
  // Ein schreibgeschütztes Feld (abgeschlossen, anderes Fenster) lädt nicht zum Unterschreiben ein
  const hinweis = el('span', { class: 'pad-hinweis', 'aria-hidden': 'true', text: APP_TEXTE.sigHinweis, hidden: ctx.nurLesen || Boolean(ctx.protokoll[`sig${art}`]?.bild) });
  const feld = el('div', { class: `pad-feld${hinweis.hidden ? '' : ' leer'}` }, canvas, hinweis);
  const zeigeHinweis = () => {
    const leer = !ctx.nurLesen && pad.istLeer();
    hinweis.hidden = !leer;
    feld.classList.toggle('leer', leer);
  };
  const pad = createSignaturePad(canvas, {
    onChange: (dataUrl) => {
      setzeUnterschrift(ctx.protokoll, art, dataUrl);
      ctx.aenderung();
      zeigeHinweis();
    },
    onLaden: zeigeHinweis, // nach «Unterschriften löschen» durch die Rückfrage, nach dem Laden eines gespeicherten Bildes
  });
  canvas.addEventListener('pointerdown', zeigeHinweis); // der Strich beginnt schon beim Aufsetzen
  ctx.pads.push(pad);
  ctx.nachDemEinfuegen.push(() => pad.load(ctx.protokoll[`sig${art}`]?.bild ?? null).catch(() => {}).then(zeigeHinweis));
  const loeschen = el('button', { type: 'button', class: 'text-knopf', text: TEXTE.knopfUnterschriftLoeschen });
  loeschen.addEventListener('click', () => pad.clear());
  return el(
    'div',
    { class: 'sigbox' },
    el('div', { class: 'sig-kopf' }, el('h3', { text: art === 'E' ? TEXTE.sigEvenoment : TEXTE.sigKunde }), loeschen),
    feld,
    el('div', { class: 'sig-felder' }, feldBlock(ctx, `${vorsatz}_name`, 12), feldBlock(ctx, `${vorsatz}_ort`, 6), feldBlock(ctx, `${vorsatz}_datum`, 6)),
  );
}

export function baueUnterschriften(ctx) {
  return el('div', { class: 'sig' }, box(ctx, 'E'), box(ctx, 'K'));
}
