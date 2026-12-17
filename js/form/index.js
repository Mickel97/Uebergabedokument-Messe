// Formular: lädt den Entwurf, baut die neun Abschnitte und speichert nach jeder Eingabe automatisch.
import { createAutosave, flushMitZeitgrenze } from '../autosave.js';
import { createDb } from '../db.js';
import { describeError } from '../errors.js';
import { aktualisiereZeit, fotoUebersicht, neuesProtokoll } from '../protokoll.js';
import { ABSCHNITTE, APP_TEXTE, TEXTE } from '../schema.js';
import { baueAbnahme, baueNachbestellungen } from './abnahme.js';
import { baueCheckliste, gewerkeAufUndZu } from './checkliste.js';
import { el } from './dom.js';
import { baueEinweisung } from './einweisung.js';
import { gibFotoUrlsFrei } from './fotos.js';
import { baueMaengel } from './maengel.js';
import { baueKontakte, baueStanddaten } from './standdaten.js';
import { baueUnterschriften } from './unterschriften.js';
import { baueVersand } from './versand.js';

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
let lauf = 0; // zählt die Aufrufe von mountFormular: nach dem Laden gewinnt nur der jüngste
const uhrzeit = (d) => d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });

export async function mountFormular(host, opts = {}) {
  const protokollId = opts.id || null; // ohne id: der neueste Entwurf (oder ein neues Protokoll)
  const meinLauf = ++lauf;
  // Das vorige Formular zuerst sauber beenden (laufendes Foto fertig speichern, Entwurf sichern), danach erst laden:
  // sonst überschreiben sich alte und neue Instanz.
  const vorheriges = aufraeumen;
  aufraeumen = null;
  await vorheriges?.();
  const db = createDb();
  let protokoll = null;
  let ladeFehler = null;
  try {
    protokoll = protokollId ? await db.lade(protokollId) : await db.ladeAktuellenEntwurf();
  } catch (fehler) {
    ladeFehler = fehler;
  }
  if (meinLauf !== lauf) {
    db.schliesse?.();
    return; // ein neuerer Aufruf hat übernommen (schnelles Wechseln der Ansicht)
  }
  if (ladeFehler) {
    // Nie einen neuen Entwurf über einen unlesbaren Speicher legen: der alte Entwurf bleibt unberührt.
    db.schliesse?.();
    const erneut = el('button', { type: 'button', class: 'primary', text: APP_TEXTE.erneutVersuchen });
    erneut.addEventListener('click', () => {
      host.replaceChildren();
      mountFormular(host, opts);
    });
    host.append(
      el(
        'div',
        { class: 'blatt' },
        el('h1', { text: TEXTE.titel }),
        el('p', { class: 'speicherfehler', role: 'alert', text: `${APP_TEXTE.ladenFehler} ${describeError(ladeFehler)}` }),
        erneut,
      ),
    );
    return;
  }
  if (protokollId && !protokoll) {
    // Unbekannte ID in der Adresse: nichts anlegen, zurück zur Liste
    db.schliesse?.();
    const zurueck = el('button', { type: 'button', class: 'primary', text: APP_TEXTE.zurListe });
    zurueck.addEventListener('click', () => {
      location.hash = 'protokolle';
    });
    host.append(el('div', { class: 'blatt' }, el('h1', { text: TEXTE.titel }), el('p', { text: APP_TEXTE.nichtGefunden }), zurueck));
    return;
  }
  protokoll ??= neuesProtokoll();

  // Verwaiste Bilder (ohne Verweis im Protokoll, etwa nach einem Abbruch zwischen dem Speichern von Bild und Protokoll)
  // werden gelöscht, bevor das Formular bedient werden kann.
  try {
    const behalten = new Set(fotoUebersicht(protokoll).ids);
    for (const id of await db.fotoIds(protokoll.id)) if (!behalten.has(id)) await db.loescheFoto(id);
  } catch {
    // Das Aufräumen ist nur Pflege: ein Fehler darf das Öffnen nicht verhindern.
  }
  if (meinLauf !== lauf) {
    db.schliesse?.();
    return;
  }

  const status = el('p', { id: 'speicherstatus', class: 'status', role: 'status', text: APP_TEXTE.automatischGespeichert });
  // Einmaliger Hinweis nach dem Duplizieren
  try {
    if (sessionStorage.getItem('uebergabe.hinweis') === `duplikat:${protokoll.id}`) {
      status.textContent = APP_TEXTE.duplikatHinweis;
      sessionStorage.removeItem('uebergabe.hinweis');
    }
  } catch {
    // ohne Hinweis weiter
  }
  const fehlerBox = el('p', { id: 'speicherfehler', class: 'speicherfehler', role: 'alert', hidden: true });
  const zeigeFehler = (text) => {
    fehlerBox.textContent = text;
    fehlerBox.hidden = false;
  };

  const testMs = globalThis.__uebergabeTest?.autosaveMs; // Prüfhaken: Verzögerung für Tests verlängern
  const autosave = createAutosave({
    speichere: (p) => {
      // Prüfhaken: hängendes oder fehlschlagendes Speichern
      if (globalThis.__uebergabeTest?.speichereHaengt) return new Promise(() => {});
      if (globalThis.__uebergabeTest?.speichereFehler) return Promise.reject(new DOMException('Speicher voll', 'QuotaExceededError'));
      return db.speichere(p);
    },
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
    db,
    // Entwurf sichern mit Zeitgrenze: «fertig» oder «zeitgrenze» (hängendes Speichern blockiert die Oberfläche nie)
    flush: () => flushMitZeitgrenze(autosave, globalThis.__uebergabeTest?.flushMs ?? 3000),
    fotoUrls: new Map(), // Foto-ID -> Vorschau-URL
    fotoLaeufe: new Map(), // Mangel-ID -> {kette, fortschritt, meldungen}: Verarbeitung gehört zum Mangel, nicht zur Karte
    fotoAnsichten: new Map(), // Mangel-ID -> sichtbare Karte (zeichneListe, zeichneStatus)
    beendet: false, // gesetzt beim Verlassen: die Foto-Verarbeitung hört nach dem laufenden Foto auf
    fotoSummeAktualisieren: () => {},
    protokoll,
    gewerkOffen: new Set(),
    gewerkHosts: [],
    pads: [],
    nachDemEinfuegen: [],
    aenderung() {
      aktualisiereZeit(ctx.protokoll);
      status.textContent = APP_TEXTE.speichert;
      autosave.geaendert(ctx.protokoll);
      versand.geaendert();
    },
  };
  const versand = baueVersand(ctx, { flush: () => autosave.flush() });

  // «Jetzt speichern»: Der Entwurf wird sofort geschrieben, die Rückmeldung steht im Speicherstatus.
  const speichern = el('button', { type: 'button', id: 'jetzt-speichern', text: APP_TEXTE.knopfSpeichern });
  speichern.addEventListener('click', async () => {
    speichern.disabled = true;
    status.textContent = APP_TEXTE.speichert;
    try {
      // Zeitgrenze: Hängt das Speichern, bleibt die Oberfläche bedienbar (das PDF ist der Weg, das Protokoll zu retten).
      if ((await flushMitZeitgrenze(autosave, globalThis.__uebergabeTest?.flushMs ?? 3000)) === 'zeitgrenze') status.textContent = APP_TEXTE.speichernDauertLange;
      else if (fehlerBox.hidden) status.textContent = `${APP_TEXTE.gespeichertUm} ${uhrzeit(new Date())}`;
    } finally {
      speichern.disabled = false;
    }
  });
  const zumPdf = el('button', { type: 'button', id: 'zum-pdf', class: 'ghost', text: APP_TEXTE.knopfZumPdf });
  zumPdf.addEventListener('click', () => {
    versand.element.scrollIntoView({ block: 'start' });
    versand.element.querySelector('#pdf-erstellen')?.focus({ preventScroll: true });
  });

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
    await autosave.verwerfe(); // vorgemerkter alter Stand darf nach dem Löschen nicht wieder geschrieben werden
    const alt = ctx.protokoll;
    ctx.protokoll = neuesProtokoll();
    versand.verwerfePdf();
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
    el('h1', { text: TEXTE.titel }),
    el('p', { class: 'sub', text: TEXTE.untertitel }),
    el('div', { class: 'kopfleiste' }, status, speichern, zumPdf, alleZu),
    fehlerBox,
    sektionsHost,
    versand.element,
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
      // Nur wenn das Feld noch den Fokus hat: bei schnellem Wechsel (oder beim Unterschreiben) darf die Seite nie
      // zu einem früheren Feld zurückspringen.
      if (document.activeElement !== ziel || !ziel.isConnected) return;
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
  aufraeumen = async () => {
    ctx.beendet = true;
    document.removeEventListener('visibilitychange', beiSichtbarkeit);
    window.removeEventListener('pagehide', beiVerlassen);
    window.removeEventListener('hashchange', beiVerlassen);
    wurzel.removeEventListener('focusin', beiFokus);
    window.visualViewport?.removeEventListener('resize', beiViewport);
    ctx.pads.forEach((p) => p.zerstoere());
    gibFotoUrlsFrei(ctx);
    versand.zerstoere();
    // Das laufende Foto zu Ende speichern, danach den Entwurf sichern. Erst dann darf das nächste Formular laden.
    await Promise.allSettled([...ctx.fotoLaeufe.values()].map((l) => l.kette));
    await autosave.flush().catch(() => {});
    aufraeumen = null;
  };
}
