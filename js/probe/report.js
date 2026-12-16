// Sammelt die Ergebnisse der Technik-Probe als verschachteltes Objekt, das sich als JSON kopieren lässt.

export function createReport(anfang = {}) {
  const daten = structuredClone(anfang);
  return {
    set(pfad, wert) {
      const teile = pfad.split('.');
      const letzter = teile.pop();
      let ziel = daten;
      for (const teil of teile) {
        if (typeof ziel[teil] !== 'object' || ziel[teil] === null) ziel[teil] = {};
        ziel = ziel[teil];
      }
      ziel[letzter] = wert;
    },
    get() {
      return daten;
    },
  };
}

const SCHLUESSEL = 'uebergabe.probe.bericht';

// Sichert den Bericht in der Sitzung. iOS kann die App während der Kamera beenden, der Bericht soll dann nicht verloren gehen.
export function speichereBericht(bericht, speicher = globalThis.sessionStorage) {
  try {
    speicher?.setItem(SCHLUESSEL, JSON.stringify(bericht.get()));
  } catch {
    /* Speicher gesperrt: der Bericht bleibt nur im Arbeitsspeicher */
  }
}

export function ladeBericht(speicher = globalThis.sessionStorage) {
  try {
    const text = speicher?.getItem(SCHLUESSEL);
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}
