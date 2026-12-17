// Sammelt die Ergebnisse der Technik-Probe als verschachteltes Objekt, das sich als JSON kopieren lässt.

export function createReport(anfang = {}, { onChange } = {}) {
  let daten = structuredClone(anfang);
  const bericht = {
    set(pfad, wert) {
      const teile = pfad.split('.');
      const letzter = teile.pop();
      let ziel = daten;
      for (const teil of teile) {
        if (typeof ziel[teil] !== 'object' || ziel[teil] === null) ziel[teil] = {};
        ziel = ziel[teil];
      }
      ziel[letzter] = wert;
      onChange?.(bericht);
    },
    get() {
      return daten;
    },
    // Leert den Bericht. Die genannten obersten Schlüssel (z. B. 'geraet') bleiben erhalten.
    reset(behalten = []) {
      daten = Object.fromEntries(Object.entries(daten).filter(([schluessel]) => behalten.includes(schluessel)));
      onChange?.(bericht);
    },
  };
  return bericht;
}

const SCHLUESSEL = 'uebergabe.probe.bericht';

// Sichert den Bericht im lokalen Speicher, damit er auch einen App-Neustart überlebt (iOS beendet die App zum Beispiel
// während der Kamera oder beim Wechsel in ein anderes Programm).
export function speichereBericht(bericht, speicher = globalThis.localStorage) {
  try {
    speicher?.setItem(SCHLUESSEL, JSON.stringify(bericht.get()));
  } catch {
    /* Speicher gesperrt: der Bericht bleibt nur im Arbeitsspeicher */
  }
}

export function ladeBericht(speicher = globalThis.localStorage) {
  try {
    const text = speicher?.getItem(SCHLUESSEL);
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}
