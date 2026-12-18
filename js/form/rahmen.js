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
const assetUrl = (pfad) => new URL(`../../${pfad}`, import.meta.url).href;
const TEXTFELD = /^(text|tel|email|number|search|url)$/;

export function baueRahmen({ abschnitte, protokoll, status, fehler, gesperrt = false, nurLesen = false, menue = [], aktionen, klappeAuf }) {
  let aktuell = 0;
  let sektionen = [];
  let grundHoehe = window.innerHeight;
  let rafId = 0;
  let sprung = null; // {ziel, y}: Abschnitt, der gilt, solange die Bildlaufhöhe so bleibt (nach einem Sprung und am Seitenende)
  let letzteBreite = window.innerWidth;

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
    blatt.querySelector('[aria-current="true"]')?.focus(); // sonst steht der Fokus auf dem ersten Eintrag, nicht auf dem aktuellen
  }
  listeKnopf.addEventListener('click', oeffneBlatt);
  blatt.addEventListener('click', (e) => {
    if (e.target === blatt) blatt.close(); // Tipp neben das Blatt
  });

  const oben = el('div', { class: 'p-chrome' }, kopf, leiste, hintergrund, blatt);

  // ---- Fussleiste
  const speicher = el('div', { class: 'p-speicher' }, el('span', { class: 'p-haken' }, symbol('haken')), status);
  const pdfKnopf = el('button', { type: 'button', id: 'zum-pdf', text: APP_TEXTE.knopfZumPdf });
  const mangelKnopf = el('button', { type: 'button', id: 'fuss-mangel', class: 'primary', text: TEXTE.knopfMangel, hidden: true });
  const abschliessenKnopf = el('button', { type: 'button', id: 'fuss-abschliessen', class: 'primary', text: APP_TEXTE.knopfAbschliessen, hidden: true });
  pdfKnopf.addEventListener('click', () => aktionen.pdf());
  mangelKnopf.addEventListener('click', () => aktionen.mangel());
  abschliessenKnopf.addEventListener('click', () => aktionen.abschliessen());
  const fussZeile = el('div', { class: 'p-fuss-zeile' }, speicher, pdfKnopf, mangelKnopf, abschliessenKnopf);
  const fuss = el('footer', { class: 'fussleiste' }, fehler, fussZeile);

  // ---- Seitenleiste ab 900 px: ersetzt Kopf, Abschnitts-Leiste und Fussleiste. Speicherstatus, Speicherfehler und die Knöpfe des
  // Menüs sind je ein Element und wandern beim Wechsel der Breite hierher oder zurück (platziere).
  const sMesse = el('b', { class: 's-messe' });
  const sStand = el('span', { class: 's-stand' });
  const sMarke = el('span', { class: 'status-marke auf-dunkel' });
  const sEintraege = abschnitte.map((a) => {
    const knopf = el('button', { type: 'button', class: 's-eintrag', dataset: { id: a.id } }, el('span', { class: 'num', text: a.nr }), el('span', { text: a.titel }));
    knopf.addEventListener('click', () => springe(a.id));
    return knopf;
  });
  const sPdf = el('button', { type: 'button', class: 's-eintrag s-pdf' }, el('span', { class: 'num' }), el('span', { text: APP_TEXTE.versandTitel }));
  sPdf.addEventListener('click', () => aktionen.pdf());
  const sAktionen = el('div', { class: 's-aktionen' });
  const sStatus = el('div', { class: 's-status' });
  const seitenleiste = el(
    'div',
    { class: 'p-seitenleiste' },
    el('span', { class: 'deko-kreis', 'aria-hidden': 'true' }),
    el('img', { class: 'kontur', src: assetUrl('assets/img/konturen.png'), alt: '', 'aria-hidden': 'true', width: 1200, height: 1692, loading: 'lazy' }),
    // Die Deko liegt ausserhalb des Rollbereichs (.s-inhalt): sonst liesse sich die Leiste in die Leere unter dem Kreis scrollen.
    el(
      'div',
      { class: 's-inhalt' },
      el(
        'div',
        { class: 's-kopf' },
        el('img', { class: 's-logo', src: assetUrl('assets/img/logo-weiss.png'), alt: 'EVENOMENT', width: 1500, height: 417 }),
        el('a', { class: 's-zurueck', href: '#protokolle', text: APP_TEXTE.zurListe }),
        el('div', { class: 's-titel' }, sMesse, sStand, sMarke),
      ),
      el('nav', { class: 's-nav', 'aria-label': APP_TEXTE.abschnitteLabel }, ...sEintraege, sPdf),
      sAktionen,
    ),
    // Speicherstatus und Speicherfehler bleiben unten stehen, auch wenn die Leiste rollt (kleine Fensterhöhe): ein Fehler muss sichtbar sein.
    sStatus,
  );
  const breit = matchMedia('(min-width: 900px)');
  const sichtbar = (e) => e.isConnected && e.getClientRects().length > 0;
  // Welches Element des Rahmens zuletzt den Fokus hatte: Beim Wechsel der Breite blendet der Browser ein Element, das ausgeblendet wird,
  // schon vor dem Ereignis der Medienabfrage aus, document.activeElement ist dann bereits body.
  let letzterFokus = null;
  const imRahmen = (e) => Boolean(e && (seitenleiste.contains(e) || oben.contains(e) || fuss.contains(e)));
  const merkeFokus = (e) => {
    if (imRahmen(e.target)) letzterFokus = e.target;
  };
  const vergissFokus = (e) => {
    if (e.target === letzterFokus && sichtbar(e.target)) letzterFokus = null; // der Nutzer ist weitergegangen (ein ausgeblendetes Element zählt nicht)
  };
  document.addEventListener('focusin', merkeFokus);
  document.addEventListener('focusout', vergissFokus);
  function platziere() {
    // Beim Umsetzen verliert ein Element mit Fokus ihn (verschobene Knöpfe) oder wird unsichtbar (Kopf und Fussleiste ab 900 px):
    // dann steht der Fokus neu auf body und die Tastatur beginnt wieder am Seitenanfang.
    const kandidat = document.activeElement && document.activeElement !== document.body ? document.activeElement : letzterFokus;
    const hatteFokus = imRahmen(kandidat);
    if (breit.matches) {
      // Das Blatt «Alle Abschnitte» steckt im Kopf, der ab 900 px verschwindet: ein offenes Blatt bliebe unsichtbar, aber modal (die Seite reagiert nicht mehr)
      if (blatt.open) blatt.close();
      schliesseMenue(false);
      sAktionen.append(...menue);
      sStatus.append(fehler, speicher);
    } else {
      menueListe.prepend(...menue);
      fuss.prepend(fehler);
      fussZeile.prepend(speicher);
    }
    if (!hatteFokus) return;
    if (kandidat !== document.activeElement && sichtbar(kandidat)) kandidat.focus({ preventScroll: true });
    else if (document.activeElement === document.body || !sichtbar(document.activeElement)) {
      // Breit: der Eintrag des aktuellen Abschnitts in der Seitenleiste. Schmal: der Titel des aktuellen Abschnitts.
      const ziel = breit.matches ? sEintraege[aktuell] : sektionen[aktuell]?.querySelector('h2');
      ziel?.focus({ preventScroll: true });
    }
  }
  breit.addEventListener('change', platziere);
  platziere();
  // Der Haken steht nur, wenn der Stand gesichert ist (nicht bei «Speichern …», nicht beim Hinweis, dass es lange dauert)
  const zeigeHaken = () => {
    const text = status.textContent.trim();
    speicher.toggleAttribute('data-ok', text.startsWith(APP_TEXTE.gespeichertUm) || text === APP_TEXTE.automatischGespeichert || text === APP_TEXTE.abgeschlossenStatus);
    speicher.toggleAttribute('data-lang', text.length > 60); // lange Hinweise (nach «Für anderen Kunden») bekommen die ganze Breite, der Knopf steht darunter
  };
  const statusBeobachter = new MutationObserver(zeigeHaken);
  statusBeobachter.observe(status, { childList: true, characterData: true, subtree: true });
  zeigeHaken();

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
    sMesse.textContent = zeilen.titel;
    sStand.textContent = zeilen.stand;
    sStand.hidden = !zeilen.stand;
    sMarke.classList.toggle('zu', zu);
    sMarke.classList.toggle('entwurf', !zu);
    sMarke.textContent = marke.textContent;
  }

  function zeichneLeiste() {
    const a = abschnitte[aktuell];
    nummer.textContent = a.nr;
    abschnittTitel.textContent = a.titel;
    position.textContent = APP_TEXTE.abschnittVon.replace('{n}', String(aktuell + 1)).replace('{m}', String(abschnitte.length));
    [...balken.children].forEach((s, i) => s.classList.toggle('aktiv', i === aktuell));
    sEintraege.forEach((b, i) => (i === aktuell ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    const art = fussAktion(a.id, { gesperrt, nurLesen });
    pdfKnopf.hidden = art !== 'pdf';
    mangelKnopf.hidden = art !== 'mangel';
    abschliessenKnopf.hidden = art !== 'abschliessen';
  }

  function setzeAktuell(i) {
    if (i === aktuell && nummer.textContent) return;
    aktuell = i;
    zeichneLeiste();
    if (oben.isConnected) messe(); // die Aktion wechselt, die Fussleiste kann ihre Höhe ändern
  }

  // Die Abschnitts-Leiste behält für alle neun Abschnitte dieselbe Höhe: gemessen wird mit jedem Titel einmal (Titel brechen je
  // nach Breite verschieden um). Eine Leiste, die mit dem Titel wächst, verschiebt den Inhalt und lässt den Abschnitt hin und her springen.
  function reserviere() {
    if (!oben.isConnected) return;
    const merke = aktuell;
    leiste.style.minHeight = '';
    let hoechste = 0;
    for (let i = 0; i < abschnitte.length; i++) {
      aktuell = i;
      zeichneLeiste();
      hoechste = Math.max(hoechste, leiste.offsetHeight);
    }
    aktuell = merke;
    zeichneLeiste();
    leiste.style.minHeight = `${hoechste}px`;
    messe();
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
    const tops = sektionen.map((s) => s.getBoundingClientRect().top);
    const i = aktuellerAbschnitt(tops, { linie, hoehe, amEnde });
    // Am Seitenende gilt der letzte Abschnitt, bis der Nutzer scrollt: Die Fussleiste ändert mit der Aktion ihre Höhe, die Seite
    // wächst, und das Ende wäre sonst im nächsten Bild nicht mehr erreicht (die Aktion würde hin und her springen).
    if (i !== aktuellerAbschnitt(tops, { linie, hoehe, amEnde: false })) sprung = { ziel: i, y: window.scrollY };
    setzeAktuell(i);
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
    // Ändert sich die Breite (Drehen, geteilter Bildschirm), ist das keine Tastatur: die Grundhöhe neu setzen, die Leiste neu messen
    if (window.innerWidth !== letzteBreite) {
      letzteBreite = window.innerWidth;
      grundHoehe = window.innerHeight;
      reserviere();
    }
    pruefeTastatur();
    messe();
    planen();
  };
  document.addEventListener('focusin', beiFokusWechsel);
  document.addEventListener('focusout', beiFokusWechsel);
  window.addEventListener('resize', beiGroesse);
  window.addEventListener('scroll', planen, { passive: true });
  const fehlerBeobachter = new MutationObserver(() => {
    pruefeTastatur();
    messe(); // auch ohne ResizeObserver stimmt der Platz der Leiste, wenn der Fehler erscheint
  });
  fehlerBeobachter.observe(fehler, { attributes: true, attributeFilter: ['hidden'] });
  const groessenBeobachter = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { messe(); planen(); }) : null;
  groessenBeobachter?.observe(oben);
  groessenBeobachter?.observe(fuss);

  aktualisiere();
  zeichneLeiste();

  return {
    oben,
    fuss,
    seitenleiste,
    aktualisiere,
    springe,
    // Bereich im Fenster, der nicht unter einer klebenden Leiste liegt (oben und unten in px), für das Scrollen zum Fokus
    freierBereich() {
      const fussHoehe = klebt(fuss) && !fuss.classList.contains('p-tippt') ? fuss.offsetHeight : 0;
      return { oben: klebt(oben) ? oben.getBoundingClientRect().bottom : 0, unten: (window.visualViewport?.height ?? window.innerHeight) - fussHoehe };
    },
    // Nach jedem Neuzeichnen der Abschnitte: die neuen Elemente merken und den aktuellen Abschnitt neu bestimmen
    beobachte(neu) {
      const erstes = !sektionen.length;
      sektionen = neu;
      // Auf- und Zuklappen ändert die Höhe der Abschnitte, ohne dass gescrollt wird: auch dann neu auswerten
      if (neu[0]?.parentElement) groessenBeobachter?.observe(neu[0].parentElement);
      if (erstes) {
        reserviere();
        document.fonts?.ready.then(reserviere); // mit den geladenen Schriften brechen die Titel anders um
      }
      messe();
      auswerten();
    },
    setzeBearbeitbar(an) {
      mangelKnopf.disabled = !an;
      abschliessenKnopf.disabled = !an;
    },
    zerstoere() {
      document.removeEventListener('keydown', beiTaste);
      breit.removeEventListener('change', platziere);
      document.removeEventListener('focusin', merkeFokus);
      document.removeEventListener('focusout', vergissFokus);
      document.removeEventListener('focusin', beiFokusWechsel);
      document.removeEventListener('focusout', beiFokusWechsel);
      window.removeEventListener('resize', beiGroesse);
      window.removeEventListener('scroll', planen);
      fehlerBeobachter.disconnect();
      statusBeobachter.disconnect();
      groessenBeobachter?.disconnect();
      cancelAnimationFrame(rafId);
      if (blatt.open) blatt.close();
      const html = document.documentElement;
      html.style.removeProperty('--p-oben-h');
      html.style.removeProperty('--p-fuss-h');
    },
  };
}
