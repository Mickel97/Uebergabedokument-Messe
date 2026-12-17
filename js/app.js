// Einstieg der App: Navigation über location.hash, Menü, Installationshinweis auf iOS,
// Service Worker mit Update-Hinweis und Versionsanzeige.
import { shouldShowInstallHint } from './install-hint.js';
import { APP_TEXTE } from './schema.js';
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
  blatt.append(element('h1', 'Standübergabeprotokoll'));
  blatt.append(element('p', 'Abnahme des Messestandes durch den Kunden vor Messebeginn', 'sub'));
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
  blatt.append(knopf(APP_TEXTE.menuListe, 'protokolle', 'primary'), ' ', knopf(APP_TEXTE.menuNeu, 'neu', ''), ' ', knopf('Technik-Probe öffnen', 'probe', 'ghost'));
  host.append(blatt);
}

async function renderProbe(host) {
  try {
    const { mountProbe } = await import('./probe/index.js');
    mountProbe(host);
  } catch (fehler) {
    console.error(fehler);
    const blatt = element('div', '', 'blatt');
    blatt.append(element('h2', 'Technik-Probe'));
    blatt.append(element('p', 'Die Technik-Probe ist in dieser Version noch nicht enthalten.'));
    host.append(blatt);
  }
}

async function renderProtokoll(host, id) {
  try {
    const { mountFormular } = await import('./form/index.js');
    await mountFormular(host, { id: id || undefined });
  } catch (fehler) {
    console.error(fehler);
    const blatt = element('div', '', 'blatt');
    blatt.append(element('h2', 'Protokoll'));
    blatt.append(element('p', 'Das Protokoll konnte nicht geöffnet werden. Bitte die App ganz beenden und neu öffnen.'));
    host.append(blatt);
  }
}

async function renderListe(host) {
  try {
    const { mountListe } = await import('./liste.js');
    await mountListe(host);
  } catch (fehler) {
    console.error(fehler);
    const blatt = element('div', '', 'blatt');
    blatt.append(element('h2', APP_TEXTE.listeTitel));
    blatt.append(element('p', 'Die Liste konnte nicht geöffnet werden. Bitte die App ganz beenden und neu öffnen.'));
    host.append(blatt);
  }
}

// Legt ein neues Protokoll an und ersetzt die Adresse durch die des neuen Protokolls (kein Eintrag im Verlauf).
async function renderNeu(host) {
  try {
    const { legeNeuesProtokollAn } = await import('./liste.js');
    location.replace(`#protokoll/${await legeNeuesProtokollAn()}`);
  } catch (fehler) {
    console.error(fehler);
    const blatt = element('div', '', 'blatt');
    blatt.append(element('p', 'Das neue Protokoll konnte nicht angelegt werden. Bitte Platz auf dem Gerät schaffen und es erneut versuchen.'));
    host.append(blatt);
  }
}

const ROUTEN = { start: renderStart, protokolle: renderListe, protokoll: renderProtokoll, neu: renderNeu, probe: renderProbe };

function route() {
  const [name, ...rest] = location.hash.slice(1).split('/');
  const aktiv = Object.hasOwn(ROUTEN, name) ? name : 'start';
  const host = $('#app');
  host.replaceChildren();
  ROUTEN[aktiv](host, rest.join('/'));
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

export function start() {
  dauerhafterSpeicher();
  $('#version').textContent = VERSION;
  registerServiceWorker().catch((fehler) => console.warn('Service Worker nicht registriert', fehler));
  installHinweis();
  menue();
  window.addEventListener('hashchange', route);
  route();
}
