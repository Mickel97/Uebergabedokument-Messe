// Pop-up «Mangel erfassen»: Wird bei einer Position der Checkliste «Mangel» gewählt, öffnet sich ein Fenster, in dem der
// Mangel gleich mit vorgewähltem Gewerk erfasst wird. «Mangel übernehmen» legt einen Eintrag in der Mängelliste an,
// «Abbrechen» (oder Esc) legt nichts an. Wo das Browser-Element <dialog> fehlt (sehr alte Geräte), bleibt es beim Status.
import { fuegeMangelZurPositionHinzu } from '../protokoll.js';
import { APP_TEXTE, GEWERKE, MANGEL_FELDER, PRIORITAETEN, verantwortlichOptionen } from '../schema.js';
import { auswahlMitHandeingabe, el } from './dom.js';

export const dialogMoeglich = () => typeof HTMLDialogElement === 'function' && typeof document.createElement('dialog').showModal === 'function';

// Gibt true zurück, wenn das Fenster geöffnet wurde.
export function oeffneMangelDialog(ctx, { code, positionsId, positionsText }) {
  if (!dialogMoeglich() || document.querySelector('dialog.mangel-dialog')) return false;
  const gewerk = GEWERKE.find((g) => g.code === code);
  const werte = { verantw: 'EVENOMENT AG', prio: '' };

  const feld = (id, text, steuer, spanne = 12) => el('div', { class: `f c${spanne}` }, el('label', { for: id, text }), steuer);
  const ort = el('input', { id: 'dlg-ort', type: 'text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'next' });
  const beschreibung = el('textarea', { id: 'dlg-text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'enter', rows: '3' });
  const frist = el('input', { id: 'dlg-frist', type: 'text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done' });
  const prio = el('div', { class: 'prio', role: 'radiogroup', 'aria-label': MANGEL_FELDER.prio });
  for (const p of PRIORITAETEN) {
    const radio = el('input', { type: 'radio', name: 'dlg_prio', value: p.nr });
    radio.addEventListener('change', () => { werte.prio = p.nr; });
    prio.append(el('label', {}, radio, p.nr));
  }
  // Verantwortlich: gleiche Auswahl wie in der Mängelliste, auch von Hand ausfüllbar. Der Zustand liegt nur im Fenster.
  const verantw = auswahlMitHandeingabe({ neuzeichnen: false, aenderung() {} }, {
    id: 'dlg-verantw',
    optionen: verantwortlichOptionen().map((v) => [v, v]),
    aktuell: werte.verantw,
    beschriftung: MANGEL_FELDER.verantw,
    schreibe: (wert) => { werte.verantw = wert; },
    textAttribute: { autocapitalize: 'sentences' },
  });

  const uebernehmen = (mitFoto) => () => {
    const m = fuegeMangelZurPositionHinzu(ctx.protokoll, {
      gewerk: code,
      position: positionsId,
      ort: ort.value,
      text: beschreibung.value,
      prio: werte.prio,
      frist: frist.value,
      verantw: werte.verantw,
    });
    // Eine Änderung nach der Unterschrift fragt nach; bei «Abbrechen» ist der Stand schon wiederhergestellt
    const gilt = ctx.aenderung();
    dialog.close();
    if (gilt === false) return;
    ctx.zeichneMaengel();
    ctx.markenAktualisieren();
    // Direkt aus dem Tipp heraus: Die Kamera öffnet sich nur, wenn sie aus der Nutzeraktion kommt
    if (mitFoto) document.querySelector(`.mangel[data-id="${m.id}"] .foto-aufnehmen`)?.click();
  };
  const knopf = (text, klasse, aktion, id) => {
    const b = el('button', { type: 'button', class: klasse, id, text });
    b.addEventListener('click', aktion);
    return b;
  };
  const abbrechen = knopf(APP_TEXTE.knopfAbbrechen, 'ghost small', () => dialog.close(), 'dlg-abbrechen');

  const form = el(
    'form',
    { method: 'dialog' },
    el('div', { class: 'dialog-kopf' }, el('h2', { id: 'dlg-titel', text: APP_TEXTE.mangelDialogTitel }), abbrechen),
    el('p', { class: 'dialog-kontext' }, el('b', { text: `${MANGEL_FELDER.gewerk}: ` }), `${gewerk.code} ${gewerk.titel}`),
    el('p', { class: 'dialog-kontext' }, el('b', { text: `${APP_TEXTE.mangelDialogPosition}: ` }), positionsText || '\u00A0'),
    el(
      'div',
      { class: 'grid' },
      feld('dlg-ort', MANGEL_FELDER.ort, ort),
      feld('dlg-text', MANGEL_FELDER.text, beschreibung),
      el('div', { class: 'f c6' }, el('label', { text: MANGEL_FELDER.prio }), prio),
      feld('dlg-frist', MANGEL_FELDER.frist, frist, 6),
      feld('dlg-verantw', MANGEL_FELDER.verantw, verantw.wurzel),
    ),
    el('p', { class: 'hint', text: APP_TEXTE.mangelDialogHinweis }),
    el('div', { class: 'knopfzeile' }, knopf(APP_TEXTE.knopfMangelUebernehmen, 'primary', uebernehmen(false), 'dlg-uebernehmen'), knopf(APP_TEXTE.knopfMangelUebernehmenFoto, '', uebernehmen(true), 'dlg-uebernehmen-foto')),
  );
  // Kein Absenden-Knopf: Enter in einer Zeile übernimmt nichts (sonst entstünde bei «Weiter» auf dem Telefon ein halber Mangel)
  const dialog = el('dialog', { class: 'mangel-dialog', 'aria-labelledby': 'dlg-titel' }, form);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  ort.focus();
  return true;
}
