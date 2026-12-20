// Formular: lädt den Entwurf, baut die neun Abschnitte und speichert nach jeder Eingabe automatisch.
import { createAutosave, flushMitZeitgrenze } from '../autosave.js';
import { createDb } from '../db.js';
import { describeError } from '../errors.js';
import { istGesperrt, istGueltigesPdf, sperrText } from '../abschluss.js';
import { aktualisiereZeit, fotoUebersicht, hatUnterschrift, inhaltsAbdruck, loescheUnterschriften, neuesProtokoll } from '../protokoll.js';
import { erwerbeSperre } from '../sperre.js';
import { ABSCHNITTE, APP_TEXTE, TEXTE } from '../schema.js';
import { baueAbnahme, baueNachbestellungen } from './abnahme.js';
import { schliesseOffenesBlatt } from './blatt.js';
import { baueCheckliste, gewerkeAufUndZu } from './checkliste.js';
import { el } from './dom.js';
import { baueEinweisung } from './einweisung.js';
import { gibFotoUrlsFrei } from './fotos.js';
import { baueMaengel } from './maengel.js';
import { pruefHinweise } from '../versand.js';
import { baueRahmen } from './rahmen.js';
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

// Abschnitte, deren Felder und Tabellen in einer weissen Karte stehen. Die anderen bestehen aus eigenen Karten (Gewerk, Mangel, Wahlkarte, Unterschriftenfeld).
const MIT_KARTE = new Set(['standdaten', 'kontakte', 'schluessel', 'unterlagen', 'nachbestellungen']);

let aufraeumen = null;
let lauf = 0; // zählt die Aufrufe von mountFormular: nach dem Laden gewinnt nur der jüngste
const uhrzeit = (d) => d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });

