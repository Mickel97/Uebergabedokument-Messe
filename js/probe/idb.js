// IndexedDB der Technik-Probe: ein Store «fotos» mit ArrayBuffer-Daten (nicht Blob, wegen WebKit).

const DB_NAME = 'uebergabe-probe';
const STORE = 'fotos';

function oeffnen() {
  return new Promise((ok, fehl) => {
    const anfrage = indexedDB.open(DB_NAME, 1);
    anfrage.onupgradeneeded = () => anfrage.result.createObjectStore(STORE, { keyPath: 'id' });
    anfrage.onsuccess = () => ok(anfrage.result);
    anfrage.onerror = () => fehl(anfrage.error);
  });
}

export function createProbeDb() {
  let verbindung = null;
  const datenbank = () => {
    verbindung ??= oeffnen().catch((fehler) => {
      verbindung = null;
      throw fehler;
    });
    return verbindung;
  };
  const lauf = async (modus, aktion) => {
    const db = await datenbank();
    return new Promise((ok, fehl) => {
      const transaktion = db.transaction(STORE, modus);
      const anfrage = aktion(transaktion.objectStore(STORE));
      transaktion.oncomplete = () => ok(anfrage?.result);
      transaktion.onerror = () => fehl(transaktion.error);
      transaktion.onabort = () => fehl(transaktion.error);
    });
  };
  return {
    putPhoto: (datensatz) => lauf('readwrite', (store) => store.put(datensatz)),
    allPhotos: () => lauf('readonly', (store) => store.getAll()),
    clearPhotos: () => lauf('readwrite', (store) => store.clear()),
  };
}
