// Blatt «Mangel erfassen»: Wird bei einer Position der Checkliste «Mangel» gewählt, öffnet sich ein Blatt (unter 600 px am unteren
// Rand verankert, sonst mittig), in dem der Mangel gleich mit vorgewähltem Gewerk erfasst wird. «Mangel übernehmen» legt einen Eintrag
// in der Mängelliste an, das Schliessen-Symbol (oder Esc) legt nichts an. Wo das Browser-Element <dialog> fehlt (sehr alte Geräte),
// bleibt es beim Status.
import { fuegeMangelZurPositionHinzu } from '../protokoll.js';
import { APP_TEXTE, GEWERKE, MANGEL_FELDER, PRIORITAETEN, verantwortlichOptionen } from '../schema.js';
import { auswahlMitHandeingabe, el, symbol } from './dom.js';

export const dialogMoeglich = () => typeof HTMLDialogElement === 'function' && typeof document.createElement('dialog').showModal === 'function';

// Hält das Blatt im sichtbaren Bereich, wenn eine Tastatur ihn verkleinert. Android Chrome verkleinert das Fenster selbst
// (interactive-widget=resizes-content im Viewport-Meta), dort ändert sich nichts. iOS Safari verkleinert nur den sichtbaren
// Bereich (visualViewport): das Blatt sitzt dann mit seiner Unterkante über der Tastatur und ist höchstens so hoch wie der sichtbare Bereich.
// Gibt eine Funktion zurück, die die Beobachter löst.
const TASTATUR_MIN = 100; // px, ab denen der Unterschied zwischen Fenster und sichtbarem Bereich als Tastatur gilt
function halteImSichtbaren(dialog) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  let war = false;
  const setze = () => {
    // Beim Zoomen mit zwei Fingern wird der sichtbare Bereich auch kleiner: das ist keine Tastatur
    const tastatur = Math.abs(vv.scale - 1) < 0.01 && window.innerHeight - vv.height > TASTATUR_MIN;
    dialog.classList.toggle('tastatur', tastatur);
    if (tastatur) {
      dialog.style.setProperty('--sicht-unten', `${Math.max(0, Math.round(window.innerHeight - vv.offsetTop - vv.height))}px`);
      dialog.style.setProperty('--sicht-hoehe', `${Math.round(vv.height)}px`);
    } else {
      dialog.style.removeProperty('--sicht-unten');
      dialog.style.removeProperty('--sicht-hoehe');
    }
    // Das Feld mit dem Fokus muss nach dem Verkleinern im Blick bleiben
    if (tastatur !== war) {
      war = tastatur;
      requestAnimationFrame(() => {
        const fokus = document.activeElement;
        if (dialog.contains(fokus) && fokus.scrollIntoView) fokus.scrollIntoView({ block: 'nearest' });
      });
    }
  };
  vv.addEventListener('resize', setze);
  vv.addEventListener('scroll', setze);
  setze();
  return () => {
    vv.removeEventListener('resize', setze);
    vv.removeEventListener('scroll', setze);
  };
}

// Gibt true zurück, wenn das Fenster geöffnet wurde.
export function oeffneMangelDialog(ctx, { code, positionsId, positionsText }) {
  if (!dialogMoeglich() || document.querySelector('dialog.mangel-dialog')) return false;
  const gewerk = GEWERKE.find((g) => g.code === code);
  const werte = { verantw: 'EVENOMENT AG', prio: '' };

  const feld = (id, text, steuer) => el('div', { class: 'f' }, el('label', { for: id, text }), steuer);
  const ort = el('input', { id: 'dlg-ort', type: 'text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'next' });
  const beschreibung = el('textarea', { id: 'dlg-text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'enter', rows: '2' });
  const frist = el('input', { id: 'dlg-frist', type: 'text', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done' });
  // Priorität: drei Kacheln, darunter die Erklärung der gewählten. Jede Kachel ist ein echter Radio-Knopf (Pfeiltasten in der Gruppe,
  // Screenreader sagen Wahl und Zustand an). Ohne Wahl steht keine Erklärung da und keine Priorität ist vorgewählt.
  const prio = el('div', { class: 'prio-kacheln', role: 'radiogroup', 'aria-labelledby': 'dlg-prio-etikett' });
  const erklaerung = el('p', { class: 'prio-erklaerung', 'aria-live': 'polite' });
  for (const p of PRIORITAETEN) {
    // Der Name enthält Ziffer und Text der Priorität (sichtbar ist nur die Ziffer, sie steht am Anfang des Namens)
    const radio = el('input', { type: 'radio', name: 'dlg_prio', value: p.nr, 'aria-label': `${p.nr}, ${p.text}` });
    const kachel = el('label', { class: 'prio-kachel' }, radio, el('span', { class: 'nr', text: p.nr }));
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
  const knopf = (inhalt, klasse, aktion, id) => {
    const b = el('button', { type: 'button', class: klasse, id }, ...inhalt);
    b.addEventListener('click', aktion);
    return b;
  };
  // Schliessen-Symbol oben rechts (der Name «Abbrechen» bleibt für Screenreader und Tests)
  const abbrechen = el('button', { type: 'button', class: 'symbol dialog-zu', id: 'dlg-abbrechen', 'aria-label': APP_TEXTE.knopfAbbrechen }, symbol('schliessen'));
  abbrechen.addEventListener('click', () => dialog.close());

  const form = el(
    'form',
    { method: 'dialog' },
    el(
      'div',
      { class: 'dialog-inhalt' },
      el('div', { class: 'dialog-kopf' }, el('h2', { id: 'dlg-titel', text: APP_TEXTE.mangelDialogTitel }), abbrechen),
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
    ),
    el(
      'div',
      { class: 'knopfzeile' },
      knopf([APP_TEXTE.knopfMangelUebernehmen], 'primary', uebernehmen(false), 'dlg-uebernehmen'),
      knopf([symbol('kamera'), el('span', { text: APP_TEXTE.knopfMangelUebernehmenFoto })], 'mit-symbol', uebernehmen(true), 'dlg-uebernehmen-foto'),
    ),
  );
  // Kein Absenden-Knopf: Enter in einer Zeile übernimmt nichts (sonst entstünde bei «Weiter» auf dem Telefon ein halber Mangel)
  const dialog = el('dialog', { class: 'mangel-dialog', 'aria-labelledby': 'dlg-titel' }, form);
  const loese = halteImSichtbaren(dialog);
  dialog.addEventListener('close', () => {
    loese();
    dialog.remove();
  });
  document.body.append(dialog);
  // Die Bewegung des Einblendens gilt nur für das Öffnen: beim Drehen über die 600-px-Grenze bei offenem Blatt soll sie nicht neu starten
  dialog.classList.add('neu');
  const ruhig = () => dialog.classList.remove('neu');
  dialog.addEventListener('animationend', ruhig, { once: true });
  setTimeout(ruhig, 400);
  dialog.showModal();
  ort.focus();
  return true;
}
