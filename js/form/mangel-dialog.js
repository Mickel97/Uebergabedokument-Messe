// Blatt «Mangel erfassen»: Wird bei einer Position der Checkliste «Mangel» gewählt, öffnet sich ein Blatt (unter 600 px am unteren
// Rand verankert, sonst mittig), in dem der Mangel gleich mit vorgewähltem Gewerk erfasst wird. «Mangel übernehmen» legt einen Eintrag
// in der Mängelliste an, das Schliessen-Symbol (oder Esc) legt nichts an. Wo das Browser-Element <dialog> fehlt (sehr alte Geräte),
// bleibt es beim Status.
import { fuegeMangelZurPositionHinzu } from '../protokoll.js';
import { APP_TEXTE, GEWERKE, MANGEL_FELDER, PRIORITAETEN, verantwortlichOptionen } from '../schema.js';
import { auswahlMitHandeingabe, el, symbol } from './dom.js';
import { dialogMoeglich, oeffneBlatt } from './blatt.js';

export { dialogMoeglich }; // Checkliste und Rahmen fragen hier nach (die Grundlage steht in blatt.js)

// Gibt true zurück, wenn das Fenster geöffnet wurde.
export function oeffneMangelDialog(ctx, { code, positionsId, positionsText }) {
  if (!dialogMoeglich() || document.querySelector('dialog.mangel-dialog')) return false;
  let dialog = null; // das Blatt, gesetzt nach dem Öffnen (die Knöpfe schliessen es)
  const gewerk = GEWERKE.find((g) => g.code === code);
  const werte = { verantw: 'EVENOMENT AG', prio: '' };

  const feld = (id, text, steuer) => el('div', { class: 'f' }, el('label', { for: id, text }), steuer);
  const ort = el('input', { id: 'dlg-ort', type: 'text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'next' });
  const beschreibung = el('textarea', { id: 'dlg-text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'enter', rows: '2' });
  const frist = el('input', { id: 'dlg-frist', type: 'text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done' });
  // Priorität: drei Kacheln, darunter die Erklärung der gewählten. Jede Kachel ist ein echter Radio-Knopf (Pfeiltasten in der Gruppe,
  // Screenreader sagen Wahl, Zustand und Erklärung an: sie steht im Namen, deshalb hat der sichtbare Absatz keine Live-Region).
  // Ohne Wahl steht keine Erklärung da und keine Priorität ist vorgewählt.
  const prio = el('div', { class: 'prio-kacheln', role: 'radiogroup', 'aria-labelledby': 'dlg-prio-etikett' });
  const erklaerung = el('p', { class: 'prio-erklaerung' });
  for (const p of PRIORITAETEN) {
    // Der Name enthält Ziffer und Text der Priorität (sichtbar ist nur die Ziffer, sie steht am Anfang des Namens)
    const radio = el('input', { type: 'radio', name: 'dlg_prio', value: p.nr, 'aria-label': `${p.nr}, ${p.text}` });
    const kachel = el('label', { class: 'prio-kachel' }, radio, el('span', { class: 'nr', 'aria-hidden': 'true', text: p.nr }));
    radio.addEventListener('change', () => {
      werte.prio = p.nr;
      erklaerung.textContent = p.text;
      prio.querySelectorAll('.prio-kachel').forEach((k) => k.classList.toggle('gewaehlt', k === kachel));
    });
    prio.append(kachel);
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

  let erledigt = false; // ein zweiter Tipp oder Klick (auch im selben Augenblick) legt keinen zweiten Mangel an
  const uebernehmen = (mitFoto) => () => {
    if (erledigt) return;
    erledigt = true;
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
    // Wurde das Blatt über den Knopf «Mangel erfassen» unter der Position geöffnet, ersetzt die Marke diesen Knopf (der Fokus fiel auf body):
    // der Fokus geht dann an den Status der Position
    if (!document.activeElement || document.activeElement === document.body) document.querySelector(`.item[data-id="${positionsId}"] input[value="warn"]`)?.focus({ preventScroll: true });
    // Direkt aus dem Tipp heraus: Die Kamera öffnet sich nur, wenn sie aus der Nutzeraktion kommt
    if (mitFoto) document.querySelector(`.mangel[data-id="${m.id}"] .foto-aufnehmen`)?.click();
  };
  const knopf = (inhalt, klasse, aktion, id) => {
    const b = el('button', { type: 'button', class: klasse, id }, ...inhalt);
    b.addEventListener('click', aktion);
    return b;
  };
  // Schliessen-Symbol oben rechts (der Name «Abbrechen» bleibt für Screenreader und Tests)
  const abbrechen = el('button', { type: 'button', class: 'symbol dialog-zu', id: 'dlg-abbrechen', 'aria-label': APP_TEXTE.knopfAbbrechen }, symbol('schliessen'));
  abbrechen.addEventListener('click', () => dialog.close());

  const kopf = el('div', { class: 'dialog-kopf' }, el('h2', { id: 'dlg-titel', text: APP_TEXTE.mangelDialogTitel }), abbrechen);
  const inhalt = [
    el(
      'div',
      { class: 'dialog-kontexte' },
      el('p', { class: 'dialog-kontext' }, el('b', { text: `${MANGEL_FELDER.gewerk}: ` }), `${gewerk.code} ${gewerk.titel}`),
      el('p', { class: 'dialog-kontext' }, el('b', { text: `${APP_TEXTE.mangelDialogPosition}: ` }), positionsText || '\u00A0'),
    ),
    feld('dlg-ort', MANGEL_FELDER.ort, ort),
    feld('dlg-text', MANGEL_FELDER.text, beschreibung),
    el('div', { class: 'f' }, el('span', { class: 'etikett', id: 'dlg-prio-etikett', text: MANGEL_FELDER.prio }), prio, erklaerung),
    el('div', { class: 'dialog-paar' }, feld('dlg-frist', MANGEL_FELDER.frist, frist), feld('dlg-verantw', MANGEL_FELDER.verantw, verantw.wurzel)),
    el('p', { class: 'hinweisbox dialog-hinweis', text: APP_TEXTE.mangelDialogHinweis }),
  ];
  const hauptKnopf = knopf([APP_TEXTE.knopfMangelUebernehmen], 'primary', uebernehmen(false), 'dlg-uebernehmen');
  const fuss = [hauptKnopf, knopf([symbol('kamera'), el('span', { text: APP_TEXTE.knopfMangelUebernehmenFoto })], 'mit-symbol', uebernehmen(true), 'dlg-uebernehmen-foto')];
  const blatt = oeffneBlatt({
    titelId: 'dlg-titel',
    kopf,
    inhalt,
    fuss,
    fokus: ort,
    hauptKnopf,
    geaendert: () => ort.value !== '' || beschreibung.value !== '' || frist.value !== '' || werte.prio !== '' || werte.verantw !== 'EVENOMENT AG',
  });
  if (!blatt) return false;
  dialog = blatt.dialog;
  return true;
}
