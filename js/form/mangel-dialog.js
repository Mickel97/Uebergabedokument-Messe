// Blatt «Mangel erfassen»: Wird bei einer Position der Checkliste «Mangel» gewählt, öffnet sich ein Blatt (unter 600 px am unteren
// Rand verankert, sonst mittig), in dem der Mangel gleich mit vorgewähltem Gewerk erfasst wird. «Mangel übernehmen» legt einen Eintrag
// in der Mängelliste an, das Schliessen-Symbol (oder Esc) legt nichts an. Wo das Browser-Element <dialog> fehlt (sehr alte Geräte),
// bleibt es beim Status.
import { fuegeMangelZurPositionHinzu } from '../protokoll.js';
import { APP_TEXTE, GEWERKE, MANGEL_FELDER, PRIORITAETEN, verantwortlichOptionen } from '../schema.js';
import { auswahlMitHandeingabe, el, symbol } from './dom.js';

export const dialogMoeglich = () => typeof HTMLDialogElement === 'function' && typeof document.createElement('dialog').showModal === 'function';

// Hält das Blatt im sichtbaren Bereich, wenn eine Tastatur ihn verkleinert. Android Chrome verkleinert das Fenster selbst
// (interactive-widget=resizes-content im Viewport-Meta), dort ändert sich nur die Fensterhöhe. iOS Safari verkleinert nur den sichtbaren
// Bereich (visualViewport): das Blatt sitzt dann mit seiner Unterkante über der Tastatur und ist höchstens so hoch wie der sichtbare Bereich.
// Das gilt auch beim Zoomen mit zwei Fingern (das Blatt bleibt im sichtbaren Bereich). Gibt eine Funktion zurück, die die Beobachter löst.
const SICHT_MIN = 20; // px Unterschied zwischen Fenster und sichtbarem Bereich, ab denen das Blatt hineinrückt (auch eine Leiste über der Tastatur)
const TASTATUR_MIN = 100; // px, ab denen die Tastatur als gross gilt (dann entfällt die Hinweisbox)
function halteImSichtbaren(dialog) {
  const vv = window.visualViewport;
  let war = false;
  // Das Feld mit dem Fokus muss bei jeder Änderung der Höhe im Blick bleiben (Vorschlagsleiste, Wechsel der Tastatur, Einblenden in Stufen)
  const rolleNach = () => {
    requestAnimationFrame(() => {
      const fokus = document.activeElement;
      if (dialog.isConnected && dialog.contains(fokus) && fokus.matches?.('input, textarea, select')) fokus.scrollIntoView({ block: 'nearest' });
    });
  };
  const setze = () => {
    const unterschied = vv ? window.innerHeight - vv.height : 0;
    const eng = unterschied > SICHT_MIN;
    dialog.classList.toggle('tastatur', eng);
    dialog.classList.toggle('tastatur-gross', unterschied > TASTATUR_MIN);
    if (eng) {
      dialog.style.setProperty('--sicht-unten', `${Math.max(0, Math.round(window.innerHeight - vv.offsetTop - vv.height))}px`);
      dialog.style.setProperty('--sicht-hoehe', `${Math.round(vv.height)}px`);
    } else {
      dialog.style.removeProperty('--sicht-unten');
      dialog.style.removeProperty('--sicht-hoehe');
    }
    if (eng || war) rolleNach();
    war = eng;
  };
  vv?.addEventListener('resize', setze);
  vv?.addEventListener('scroll', setze);
  window.addEventListener('resize', rolleNach); // Android: das Fenster selbst wird kleiner
  setze();
  return () => {
    vv?.removeEventListener('resize', setze);
    vv?.removeEventListener('scroll', setze);
    window.removeEventListener('resize', rolleNach);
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
    // Ein zweiter Tipp kurz nach dem Schliessen träfe sonst das Element, das unter dem Blatt lag (eine andere Position würde «Mangel»,
    // ein Knopf der Kopfzeile würde ausgelöst). Das Blatt schliesst im ersten Tipp, der zweite Tipp darf 400 ms lang nichts bewirken.
    const schild = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('click', schild, true);
    setTimeout(() => document.removeEventListener('click', schild, true), 400);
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
