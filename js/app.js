// Einstieg der App: Navigation über location.hash, Menü, Installationshinweis auf iOS,
// Service Worker mit Update-Hinweis und Versionsanzeige.
import { shouldShowInstallHint } from './install-hint.js';
import { APP_TEXTE, TEXTE } from './schema.js';
import { createUpdater } from './update.js';
import { VERSION } from './version.js';

const HINWEIS_SCHLUESSEL = 'uebergabe.installhinweis';
const $ = (selektor) => document.querySelector(selektor);

function hinweisAbgelehnt() {
  try {
    return localStorage.getItem(HINWEIS_SCHLUESSEL) === '1';
  } catch {
    return false;
  }
}

function installHinweis() {
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const zeigen = shouldShowInstallHint({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints || 0,
    standalone,
    dismissed: hinweisAbgelehnt(),
  });
  if (!zeigen) return;
  $('#hinweisText').textContent = 'Zum Installieren auf das Teilen-Symbol tippen und «Zum Home-Bildschirm» wählen.';
  $('#hinweis').hidden = false;
  $('#hinweisSchliessen').addEventListener('click', () => {
    $('#hinweis').hidden = true;
    try {
      localStorage.setItem(HINWEIS_SCHLUESSEL, '1');
    } catch {
      /* Speicher gesperrt: Hinweis kommt beim nächsten Start wieder */
    }
  });
}

function menue() {
  const knopf = $('#menuKnopf');
  const menu = $('#menu');
  knopf.addEventListener('click', () => {
    const offen = menu.hidden;
    menu.hidden = !offen;
    knopf.setAttribute('aria-expanded', String(offen));
  });
  menu.addEventListener('click', (e) => {
    const ziel = e.target.closest('[data-route]');
    if (!ziel) return;
    location.hash = ziel.dataset.route;
    menu.hidden = true;
    knopf.setAttribute('aria-expanded', 'false');
  });
}

function element(tag, text, klasse) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (klasse) el.className = klasse;
  return el;
}

function renderStart(host) {
  const blatt = element('div', '', 'blatt');
  blatt.append(element('p', TEXTE.untertitel, 'sub'));
  const box = element('div', '', 'hinweisbox');
  box.append(element('p', APP_TEXTE.automatischGespeichert));
  blatt.append(box);
  const knopf = (text, route, klasse) => {
    const b = element('button', text, klasse);
    b.type = 'button';
    b.addEventListener('click', () => {
      location.hash = route;
    });
    return b;
  };
  blatt.append(knopf(APP_TEXTE.menuListe, 'protokolle', 'primary'), ' ', knopf(APP_TEXTE.menuNeu, 'neu', ''));
  host.append(blatt);
}

async function renderVorlage(host, _rest, gilt = () => true) {
  try {
    const { mountVorlage } = await import('./vorlage.js');
    if (gilt()) mountVorlage(host);
  } catch (fehler) {
    console.error(fehler);
    if (!gilt()) return;
    const blatt = element('div', '', 'blatt');
    blatt.append(element('p', APP_TEXTE.fehlerListeOeffnen));
    host.append(blatt);
  }
}

// gilt() sagt, ob die Adresse noch dieselbe Ansicht verlangt: bei schnellem Wechseln darf eine überholte Ansicht
// nichts mehr in die Seite schreiben.
async function renderProtokoll(host, id, gilt = () => true) {
  try {
    const { mountFormular } = await import('./form/index.js');
    if (!gilt()) return;
    await mountFormular(host, { id: id || undefined, gilt });
  } catch (fehler) {
    console.error(fehler);
    if (!gilt()) return;
    const blatt = element('div', '', 'blatt');
    blatt.append(element('h2', 'Protokoll'));
    blatt.append(element('p', APP_TEXTE.fehlerProtokollOeffnen));
    host.append(blatt);
  }
}

async function renderListe(host, _rest, gilt = () => true) {
  try {
    const { mountListe } = await import('./liste.js');
    if (!gilt()) return;
    await mountListe(host);
  } catch (fehler) {
    console.error(fehler);
    if (!gilt()) return;
    const blatt = element('div', '', 'blatt');
    blatt.append(element('p', APP_TEXTE.fehlerListeOeffnen));
    host.append(blatt);
  }
}

