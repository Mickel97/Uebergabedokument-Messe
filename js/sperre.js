// Schutz vor zwei offenen Fenstern auf demselben Protokoll (Web Locks). Das erste Fenster bearbeitet, jedes weitere liest nur.
// Ohne Web Locks (ältere Umgebungen) gilt die Sperre immer als gehalten.

export function erwerbeSperre(protokollId) {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) return Promise.resolve({ gehalten: true, freigeben() {} });
  return new Promise((ok) => {
    navigator.locks
      .request(`uebergabe:${protokollId}`, { mode: 'exclusive', ifAvailable: true }, (lock) => {
        if (!lock) {
          ok({ gehalten: false, freigeben() {} });
          return null;
        }
        // Die Sperre bleibt, bis freigeben() aufgerufen wird (oder die Seite schliesst)
        return new Promise((frei) => ok({ gehalten: true, freigeben: () => frei() }));
      })
      .catch(() => ok({ gehalten: true, freigeben() {} }));
  });
}
