// Blatt «Mangel erfassen» (Spec 5.9): unter 600 px am unteren Rand, sonst mittig. Drei Modi:
//   checkliste  bei einer Position der Checkliste «Mangel» gewählt: Gewerk und Position stehen als Text, die Hinweisbox erklärt den Weg
//   neu         «+ Mangel erfassen» in der Mängelliste: ohne Position, das Gewerk ist eine Auswahl
//   bearbeiten  der Stift einer Karte: die Werte des Mangels, dazu «Erledigt am», «Sichtvermerk» und «Entfernen»
// «Mangel übernehmen» schreibt alles auf einmal (eine Rückfrage zu den Unterschriften), das Schliessen-Symbol und Esc verwerfen.
// Das Blatt hält nur Kennungen (Mangel-ID), nie Verweise auf Karten: es wird geschlossen, wenn das Formular neu gezeichnet wird.
// Wo das Browser-Element <dialog> fehlt (sehr alte Geräte), gibt es kein Blatt (die Checkliste bleibt beim Status, die Liste ohne Stift).
import { fuegeMangelHinzu, fuegeMangelZurPositionHinzu, setzeMangelFelder } from '../protokoll.js';
import { APP_TEXTE, GEWERKE, MANGEL_FELDER, PRIORITAETEN, TEXTE, verantwortlichOptionen } from '../schema.js';
import { auswahlMitHandeingabe, el, symbol } from './dom.js';
import { dialogMoeglich, oeffneBlatt } from './blatt.js';

export { dialogMoeglich }; // Checkliste und Rahmen fragen hier nach (die Grundlage steht in blatt.js)

const FELDER_BEARBEITEN = ['gewerk', 'ort', 'text', 'prio', 'frist', 'verantw', 'erledigt', 'visum'];

// Text einer Position (feste Position oder eigene Position der Checkliste)
function positionsTextVon(ctx, code, positionsId) {
  const fest = GEWERKE.find((g) => g.code === code)?.positionen.find((p) => p.id === positionsId)?.text;
  return fest ?? (ctx.protokoll.extra?.[code] ?? []).find((e) => e.id === positionsId)?.name ?? '';
}

