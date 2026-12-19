// Bedienung der Mängelliste für die Szenarien an einer Stelle. Die Szenarien sagen, WAS mit einem Mangel geschieht (anlegen,
// Felder setzen, lesen, entfernen), der Helfer weiss, WO das geschieht (heute in der Karte). Ändert sich die Bedienung (Lesekarte
// mit Blatt), ändert sich nur dieser Helfer.
//
// Felder, die gesetzt und gelesen werden: gewerk, ort, text, prio, frist, verantw, erledigt, visum.
// Ein Setzer bekommt die Funktion f: f('ort') liefert das Eingabefeld, f('gewerk-text') das Textfeld der Handeingabe,
// f.prio('2') den Radio-Knopf der Priorität.

const ANDERE = '__andere__';

const karten = (page) => page.locator('#maengelliste .mangel');
const karte = (page, nr) => karten(page).nth(nr);

function feldZugriff(wurzel) {
  const f = (name) => wurzel.locator(`[data-feld="${name}"]`);
  f.prio = (wert) => wurzel.locator(`input[type=radio][value="${wert}"]`);
  return f;
}

// Der Knopf «+ Mangel erfassen»: in der Mängelliste (liste) oder in der Fussleiste (fuss, nur am Handy)
async function klickeNeuerMangel(page, via = 'liste') {
  if (via === 'fuss') await page.locator('#fuss-mangel').click();
  else await page.getByRole('button', { name: '+ Mangel erfassen' }).click();
}

// Legt einen Mangel an. bearbeite(f, wurzel) setzt die Felder. Gibt die Nummer (ab 0) des neuen Mangels zurück.
// abgelehnt: Das Szenario lehnt die Rückfrage zu den Unterschriften ab, es entsteht keine Karte (der Helfer wartet nicht auf sie).
async function neuerMangel(page, bearbeite, { via = 'liste', abgelehnt = false } = {}) {
  const nr = await karten(page).count();
  await klickeNeuerMangel(page, via);
  if (abgelehnt) return nr;
  const k = karte(page, nr);
  await k.waitFor();
  if (bearbeite) await bearbeite(feldZugriff(k), k);
  return nr;
}

// Bearbeitet einen Mangel: bearbeite(f, karte) setzt die Felder
async function bearbeiteMangel(page, nr, bearbeite) {
  const k = karte(page, nr);
  await bearbeite(feldZugriff(k), k);
}

// Die Werte eines Mangels, wie die Oberfläche sie zeigt (bei «Andere» der von Hand eingetragene Text)
async function leseMangel(page, nr) {
  const f = feldZugriff(karte(page, nr));
  const wert = async (name) => {
    const v = await f(name).inputValue();
    return v === ANDERE ? f(`${name}-text`).inputValue() : v;
  };
  const geprueft = f.prio('1').or(f.prio('2')).or(f.prio('3'));
  const gewaehlt = await geprueft.evaluateAll((l) => (l.find((e) => e.checked) || { value: '' }).value);
  return { gewerk: await wert('gewerk'), ort: await f('ort').inputValue(), text: await f('text').inputValue(), prio: gewaehlt, frist: await f('frist').inputValue(), verantw: await wert('verantw'), erledigt: await f('erledigt').inputValue(), visum: await f('visum').inputValue() };
}

// Entfernt einen Mangel (ohne die Rückfrage bei Fotos zu beantworten: das tut das Szenario)
async function entferneMangel(page, nr) {
  await karte(page, nr).getByRole('button', { name: 'Entfernen', exact: true }).click();
}

module.exports = { ANDERE, karten, karte, feldZugriff, klickeNeuerMangel, neuerMangel, bearbeiteMangel, leseMangel, entferneMangel };
