// Liste «Meine Protokolle»: neu anlegen, öffnen, duplizieren, löschen, als Datei sichern und laden.
import { sperrzeit } from './abschluss.js';
import { titelZeile } from './anzeige.js';
import { exportiere, importiere } from './austausch.js';
import { createDb } from './db.js';
import { herunterladen } from './download.js';
import { describeError } from './errors.js';
import { el, symbol } from './form/dom.js';
import { dupliziere, neuesProtokoll } from './protokoll.js';
import { APP_TEXTE, FELDER } from './schema.js';
import { erwerbeSperre } from './sperre.js';
import { baueAktionsmenue } from './aktionsmenue.js';
import { baueVorlage } from './vorlage.js';

const MAX_DATEI_BYTES = 60 * 1024 * 1024;

const mitDb = async (arbeit) => {
  const db = createDb();
  try {
    return await arbeit(db);
  } finally {
    db.schliesse();
  }
};

// Legt ein neues leeres Protokoll an und gibt seine ID zurück.
export async function legeNeuesProtokollAn() {
  const p = neuesProtokoll();
  await mitDb((db) => db.speichere(p));
  return p.id;
}

// Text mit Platzhaltern als Spans: Der Text der Zeile bleibt gleich, ab 900 px (Tabelle) erscheinen nur die Werte.
// teile: {platzhalter: [klasse, wert]}. Alles andere ist ein Etikett (.z-text, ab 900 px unsichtbar).
function mitZellen(vorlage, teile) {
  return vorlage.split(/(\{[a-z]+\})/).filter(Boolean).map((stueck) => {
    const wert = teile[stueck];
    return wert ? el('span', { class: wert[0], text: wert[1] }) : el('span', { class: 'z-text', text: stueck });
  });
}

function zeitzelle(vorlage, iso) {
  const z = sperrzeit(iso);
  return z ? mitZellen(vorlage, { '{datum}': ['z-datum', z.datum], '{zeit}': ['z-zeit', z.zeit] }) : [];
}

// «BERNEXPO Bern, Halle 5»: zweite Zeile in der Tabelle (ab 900 px). Ohne Gelände und Halle entfällt sie.
function ortZeile(e) {
  const halle = String(e.halle ?? '').trim();
  return [String(e.gelaende ?? '').trim(), halle ? `${FELDER.halle.label} ${halle}` : ''].filter(Boolean).join(', ');
}