// Gibt true zurück, wenn das Blatt geöffnet wurde.
//   Checkliste: { code, positionsId, positionsText }   Liste: { neu: true }   Stift: { mangelId }
export function oeffneMangelDialog(ctx, opts) {
  if (!dialogMoeglich() || document.querySelector('dialog.mangel-dialog')) return false;
  const mangel = opts.mangelId ? ctx.protokoll.maengel.find((m) => m.id === opts.mangelId) : null;
  if (opts.mangelId && !mangel) return false;
  const modus = mangel ? 'bearbeiten' : opts.positionsId ? 'checkliste' : 'neu';
  const nummer = mangel ? ctx.protokoll.maengel.indexOf(mangel) + 1 : 0;
  const position = mangel?.position ?? opts.positionsId ?? '';
  const code = opts.code ?? mangel?.gewerk ?? '';
  // Mit Position bleibt das Gewerk Text (die Position gehört zu diesem Gewerk)
  const gewerkFest = modus === 'checkliste' || (modus === 'bearbeiten' && Boolean(mangel.position));
  const text = positionsTextVon(ctx, code, position) || opts.positionsText || '';
  const anfang = {
    gewerk: code,
    ort: mangel?.ort ?? '',
    text: mangel?.text ?? '',
    prio: mangel?.prio ?? '',
    frist: mangel?.frist ?? '',
    verantw: mangel ? (mangel.verantw ?? '') : 'EVENOMENT AG', // ein Mangel aus einer fremden Datei kann es nicht haben: leer lassen, nichts erfinden
    erledigt: mangel?.erledigt ?? '',
    visum: mangel?.visum ?? '',
  };
  const werte = { ...anfang };
  const mangelId = mangel?.id ?? null;
  const oeffner = document.activeElement; // der Knopf, der das Blatt geöffnet hat (der Fokus kehrt dorthin zurück, wenn es ihn noch gibt)
  let blatt = null; // das Blatt, gesetzt nach dem Öffnen (die Knöpfe schliessen es)

  const feld = (id, beschriftung, steuer) => el('div', { class: 'f' }, el('label', { for: id, text: beschriftung }), steuer);
  const eingabe = (id, schluessel, extra = {}) => {
    const e = el(extra.textarea ? 'textarea' : 'input', { id, ...(extra.textarea ? { rows: '2' } : { type: 'text' }), autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: extra.hinweis ?? 'next' });
    e.value = anfang[schluessel];
    e.addEventListener('input', () => { werte[schluessel] = e.value; });
    return e;
  };
  const ort = eingabe('dlg-ort', 'ort');
  const beschreibung = eingabe('dlg-text', 'text', { textarea: true, hinweis: 'enter' });
  const frist = eingabe('dlg-frist', 'frist', { hinweis: 'done' });

  // Priorität: drei Kacheln, darunter die Erklärung der gewählten. Jede Kachel ist ein echter Radio-Knopf (Pfeiltasten in der Gruppe,
  // Screenreader sagen Wahl, Zustand und Erklärung an: sie steht im Namen, deshalb hat der sichtbare Absatz keine Live-Region).
  // Ohne Wahl steht keine Erklärung da und keine Priorität ist vorgewählt.
  const prio = el('div', { class: 'prio-kacheln', role: 'radiogroup', 'aria-labelledby': 'dlg-prio-etikett' });
  const erklaerung = el('p', { class: 'prio-erklaerung' });
  const zeigePrio = () => {
    const p = PRIORITAETEN.find((x) => x.nr === werte.prio);
    erklaerung.textContent = p?.text ?? '';
    prio.querySelectorAll('.prio-kachel').forEach((k) => k.classList.toggle('gewaehlt', k.querySelector('input').value === werte.prio));
  };
  for (const p of PRIORITAETEN) {
    // Der Name enthält Ziffer und Text der Priorität (sichtbar ist nur die Ziffer, sie steht am Anfang des Namens)
    const radio = el('input', { type: 'radio', name: 'dlg_prio', value: p.nr, 'aria-label': `${p.nr}, ${p.text}`, checked: werte.prio === p.nr });
    radio.addEventListener('change', () => {
      werte.prio = p.nr;
      zeigePrio();
    });
    prio.append(el('label', { class: 'prio-kachel' }, radio, el('span', { class: 'nr', 'aria-hidden': 'true', text: p.nr })));
  }
  zeigePrio();

  // Auswahl mit «Andere, von Hand eintragen»: Gewerk (nur ohne Position) und Verantwortlich. Der Zustand liegt nur im Blatt.
  const handwahl = (id, schluessel, optionen) =>
    auswahlMitHandeingabe({ neuzeichnen: false, aenderung() {} }, {
      id,
      optionen,
      aktuell: werte[schluessel],
      beschriftung: MANGEL_FELDER[schluessel],
      schreibe: (wert) => { werte[schluessel] = wert; },
      textAttribute: { autocapitalize: 'sentences' },
    });
  const verantw = handwahl('dlg-verantw', 'verantw', verantwortlichOptionen().map((v) => [v, v]));
  const gewerkWahl = gewerkFest ? null : handwahl('dlg-gewerk', 'gewerk', [['', ''], ...GEWERKE.map((g) => [g.code, `${g.code} ${g.titel}`])]);

  const abgelegt = () => FELDER_BEARBEITEN.some((k) => (anfang[k] ?? '') !== (werte[k] ?? ''));
  let fertig = false; // ein zweiter Tipp oder Klick (auch im selben Augenblick) wirkt nicht noch einmal

  const uebernehmen = (mitFoto) => () => {
    if (fertig) return;
    fertig = true;
    let id = mangelId;
    let gilt = true;
    if (modus === 'bearbeiten') {
      // Auf den frisch gesuchten Mangel schreiben, nur die geänderten Felder (ein inzwischen angekommenes Foto bleibt). Was von Hand eingetragen
      // wurde, verliert Leerzeichen am Rand (nicht die Beschreibung: ihre Zeilenumbrüche gehören dazu).
      if (!ctx.protokoll.maengel.some((x) => x.id === mangelId)) {
        blatt.schliesse();
        return;
      }
      const neu = {};
      for (const k of FELDER_BEARBEITEN) {
        if (gewerkFest && k === 'gewerk') continue;
        if ((anfang[k] ?? '') === werte[k]) continue; // im Blatt nicht geändert
        neu[k] = k === 'text' ? werte[k] : werte[k].trim();
      }
      if (setzeMangelFelder(ctx.protokoll, mangelId, neu)) gilt = ctx.aenderung();
    } else {
      const m = modus === 'checkliste'
        ? fuegeMangelZurPositionHinzu(ctx.protokoll, { gewerk: code, position, ort: werte.ort, text: werte.text, prio: werte.prio, frist: werte.frist, verantw: werte.verantw })
        : fuegeMangelHinzu(ctx.protokoll, { gewerk: werte.gewerk, ort: werte.ort, text: werte.text, prio: werte.prio, frist: werte.frist, verantw: werte.verantw });
      id = m.id;
      // Eine Änderung nach der Unterschrift fragt nach; bei «Abbrechen» ist der Stand schon wiederhergestellt
      gilt = ctx.aenderung();
    }
    blatt.schliesse();
    if (gilt === false) {
      // Das Formular wurde neu gezeichnet. Der Fokus kehrt zu dem Knopf zurück, der das Blatt geöffnet hat (Fussleiste), sonst geht er an
      // den Stift (bearbeiten), den Knopf «+ Mangel erfassen» oder den Status der Position.
      if (!document.activeElement || document.activeElement === document.body) {
        if (oeffner?.isConnected && oeffner !== document.body) oeffner.focus({ preventScroll: true });
        else if (modus === 'bearbeiten') ctx.fokusMangel(id);
        else (document.getElementById(modus === 'neu' ? 'knopf-neuer-mangel' : '') ?? document.querySelector(`.item[data-id="${position}"] input[value="warn"]`))?.focus({ preventScroll: true });
      }
      return;
    }
    ctx.zeichneMaengel();
    ctx.markenAktualisieren();
    // Der Fokus geht an den Stift der Karte (bei einem Blatt aus der Checkliste an den Status der Position: dort ersetzt die Marke den Knopf)
    if (modus === 'checkliste') {
      if (!document.activeElement || document.activeElement === document.body) document.querySelector(`.item[data-id="${position}"] input[value="warn"]`)?.focus({ preventScroll: true });
    } else {
      ctx.fokusMangel(id);
    }
    // Direkt aus dem Tipp heraus: Die Kamera öffnet sich nur, wenn sie aus der Nutzeraktion kommt
    if (mitFoto) document.querySelector(`.mangel[data-id="${id}"] .foto-aufnehmen`)?.click();
  };
  const knopf = (inhalt, klasse, aktion, id) => {
    const b = el('button', { type: 'button', class: klasse, id }, ...inhalt);
    b.addEventListener('click', aktion);
    return b;
  };
  // Schliessen-Symbol oben rechts (der Name «Abbrechen» bleibt für Screenreader und Tests)
  const abbrechen = el('button', { type: 'button', class: 'symbol dialog-zu', id: 'dlg-abbrechen', 'aria-label': APP_TEXTE.knopfAbbrechen }, symbol('schliessen'));
  abbrechen.addEventListener('click', () => blatt?.schliesse());

  // Titel: «Mangel erfassen», beim Bearbeiten «Mangel {n}» wie die Karte. Beim Bearbeiten bekommt der Titel den Fokus (die Tastatur bleibt zu).
  const titel = el('h2', { id: 'dlg-titel', text: modus === 'bearbeiten' ? `Mangel ${nummer}` : APP_TEXTE.mangelDialogTitel, tabindex: modus === 'bearbeiten' ? '-1' : undefined });
  const kopf = el('div', { class: 'dialog-kopf' }, titel, abbrechen);
  const inhalt = [
    gewerkFest
      ? el(
          'div',
          { class: 'dialog-kontexte' },
          el('p', { class: 'dialog-kontext' }, el('b', { text: `${MANGEL_FELDER.gewerk}: ` }), GEWERKE.some((g) => g.code === code) ? `${code} ${GEWERKE.find((g) => g.code === code).titel}` : code),
          el('p', { class: 'dialog-kontext' }, el('b', { text: `${APP_TEXTE.mangelDialogPosition}: ` }), text || '\u00A0'),
        )
      : feld('dlg-gewerk', MANGEL_FELDER.gewerk, gewerkWahl.wurzel),
    feld('dlg-ort', MANGEL_FELDER.ort, ort),
    feld('dlg-text', MANGEL_FELDER.text, beschreibung),
    el('div', { class: 'f' }, el('span', { class: 'etikett', id: 'dlg-prio-etikett', text: MANGEL_FELDER.prio }), prio, erklaerung),
    feld('dlg-frist', MANGEL_FELDER.frist, frist),
    feld('dlg-verantw', MANGEL_FELDER.verantw, verantw.wurzel),
    modus === 'bearbeiten' ? el('div', { class: 'dialog-paar' }, feld('dlg-erledigt', MANGEL_FELDER.erledigt, eingabe('dlg-erledigt', 'erledigt')), feld('dlg-visum', MANGEL_FELDER.visum, eingabe('dlg-visum', 'visum', { hinweis: 'done' }))) : null,
    modus === 'checkliste' ? el('p', { class: 'hinweisbox dialog-hinweis', text: APP_TEXTE.mangelDialogHinweis }) : null,
  ];
  // «Entfernen» am Ende des Inhalts (mit Abstand zu den Knöpfen unten): die Logik liegt in maengel.js
  if (modus === 'bearbeiten') {
    const entfernen = el('button', { type: 'button', class: 'small ghost dialog-entfernen', id: 'dlg-entfernen', text: TEXTE.knopfEntfernen });
    entfernen.addEventListener('click', async () => {
      if (fertig) return;
      const erg = await ctx.entferneMangel(mangelId);
      if (erg !== 'abgelehnt') fertig = true;
    });
    inhalt.push(entfernen);
  }
  const hauptKnopf = knopf([APP_TEXTE.knopfMangelUebernehmen], 'primary', uebernehmen(false), 'dlg-uebernehmen');
  const fuss = [hauptKnopf, knopf([symbol('kamera'), el('span', { text: APP_TEXTE.knopfMangelUebernehmenFoto })], 'mit-symbol', uebernehmen(true), 'dlg-uebernehmen-foto')];
  blatt = oeffneBlatt({
    titelId: 'dlg-titel',
    kopf,
    inhalt: inhalt.filter(Boolean),
    fuss,
    fokus: modus === 'bearbeiten' ? titel : ort,
    hauptKnopf,
    geaendert: abgelegt,
  });
  return Boolean(blatt);
}
