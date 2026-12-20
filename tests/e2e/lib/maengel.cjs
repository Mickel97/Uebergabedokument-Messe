// Bedienung der Mängelliste für die Szenarien an einer Stelle. Die Szenarien sagen, WAS mit einem Mangel geschieht (anlegen,
// Felder setzen, lesen, entfernen), der Helfer weiss, WO das geschieht: in der Lesekarte der Mängelliste und im Blatt «Mangel erfassen».
//
// Felder, die gesetzt und gelesen werden: gewerk, ort, text, prio, frist, verantw, erledigt, visum.
// Ein Setzer bekommt die Funktion f und das Blatt: f('ort') liefert das Eingabefeld, f('gewerk-text') das Textfeld der Handeingabe,
// f.prio('2') den Radio-Knopf der Priorität. «Erledigt am» und «Sichtvermerk» gibt es nur beim Bearbeiten.

const ANDERE = '__andere__';

const karten = (page) => page.locator('#maengelliste .mangel');
const karte = (page, nr) => karten(page).nth(nr);
const blatt = (page) => page.locator('dialog.mangel-dialog');

function feldZugriff(wurzel) {
  const f = (name) => wurzel.locator(`#dlg-${name}`);
  f.prio = (wert) => wurzel.locator(`.prio-kachel input[value="${wert}"]`);
  return f;
}

// Das Klick-Schild der App (400 ms nach jedem Schliessen eines Blatts) ist weg
const schildWeg = (page) => page.waitForFunction(() => !document.documentElement.dataset.blattSchild);

// Der Knopf «+ Mangel erfassen»: in der Mängelliste (liste) oder in der Fussleiste (fuss, nur am Handy)
async function klickeNeuerMangel(page, via = 'liste') {
  await schildWeg(page);
  if (via === 'fuss') await page.locator('#fuss-mangel').click();
  else await page.locator('#knopf-neuer-mangel').click();
}

// «Mangel übernehmen» im offenen Blatt, danach ist das Blatt zu (auch wenn eine Rückfrage zu den Unterschriften abgelehnt wurde:
// das Formular wird dann neu gezeichnet und schliesst das Blatt)
async function uebernehmen(page) {
  await blatt(page).locator('#dlg-uebernehmen').click();
  await blatt(page).waitFor({ state: 'detached' });
  await schildWeg(page);
}

// Legt einen Mangel an. bearbeite(f, blatt) setzt die Felder im Blatt. Gibt die Nummer (ab 0) des neuen Mangels zurück.
// abgelehnt: Das Szenario lehnt die Rückfrage zu den Unterschriften ab, es entsteht keine Karte (der Helfer wartet nicht auf sie).
async function neuerMangel(page, bearbeite, { via = 'liste', abgelehnt = false } = {}) {
  const nr = await karten(page).count();
  await klickeNeuerMangel(page, via);
  const b = blatt(page);
  await b.waitFor();
  if (bearbeite) await bearbeite(feldZugriff(b), b);
  await uebernehmen(page);
  if (!abgelehnt) await karte(page, nr).waitFor();
  return nr;
}

// Öffnet das Blatt zum Bearbeiten (der Stift der Karte)
async function oeffneBearbeiten(page, nr) {
  await schildWeg(page);
  await karte(page, nr).locator('.m-bearbeiten').click();
  const b = blatt(page);
  await b.waitFor();
  return b;
}

// Bearbeitet einen Mangel: bearbeite(f, blatt) setzt die Felder im Blatt, danach «Mangel übernehmen»
async function bearbeiteMangel(page, nr, bearbeite) {
  const b = await oeffneBearbeiten(page, nr);
  await bearbeite(feldZugriff(b), b);
  await uebernehmen(page);
}

// Schliesst das offene Blatt ohne zu übernehmen (Schliessen-Symbol)
async function verwirfBlatt(page) {
  await blatt(page).locator('#dlg-abbrechen').click();
  await blatt(page).waitFor({ state: 'detached' });
  await schildWeg(page);
}

