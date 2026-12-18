// Aktionsmenü einer Karte in «Meine Protokolle» (Spec 5.6): Ein Symbol-Knopf öffnet eine kleine Liste mit weiteren Aktionen.
// Das Menü hängt am Ende von <body> und ist fest positioniert, damit weder der Kasten der Tabelle (overflow) noch eine Karte es abschneidet.
// Tastatur: Pfeile, Pos1, Ende, Esc (Fokus zurück zum Knopf), Tabulator schliesst. Eine durchsichtige Fläche dahinter fängt den Tipp daneben ab.
import { el, symbol } from './form/dom.js';

let offen = null; // { knopf, menue, hintergrund, abbau }

export function schliesseAktionsmenue(fokus = false) {
  if (!offen) return;
  const { knopf, menue, hintergrund, abbau } = offen;
  offen = null;
  abbau();
  menue.remove();
  hintergrund.remove();
  knopf.setAttribute('aria-expanded', 'false');
  if (fokus && knopf.isConnected) knopf.focus({ preventScroll: true });
}

// label: Name des Menüs und des Knopfs (nennt die Karte). eintraege: [{ text, label, aktion }], aktion darf asynchron sein.
export function baueAktionsmenue({ label, eintraege }) {
  const knopf = el('button', { type: 'button', class: 'symbol aktionen-knopf', 'aria-label': label, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, symbol('mehr'));
  knopf.addEventListener('click', () => (offen?.knopf === knopf ? schliesseAktionsmenue(true) : oeffne(knopf, label, eintraege)));
  return knopf;
}

function oeffne(knopf, label, eintraege) {
  schliesseAktionsmenue(false);
  const hintergrund = el('div', { class: 'aktionsmenue-hintergrund', 'aria-hidden': 'true' });
  const menue = el('div', { class: 'aktionsmenue', role: 'menu', 'aria-label': label });
  const punkte = eintraege.map((e) => {
    const punkt = el('button', { type: 'button', role: 'menuitem', class: 'aktionsmenue-eintrag', tabindex: '-1', 'aria-label': e.label ?? e.text, text: e.text });
    punkt.addEventListener('click', () => {
      schliesseAktionsmenue(true); // der Fokus bleibt am Knopf der Karte, auch wenn die Aktion nichts ändert (Datei sichern, Rückfrage abgebrochen)
      e.aktion();
    });
    return punkt;
  });
  menue.append(...punkte);
  document.body.append(hintergrund, menue);

  // Unter dem Knopf, rechtsbündig. Reicht der Platz unten nicht, darüber.
  const r = knopf.getBoundingClientRect();
  const b = menue.offsetWidth;
  const h = menue.offsetHeight;
  menue.style.left = `${Math.max(8, Math.min(r.right - b, window.innerWidth - b - 8))}px`;
  menue.style.top = `${r.bottom + 4 + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`;

  const bewegen = (schritt) => {
    const i = punkte.indexOf(document.activeElement);
    punkte[(i + schritt + punkte.length) % punkte.length].focus();
  };
  const beiTaste = (e) => {
    if (e.key === 'ArrowDown') bewegen(1);
    else if (e.key === 'ArrowUp') bewegen(-1);
    else if (e.key === 'Home') punkte[0].focus();
    else if (e.key === 'End') punkte[punkte.length - 1].focus();
    else if (e.key === 'Escape') schliesseAktionsmenue(true);
    else if (e.key === 'Tab') schliesseAktionsmenue(true); // der Fokus geht an den Knopf, der Tabulator springt von dort weiter (nicht an den Seitenanfang)
    else return;
    if (e.key !== 'Tab') e.preventDefault();
  };
  const beiSchliessen = () => schliesseAktionsmenue(menue.contains(document.activeElement)); // der Fokus im Menü kehrt zum Knopf zurück, statt auf body zu fallen
  menue.addEventListener('keydown', beiTaste);
  hintergrund.addEventListener('click', () => schliesseAktionsmenue(true)); // der Tipp löst darunter nichts aus
  window.addEventListener('hashchange', beiSchliessen);
  window.addEventListener('resize', beiSchliessen);
  window.addEventListener('scroll', beiSchliessen, true);
  knopf.setAttribute('aria-expanded', 'true');
  offen = {
    knopf,
    menue,
    hintergrund,
    abbau() {
      window.removeEventListener('hashchange', beiSchliessen);
      window.removeEventListener('resize', beiSchliessen);
      window.removeEventListener('scroll', beiSchliessen, true);
    },
  };
  punkte[0]?.focus();
}
