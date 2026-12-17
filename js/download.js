// Datei auf dem Gerät speichern (Download-Link). Das Objekt bleibt eine Minute gültig, damit der Download sicher startet.
export function herunterladen(datei, name = datei.name) {
  const url = URL.createObjectURL(datei);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