// Legt ein neues Protokoll an und ersetzt die Adresse durch die des neuen Protokolls (kein Eintrag im Verlauf).
async function renderNeu(host, _rest, gilt = () => true) {
  try {
    const { legeNeuesProtokollAn } = await import('./liste.js');
    const id = await legeNeuesProtokollAn();
    if (gilt()) location.replace(`#protokoll/${id}`);
  } catch (fehler) {
    console.error(fehler);
    if (!gilt()) return;
    const blatt = element('div', '', 'blatt');
    blatt.append(element('p', APP_TEXTE.fehlerNeuAnlegen));
    host.append(blatt);
  }
}

const ROUTEN = { start: renderStart, protokolle: renderListe, protokoll: renderProtokoll, neu: renderNeu, vorlage: renderVorlage };

// Titel im dunklen Kopf je Ansicht. Das Protokoll trägt seinen Titel selbst im Formular.
const ROUTENTITEL = { start: TEXTE.titel, protokolle: APP_TEXTE.listeTitel, vorlage: APP_TEXTE.knopfVorlage };
// Ab 900 px steht der Titel gross in der Inhaltsspalte (ein zweites h1, je Breite ist genau eines sichtbar), in der Liste mit Untertitel
const ROUTENUNTERTITEL = { protokolle: TEXTE.untertitel };

let routenNr = 0;
function route() {
  const [name, ...rest] = location.hash.slice(1).split('/');
  const aktiv = Object.hasOwn(ROUTEN, name) ? name : 'start';
  const host = $('#app');
  const mein = ++routenNr;
  const titel = $('#kopfTitel');
  const text = ROUTENTITEL[aktiv] ?? '';
  // «Standübergabeprotokoll» ist ein Wort: Es bricht nur an der Stelle um, die ich bestimme, nie mitten im Wort. <br> hat keinen Text.
  const bruch = text === TEXTE.titel ? text.indexOf('protokoll') : -1;
  titel.replaceChildren(...(bruch > 0 ? [text.slice(0, bruch), document.createElement('br'), text.slice(bruch)] : [text]));
  titel.hidden = !text;
  // Das Menü klappt beim Wechsel der Ansicht zu (auch bei Adresse, Zurück und Verlauf)
  $('#menu').hidden = true;
  $('#menuKnopf').setAttribute('aria-expanded', 'false');
  document.body.dataset.ansicht = aktiv;
  // Die Seitenleiste zeigt, wo man ist
  document.querySelectorAll('#menu [data-route]').forEach((knopf) => {
    if (knopf.dataset.route === aktiv) knopf.setAttribute('aria-current', 'page');
    else knopf.removeAttribute('aria-current');
  });
  host.replaceChildren();
  if (text) {
    host.append(element('h1', text, 'seitentitel'));
    if (ROUTENUNTERTITEL[aktiv]) host.append(element('p', ROUTENUNTERTITEL[aktiv], 'seitentitel-sub'));
  }
  ROUTEN[aktiv](host, rest.join('/'), () => mein === routenNr);
}

// Hinweis «Neue Version verfügbar»: lädt erst auf Tipp neu, damit keine laufende Übergabe unterbrochen wird.
function updateHinweis(updater) {
  const banner = $('#updateHinweis');
  const knopf = $('#updateKnopf');
  if (!banner.hidden) return;
  banner.hidden = false;
  knopf.disabled = false;
  knopf.onclick = () => {
    knopf.disabled = true;
    updater.applyUpdate();
  };
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
  const updater = createUpdater({
    registration,
    serviceWorker: navigator.serviceWorker,
    onUpdateAvailable: () => updateHinweis(updater),
    reload: () => location.reload(),
  });
  updater.checkNow();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') updater.checkNow();
  });
  return registration;
}

// Dauerhaften Speicher anfragen (iOS gewährt das nach eigenen Regeln, vor allem der installierten App). Nie ein Fehler.
function dauerhafterSpeicher() {
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    /* nicht unterstützt */
  }
}

// Die frühere Prüfseite für Geräte (bis Phase 4) hat eine eigene Datenbank angelegt: einmal entfernen, Fehler sind ohne Folgen.
function raeumeProbeAuf() {
  try {
    indexedDB.deleteDatabase('uebergabe-probe');
  } catch {
    /* nicht unterstützt */
  }
}

export function start() {
  dauerhafterSpeicher();
  raeumeProbeAuf();
  $('#version').textContent = VERSION;
  registerServiceWorker().catch((fehler) => console.warn('Service Worker nicht registriert', fehler));
  installHinweis();
  menue();
  window.addEventListener('hashchange', route);
  route();
}
