// Autosave: speichert den Entwurf verzögert nach jeder Änderung, nie zwei Vorgänge gleichzeitig.
// Der letzte Stand gewinnt. Ein gescheiterter Stand bleibt vorgemerkt, bis ein neuerer kommt
// oder flush ihn erneut versucht. Fehler gehen an beiFehler, nie still verloren.

export function createAutosave({
  speichere,
  verzoegerungMs = 500,
  uhr = globalThis,
  beiFehler = () => {},
  beiErfolg = () => {},
}) {
  let ausstehend = null; // neuester, noch nicht gespeicherter Stand
  let timer = null;
  let laufend = null; // Promise des laufenden Vorgangs, löst mit true (gespeichert) oder false auf
  let nachholen = false; // Verzögerung ist abgelaufen, während gespeichert wurde

  const melde = (rueckruf, wert) => {
    try {
      rueckruf(wert);
    } catch {
      // Ein Fehler im Rückruf darf das Speichern nicht stoppen.
    }
  };

  const stoppeTimer = () => {
    if (timer !== null) {
      uhr.clearTimeout(timer);
      timer = null;
    }
  };

  // Voraussetzung: kein Vorgang läuft, es gibt einen ausstehenden Stand.
  const starte = () => {
    const p = ausstehend;
    ausstehend = null;
    laufend = Promise.resolve()
      .then(() => speichere(p))
      .then(
        () => {
          melde(beiErfolg, new Date());
          return true;
        },
        (fehler) => {
          // Nur vormerken, wenn kein neuerer Stand da ist, sonst gewinnt der neuere.
          if (ausstehend === null) ausstehend = p;
          melde(beiFehler, fehler);
          return false;
        },
      )
      .then((ok) => {
        laufend = null;
        if (nachholen && ausstehend !== null) {
          nachholen = false;
          starte();
        }
        return ok;
      });
    return laufend;
  };

  const abgelaufen = () => {
    timer = null;
    if (ausstehend === null) return;
    if (laufend) nachholen = true;
    else starte();
  };

  return {
    geaendert(p) {
      ausstehend = p;
      stoppeTimer();
      timer = uhr.setTimeout(abgelaufen, verzoegerungMs);
    },
    // Verwirft den vorgemerkten Stand (zum Beispiel beim Leeren des Formulars). Ein bereits laufender Speichervorgang
    // wird abgewartet, damit er nicht nach dem Löschen noch einmal schreibt.
    async verwerfe() {
      ausstehend = null;
      nachholen = false;
      stoppeTimer();
      if (laufend) await laufend;
      ausstehend = null;
    },
    // Gibt true zurück, wenn danach nichts mehr aussteht (alles gespeichert), und false, wenn ein Versuch scheiterte.
    async flush() {
      stoppeTimer();
      nachholen = false;
      while (laufend || ausstehend !== null) {
        if (laufend) {
          await laufend;
          continue;
        }
        // Ein eigener Versuch pro flush. Scheitert er, bleibt der Stand vorgemerkt.
        if (!(await starte())) return false;
      }
      return true;
    },
  };
}

// flush mit Zeitgrenze: Kommt das Speichern nicht zurück (hängende Transaktion), soll die Oberfläche nicht für immer
// warten. Ergibt «fertig» (alles gespeichert), «fehler» (Speichern gescheitert, der Stand bleibt vorgemerkt) oder
// «zeitgrenze» (das Speichern läuft im Hintergrund weiter). Nur bei «fertig» darf etwas gelöscht werden, das der
// gespeicherte Stand noch brauchen könnte. Ausnahmen aus flush werden weitergegeben.
export async function flushMitZeitgrenze(autosave, ms = 3000) {
  let timer;
  const grenze = new Promise((ok) => {
    timer = setTimeout(() => ok('zeitgrenze'), ms);
  });
  try {
    return await Promise.race([autosave.flush().then((ok) => (ok === false ? 'fehler' : 'fertig')), grenze]);
  } finally {
    clearTimeout(timer);
  }
}