export async function mountFormular(host, opts = {}) {
  const protokollId = opts.id || null; // ohne id: der neueste Entwurf (oder ein neues Protokoll)
  const meinLauf = ++lauf;
  // Überholt: ein neuerer Aufruf hat übernommen, oder die Adresse zeigt inzwischen etwas anderes (opts.gilt)
  const ueberholt = () => meinLauf !== lauf || opts.gilt?.() === false;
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
  const ladePause = globalThis.__uebergabeTest?.ladeVerzoegerungMs; // Prüfhaken: Laden verlangsamen und melden, dass es läuft
  if (ladePause) {
    globalThis.__uebergabeTest.ladePausen = (globalThis.__uebergabeTest.ladePausen ?? 0) + 1;
    await new Promise((ok) => setTimeout(ok, ladePause));
  }
  if (ueberholt()) {
    db.schliesse?.();
    return; // ein neuerer Aufruf hat übernommen (schnelles Wechseln der Ansicht)
  }
  if (ladeFehler) {
    // Nie einen neuen Entwurf über einen unlesbaren Speicher legen: der alte Entwurf bleibt unberührt.
    db.schliesse?.();
    const erneut = el('button', { type: 'button', class: 'primary', text: APP_TEXTE.erneutVersuchen });
    erneut.addEventListener('click', () => {
      host.replaceChildren();
      mountFormular(host, { ...opts, gilt: undefined });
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

  // Modus: abgeschlossen = schreibgeschützt. Entwurf: nur ein Fenster darf ihn bearbeiten, jedes weitere liest nur.
  const gesperrt = istGesperrt(protokoll);
  const sperre = gesperrt ? { gehalten: true, freigeben() {} } : await erwerbeSperre(protokoll.id);
  const andereFenster = !gesperrt && !sperre.gehalten;
  const nurLesen = gesperrt || andereFenster;
  // Das beim Abschliessen erzeugte PDF. Ein Lesefehler ist etwas anderes als ein fehlendes oder beschädigtes PDF.
  let gespeichertesPdf = null;
  let pdfLesefehler = false;
  if (gesperrt) {
    try {
      gespeichertesPdf = await db.ladePdf(protokoll.id);
    } catch {
      pdfLesefehler = true;
    }
    if (gespeichertesPdf && !istGueltigesPdf(gespeichertesPdf.data)) gespeichertesPdf = null;
  }
  if (ueberholt()) {
    sperre.freigeben();
    db.schliesse?.();
    return;
  }

  // Verwaiste Bilder (ohne Verweis im Protokoll, etwa nach einem Abbruch zwischen dem Speichern von Bild und Protokoll)
  // werden gelöscht, bevor das Formular bedient werden kann. Ein nur lesendes Fenster räumt nie auf: im anderen Fenster
  // kann gerade ein Foto entstehen.
  try {
    if (nurLesen && !gesperrt) throw new Error('nur lesen');
    const behalten = new Set(fotoUebersicht(protokoll).ids);
    for (const id of await db.fotoIds(protokoll.id)) if (!behalten.has(id)) await db.loescheFoto(id);
  } catch {
    // Das Aufräumen ist nur Pflege: ein Fehler darf das Öffnen nicht verhindern.
  }
  if (ueberholt()) {
    sperre.freigeben();
    db.schliesse?.();
    return;
  }

  const status = el('p', { id: 'speicherstatus', class: 'status', role: 'status', text: gesperrt ? APP_TEXTE.abgeschlossenStatus : andereFenster ? '' : APP_TEXTE.automatischGespeichert });
  // Einmaliger Hinweis nach dem Duplizieren
  try {
    const hinweis = sessionStorage.getItem('uebergabe.hinweis');
    if (hinweis === `duplikat:${protokoll.id}` || hinweis === `duplikat-kunde:${protokoll.id}`) {
      status.textContent = hinweis.startsWith('duplikat-kunde:') ? APP_TEXTE.duplikatHinweisKunde : APP_TEXTE.duplikatHinweis;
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
    nurLesen, // Unterschriftenfelder zeigen dann keinen Hinweis «Hier unterschreiben»
    // Entwurf sichern mit Zeitgrenze: «fertig» oder «zeitgrenze» (hängendes Speichern blockiert die Oberfläche nie)
    flush: () => flushMitZeitgrenze(autosave, globalThis.__uebergabeTest?.flushMs ?? 3000),
    fotoUrls: new Map(), // Foto-ID -> Vorschau-URL
    fotoLaeufe: new Map(), // Mangel-ID -> {kette, fortschritt, meldungen}: Verarbeitung gehört zum Mangel, nicht zur Karte
    fotoAnsichten: new Map(), // Mangel-ID -> sichtbare Karte (zeichneListe, zeichneStatus, entfernen, fokus)
    // Fokus auf die Kachel eines Fotos (ohne Foto-ID: auf die erste Aufnahme-Kachel), nach dem Schliessen des Foto-Blatts
    fokusFoto: (mangelId, fotoId) => ctx.fotoAnsichten.get(mangelId)?.fokus(fotoId),
    neuzeichnen: false, // gesetzt, solange die Abschnitte neu gezeichnet werden
    leert: false, // gesetzt, solange «Formular leeren» arbeitet (dann lässt sich nicht abschliessen)
    beendet: false, // gesetzt beim Verlassen: die Foto-Verarbeitung hört nach dem laufenden Foto auf
    fotoSummeAktualisieren: () => {},
    zeichneMaengel: () => {}, // von der Mängelliste gesetzt: Liste neu zeichnen (Blatt «Mangel erfassen»)
    fokusMangel: () => {}, // von der Mängelliste gesetzt: Fokus auf den Stift einer Karte
    entferneMangel: async () => 'ok', // von der Mängelliste gesetzt: Mangel entfernen (aus dem Blatt)
    markenAktualisieren: () => {}, // von der Checkliste gesetzt: «Mangel erfassen» / «Mangel erfasst» unter den Positionen
    protokoll,
    gewerkOffen: new Set(),
    gewerkHosts: [],
    pads: [],
    nachDemEinfuegen: [],
    // Gibt true zurück, wenn die Änderung gilt, und false, wenn sie zurückgenommen wurde (Rückfrage zu den Unterschriften
    // abgebrochen). Wer danach etwas löscht, das die Änderung brauchte, muss das prüfen.
    aenderung() {
      // Beim Neuzeichnen löst der Browser auf entfernten Feldern noch «change» aus: das ist keine Änderung des Nutzers
      if (ctx.neuzeichnen) return false;
      // Unterschriften-Regel (Spec 2.2 Nr. 5): Nach der Unterschrift löscht jede Änderung des Inhalts beide Unterschriften.
      if (hatUnterschrift(ctx.protokoll)) {
        const jetzt = inhaltsAbdruck(ctx.protokoll);
        if (ctx.letzterInhalt === null || jetzt === ctx.letzterInhalt) {
          // Unterschrift gerade gezeichnet oder nur die Unterschriftenbox geändert: neuen Stand merken
          ctx.letzterInhalt = jetzt;
          ctx.letzterStand = structuredClone(ctx.protokoll);
          unterschriftenHinweis.hidden = true; // wieder unterschrieben
        } else if (window.confirm(APP_TEXTE.unterschriftenFrage)) {
          loescheUnterschriften(ctx.protokoll);
          ctx.pads.forEach((pad) => pad.load(null).catch(() => {}));
          ctx.letzterInhalt = null;
          ctx.letzterStand = null;
          unterschriftenHinweis.textContent = APP_TEXTE.unterschriftenGeloescht;
          unterschriftenHinweis.hidden = false;
        } else {
          // Abgebrochen: alter Stand zurück, nichts wird gespeichert
          ctx.protokoll = structuredClone(ctx.letzterStand);
          rahmen.aktualisiere();
          // Das Autosave hält noch das alte, schon geänderte Objekt: den wiederhergestellten Stand übergeben
          autosave.geaendert(ctx.protokoll);
          // Das Neuzeichnen darf Bildlauf, aufgeklappte Abschnitte und Fokus nicht verändern
          const y = window.scrollY;
          const zugeklappt = sektionen.filter((x) => x.classList.contains('collapsed')).map((x) => x.id);
          const fokusId = document.activeElement?.id || '';
          zeichneAlles();
          ctx.nachDemEinfuegen.forEach((f) => f());
          for (const sektion of sektionen) {
            if (!zugeklappt.includes(sektion.id)) continue;
            sektion.classList.add('collapsed');
            sektion.querySelector('h2')?.setAttribute('aria-expanded', 'false');
          }
          window.scrollTo(0, y);
          rahmen.beobachte(sektionen); // erst jetzt stimmen Zuklappen und Bildlauf: Leiste und Aktion zeigen wieder den alten Abschnitt
          if (fokusId) document.getElementById(fokusId)?.focus({ preventScroll: true });
          return false;
        }
      } else {
        ctx.letzterInhalt = null;
        ctx.letzterStand = null;
      }
      aktualisiereZeit(ctx.protokoll);
      status.textContent = APP_TEXTE.speichert;
      autosave.geaendert(ctx.protokoll);
      versand.geaendert();
      rahmen.aktualisiere();
      aktualisiereTitelHinweise();
      return true;
    },
    letzterInhalt: hatUnterschrift(protokoll) ? inhaltsAbdruck(protokoll) : null,
    letzterStand: hatUnterschrift(protokoll) ? structuredClone(protokoll) : null,
    // Bedienbarkeit der Abschnitte (Schreibschutz) und der Unterschriftenfelder
    setzeBearbeitbar(an) {
      sektionsHost.disabled = !an;
      ctx.pads.forEach((pad) => pad.setzeSchreibschutz(!an));
      speichern.disabled = !an;
      leeren.disabled = !an;
      if (titelAbschliessen) titelAbschliessen.disabled = !an;
      rahmen.setzeBearbeitbar(an);
    },
    // Das Formular neu aufbauen (nach dem Abschliessen schreibgeschützt). Hat der Nutzer das Formular inzwischen
    // verlassen (andere Ansicht), gibt es nichts neu aufzubauen.
    neuLaden: () => {
      if (ctx.beendet || !wurzel.isConnected) return Promise.resolve();
      host.replaceChildren();
      return mountFormular(host, { id: ctx.protokoll.id });
    },
  };
  const unterschriftenHinweis = el('p', { id: 'unterschriften-hinweis', class: 'hinweisbox', role: 'status', hidden: true });
  const versand = baueVersand(ctx, { flush: () => autosave.flush(), gespeichertesPdf, pdfLesefehler, nurLesen });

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
      speichern.disabled = sektionsHost.disabled; // während des Abschliessens bleibt der Knopf gesperrt
    }
  });

  const sektionen = [];
  const sektionsHost = el('fieldset', { class: 'sektionen' });
  let titelHinweise = null;
  let titelAbschliessen = null;
  const aktualisiereTitelHinweise = () => {
    if (titelHinweise) titelHinweise.textContent = pruefHinweise(ctx.protokoll).join(' ');
  };
  function zeichneAlles() {
    schliesseOffenesBlatt(); // ein offenes Blatt hielte sonst Verweise auf Karten, die es nicht mehr gibt
    ctx.neuzeichnen = true;
    try {
      zeichneAllesInnen();
    } finally {
      ctx.neuzeichnen = false;
    }
    if (wurzel.isConnected) rahmen.beobachte(sektionen); // beim ersten Aufbau steht das Formular noch nicht im Dokument
  }
  function zeichneAllesInnen() {
    ctx.pads.forEach((p) => p.zerstoere());
    ctx.pads = [];
    ctx.nachDemEinfuegen = [];
    ctx.gewerkHosts = [];
    sektionen.length = 0;
    sektionsHost.replaceChildren();
    for (const a of ABSCHNITTE) {
      const kopf = el('h2', { role: 'button', tabindex: '0', 'aria-expanded': 'true' }, el('span', { class: 'num', text: a.nr }), a.titel, el('span', { class: 'chev' }));
      const inhalt = el('div', { class: 'inhalt' }, ...[BAUER[a.id](ctx)].flat());
      // Ab 900 px steht «Protokoll abschliessen» in der Titelzeile von Abschnitt 09, davor die Prüfhinweise (Spec 5.10)
      let titelAktion = null;
      if (a.id === 'unterschriften' && !nurLesen) {
        titelHinweise = el('p', { id: 'titel-hinweise', class: 'titel-hinweise' });
        titelAbschliessen = el('button', { type: 'button', id: 'abschliessen-titel', class: 'primary', text: APP_TEXTE.knopfAbschliessen, 'aria-describedby': 'titel-hinweise' });
        titelAbschliessen.disabled = sektionsHost.disabled;
        titelAbschliessen.addEventListener('click', () => abschliessenVomRand(true));
        titelAktion = el('div', { class: 'titel-aktion' }, titelHinweise, titelAbschliessen);
        aktualisiereTitelHinweise();
      }
      const sektion = el('section', { id: a.id, class: MIT_KARTE.has(a.id) ? 'mit-karte' : undefined }, kopf, titelAktion, inhalt);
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
    // Läuft schon etwas, das das Formular sperrt (Abschliessen), oder leert es schon: nichts tun
    if (sektionsHost.disabled || ctx.leert) return;
    if (!window.confirm(TEXTE.rueckfrageLeeren)) return;
    // Während des Zurücksetzens lässt sich nichts eintippen und nichts abschliessen: Eingaben im alten Aufbau gingen sonst
    // beim Neuzeichnen verloren
    ctx.leert = true;
    ctx.setzeBearbeitbar(false);
    try {
      await leereFormular();
    } finally {
      ctx.leert = false;
      ctx.setzeBearbeitbar(true);
    }
  });
  async function leereFormular() {
    await autosave.verwerfe(); // vorgemerkter alter Stand darf nach dem Löschen nicht wieder geschrieben werden
    const pause = globalThis.__uebergabeTest?.leerenVerzoegerungMs; // Prüfhaken: das Zurücksetzen verlangsamen
    if (pause) await new Promise((ok) => setTimeout(ok, pause));
    // Das leere Protokoll behält die id: Adresse und Fenstersperre bleiben dieselben, ein Neuladen findet es wieder.
    const neu = neuesProtokoll();
    neu.id = ctx.protokoll.id;
    ctx.protokoll = neu;
    rahmen.aktualisiere();
    ctx.letzterInhalt = null;
    ctx.letzterStand = null;
    unterschriftenHinweis.hidden = true;
    versand.verwerfePdf();
    try {
      await db.ersetzeEntwurf(neu); // Fotos und PDF des alten Inhalts fallen in derselben Transaktion weg
    } catch (fehler) {
      zeigeFehler(describeError(fehler));
    }
    ctx.gewerkOffen.clear();
    zeichneAlles();
    ctx.nachDemEinfuegen.forEach((f) => f());
    alleZu.textContent = TEXTE.knopfAllesZuklappen;
    status.textContent = APP_TEXTE.automatischGespeichert;
  }

  // Rahmen: Protokoll-Kopf mit Menü und Abschnitts-Leiste (oben), Speicherstatus mit Aktion (unten)
  const klappeAuf = (sektion) => {
    if (!sektion?.classList.contains('collapsed')) return;
    sektion.classList.remove('collapsed');
    sektion.querySelector('h2')?.setAttribute('aria-expanded', 'true');
  };
  // Abschliessen aus Fussleiste oder Titelzeile: Die Meldungen (Fotos laufen noch, Speichern fehlgeschlagen) stehen im Block
  // «PDF und Versand» und werden in den Blick geholt.
  async function abschliessenVomRand(vonTitel = false) {
    await versand.abschliessen();
    if (ctx.beendet || !wurzel.isConnected) return;
    const meldung = document.getElementById('pdf-fehler');
    if (meldung && !meldung.hidden) meldung.scrollIntoView({ block: 'nearest' });
    document.getElementById(vonTitel === true ? 'abschliessen-titel' : 'fuss-abschliessen')?.focus({ preventScroll: true });
  }
  const rahmen = baueRahmen({
    abschnitte: ABSCHNITTE,
    protokoll: () => ctx.protokoll,
    status,
    fehler: fehlerBox,
    gesperrt,
    nurLesen,
    menue: nurLesen ? [alleZu] : [speichern, alleZu],
    klappeAuf,
    aktionen: {
      pdf: () => {
        versand.element.scrollIntoView({ block: 'start' });
        versand.element.querySelector('#pdf-erstellen')?.focus({ preventScroll: true });
      },
      mangel: () => {
        klappeAuf(document.getElementById('maengel')); // ein zugeklappter Abschnitt zeigt den neuen Mangel sonst nicht
        ctx.neuerMangel();
      },
      abschliessen: () => abschliessenVomRand(false),
    },
  });

  const wurzel = el(
    'div',
    { id: 'protokoll-formular', class: 'formular' },
    rahmen.seitenleiste,
    rahmen.oben,
    el(
      'div',
      { class: 'p-inhalt' },
      el('h1', { text: TEXTE.titel }),
      el('p', { class: 'sub', text: TEXTE.untertitel }),
      ...(gesperrt
        ? [el('div', { class: 'hinweisbox sperrbox', role: 'status', tabindex: '-1' }, el('b', { text: APP_TEXTE.sperrLabel }), ' ', el('span', { text: sperrText(protokoll.lockedAt) }))]
        : andereFenster
          ? [el('div', { class: 'hinweisbox sperrbox', role: 'status' }, el('span', { text: APP_TEXTE.anderesFenster }))]
          : []),
      unterschriftenHinweis,
      sektionsHost,
      versand.element,
      ...(nurLesen ? [] : [el('div', { class: 'danger' }, leeren)]),
    ),
    rahmen.fuss,
  );
  zeichneAlles();
  host.append(wurzel);
  rahmen.beobachte(sektionen);
  ctx.nachDemEinfuegen.forEach((f) => f());
  if (nurLesen) ctx.setzeBearbeitbar(false);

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
      // Radio und Checkbox sind unsichtbar: sichtbar bleiben muss ihre Beschriftung (das label)
      const ref = ((ziel.type === 'radio' || ziel.type === 'checkbox') && ziel.closest('label')) || ziel;
      const r = ref.getBoundingClientRect();
      const frei = rahmen.freierBereich(); // ohne den Platz der klebenden Leisten
      if (r.top < frei.oben || r.bottom > frei.unten) ref.scrollIntoView({ block: ref === ziel ? 'center' : 'nearest', behavior: 'auto' });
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
    rahmen.zerstoere(); // zuerst und ohne Warten: die Werte auf <html> dürfen nicht in die nächste Ansicht hineinreichen
    ctx.beendet = true;
    schliesseOffenesBlatt(); // ein offenes Blatt bliebe sonst über der nächsten Ansicht stehen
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
    // Mit Zeitgrenze: Hängt das Speichern, darf das nächste Protokoll trotzdem öffnen (sonst bliebe der Bildschirm leer)
    if (!nurLesen) await flushMitZeitgrenze(autosave, globalThis.__uebergabeTest?.flushMs ?? 3000).catch(() => {});
    sperre.freigeben();
    aufraeumen = null;
  };
}
