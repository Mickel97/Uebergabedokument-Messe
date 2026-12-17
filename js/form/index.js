// Formular: lädt den Entwurf, baut die neun Abschnitte und speichert nach jeder Eingabe automatisch.
import { createAutosave } from '../autosave.js';
import { createDb } from '../db.js';
import { describeError } from '../errors.js';
import { aktualisiereZeit, neuesProtokoll } from '../protokoll.js';
import { ABSCHNITTE, APP_TEXTE, TEXTE } from '../schema.js';
import { baueAbnahme, baueNachbestellungen } from './abnahme.js';
import { baueCheckliste, gewerkeAufUndZu } from './checkliste.js';
import { el } from './dom.js';
import { baueEinweisung } from './einweisung.js';
import { baueMaengel } from './maengel.js';
import { baueKontakte, baueStanddaten } from './standdaten.js';
import { baueUnterschriften } from './unterschriften.js';

const BAUER = {
  standdaten: baueStanddaten,
  kontakte: baueKontakte,
  checkliste: baueCheckliste,
  schluessel: (ctx) => [baueSchluesselTabelle(ctx)].flat(),
  unterlagen: baueEinweisung,
  maengel: baueMaengel,
  nachbestellungen: baueNachbestellungen,
  abnahme: baueAbnahme,
  unterschriften: baueUnterschriften,
};

import { baueListe } from './listen.js';
function baueSchluesselTabelle(ctx) {
  return baueListe(ctx, { liste: 'keys', felder: ['bez', 'anz', 'bem'], kopf: TEXTE.schluesselSpalten, breiten: ['45%', '15%', null], knopf: TEXTE.knopfSchluessel });
}

let aufraeumen = null;
const uhrzeit = (d) => d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });

