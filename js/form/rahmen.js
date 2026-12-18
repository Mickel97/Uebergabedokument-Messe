// Rahmen des Protokolls am Handy (CI-Redesign Phase B): Protokoll-Kopf mit Menü, Abschnitts-Leiste mit Blatt «Alle Abschnitte»
// und Fussleiste mit Speicherstatus und einer Aktion zum aktuellen Abschnitt. Die Regeln stehen in rahmen-regeln.js.
// Kopf und Abschnitts-Leiste kleben oben (oben), die Fussleiste unten (fuss). Das Formular setzt beide in seine Wurzel.
import { kopfZeilen } from '../anzeige.js';
import { APP_TEXTE, TEXTE } from '../schema.js';
import { el, symbol } from './dom.js';
import { dialogMoeglich } from './mangel-dialog.js';
import { aktuellerAbschnitt, fussAktion, tastaturVerdeckt } from './rahmen-regeln.js';

// Abstand unter der Unterkante der klebenden Leisten, ab dem ein Abschnitt als «erreicht» gilt (grösser als scroll-margin-top)
const LINIE_LUFT = 24;
const TEXTFELD = /^(text|tel|email|number|search|url)$/;

export function baueRahmen({ abschnitte, protokoll, status, fehler, gesperrt = false, nurLesen = false, menue = [], aktionen, klappeAuf }) {
  let aktuell = 0;
  let sektionen = [];
  let grundHoehe = window.innerHeight;
  let rafId = 0;
  let sprung = null; // {ziel, y}: Abschnitt, zu dem gesprungen wurde, und die Bildlaufhöhe danach

  // ---- Protokoll-Kopf
  const titel = el('b', { class: 'p-titel' });
  const stand = el('span', { class: 'p-stand' });
  const marke = el('span', { class: 'status-marke auf-dunkel' });
  const menueKnopf = el('button', { type: 'button', class: 'symbol auf-dunkel p-menue', 'aria-label': APP_TEXTE.menuLabel, 'aria-expanded': 'false', 'aria-controls': 'p-menue-liste' }, symbol('menue'));
  // ---- Menü unter dem Kopf: die Aktionen des Protokolls, dazu die Einträge der Hülle (aus #menu kopiert, die Texte stehen nur dort).
  // Es hängt im Kopf, direkt nach dem Menü-Knopf: so folgt der Tabulator dem Menü und es liegt über der Abschnitts-Leiste.
  const hintergrund = el('div', { class: 'p-menue-hintergrund', 'aria-hidden': 'true', hidden: true });
  const huelleMenue = document.querySelector('#menu');
  const huelle = el('nav', { class: 'p-huelle', 'aria-label': huelleMenue?.getAttribute('aria-label') ?? undefined }, ...[...document.querySelectorAll('#menu [data-route]')].map((k) => k.cloneNode(true)));
  const version = huelleMenue?.querySelector('.info')?.cloneNode(true);
  version?.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id')); // #version gibt es nur einmal
  const menueListe = el('div', { id: 'p-menue-liste', class: 'menue p-menue-liste', hidden: true }, ...menue, huelle, version);
  const kopf = el(
    'header',
    { class: 'protokoll-kopf' },
    el('a', { class: 'zurueck', href: '#protokolle', 'aria-label': APP_TEXTE.zurListe }, symbol('zurueck')),
    el('div', { class: 'p-kopf-text' }, titel, stand),
    marke,
    menueKnopf,
    menueListe,
  );
  const oeffneMenue = () => {
    menueListe.hidden = false;
    hintergrund.hidden = false;
    menueKnopf.setAttribute('aria-expanded', 'true');
    menueListe.querySelector('button')?.focus({ preventScroll: true });
  };
  const schliesseMenue = (fokus) => {
    if (menueListe.hidden) return;
    menueListe.hidden = true;
    hintergrund.hidden = true;
    menueKnopf.setAttribute('aria-expanded', 'false');
    if (fokus) menueKnopf.focus({ preventScroll: true });
  };
  menueKnopf.addEventListener('click', () => (menueListe.hidden ? oeffneMenue() : schliesseMenue(true)));
  hintergrund.addEventListener('click', () => schliesseMenue(true)); // der Tipp löst darunter nichts aus
  menueListe.addEventListener('click', (e) => {
    const knopf = e.target.closest('button');
    if (!knopf) return;
    // Die Aktion des Knopfes lief schon (sie sitzt am Knopf selbst), danach schliesst das Menü
    const ziel = knopf.dataset.route;
    schliesseMenue(!ziel);
    if (ziel) location.hash = ziel;
  });
  // Mit dem Tabulator aus dem Menü hinaus: es schliesst sich. Ein Tipp ins Leere (kein neues Ziel) zählt nicht, den fängt die Fläche dahinter ab.
  menueListe.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !menueListe.contains(e.relatedTarget) && e.relatedTarget !== menueKnopf) schliesseMenue(false);
  });
  const beiTaste = (e) => {
    if (e.key === 'Escape' && !menueListe.hidden) schliesseMenue(true);
  };
  document.addEventListener('keydown', beiTaste);

  // ---- Abschnitts-Leiste
  const nummer = el('span', { class: 'p-nr' });
  const abschnittTitel = el('span', { class: 'p-abschnitt-titel' });
  const position = el('span', { class: 'p-position' });
  const blatt = el('dialog', { class: 'abschnitts-blatt', 'aria-label': APP_TEXTE.abschnitteLabel });
  const listeKnopf = el('button', { type: 'button', class: 'symbol p-liste', 'aria-label': APP_TEXTE.knopfAbschnitte, 'aria-haspopup': 'dialog' }, symbol('liste'));
  const balken = el('div', { class: 'p-balken', 'aria-hidden': 'true' }, ...abschnitte.map(() => el('span')));
  const leiste = el(
    'nav',
    { class: 'abschnitts-leiste', 'aria-label': APP_TEXTE.abschnitteLabel },
    el('div', { class: 'p-zeile' }, nummer, el('div', { class: 'p-text' }, abschnittTitel, position), dialogMoeglich() ? listeKnopf : null),
    balken,
  );

  function oeffneBlatt() {
    const abbrechen = el('button', { type: 'button', class: 'small', text: APP_TEXTE.knopfAbbrechen });
    abbrechen.addEventListener('click', () => blatt.close());
    blatt.replaceChildren(
      ...abschnitte.map((a, i) => {
        const eintrag = el('button', { type: 'button', class: 'p-blatt-eintrag', 'aria-current': i === aktuell ? 'true' : undefined, dataset: { id: a.id } }, el('span', { class: 'num', text: a.nr }), el('span', { text: a.titel }));
        eintrag.addEventListener('click', () => {
          blatt.close();
          springe(a.id);
        });
        return eintrag;
      }),
      el('div', { class: 'p-blatt-fuss' }, abbrechen),
    );
    blatt.showModal();
  }
  listeKnopf.addEventListener('click', oeffneBlatt);
  blatt.addEventListener('click', (e) => {
    if (e.target === blatt) blatt.close(); // Tipp neben das Blatt
  });

  const oben = el('div', { class: 'p-chrome' }, kopf, leiste, hintergrund, blatt);

  // ---- Fussleiste
  const pdfKnopf = el('button', { type: 'button', id: 'zum-pdf', text: APP_TEXTE.knopfZumPdf });
  const mangelKnopf = el('button', { type: 'button', id: 'fuss-mangel', class: 'primary', text: TEXTE.knopfMangel, hidden: true });
  const abschliessenKnopf = el('button', { type: 'button', id: 'fuss-abschliessen', class: 'primary', text: APP_TEXTE.knopfAbschliessen, hidden: true });
  pdfKnopf.addEventListener('click', () => aktionen.pdf());
  mangelKnopf.addEventListener('click', () => aktionen.mangel());
  abschliessenKnopf.addEventListener('click', () => aktionen.abschliessen());
  const fuss = el(
    'footer',
    { class: 'fussleiste' },
    fehler,
    el('div', { class: 'p-fuss-zeile' }, el('div', { class: 'p-speicher' }, el('span', { class: 'p-haken' }, symbol('haken')), status), pdfKnopf, mangelKnopf, abschliessenKnopf),
  );

  // ---- Anzeige
  function aktualisiere() {
    const p = protokoll();
    const zeilen = kopfZeilen(p.fields);
    titel.textContent = zeilen.titel;
    stand.textContent = zeilen.stand;
    stand.hidden = !zeilen.stand;
    const zu = p.status === 'abgeschlossen';
    marke.classList.toggle('zu', zu);
    marke.classList.toggle('entwurf', !zu);
    marke.textContent = zu ? APP_TEXTE.statusAbgeschlossen : APP_TEXTE.statusEntwurf;
  }

  function zeichneLeiste() {
    const a = abschnitte[aktuell];
    nummer.textContent = a.nr;
    abschnittTitel.textContent = a.titel;
    position.textContent = APP_TEXTE.abschnittVon.replace('{n}', String(aktuell + 1)).replace('{m}', String(abschnitte.length));
    [...balken.children].forEach((s, i) => s.classList.toggle('aktiv', i === aktuell));
    const art = fussAktion(a.id, { gesperrt, nurLesen });
    pdfKnopf.hidden = art !== 'pdf';
    mangelKnopf.hidden = art !== 'mangel';
    abschliessenKnopf.hidden = art !== 'abschliessen';
  }

  function setzeAktuell(i) {
    if (i === aktuell && nummer.textContent) return;
    aktuell = i;
    zeichneLeiste();
  }

  // ---- Masse für scroll-padding und die Auswertung. Kleben die Leisten nicht (Handy quer), zählen sie nicht.
  const klebt = (e) => getComputedStyle(e).position === 'sticky';
  function messe() {
    const html = document.documentElement;
    const fussHoehe = klebt(fuss) && !fuss.classList.contains('p-tippt') ? fuss.offsetHeight : 0;
    html.style.setProperty('--p-oben-h', `${klebt(oben) ? oben.offsetHeight : 0}px`);
    html.style.setProperty('--p-fuss-h', `${fussHoehe}px`);
  }

  function auswerten() {
    rafId = 0;
    if (!sektionen.length || !oben.isConnected) return;
    // Nach einem Sprung (Blatt) gilt das Ziel, solange nicht gescrollt wird: Auf kurzen Seiten (alles zugeklappt) gäbe die
    // Linie sonst sofort wieder einen anderen Abschnitt.
    if (sprung && Math.abs(window.scrollY - sprung.y) < 3) {
      setzeAktuell(sprung.ziel);
      return;
    }
    sprung = null;
    const linie = (klebt(oben) ? oben.getBoundingClientRect().bottom : 0) + LINIE_LUFT;
    const hoehe = window.innerHeight - (klebt(fuss) && !fuss.classList.contains('p-tippt') ? fuss.offsetHeight : 0);
    const seite = document.documentElement;
    const amEnde = seite.scrollHeight > window.innerHeight + 2 && window.scrollY + window.innerHeight >= seite.scrollHeight - 2;
    setzeAktuell(aktuellerAbschnitt(sektionen.map((s) => s.getBoundingClientRect().top), { linie, hoehe, amEnde }));
  }
  const planen = () => {
    if (!rafId) rafId = requestAnimationFrame(auswerten);
  };

  function springe(id) {
    const i = abschnitte.findIndex((a) => a.id === id);
    const sektion = sektionen[i];
    if (!sektion) return;
    klappeAuf(sektion);
    setzeAktuell(i);
    messe();
    sektion.scrollIntoView({ block: 'start', behavior: 'auto' });
    sprung = { ziel: i, y: window.scrollY };
    sektion.querySelector('h2')?.focus({ preventScroll: true });
  }

  // ---- Tastatur: Auf Android verkleinert sie das Fenster, dann gibt die Fussleiste den Platz frei
  function pruefeTastatur() {
    const fokus = document.activeElement;
    const textfeld = Boolean(fokus && fuss.parentElement?.contains(fokus) && (fokus.tagName === 'TEXTAREA' || (fokus.tagName === 'INPUT' && TEXTFELD.test(fokus.type))));
    if (!textfeld) grundHoehe = window.innerHeight;
    const verdeckt = tastaturVerdeckt({ coarse: matchMedia('(pointer: coarse)').matches, textfeld, innenHoehe: window.innerHeight, grundHoehe, fehlerSichtbar: !fehler.hidden });
    if (fuss.classList.contains('p-tippt') === verdeckt) return;
    fuss.classList.toggle('p-tippt', verdeckt);
    messe();
  }
  const beiFokusWechsel = () => setTimeout(pruefeTastatur, 0);
  const beiGroesse = () => {
    pruefeTastatur();
    messe();
    planen();
  };
  document.addEventListener('focusin', beiFokusWechsel);
  document.addEventListener('focusout', beiFokusWechsel);
  window.addEventListener('resize', beiGroesse);
  window.addEventListener('scroll', planen, { passive: true });
  const fehlerBeobachter = new MutationObserver(pruefeTastatur);
  fehlerBeobachter.observe(fehler, { attributes: true, attributeFilter: ['hidden'] });
  const groessenBeobachter = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { messe(); planen(); }) : null;
  groessenBeobachter?.observe(oben);
  groessenBeobachter?.observe(fuss);

  aktualisiere();
  zeichneLeiste();

  return {
    oben,
    fuss,
    aktualisiere,
    springe,
    // Bereich im Fenster, der nicht unter einer klebenden Leiste liegt (oben und unten in px), für das Scrollen zum Fokus
    freierBereich() {
      const fussHoehe = klebt(fuss) && !fuss.classList.contains('p-tippt') ? fuss.offsetHeight : 0;
      return { oben: klebt(oben) ? oben.getBoundingClientRect().bottom : 0, unten: (window.visualViewport?.height ?? window.innerHeight) - fussHoehe };
    },
    // Nach jedem Neuzeichnen der Abschnitte: die neuen Elemente merken und den aktuellen Abschnitt neu bestimmen
    beobachte(neu) {
      sektionen = neu;
      // Auf- und Zuklappen ändert die Höhe der Abschnitte, ohne dass gescrollt wird: auch dann neu auswerten
      if (neu[0]?.parentElement) groessenBeobachter?.observe(neu[0].parentElement);
      messe();
      auswerten();
    },
    setzeBearbeitbar(an) {
      mangelKnopf.disabled = !an;
      abschliessenKnopf.disabled = !an;
    },
    zerstoere() {
      document.removeEventListener('keydown', beiTaste);
      document.removeEventListener('focusin', beiFokusWechsel);
      document.removeEventListener('focusout', beiFokusWechsel);
      window.removeEventListener('resize', beiGroesse);
      window.removeEventListener('scroll', planen);
      fehlerBeobachter.disconnect();
      groessenBeobachter?.disconnect();
      cancelAnimationFrame(rafId);
      if (blatt.open) blatt.close();
      const html = document.documentElement;
      html.style.removeProperty('--p-oben-h');
      html.style.removeProperty('--p-fuss-h');
    },
  };
}