// Die Werte eines Mangels, wie das Blatt sie zeigt (bei «Andere» der von Hand eingetragene Text). Öffnet das Blatt und verwirft es.
async function leseMangel(page, nr) {
  const b = await oeffneBearbeiten(page, nr);
  const f = feldZugriff(b);
  const wert = async (name) => {
    const v = await f(name).inputValue();
    return v === ANDERE ? f(`${name}-text`).inputValue() : v;
  };
  let gewerk;
  if (await f('gewerk').count()) gewerk = await wert('gewerk');
  else gewerk = ((await b.locator('.dialog-kontext').first().textContent()) || '').replace(/^Gewerk:\s*/, '').split(' ')[0];
  const gewaehlt = await b.locator('.prio-kachel input').evaluateAll((l) => (l.find((e) => e.checked) || { value: '' }).value);
  const werte = { gewerk, ort: await f('ort').inputValue(), text: await f('text').inputValue(), prio: gewaehlt, frist: await f('frist').inputValue(), verantw: await wert('verantw'), erledigt: await f('erledigt').inputValue(), visum: await f('visum').inputValue() };
  await verwirfBlatt(page);
  return werte;
}

// Entfernt einen Mangel über das Blatt (die Rückfrage bei Fotos beantwortet das Szenario mit page.once('dialog')). Ist das Blatt schon
// offen (Rückfrage zuvor abgelehnt), wird nur noch «Entfernen» gedrückt. bleibtOffen: Das Szenario lehnt die Rückfrage ab und erwartet,
// dass das Blatt offen bleibt, sonst muss es sich schliessen.
async function entferneMangel(page, nr, { bleibtOffen = false } = {}) {
  if (!(await blatt(page).count())) await oeffneBearbeiten(page, nr);
  await blatt(page).locator('#dlg-entfernen').click();
  if (bleibtOffen) {
    await page.waitForTimeout(300);
    if (!(await blatt(page).count())) throw new Error('Das Blatt hat sich geschlossen, obwohl die Rückfrage abgelehnt wurde');
    return;
  }
  await blatt(page).waitFor({ state: 'detached' });
  await schildWeg(page);
}

// ---- Fotos: Kacheln in der Karte und das Foto-Blatt ----
// Kachel (Knopf) eines Fotos in der Karte, Nummern ab 0
const fotoKachel = (page, mangelNr, fotoNr) => karte(page, mangelNr).locator('.fotoliste li').nth(fotoNr).locator('.foto-kachel');
const fotoBlatt = (page) => page.locator('dialog.foto-blatt[open]');

// Öffnet das Foto-Blatt (Tipp auf die Kachel) und gibt es zurück
async function oeffneFotoBlatt(page, mangelNr, fotoNr) {
  await schildWeg(page);
  await fotoKachel(page, mangelNr, fotoNr).click();
  const b = fotoBlatt(page);
  await b.waitFor();
  return b;
}

// Schliesst das Foto-Blatt mit dem Symbol und wartet, bis es weg ist und das Klick-Schild fällt
async function schliesseFotoBlatt(page) {
  await fotoBlatt(page).locator('#dlg-foto-zu').click();
  await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
  await schildWeg(page);
}

// Bildunterschrift setzen (Foto-Blatt öffnen, eintragen, schliessen). Mit schliessen: false bleibt das Blatt offen.
async function setzeBildtext(page, mangelNr, fotoNr, text, { schliessen = true } = {}) {
  const b = await oeffneFotoBlatt(page, mangelNr, fotoNr);
  await b.locator('#dlg-bildtext').fill(text);
  if (schliessen) await schliesseFotoBlatt(page);
  return b;
}

// Foto entfernen (Foto-Blatt öffnen, «Foto entfernen»). Wartet, bis das Blatt zu ist.
async function entferneFoto(page, mangelNr, fotoNr) {
  const b = await oeffneFotoBlatt(page, mangelNr, fotoNr);
  await b.locator('#dlg-foto-entfernen').click();
  await page.locator('dialog.foto-blatt').waitFor({ state: 'detached' });
  await schildWeg(page);
}

module.exports = { fotoKachel, fotoBlatt, oeffneFotoBlatt, schliesseFotoBlatt, setzeBildtext, entferneFoto, ANDERE, karten, karte, blatt, feldZugriff, klickeNeuerMangel, neuerMangel, oeffneBearbeiten, bearbeiteMangel, uebernehmen, verwirfBlatt, leseMangel, entferneMangel, schildWeg };
