// Einstieg der App: Navigation über location.hash, Menü, Installationshinweis auf iOS.
import { shouldShowInstallHint } from './install-hint.js';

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
  box.append(element('p', 'Diese Version prüft nur die Technik auf Ihrem Gerät.'));
  box.append(element('p', 'Das Formular folgt in der nächsten Phase.'));
  blatt.append(box);
  const knopf = element('button', 'Technik-Probe öffnen', 'primary');
  knopf.type = 'button';
  knopf.addEventListener('click', () => {
    location.hash = 'probe';
  });
  blatt.append(knopf);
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

const ROUTEN = { start: renderStart, probe: renderProbe };

function route() {
  const name = location.hash.slice(1);
  const aktiv = Object.hasOwn(ROUTEN, name) ? name : 'start';
  const host = $('#app');
  host.replaceChildren();
  ROUTEN[aktiv](host);
}

export function start() {
  installHinweis();
  menue();
  window.addEventListener('hashchange', route);
  route();
}
