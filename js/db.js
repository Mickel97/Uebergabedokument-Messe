// Speicher der Protokolle in IndexedDB. Nur einfache Objekte, keine Blobs (WebKit).
// Unterschriften liegen als Daten-URL-Strings im Protokoll, Fotos als ArrayBuffer im eigenen Store «fotos»
// (das Protokoll trägt nur ihre Metadaten). Das beim Abschliessen erzeugte PDF liegt im Store «pdfs».
import { mangelHatInhalt } from './protokoll.js';
import { SCHEMA_VERSION } from './schema.js';

const DB_NAME = 'uebergabe';
const DB_VERSION = 3;
const STORE = 'protokolle';
const FOTOS = 'fotos';
const PDFS = 'pdfs';

// Schlüssel n hebt einen Datensatz von Version n auf n+1. Neue Schritte nur anhängen, nie ändern.
export const MIGRATIONEN = {
  // 1 auf 2 (Phase 3): jeder Mangel bekommt eine Fotoliste.
  1: (p) => ({
    ...p,
    schema: 2,
    ...(Array.isArray(p.maengel) ? { maengel: p.maengel.map((m) => ({ ...m, fotos: Array.isArray(m.fotos) ? m.fotos : [] })) } : {}),
  }),
};

// Reine Funktion: verändert den übergebenen Datensatz nicht.
// Höhere Version als das Ziel: unverändert zurück, nie herabstufen.
export function migriere(p, migrationen = MIGRATIONEN, ziel = SCHEMA_VERSION) {
  const start = Number.isInteger(p?.schema) ? p.schema : 0;
  if (start >= ziel) return p;
  let aktuell = structuredClone(p);
  for (let v = start; v < ziel; v++) {
    const schritt = migrationen[v];
    if (typeof schritt !== 'function') {
      throw new Error(`Migration von Datenversion ${v} auf ${v + 1} fehlt`);
    }
    aktuell = schritt(aktuell);
    if (aktuell?.schema !== v + 1) {
      throw new Error(`Migration von Datenversion ${v} hat die Version nicht auf ${v + 1} gesetzt`);
    }
  }
  return aktuell;
}

function oeffnen(beiGeschlossen) {
  return new Promise((ok, fehl) => {
    const anfrage = indexedDB.open(DB_NAME, DB_VERSION);
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
      }
      if (!db.objectStoreNames.contains(FOTOS)) {
        db.createObjectStore(FOTOS, { keyPath: 'id' }).createIndex('protokollId', 'protokollId');
      }
      if (!db.objectStoreNames.contains(PDFS)) db.createObjectStore(PDFS, { keyPath: 'protokollId' });
    };
    anfrage.onsuccess = () => {
      const db = anfrage.result;
      // Ein Update in einem anderen Tab darf nicht blockieren: sofort schliessen, später neu öffnen.
      db.onversionchange = () => {
        db.close();
        beiGeschlossen(db);
      };
      // iOS kann Verbindungen im Hintergrund trennen.
      db.onclose = () => beiGeschlossen(db);
      ok(db);
    };
    anfrage.onerror = () => fehl(anfrage.error);
    anfrage.onblocked = () => {
      // Wartet auf das Schliessen der alten Verbindung, onsuccess oder onerror folgt.
    };
  });
}

const abbruchFehler = () => new DOMException('Transaktion abgebrochen', 'AbortError');

const neuer = (a, b) => String(a?.updatedAt ?? '') > String(b?.updatedAt ?? '');