export async function mountListe(host) {
  const status = el('p', { id: 'liste-status', class: 'status', role: 'status' });
  const liste = el('div', { class: 'protokollliste' });
  const neu = el('button', { type: 'button', id: 'neues-protokoll', class: 'primary', text: APP_TEXTE.knopfNeuesProtokoll });
  const laden = el('button', { type: 'button', id: 'protokoll-laden', class: 'small', text: APP_TEXTE.knopfLaden });
  // Handy: Knopf zur Ansicht «Leere Druckvorlage». Ab 900 Pixel steht der Block unten in der Liste (CSS).
  const vorlageOeffnen = el('button', { type: 'button', id: 'vorlage-oeffnen', class: 'small', text: APP_TEXTE.knopfVorlage });
  vorlageOeffnen.addEventListener('click', () => {
    location.hash = 'vorlage';
  });
  const datei = el('input', { type: 'file', accept: '.json,application/json', class: 'foto-feld', tabindex: '-1', 'aria-hidden': 'true' });
  host.append(
    el(
      'div',
      { class: 'blatt liste-seite' },
      el('div', { class: 'liste-oben' }, neu, el('div', { class: 'zweispaltig' }, laden, vorlageOeffnen), el('p', { class: 'liste-hinweis' }, symbol('haken'), APP_TEXTE.automatischGespeichert), datei),
      status,
      liste,
      el('div', { class: 'liste-vorlage' }, el('h2', { text: APP_TEXTE.knopfVorlage }), baueVorlage()),
    ),
  );

  const meldung = (text) => {
    status.textContent = text;
  };

  async function zeichne() {
    const eintraege = await mitDb((db) => db.uebersicht());
    if (!eintraege.length) {
      liste.replaceChildren(el('p', { class: 'liste-leer', text: APP_TEXTE.listeLeer }));
      return;
    }
    // Zwei Gruppen: Entwürfe, dann Abgeschlossene. Eine leere Gruppe zeigt keinen Titel.
    const gruppe = (titelText, teil) => (teil.length ? el('section', { class: 'liste-gruppe' }, el('h2', { class: 'liste-gruppentitel', text: titelText }), el('div', { class: 'gruppe-karten' }, ...teil.map(karte))) : null);
    // Kopfzeile der Tabelle (ab 900 px): nur zum Ansehen, jede Karte sagt ihre Angaben selbst
    const kopfzeile = el('div', { class: 'liste-kopfzeile', 'aria-hidden': 'true' }, ...[FELDER.messe.label, APP_TEXTE.tabStand, APP_TEXTE.tabKunde, APP_TEXTE.tabStatus, APP_TEXTE.tabZuletzt, APP_TEXTE.tabMaengel, APP_TEXTE.tabFotos, APP_TEXTE.tabAktionen].map((t) => el('span', { text: t })));
    liste.replaceChildren(
      kopfzeile,
      ...[gruppe(APP_TEXTE.listeEntwuerfe, eintraege.filter((e) => e.status !== 'abgeschlossen')), gruppe(APP_TEXTE.statusAbgeschlossen, eintraege.filter((e) => e.status === 'abgeschlossen'))].filter(Boolean),
    );
  }

  // Kopie anlegen und öffnen. fuerAnderenKunden: Kundendaten bleiben leer (mehrere Kunden an derselben Messe).
  async function kopiere(id, fuerAnderenKunden) {
    const kopie = await mitDb(async (db) => {
      const original = await db.lade(id);
      if (!original) throw new Error(APP_TEXTE.protokollNichtGefunden); // inzwischen gelöscht (anderes Fenster): sonst bricht dupliziere() mit einer Rohmeldung ab
      const k = dupliziere(original, { fuerAnderenKunden });
      await db.speichere(k);
      return k;
    });
    try {
      sessionStorage.setItem('uebergabe.hinweis', `${fuerAnderenKunden ? 'duplikat-kunde' : 'duplikat'}:${kopie.id}`);
    } catch {
      /* ohne Hinweis weiter */
    }
    location.hash = `protokoll/${kopie.id}`;
  }

  function karte(e) {
    const zu = e.status === 'abgeschlossen';
    const kartenTitel = titelZeile(e);
    // Jeder Knopf und jeder Menüpunkt nennt sein Protokoll (Screenreader hören sonst vier Mal «Öffnen»)
    const ausfuehren = async (aktion) => {
      try {
        await aktion();
      } catch (fehler) {
        meldung(describeError(fehler));
      }
    };
    const oeffnen = el('button', { type: 'button', class: 'primary', text: APP_TEXTE.knopfOeffnen, 'aria-label': `${APP_TEXTE.knopfOeffnen}: ${kartenTitel}` });
    oeffnen.addEventListener('click', async () => {
      oeffnen.disabled = true;
      await ausfuehren(() => {
        location.hash = `protokoll/${e.id}`;
      });
      oeffnen.disabled = false;
    });
    const punkt = (text, aktion) => ({ text, label: `${text}: ${kartenTitel}`, aktion: () => ausfuehren(aktion) });
    const mehr = baueAktionsmenue({
      label: `${APP_TEXTE.aktionenLabel}: ${kartenTitel}`,
      eintraege: [
        punkt(APP_TEXTE.knopfDuplizieren, () => kopiere(e.id, false)),
        punkt(APP_TEXTE.knopfDuplizierenKunde, () => kopiere(e.id, true)),
        punkt(APP_TEXTE.knopfSichern, async () => {
          const { name, blob } = await mitDb((db) => exportiere(db, e.id));
          herunterladen(blob, name);
          meldung(APP_TEXTE.gesichert.replace('{name}', name));
        }),
        punkt(APP_TEXTE.knopfLoeschen, async () => {
          if (!window.confirm(zu ? APP_TEXTE.loeschenFrageAbgeschlossen : APP_TEXTE.loeschenFrageEntwurf)) return;
          // Ein Entwurf, der in einem anderen Fenster bearbeitet wird, lässt sich dort nicht mehr retten: erst die Sperre holen
          const sperre = zu ? { gehalten: true, freigeben() {} } : await erwerbeSperre(e.id);
          if (!sperre.gehalten) {
            meldung(APP_TEXTE.loeschenGesperrt);
            return;
          }
          try {
            await mitDb((db) => db.loesche(e.id));
          } finally {
            sperre.freigeben();
          }
          meldung('');
          await zeichne();
          neu.focus(); // der Knopf der gelöschten Karte ist weg: der Fokus geht an den Anfang der Liste
        }),
      ],
    });
    // Die Zellen stehen in der Reihenfolge der Tabelle (ab 900 px, display: contents), am Handy ordnet das Raster der Karte sie neu.
    const nr = String(e.standnr ?? '').trim();
    const [standVor, standNach] = APP_TEXTE.listeStand.split('{nr}');
    const kunde = String(e.k_firma || e.standname || '').trim();
    const ort = ortZeile(e);
    return el(
      'article',
      { class: 'protokoll-karte', dataset: { id: e.id, status: e.status }, 'aria-label': kartenTitel },
      el('div', { class: 'k-messe' }, el('b', { class: 'karten-titel', text: String(e.messe ?? '').trim() || APP_TEXTE.listeOhneTitel }), ort ? el('span', { class: 'karten-ort', text: ort }) : null),
      // Stand und Kunde: am Handy «Stand C 117, Muster AG» in einer Zeile, in der Tabelle zwei Spalten (leere Zellen bleiben)
      el(
        'p',
        { class: `karten-stand${nr || kunde ? '' : ' leer'}` },
        el('span', { class: 's-nr' }, nr ? [el('span', { class: 's-vor', text: standVor }), nr, standNach] : null),
        nr && kunde ? el('span', { class: 's-komma', text: ', ' }) : null,
        el('span', { class: 's-kunde', text: kunde }),
      ),
      el('div', { class: 'k-status' }, el('span', { class: `status-marke ${zu ? 'zu' : 'entwurf'}`, text: zu ? APP_TEXTE.statusAbgeschlossen : APP_TEXTE.statusEntwurf })),
      el('p', { class: 'karten-zeit' }, ...zeitzelle(zu ? APP_TEXTE.listeAbgeschlossen : APP_TEXTE.listeGeaendert, zu ? e.lockedAt : e.updatedAt)),
      el('p', { class: 'karten-zahlen' }, ...mitZellen(APP_TEXTE.listeZahlen, { '{m}': ['n-maengel', String(e.anzahlMaengel)], '{f}': ['n-fotos', String(e.anzahlFotos)] })),
      el('div', { class: 'knopfzeile' }, mehr, oeffnen),
    );
  }

  neu.addEventListener('click', async () => {
    neu.disabled = true;
    try {
      location.hash = `protokoll/${await legeNeuesProtokollAn()}`;
    } catch (fehler) {
      meldung(describeError(fehler));
      neu.disabled = false;
    }
  });
  laden.addEventListener('click', () => datei.click());
  datei.addEventListener('change', async () => {
    const f = datei.files?.[0];
    datei.value = '';
    if (!f) return;
    try {
      if (f.size > MAX_DATEI_BYTES) throw new Error(APP_TEXTE.dateiZuGross);
      await mitDb(async (db) => importiere(db, await f.text()));
      meldung(APP_TEXTE.importiert);
      await zeichne();
    } catch (fehler) {
      meldung(APP_TEXTE.importFehler.replace('{grund}', fehler?.message || describeError(fehler)));
    }
  });

  try {
    await zeichne();
  } catch (fehler) {
    meldung(describeError(fehler));
  }
}
