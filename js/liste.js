// Liste «Meine Protokolle»: neu anlegen, öffnen, duplizieren, löschen, als Datei sichern und laden.
import { sperrzeit } from './abschluss.js';
import { exportiere, importiere } from './austausch.js';
import { createDb } from './db.js';
import { herunterladen } from './download.js';
import { describeError } from './errors.js';
import { el } from './form/dom.js';
import { dupliziere, neuesProtokoll } from './protokoll.js';
import { APP_TEXTE } from './schema.js';
import { erwerbeSperre } from './sperre.js';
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

// Zeile 2 der Karte: «Stand C 117, Muster AG»
function standZeile(e) {
  const teile = [e.standnr ? APP_TEXTE.listeStand.replace('{nr}', e.standnr) : '', e.k_firma || e.standname].map((t) => String(t ?? '').trim()).filter(Boolean);
  return teile.join(', ');
}

function titel(e) {
  const teile = [e.messe, e.standnr ? APP_TEXTE.listeStand.replace('{nr}', e.standnr) : '', e.k_firma || e.standname].map((t) => String(t ?? '').trim()).filter(Boolean);
  return teile.join(', ') || APP_TEXTE.listeOhneTitel;
}

function zeitzeile(vorlage, iso) {
  const z = sperrzeit(iso);
  return z ? vorlage.replace('{datum}', z.datum).replace('{zeit}', z.zeit) : '';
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
      el('div', { class: 'liste-oben' }, neu, el('div', { class: 'zweispaltig' }, laden, vorlageOeffnen), datei),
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
    liste.replaceChildren(
      ...[gruppe(APP_TEXTE.listeEntwuerfe, eintraege.filter((e) => e.status !== 'abgeschlossen')), gruppe(APP_TEXTE.statusAbgeschlossen, eintraege.filter((e) => e.status === 'abgeschlossen'))].filter(Boolean),
    );
  }

  // Kopie anlegen und öffnen. fuerAnderenKunden: Kundendaten bleiben leer (mehrere Kunden an derselben Messe).
  async function kopiere(id, fuerAnderenKunden) {
    const kopie = await mitDb(async (db) => {
      const k = dupliziere(await db.lade(id), { fuerAnderenKunden });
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
    const kartenTitel = titel(e);
    // Der Knopf nennt sein Protokoll (Screenreader hören sonst vier Mal «Öffnen»)
    const knopf = (text, aktion, klasse = 'small') => {
      const b = el('button', { type: 'button', class: klasse, text, 'aria-label': `${text}: ${kartenTitel}` });
      b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          await aktion();
        } catch (fehler) {
          meldung(describeError(fehler));
        } finally {
          b.disabled = false;
        }
      });
      return b;
    };
    return el(
      'article',
      { class: 'protokoll-karte', dataset: { id: e.id, status: e.status }, 'aria-label': kartenTitel },
      el('div', { class: 'karten-kopf' }, el('b', { class: 'karten-titel', text: String(e.messe ?? '').trim() || APP_TEXTE.listeOhneTitel }), el('span', { class: `status-marke ${zu ? 'zu' : 'entwurf'}`, text: zu ? APP_TEXTE.statusAbgeschlossen : APP_TEXTE.statusEntwurf })),
      standZeile(e) ? el('p', { class: 'karten-stand', text: standZeile(e) }) : null,
      el('p', { class: 'karten-zeit', text: zeitzeile(zu ? APP_TEXTE.listeAbgeschlossen : APP_TEXTE.listeGeaendert, zu ? e.lockedAt : e.updatedAt) }),
      el('p', { class: 'karten-zahlen', text: APP_TEXTE.listeZahlen.replace('{m}', String(e.anzahlMaengel)).replace('{f}', String(e.anzahlFotos)) }),
      el(
        'div',
        { class: 'knopfzeile' },
        knopf(APP_TEXTE.knopfOeffnen, () => {
          location.hash = `protokoll/${e.id}`;
        }, 'small primary'),
        knopf(APP_TEXTE.knopfDuplizieren, () => kopiere(e.id, false)),
        knopf(APP_TEXTE.knopfDuplizierenKunde, () => kopiere(e.id, true)),
        knopf(APP_TEXTE.knopfSichern, async () => {
          const { name, blob } = await mitDb((db) => exportiere(db, e.id));
          herunterladen(blob, name);
          meldung(APP_TEXTE.gesichert.replace('{name}', name));
        }),
        knopf(APP_TEXTE.knopfLoeschen, async () => {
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
      ),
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