export async function mountFormular(host) {
  aufraeumen?.();
  aufraeumen = null;
  const db = createDb();
  let protokoll = null;
  let ladeFehler = null;
  try {
    protokoll = await db.ladeAktuellenEntwurf();
  } catch (fehler) {
    ladeFehler = fehler;
  }
  protokoll ??= neuesProtokoll();

  const status = el('p', { id: 'speicherstatus', class: 'status', role: 'status', text: APP_TEXTE.automatischGespeichert });
  const fehlerBox = el('p', { id: 'speicherfehler', class: 'speicherfehler', role: 'alert', hidden: true });
  const zeigeFehler = (text) => {
    fehlerBox.textContent = text;
    fehlerBox.hidden = false;
  };
  if (ladeFehler) zeigeFehler(`Der gespeicherte Entwurf konnte nicht gelesen werden. ${describeError(ladeFehler)}`);

  const testMs = globalThis.__uebergabeTest?.autosaveMs; // Prüfhaken: Verzögerung für Tests verlängern
  const autosave = createAutosave({
    speichere: (p) => db.speichere(p),
    verzoegerungMs: testMs ?? 500,
    beiFehler: (fehler) => {
      status.textContent = '';
      zeigeFehler(`${APP_TEXTE.speichernFehler} ${describeError(fehler)}`);
    },
    beiErfolg: (zeit) => {
      fehlerBox.hidden = true;
      status.textContent = `${APP_TEXTE.gespeichertUm} ${uhrzeit(zeit instanceof Date ? zeit : new Date())}`;
    },
  });

  const ctx = {
    protokoll,
    gewerkOffen: new Set(),
    gewerkHosts: [],
    pads: [],
    nachDemEinfuegen: [],
    aenderung() {
      aktualisiereZeit(ctx.protokoll);
      status.textContent = APP_TEXTE.speichert;
      autosave.geaendert(ctx.protokoll);
    },
  };

  const sektionen = [];
  const sektionsHost = el('div');
  function zeichneAlles() {
    ctx.pads.forEach((p) => p.zerstoere());
    ctx.pads = [];
    ctx.nachDemEinfuegen = [];
    ctx.gewerkHosts = [];
    sektionen.length = 0;
    sektionsHost.replaceChildren();
    for (const a of ABSCHNITTE) {
      const kopf = el('h2', { role: 'button', tabindex: '0', 'aria-expanded': 'true' }, el('span', { class: 'num', text: a.nr }), a.titel, el('span', { class: 'chev' }));
      const inhalt = el('div', { class: 'inhalt' }, ...[BAUER[a.id](ctx)].flat());
      const sektion = el('section', { id: a.id }, kopf, inhalt);
      const umschalten = () => kopf.setAttribute('aria-expanded', String(!sektion.classList.toggle('collapsed')));
      kopf.addEventListener('click', umschalten);
      kopf.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          umschalten();
        }
      });
      sektionen.push(sektion);
      sektionsHost.append(sektion);
    }
    sektionsHost.append(el('p', { class: 'grundlage', text: TEXTE.grundlage }));
  }

  const alleZu = el('button', { type: 'button', class: 'ghost', text: TEXTE.knopfAllesZuklappen });
  alleZu.addEventListener('click', () => {
    const irgendwoOffen = sektionen.some((s) => !s.classList.contains('collapsed')) || ctx.gewerkOffen.size > 0;
    sektionen.forEach((s) => {
      s.classList.toggle('collapsed', irgendwoOffen);
      s.querySelector('h2').setAttribute('aria-expanded', String(!irgendwoOffen));
    });
    gewerkeAufUndZu(ctx, !irgendwoOffen);
    alleZu.textContent = irgendwoOffen ? TEXTE.knopfAllesAufklappen : TEXTE.knopfAllesZuklappen;
  });

  const leeren = el('button', { type: 'button', class: 'ghost', text: TEXTE.knopfFormularLeeren });
  leeren.addEventListener('click', async () => {
    if (!window.confirm(TEXTE.rueckfrageLeeren)) return;
    await autosave.flush();
    const alt = ctx.protokoll;
    ctx.protokoll = neuesProtokoll();
    try {
      await db.loesche(alt.id);
    } catch (fehler) {
      zeigeFehler(describeError(fehler));
    }
    ctx.gewerkOffen.clear();
    zeichneAlles();
    ctx.nachDemEinfuegen.forEach((f) => f());
    alleZu.textContent = TEXTE.knopfAllesZuklappen;
    status.textContent = APP_TEXTE.automatischGespeichert;
  });

  const wurzel = el(
    'div',
    { id: 'protokoll-formular', class: 'formular' },
    el('h1', { text: 'Standübergabeprotokoll' }),
    el('p', { class: 'sub', text: TEXTE.untertitel }),
    el('div', { class: 'kopfleiste' }, status, alleZu),
    fehlerBox,
    sektionsHost,
    el('div', { class: 'danger' }, leeren),
  );
  zeichneAlles();
  host.append(wurzel);
  ctx.nachDemEinfuegen.forEach((f) => f());

  // Speichern vor dem Verlassen: iOS beendet Apps im Hintergrund ohne Vorwarnung, beforeunload ist dort unzuverlässig
  const beiSichtbarkeit = () => {
    if (document.visibilityState === 'hidden') autosave.flush();
  };
  const beiVerlassen = () => {
    autosave.flush();
    if (!wurzel.isConnected) aufraeumen?.();
  };
  // Aktives Feld bleibt über der Tastatur sichtbar
  const fokusSichtbar = (ziel) => {
    if (!ziel?.matches?.('input, select, textarea')) return;
    setTimeout(() => {
      const r = ziel.getBoundingClientRect();
      const hoehe = window.visualViewport?.height ?? window.innerHeight;
      if (r.top < 0 || r.bottom > hoehe) ziel.scrollIntoView({ block: 'center', behavior: 'auto' });
    }, 350);
  };
  const beiFokus = (e) => fokusSichtbar(e.target);
  const beiViewport = () => {
    if (document.activeElement && wurzel.contains(document.activeElement)) fokusSichtbar(document.activeElement);
  };
  document.addEventListener('visibilitychange', beiSichtbarkeit);
  window.addEventListener('pagehide', beiVerlassen);
  window.addEventListener('hashchange', beiVerlassen);
  wurzel.addEventListener('focusin', beiFokus);
  window.visualViewport?.addEventListener('resize', beiViewport);
  aufraeumen = () => {
    document.removeEventListener('visibilitychange', beiSichtbarkeit);
    window.removeEventListener('pagehide', beiVerlassen);
    window.removeEventListener('hashchange', beiVerlassen);
    wurzel.removeEventListener('focusin', beiFokus);
    window.visualViewport?.removeEventListener('resize', beiViewport);
    ctx.pads.forEach((p) => p.zerstoere());
    autosave.flush();
    aufraeumen = null;
  };
}
