// Grundlage der Blätter (Spec 5.9): «Mangel erfassen» und «Mangel bearbeiten» (mangel-dialog.js) und das Foto-Blatt (foto-blatt.js).
// Unter 600 px sitzt ein Blatt am unteren Rand, ab 600 px steht es mittig. Es gibt höchstens ein Blatt gleichzeitig.
// Ein Blatt hält nur Kennungen (Mangel-ID, Foto-ID), nie Verweise auf Karten: zeichneAlles() (Formular neu zeichnen) schliesst es.
import { el } from './dom.js';

export const dialogMoeglich = () => typeof HTMLDialogElement === 'function' && typeof document.createElement('dialog').showModal === 'function';

// Das offene Blatt, falls eines offen ist
const offenesBlatt = () => document.querySelector('dialog.mangel-dialog');

// Schliesst ein offenes Blatt (ohne Wirkung auf Daten): beim Neuzeichnen des Formulars und beim Verlassen des Protokolls
export function schliesseOffenesBlatt() {
  offenesBlatt()?.close();
}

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

// Ein zweiter Tipp kurz nach dem Schliessen träfe sonst das Element, das unter dem Blatt lag (eine andere Position würde «Mangel»,
// ein Knopf der Kopfzeile würde ausgelöst). Das Blatt schliesst im ersten Tipp, der zweite Tipp darf 400 ms lang nichts bewirken.
// Das Datenattribut am <html>-Element zeigt, solange das Schild wirkt (die Tests warten darauf).
const SCHILD_MS = 400;
let schildAb = null; // löst das laufende Schild
function stelleSchildAuf() {
  schildAb?.(); // zwei Blätter kurz nacheinander: das neue Schild löst das alte ab
  const schild = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };
  document.addEventListener('click', schild, true);
  document.documentElement.dataset.blattSchild = '1';
  const timer = setTimeout(() => schildAb?.(), SCHILD_MS);
  schildAb = () => {
    clearTimeout(timer);
    document.removeEventListener('click', schild, true);
    delete document.documentElement.dataset.blattSchild;
    schildAb = null;
  };
}

// Öffnet ein Blatt. Gibt { dialog, schliesse } zurück oder null (kein <dialog> im Browser, oder es ist schon ein Blatt offen).
//   klasse     weitere Klasse am Blatt (zum Beispiel für das Foto-Blatt)
//   titelId    Kennung der Überschrift (Name des Blatts)
//   kopf       Element mit Titel und Schliessen-Symbol (div.dialog-kopf)
//   inhalt     Elemente unter dem Kopf (rollen)
//   fuss       Knöpfe im festen Knopfbereich unten
//   fokus      Element, das nach dem Öffnen den Fokus bekommt
//   geaendert  () => boolean: Sind Werte geändert? Dann fängt das erste Esc (und die Zurück-Geste von Android) das Schliessen ab
//   hauptKnopf Knopf, der dann den Fokus bekommt
//   beimSchliessen  Rückruf nach dem Schliessen (egal wie)
export function oeffneBlatt({ klasse, titelId, kopf, inhalt = [], fuss = [], fokus, geaendert, hauptKnopf, beimSchliessen }) {
  if (!dialogMoeglich() || offenesBlatt()) return null;
  // Kein Absenden-Knopf: Enter in einer Zeile übernimmt nichts (sonst entstünde bei «Weiter» auf dem Telefon ein halber Mangel)
  const form = el('form', { method: 'dialog' }, el('div', { class: 'dialog-inhalt' }, kopf, ...inhalt), fuss.length ? el('div', { class: 'knopfzeile' }, ...fuss) : null);
  const dialog = el('dialog', { class: klasse ? `mangel-dialog ${klasse}` : 'mangel-dialog', 'aria-labelledby': titelId }, form);
  const loese = halteImSichtbaren(dialog);
  // Esc und Zurück-Geste: Sind Werte geändert, bleibt das Blatt beim ersten Mal offen (der Fokus geht auf den Hauptknopf), erst das
  // zweite verwirft. Ein erneutes Ändern der Werte stellt den Schutz wieder her, aber Chromium macht das dritte «cancel» in Folge nicht
  // mehr abbrechbar (Absicht des Browsers: Esc und Zurück-Geste sollen nie gefangen werden): der Schutz hält höchstens zweimal.
  // Das Schliessen-Symbol verwirft sofort.
  let abgefangen = false;
  dialog.addEventListener('cancel', (e) => {
    if (abgefangen || !geaendert?.()) return;
    abgefangen = true;
    e.preventDefault();
    hauptKnopf?.focus();
  });
  dialog.addEventListener('input', () => { abgefangen = false; }); // «change» zählt nicht: es kommt beim Verlassen eines Felds auch ohne neue Eingabe
  dialog.addEventListener('close', () => {
    loese();
    dialog.remove();
    stelleSchildAuf();
    beimSchliessen?.();
  });
  document.body.append(dialog);
  // Die Knöpfe unten reagieren erst 400 ms nach dem Öffnen: Ein zweiter Tipp an dieselbe Stelle (der Knopf «+ Mangel erfassen» in der
  // Fussleiste liegt dort, wo im Blatt «Mit Foto übernehmen» steht) soll das frisch geöffnete Blatt nicht sofort bestätigen.
  dialog.classList.add('schutz');
  setTimeout(() => dialog.classList.remove('schutz'), SCHILD_MS);
  // Die Bewegung des Einblendens gilt nur für das Öffnen: beim Drehen über die 600-px-Grenze bei offenem Blatt soll sie nicht neu starten
  dialog.classList.add('neu');
  const ruhig = () => dialog.classList.remove('neu');
  dialog.addEventListener('animationend', ruhig, { once: true });
  setTimeout(ruhig, 400);
  dialog.showModal();
  fokus?.focus();
  return { dialog, schliesse: () => dialog.close() };
}