export function createDb() {
  let verbindung = null; // Promise<IDBDatabase>

  const vergiss = (db) => {
    // Nur vergessen, wenn es noch dieselbe Verbindung ist.
    if (verbindung && verbindung.db === db) verbindung = null;
  };

  const datenbank = () => {
    if (!verbindung) {
      const p = oeffnen(vergiss).then(
        (db) => {
          p.db = db;
          return db;
        },
        (fehler) => {
          // Gescheiterte Öffnung nicht merken, nächster Zugriff versucht es neu.
          if (verbindung === p) verbindung = null;
          throw fehler;
        },
      );
      verbindung = p;
    }
    return verbindung;
  };

  const transaktion = async (modus, stores) => {
    const db = await datenbank();
    try {
      return db.transaction(stores, modus, { durability: 'strict' });
    } catch (fehler) {
      // Verbindung still getrennt (InvalidStateError): einmal neu öffnen. Es wurde noch nichts geschrieben.
      if (fehler?.name !== 'InvalidStateError') throw fehler;
      vergiss(db);
      const neu = await datenbank();
      return neu.transaction(stores, modus, { durability: 'strict' });
    }
  };

  // Löst erst nach Abschluss der Transaktion auf (beim Schreiben: Daten sind festgeschrieben).
  // aktion(store, setze, t, bricheAb): store ist der erste genannte Store, t die Transaktion für weitere Stores.
  // bricheAb(fehler) bricht die Transaktion ab und lässt lauf mit genau diesem Fehler scheitern (Prüfung und Schreiben
  // gehören in dieselbe Transaktion, sonst kann dazwischen ein anderer Vorgang schreiben).
  const lauf = async (modus, aktion, stores = [STORE]) => {
    const t = await transaktion(modus, stores);
    return new Promise((ok, fehl) => {
      let ergebnis;
      let grund = null;
      const bricheAb = (fehler) => {
        grund = fehler;
        try {
          t.abort();
        } catch {
          // schon beendet
        }
      };
      t.oncomplete = () => ok(ergebnis);
      // Ein Fehler einer Anfrage bricht die Transaktion ab (kein preventDefault), onabort meldet ihn.
      t.onabort = () => fehl(grund ?? t.error ?? abbruchFehler());
      try {
        ergebnis = aktion(
          t.objectStore(stores[0]),
          (wert) => {
            ergebnis = wert;
          },
          t,
          bricheAb,
        );
      } catch (fehler) {
        try {
          t.abort();
        } catch {
          // schon beendet
        }
        fehl(fehler);
      }
    });
  };

  const holeAlle = () =>
    lauf('readonly', (store, setze) => {
      const anfrage = store.getAll();
      anfrage.onsuccess = () => setze(anfrage.result);
    });

  return {
    async speichere(p) {
      if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id) {
        throw new TypeError('Protokoll ohne gültige id kann nicht gespeichert werden');
      }
      // Ein abgeschlossenes Protokoll bleibt unverändert (nur speichereAbschluss schliesst ab). Prüfen und Schreiben
      // geschehen in einer Transaktion: ein gleichzeitiger Abschluss kann nicht mehr überschrieben werden.
      await lauf('readwrite', (store, _setze, _t, bricheAb) => {
        const vorhanden = store.get(p.id);
        vorhanden.onsuccess = () => {
          try {
            if (vorhanden.result?.status === 'abgeschlossen') bricheAb(new Error('Das Protokoll ist abgeschlossen und lässt sich nicht ändern.'));
            else store.put(p);
          } catch (fehler) {
            bricheAb(fehler);
          }
        };
      });
    },
    // Setzt ein Protokoll zurück (Formular leeren): ersetzt den Datensatz mit gleicher id durch p und löscht seine Fotos und
    // sein PDF, alles in einer Transaktion. Ein abgeschlossenes Protokoll bleibt unverändert.
    async ersetzeEntwurf(p) {
      if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id || p.status === 'abgeschlossen') {
        throw new TypeError('Nur ein Entwurf mit gültiger id lässt sich einsetzen');
      }
      await lauf(
        'readwrite',
        (store, _setze, t, bricheAb) => {
          const vorhanden = store.get(p.id);
          vorhanden.onsuccess = () => {
            try {
              if (vorhanden.result?.status === 'abgeschlossen') {
                bricheAb(new Error('Das Protokoll ist abgeschlossen und lässt sich nicht ändern.'));
                return;
              }
              store.put(p);
              t.objectStore(PDFS).delete(p.id);
              const fotos = t.objectStore(FOTOS);
              const schluessel = fotos.index('protokollId').getAllKeys(p.id);
              schluessel.onsuccess = () => {
                try {
                  schluessel.result.forEach((k) => fotos.delete(k));
                } catch (fehler) {
                  bricheAb(fehler);
                }
              };
            } catch (fehler) {
              bricheAb(fehler);
            }
          };
        },
        [STORE, FOTOS, PDFS],
      );
    },
    async lade(id) {
      const p = await lauf('readonly', (store, setze) => {
        const anfrage = store.get(id);
        anfrage.onsuccess = () => setze(anfrage.result ?? null);
      });
      return p ? migriere(p) : null;
    },
    async ladeAktuellenEntwurf() {
      // Alle lesen statt nur den Index: ein Datensatz ohne updatedAt fehlt im Index und wäre sonst unsichtbar.
      const liste = (await holeAlle()) ?? [];
      let bester = null;
      for (const p of liste) {
        if (p?.status === 'entwurf' && (bester === null || neuer(p, bester))) bester = p;
      }
      return bester ? migriere(bester) : null;
    },
    // Löscht das Protokoll und alle seine Fotos in einer Transaktion.
    async loesche(id) {
      await lauf(
        'readwrite',
        (store, _setze, t) => {
          store.delete(id);
          t.objectStore(PDFS).delete(id);
          const fotos = t.objectStore(FOTOS);
          const schluessel = fotos.index('protokollId').getAllKeys(id);
          schluessel.onsuccess = () => schluessel.result.forEach((k) => fotos.delete(k));
        },
        [STORE, FOTOS, PDFS],
      );
    },
    // Protokoll und PDF in EINER Transaktion: entweder beides oder nichts. Der Datensatz bekommt die PDF-Angaben (pdf).
    async speichereAbschluss(p, pdf) {
      if (!p || typeof p.id !== 'string' || !p.id || p.status !== 'abgeschlossen') {
        throw new TypeError('Nur ein abgeschlossenes Protokoll mit id lässt sich als Abschluss speichern');
      }
      if (!pdf || !(pdf.data instanceof ArrayBuffer) || typeof pdf.name !== 'string') throw new TypeError('PDF ohne ArrayBuffer oder Namen');
      const datensatz = {
        ...p,
        pdf: {
          name: pdf.name,
          bytes: pdf.bytes ?? pdf.data.byteLength,
          erstellt: pdf.erstellt ?? p.lockedAt ?? null,
          ...(Number.isInteger(pdf.seiten) ? { seiten: pdf.seiten } : {}),
          // Was beim Erstellen auffiel (fehlende Bilder, ersetzte Zeichen), bleibt beim PDF stehen
          ...(Number.isInteger(pdf.fehlend) && pdf.fehlend > 0 ? { fehlend: pdf.fehlend } : {}),
          ...(Array.isArray(pdf.ersetzt) && pdf.ersetzt.length ? { ersetzt: pdf.ersetzt.map(String) } : {}),
        },
      };
      // Prüfen und Schreiben in einer Transaktion (kein gleichzeitiger Entwurfsspeicher kann den Abschluss überschreiben)
      await lauf(
        'readwrite',
        (store, _setze, t, bricheAb) => {
          const vorhanden = store.get(p.id);
          vorhanden.onsuccess = () => {
            try {
              if (vorhanden.result?.status === 'abgeschlossen') {
                bricheAb(new Error('Das Protokoll ist bereits abgeschlossen.'));
                return;
              }
              store.put(datensatz);
              t.objectStore(PDFS).put({ protokollId: p.id, data: pdf.data, ...datensatz.pdf });
            } catch (fehler) {
              bricheAb(fehler);
            }
          };
        },
        [STORE, PDFS],
      );
    },
    async ladePdf(protokollId) {
      return lauf(
        'readonly',
        (store, setze) => {
          const anfrage = store.get(protokollId);
          anfrage.onsuccess = () => setze(anfrage.result ? { data: anfrage.result.data, name: anfrage.result.name, bytes: anfrage.result.bytes, erstellt: anfrage.result.erstellt, seiten: anfrage.result.seiten, fehlend: anfrage.result.fehlend, ersetzt: anfrage.result.ersetzt } : null);
        },
        [PDFS],
      );
    },
    // Kurzangaben für die Liste «Meine Protokolle», neueste zuerst. Ohne Bilder und PDF.
    async uebersicht() {
      const liste = (await holeAlle()) ?? [];
      return liste
        .map((p) => ({
          id: p.id,
          status: p.status,
          createdAt: p.createdAt ?? '',
          updatedAt: p.updatedAt ?? '',
          lockedAt: p.lockedAt ?? null,
          messe: p.fields?.messe ?? '',
          standnr: p.fields?.standnr ?? '',
          standname: p.fields?.standname ?? '',
          gelaende: p.fields?.gelaende ?? '',
          halle: p.fields?.halle ?? '',
          k_firma: p.fields?.k_firma ?? '',
          datum: p.fields?.datum ?? '',
          anzahlMaengel: (p.maengel ?? []).filter(mangelHatInhalt).length,
          anzahlFotos: (p.maengel ?? []).reduce((n, m) => n + (m.fotos?.length ?? 0), 0),
          pdfBytes: p.pdf?.bytes ?? 0,
        }))
        .sort((a, b) => (neuer(a, b) ? -1 : neuer(b, a) ? 1 : 0));
    },
    async speichereFoto(f) {
      if (!f || typeof f.id !== 'string' || !f.id || typeof f.protokollId !== 'string' || !f.protokollId || !(f.data instanceof ArrayBuffer)) {
        throw new TypeError('Foto ohne gültige id, protokollId oder ArrayBuffer kann nicht gespeichert werden');
      }
      await lauf(
        'readwrite',
        (store) => {
          store.put({ id: f.id, protokollId: f.protokollId, mangelId: f.mangelId ?? '', data: f.data, bytes: f.bytes ?? f.data.byteLength, typ: f.typ ?? 'image/jpeg' });
        },
        [FOTOS],
      );
    },
    async ladeFoto(id) {
      return lauf(
        'readonly',
        (store, setze) => {
          const anfrage = store.get(id);
          anfrage.onsuccess = () => setze(anfrage.result ?? null);
        },
        [FOTOS],
      );
    },
    async loescheFoto(id) {
      await lauf(
        'readwrite',
        (store) => {
          store.delete(id);
        },
        [FOTOS],
      );
    },
    async fotoIds(protokollId) {
      return lauf(
        'readonly',
        (store, setze) => {
          const anfrage = store.index('protokollId').getAllKeys(protokollId);
          anfrage.onsuccess = () => setze(anfrage.result);
        },
        [FOTOS],
      );
    },
    async alle() {
      const liste = (await holeAlle()) ?? [];
      return liste
        .map((p) => ({ id: p.id, status: p.status, updatedAt: p.updatedAt }))
        .sort((a, b) => (neuer(a, b) ? -1 : neuer(b, a) ? 1 : 0));
    },
    schliesse() {
      const p = verbindung;
      verbindung = null;
      p?.then((db) => db.close(), () => {});
    },
  };
}
