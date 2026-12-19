// CI-Redesign Phase D: Blatt «Mangel erfassen» (Spec 5.9): unter 600 px am unteren Rand verankert, ab 600 px mittig, Prioritäts-Kacheln,
// Knöpfe untereinander, Verhalten bei offener Tastatur. Gemessen wird am gerenderten Dokument. Alle Daten sind erfunden.
const assert = require('node:assert/strict');
const { leseMangel } = require('../lib/maengel.cjs');

const LILA = 'rgb(80, 54, 137)';
const SCHWARZ = 'rgb(16, 16, 17)';
const WEISS = 'rgb(231, 230, 230)';
const TEXT2 = 'rgb(85, 84, 84)';

async function neueSeite(browser, { breite = 390, hoehe = 844, touch = true, reducedMotion } = {}) {
  const context = await browser.newContext({ viewport: { width: breite, height: hoehe }, serviceWorkers: 'block', ...(reducedMotion ? { reducedMotion } : {}), ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const fehler = [];
  page.on('pageerror', (e) => fehler.push(e.message));
  await page.addInitScript(() => { window.__uebergabeTest = { autosaveMs: 150, flushMs: 600 }; });
  return { context, page, fehler };
}

// Öffnet ein leeres Protokoll und das Blatt «Mangel erfassen» bei der ersten Position von Gewerk A
async function oeffneBlatt(page, baseUrl) {
  await page.goto(baseUrl);
  const id = await page.evaluate(async () => {
    const { createDb } = await import('./js/db.js');
    const fx = await import('./tests/fixtures/beispiel.js');
    const db = createDb();
    const p = fx.leeresProtokoll(new Date(2026, 11, 17, 9, 30));
    p.fields.messe = 'Probemesse 2027';
    await db.speichere(p);
    db.schliesse();
    return p.id;
  });
  await page.goto(`${baseUrl}#protokoll/${id}`);
  await page.locator('#standdaten').waitFor();
  const g = page.locator('.gewerk[data-code="A"]');
  await g.locator('h3 .titel').click();
  await g.locator('[data-id="A01"] label', { hasText: 'Mangel' }).first().click();
  await page.locator('dialog.mangel-dialog[open]').waitFor();
  // Die Bewegung läuft nur beim Öffnen: gleich messen, danach 400 ms warten (die Animation dauert 180 ms)
  const bewegung = await page.locator('dialog.mangel-dialog').evaluate((e) => { const s = getComputedStyle(e); return [s.animationName, s.animationDuration, s.animationTimingFunction]; });
  await page.waitForTimeout(450);
  return bewegung;
}

// Fenstergrösse setzen und warten, bis das Fenster und der nächste Bildaufbau sie übernommen haben
const fenster = async (page, breite, hoehe) => {
  await page.setViewportSize({ width: breite, height: hoehe });
  await page.waitForFunction(([b, h]) => innerWidth === b && innerHeight === h, [breite, hoehe]);
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
};
const rect = (page, sel) => page.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; });
const stil = (page, sel, eig) => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e)[p], eig);

// Nachgebildeter sichtbarer Bereich (iOS: die Tastatur verkleinert ihn, das Fenster bleibt gleich) samt Zähler der Beobachter
const vvNachbau = () => {
  const vv = window.visualViewport;
  window.__vv = { h: null, top: 0, scale: 1, zaehler: 0 };
  Object.defineProperty(vv, 'height', { configurable: true, get: () => window.__vv.h ?? window.innerHeight });
  Object.defineProperty(vv, 'offsetTop', { configurable: true, get: () => window.__vv.top });
  Object.defineProperty(vv, 'scale', { configurable: true, get: () => window.__vv.scale });
  const add = vv.addEventListener.bind(vv);
  const rem = vv.removeEventListener.bind(vv);
  vv.addEventListener = (t, f, o) => { window.__vv.zaehler++; return add(t, f, o); };
  vv.removeEventListener = (t, f, o) => { window.__vv.zaehler--; return rem(t, f, o); };
};
const setzeVv = (page, h, top = 0, scale = 1, art = 'resize') => page.evaluate(([hh, tt, ss, aa]) => { window.__vv.h = hh; window.__vv.top = tt; window.__vv.scale = ss; window.visualViewport.dispatchEvent(new Event(aa)); }, [h, top, scale, art]);
// Alle sichtbaren Felder des Blatts (ohne die versteckten Radio-Knöpfe der Kacheln): Schrift und Höhe
const felder = (page) => page.evaluate(() => [...document.querySelectorAll('.mangel-dialog input:not([type=radio]), .mangel-dialog select, .mangel-dialog textarea')].filter((e) => e.getClientRects().length).map((e) => ({ id: e.id, fs: parseFloat(getComputedStyle(e).fontSize), h: e.getBoundingClientRect().height })));

module.exports = {
  name: 'redesign-d',
  async run({ browser, baseUrl, root }) {
    // Die Texte der Prioritäten stehen nur im Schema (geschützt): der Test liest sie von dort
    const { PRIORITAETEN } = await import(require('node:url').pathToFileURL(`${root}/js/schema.js`).href);
    const PRIO = PRIORITAETEN.map((p) => p.text);
    assert.equal(PRIO.length, 3);
    // ==== (a) Blatt am Handy (390 × 844): am unteren Rand, volle Breite, Aufbau nach Screen 03
    {
      const { context, page, fehler } = await neueSeite(browser);
      const bewegung = await oeffneBlatt(page, baseUrl);
      const d = await rect(page, 'dialog.mangel-dialog');
      assert.deepEqual([Math.round(d.l), Math.round(d.r), Math.round(d.b)], [0, 390, 844], `Blatt nicht am unteren Rand: ${JSON.stringify(d)}`);
      const rand = await page.locator('dialog.mangel-dialog').evaluate((e) => { const s = getComputedStyle(e); return { oben: [s.borderTopWidth, s.borderTopColor], links: s.borderLeftWidth, rechts: s.borderRightWidth, unten: s.borderBottomWidth, grund: s.backgroundColor }; });
      assert.deepEqual(rand, { oben: ['2px', SCHWARZ], links: '0px', rechts: '0px', unten: '0px', grund: 'rgb(255, 255, 255)' });
      const t = await page.locator('#dlg-titel').evaluate((e) => { const s = getComputedStyle(e); return { text: e.textContent, f: s.fontFamily, gr: s.fontSize, gross: s.textTransform, farbe: s.color }; });
      assert.equal(t.text, 'Mangel erfassen');
      assert.match(t.f, /Reem Kufi/);
      assert.deepEqual([t.gr, t.gross, t.farbe], ['24px', 'uppercase', SCHWARZ]);
      // Schliessen-Symbol: 44 × 44, Rahmen 2 px, rechts mit 20 px Abstand, Name «Abbrechen»
      const z = await rect(page, '#dlg-abbrechen');
      assert.deepEqual([Math.round(z.w), Math.round(z.h)], [44, 44]);
      assert.ok(Math.abs(d.r - z.r - 20) <= 1, `Schliessen-Symbol ${d.r - z.r} px vom Rand`);
      assert.equal(await stil(page, '#dlg-abbrechen', 'borderTopWidth'), '2px');
      assert.equal(await page.locator('#dlg-abbrechen').getAttribute('aria-label'), 'Abbrechen');
      assert.equal(await page.locator('#dlg-abbrechen svg.symbol-schliessen').count(), 1);
      assert.equal(((await page.locator('#dlg-abbrechen').textContent()) || '').trim(), '', 'Schliessen-Symbol ohne sichtbaren Text');
      // Gewerk und Position mit fettem Etikett
      assert.deepEqual(await page.locator('.dialog-kontext b').evaluateAll((l) => l.map((b) => [b.textContent, getComputedStyle(b).fontWeight])), [['Gewerk: ', '700'], ['Position: ', '700']]);
      // Felder: Beschriftung 12.8 px, Beschreibung mindestens 64 hoch, Felder volle Breite (350)
      assert.equal(await stil(page, 'label[for="dlg-ort"]', 'fontSize'), '12.8px');
      assert.ok((await rect(page, '#dlg-text')).h >= 64);
      const ort = await rect(page, '#dlg-ort');
      assert.ok(Math.abs(ort.w - 350) <= 1 && Math.abs(ort.l - 20) <= 1, `Feld «Ort» ${ort.w} px breit bei ${ort.l}`);
      // Frist und Verantwortlich untereinander in voller Breite (die Namen mit Mobilnummer passen nicht in die halbe Breite)
      const fr = await rect(page, '#dlg-frist');
      const ve = await rect(page, '#dlg-verantw');
      assert.ok(ve.t >= fr.b && Math.abs(fr.w - 350) <= 1 && Math.abs(ve.w - 350) <= 1 && Math.abs(fr.l - ve.l) <= 1, `Frist ${JSON.stringify(fr)} Verantwortlich ${JSON.stringify(ve)}`);
      const lesbar = await page.evaluate(() => { const s = document.querySelector('#dlg-verantw'); return [...s.options].map((o) => o.text); });
      assert.ok(lesbar.some((t) => /079/.test(t)), 'Namen mit Mobilnummer in der Auswahl');
      // Alle Felder 16 px Schrift und mindestens 44 hoch
      const ff = await felder(page);
      assert.ok(ff.length >= 4 && ff.every((x) => x.fs >= 16 && x.h >= 44), `Felder: ${JSON.stringify(ff)}`);
      // Hinweisbox am Handy sichtbar, ohne Seitenrand
      const h = await page.locator('.dialog-hinweis').evaluate((e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return { sichtbar: r.height > 0, fs: s.fontSize, grund: s.backgroundColor, rand: s.borderLeftWidth, text: e.textContent }; });
      assert.deepEqual([h.sichtbar, h.fs, h.rand], [true, '12.8px', '0px']);
      assert.match(h.grund, /rgba\(179, 158, 137, 0\.22\)/);
      assert.equal(h.text, 'Der Mangel kommt in die Mängelliste (Abschnitt 06). Dort lassen sich Angaben später ergänzen.');
      // Knopfbereich: 1 px Linie oben, Knöpfe untereinander, je 50 hoch, Abstand 10, bis an den Rand des Blatts
      const kz = await page.locator('.mangel-dialog .knopfzeile').evaluate((e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return { linie: [s.borderTopWidth, s.borderTopColor], b: r.bottom, pl: s.paddingLeft, pt: s.paddingTop }; });
      assert.deepEqual(kz.linie, ['1px', 'rgb(188, 187, 187)']);
      assert.equal(Math.round(kz.b), 844);
      assert.deepEqual([kz.pl, kz.pt], ['20px', '12px']);
      const a = await rect(page, '#dlg-uebernehmen');
      const b = await rect(page, '#dlg-uebernehmen-foto');
      assert.ok(a.h >= 50 && b.h >= 50 && Math.abs(a.w - 350) <= 1 && Math.abs(b.w - 350) <= 1, `Knöpfe ${JSON.stringify([a, b])}`);
      assert.ok(Math.abs(b.t - a.b - 10) <= 1, `Abstand der Knöpfe ${b.t - a.b}`);
      assert.equal(await page.locator('#dlg-uebernehmen-foto svg.symbol-kamera').count(), 1, 'Kamera-Symbol');
      assert.equal(await stil(page, '#dlg-uebernehmen', 'backgroundColor'), LILA);
      // Einblenden von unten: 180 ms ease-out (nur unter 600 px)
      assert.deepEqual(bewegung, ['blatt-auf', '0.18s', 'ease-out']);
      assert.equal(await stil(page, 'dialog.mangel-dialog', 'animationName'), 'none', 'Bewegung läuft nach dem Öffnen weiter');
      assert.equal(fehler.length, 0, fehler.join('; '));
      await context.close();
    }

    // ==== (a2) Ohne Bewegung bei reduzierter Bewegung, bei 600 px und mehr keine Animation
    {
      const { context, page } = await neueSeite(browser, { reducedMotion: 'reduce' });
      const bewegung = await oeffneBlatt(page, baseUrl);
      assert.equal(bewegung[0], 'none', 'Bewegung trotz prefers-reduced-motion');
      await context.close();
    }

    // ==== (b) Kleine Höhe: der Inhalt rollt, der Knopfbereich bleibt am unteren Rand sichtbar
    for (const [breite, hoehe] of [[390, 500], [360, 640], [320, 480]]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe });
      await oeffneBlatt(page, baseUrl);
      const m = await page.evaluate(() => { const d = document.querySelector('dialog.mangel-dialog').getBoundingClientRect(); const i = document.querySelector('.dialog-inhalt'); const k = document.querySelector('.mangel-dialog .knopfzeile').getBoundingClientRect(); return { dh: d.height, db: d.bottom, rollt: i.scrollHeight > i.clientHeight, kb: k.bottom, kt: k.top, hoehe: innerHeight }; });
      assert.ok(m.dh <= m.hoehe * 0.92 + 1, `Blatt ${m.dh} px hoch bei ${hoehe}`);
      assert.ok(m.rollt && Math.round(m.db) === hoehe && m.kt >= 0 && m.kb <= hoehe + 0.5, `Knopfbereich nicht sichtbar bei ${breite} × ${hoehe}: ${JSON.stringify(m)}`);
      // Nach dem Rollen ans Ende steht der Knopfbereich unverändert da, das letzte Feld ist erreichbar
      const vorher = await rect(page, '.mangel-dialog .knopfzeile');
      await page.locator('.dialog-inhalt').evaluate((e) => { e.scrollTop = e.scrollHeight; });
      const nachher = await rect(page, '.mangel-dialog .knopfzeile');
      assert.equal(Math.round(vorher.t), Math.round(nachher.t));
      const hinweis = await rect(page, '.dialog-hinweis');
      assert.ok(hinweis.b <= nachher.t + 0.5, 'Hinweisbox liegt unter dem Knopfbereich');
      await context.close();
    }

    // ==== (c) Ab 600 px mittig wie bisher: Breite min(94vw, 560 px), Knöpfe nebeneinander, Rand ringsum, keine Animation
    for (const [breite, hoehe] of [[700, 900], [820, 1180], [844, 390]]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe });
      const bewegung = await oeffneBlatt(page, baseUrl);
      assert.equal(bewegung[0], 'none', `Bewegung bei ${breite} px`);
      const d = await rect(page, 'dialog.mangel-dialog');
      const soll = Math.min(0.94 * breite, 560);
      assert.ok(Math.abs(d.w - soll) <= 1, `Breite ${d.w} statt ${soll} bei ${breite}`);
      assert.ok(Math.abs((d.l + d.r) / 2 - breite / 2) <= 1 && Math.abs((d.t + d.b) / 2 - hoehe / 2) <= 2, `nicht mittig bei ${breite} × ${hoehe}: ${JSON.stringify(d)}`);
      assert.ok(d.h <= hoehe * 0.92 + 1);
      assert.equal(await stil(page, '#dlg-titel', 'fontSize'), hoehe <= 480 ? '20px' : '24px', `Titel bei ${breite} × ${hoehe}`); // niedrige Fenster: enger
      assert.equal(await stil(page, 'dialog.mangel-dialog', 'borderLeftWidth'), '2px');
      const a = await rect(page, '#dlg-uebernehmen');
      const b = await rect(page, '#dlg-uebernehmen-foto');
      assert.ok(Math.abs(a.t - b.t) <= 1 && b.l > a.r, `Knöpfe bei ${breite} px nicht nebeneinander`);
      assert.ok(a.h >= 44 && b.h >= 44, `Knöpfe ${a.h} und ${b.h} px hoch bei ${breite} px`);
      assert.ok((await rect(page, '#dlg-abbrechen')).h >= 44 && (await page.locator('.prio-kachel').evaluateAll((l) => l.every((e) => e.getBoundingClientRect().height >= 44))));
      const ff = await felder(page);
      assert.ok(ff.every((x) => x.fs >= 16 && x.h >= 44), `Felder bei ${breite} px: ${JSON.stringify(ff)}`);
      // Frist und Verantwortlich untereinander in voller Breite (Namen mit Mobilnummer passen nicht in die halbe Breite, Phase E)
      const fr = await rect(page, '#dlg-frist');
      const ve = await rect(page, '#dlg-verantw');
      assert.ok(ve.t >= fr.b && Math.abs(ve.w - fr.w) <= 1 && Math.abs(ve.l - fr.l) <= 1, `Frist ${JSON.stringify(fr)} Verantwortlich ${JSON.stringify(ve)} bei ${breite} px`);
      const k = await rect(page, '.mangel-dialog .knopfzeile');
      assert.ok(k.t >= d.t && k.b <= d.b + 0.5 && k.b <= hoehe, 'Knopfbereich ausserhalb');
      await context.close();
    }

    // ==== (d) Prioritäts-Kacheln
    {
      const { context, page } = await neueSeite(browser);
      await oeffneBlatt(page, baseUrl);
      const k = await page.locator('.prio-kachel').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return { l: r.left, r: r.right, h: r.height, f: s.fontFamily, fs: s.fontSize, bg: s.backgroundColor, farbe: s.color, text: e.querySelector('.nr').textContent }; }));
      assert.equal(k.length, 3);
      assert.deepEqual(k.map((x) => x.text), ['1', '2', '3']);
      assert.ok(k.every((x) => Math.round(x.h) === 44 && /Reem Kufi/.test(x.f) && x.fs === '20px'), `Kacheln: ${JSON.stringify(k)}`);
      assert.ok(Math.abs(k[1].l - k[0].r - 5) <= 1 && Math.abs(k[2].l - k[1].r - 5) <= 1, 'Abstand 5');
      assert.ok(k.every((x) => Math.abs((x.r - x.l) - (k[0].r - k[0].l)) <= 1), 'Kacheln gleich breit');
      // Ohne Wahl: keine Kachel gewählt, keine Erklärung, aber Platz für eine Zeile
      assert.equal(await page.locator('.prio-kachel input:checked').count(), 0);
      assert.ok(k.every((x) => x.bg === 'rgba(0, 0, 0, 0)' && x.farbe === TEXT2));
      assert.equal((await page.locator('.prio-erklaerung').textContent()).trim(), '');
      assert.ok((await rect(page, '.prio-erklaerung')).h >= 35, 'Platz für zwei Zeilen der Erklärung nicht reserviert');
      // Wahl per Tipp: Fläche Schwarz, Schrift Weiss, Erklärung aus PRIORITAETEN
      const ids = [];
      const lage0 = [];
      for (const [i, text] of PRIO.entries()) {
        await page.locator('.prio-kachel').nth(i).tap();
        const z = await page.locator('.prio-kachel').evaluateAll((l) => l.map((e) => ({ bg: getComputedStyle(e).backgroundColor, farbe: getComputedStyle(e).color, an: e.querySelector('input').checked })));
        z.forEach((x, j) => {
          assert.equal(x.an, j === i);
          assert.equal(x.bg, j === i ? SCHWARZ : 'rgba(0, 0, 0, 0)', `Fläche Kachel ${j + 1} nach Wahl ${i + 1}`);
          assert.equal(x.farbe, j === i ? WEISS : TEXT2);
        });
        const erkl = (await page.locator('.prio-erklaerung').textContent()).trim();
        assert.equal(erkl, text, `Erklärung zu Priorität ${i + 1}`);
        ids.push(erkl);
        // Die Kacheln springen nicht, auch nicht bei der längsten Erklärung (Priorität 3)
        lage0.push(Math.round((await rect(page, '.prio-kachel')).t * 10) / 10, Math.round((await rect(page, '#dlg-frist')).t * 10) / 10);
      }
      assert.ok(lage0.every((v, j) => v === lage0[j % 2]), `Kacheln oder Frist verschieben sich beim Wechsel der Priorität: ${lage0}`);
      assert.equal(new Set(ids).size, 3, 'Erklärungen unterscheiden sich');
      // Gruppe und Namen für Screenreader: Ziffer und Text der Priorität, die Erklärung wird angesagt
      assert.equal(await page.getByRole('radiogroup', { name: 'Priorität' }).count(), 1);
      for (const [i, text] of PRIO.entries()) assert.equal(await page.getByRole('radio', { name: `${i + 1}, ${text}`, exact: true }).count(), 1, `Name der Kachel ${i + 1}`);
      // Die Erklärung steht im Namen des Radio-Knopfs: der Absatz hat keine Live-Region (sonst würde sie doppelt angesagt), die Ziffer ist nicht noch einmal ein Halt
      assert.equal(await page.locator('.prio-erklaerung').getAttribute('aria-live'), null);
      assert.equal(await page.locator('.prio-kachel .nr[aria-hidden="true"]').count(), 3);
      assert.equal(await page.getByRole('dialog', { name: 'Mangel erfassen' }).count(), 1);
      await context.close();
    }
    {
      // Tastatur: Pfeiltasten in der Gruppe, Fokusrahmen um die Kachel (nicht nur um den unsichtbaren Punkt)
      const { context, page } = await neueSeite(browser, { breite: 700, hoehe: 900, touch: false });
      await oeffneBlatt(page, baseUrl);
      await page.locator('.prio-kachel').nth(0).locator('input').focus();
      await page.keyboard.press('Shift'); // :focus-visible erst nach einer Tasteneingabe
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('.prio-kachel').nth(1).locator('input').isChecked(), true, 'Pfeiltaste wählt nicht');
      assert.equal((await page.locator('.prio-erklaerung').textContent()).trim(), PRIO[1]);
      const u = await page.locator('.prio-kachel').nth(1).evaluate((e) => { const s = getComputedStyle(e); return [s.outlineStyle, s.outlineWidth, s.outlineColor]; });
      assert.deepEqual(u, ['solid', '2px', LILA], `Fokusrahmen: ${JSON.stringify(u)}`);
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.locator('.prio-kachel').nth(0).locator('input').isChecked(), true);
      assert.equal((await page.locator('.prio-erklaerung').textContent()).trim(), PRIO[0]);
      // Sind Werte geändert, fängt das erste Esc das Schliessen ab (der Fokus geht auf «Mangel übernehmen»), erst das zweite verwirft
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('dialog.mangel-dialog[open]').count(), 1, 'Esc verwirft geänderte Werte beim ersten Mal');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'dlg-uebernehmen');
      // Eine weitere Änderung stellt den Schutz wieder her
      await page.locator('.prio-kachel').nth(2).locator('input').focus();
      await page.keyboard.press('Space');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('dialog.mangel-dialog[open]').count(), 1, 'Esc verwirft nach erneuter Änderung beim ersten Mal');
      await page.keyboard.press('Escape');
      await page.locator('dialog.mangel-dialog').waitFor({ state: 'detached' });
      assert.equal(await page.locator('html[data-blatt-schild]').count(), 1, 'Klick-Schild nach dem Schliessen nicht sichtbar');
      await page.waitForFunction(() => !document.documentElement.dataset.blattSchild);
      assert.equal(await page.locator('.mangel').count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement === document.body), false, 'Fokus nach dem Schliessen auf body');
      await context.close();
    }

    // ==== (e) Tastatur: das Blatt hält sich im sichtbaren Bereich (iOS: visualViewport), unter Android verkleinert sich das Fenster
    for (const [breite, hoehe] of [[390, 844], [820, 1180]]) {
      const { context, page, fehler } = await neueSeite(browser, { breite, hoehe });
      // Ein nachgebildeter sichtbarer Bereich: die Tastatur verkleinert ihn, das Fenster bleibt gleich (wie auf dem iPhone)
      await page.addInitScript(vvNachbau);
      await oeffneBlatt(page, baseUrl);
      await page.locator('#dlg-frist').focus(); // ein Feld weiter unten: es muss bei jeder Höhe der Tastatur im Blick bleiben
      const lageSofort = () => page.evaluate(() => { const d = document.querySelector('dialog.mangel-dialog'); const r = d.getBoundingClientRect(); const k = document.querySelector('.mangel-dialog .knopfzeile').getBoundingClientRect(); const i = document.querySelector('.dialog-inhalt').getBoundingClientRect(); const f = document.activeElement.getBoundingClientRect(); const hb = document.querySelector('.dialog-hinweis'); return { klasse: d.classList.contains('tastatur'), gross: d.classList.contains('tastatur-gross'), t: r.top, b: r.bottom, h: r.height, kb: k.bottom, kt: k.top, hinweis: getComputedStyle(hb).display, fokusOben: f.top >= i.top - 0.5, fokusUnten: f.bottom <= i.bottom + 0.5, zaehler: window.__vv.zaehler }; });
      const lage = async () => { await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))); return lageSofort(); }; // das Nachrollen des Felds läuft im nächsten Bild
      let l = await lage();
      assert.equal(l.klasse, false, 'Klasse «tastatur» ohne Tastatur');
      const zaehlerOffen = l.zaehler;
      assert.ok(zaehlerOffen >= 2, 'Beobachter des sichtbaren Bereichs nicht gesetzt');
      // Tastatur auf: sichtbarer Bereich 500 hoch
      await setzeVv(page, 500);
      l = await lage();
      assert.equal(l.klasse, true, `Klasse fehlt bei ${breite} × ${hoehe}`);
      assert.equal(l.gross, true);
      assert.ok(Math.abs(l.b - 500) <= 1, `Unterkante ${l.b} statt 500 (Tastatur)`);
      assert.ok(l.t >= 0 && l.h <= 492 + 0.5, `Blatt ${l.h} px hoch, oben bei ${l.t}`);
      assert.ok(l.kb <= 500.5 && l.kt >= 0, 'Knopfbereich unter der Tastatur');
      assert.equal(l.hinweis, 'none', 'Hinweisbox bei offener Tastatur');
      assert.ok(l.fokusOben && l.fokusUnten, 'Feld mit Fokus nicht im Blick');
      // Die Tastatur wird noch höher (Wechsel der Tastatur, Vorschlagsleiste): das Feld bleibt im Blick, nicht nur beim ersten Mal
      await setzeVv(page, 400);
      l = await lage();
      assert.ok(l.fokusOben && l.fokusUnten, `Feld bei zweiter Stufe nicht im Blick: ${JSON.stringify(l)}`);
      await setzeVv(page, 500);
      // Versatz (die Seite wurde unter der Tastatur nach oben geschoben): Unterkante folgt
      await setzeVv(page, 400, 100, 1, 'scroll'); // das Ereignis «scroll» des sichtbaren Bereichs (die Seite wurde verschoben)
      l = await lage();
      assert.ok(Math.abs(l.b - 500) <= 1 && l.t >= 100 - 0.5 && l.h <= 392 + 0.5, `mit Versatz: ${JSON.stringify(l)}`);
      // Leichter Zoom bei offener Tastatur: das Blatt bleibt im sichtbaren Bereich (kein Zurückfallen hinter die Tastatur)
      await setzeVv(page, 476, 0, 1.05);
      l = await lage();
      assert.ok(l.klasse && Math.abs(l.b - 476) <= 1 && l.kb <= 476.5, `leichter Zoom: ${JSON.stringify(l)}`);
      // Zoomen mit zwei Fingern ohne Tastatur: das Blatt bleibt im sichtbaren Bereich
      await setzeVv(page, hoehe / 2, 0, 2);
      l = await lage();
      assert.ok(l.klasse && Math.abs(l.b - hoehe / 2) <= 1, `Zoom: ${JSON.stringify(l)}`);
      // Eine Leiste über der Tastatur (nur 55 px): das Blatt rückt hinein, die Hinweisbox bleibt
      await setzeVv(page, hoehe - 55);
      l = await lage();
      assert.ok(l.klasse && !l.gross && l.hinweis === 'block' && Math.abs(l.b - (hoehe - 55)) <= 1 && l.kb <= hoehe - 55 + 0.5, `kleine Leiste: ${JSON.stringify(l)}`);
      // Tastatur zu: wieder wie vorher
      await setzeVv(page, hoehe);
      l = await lage();
      assert.equal(l.klasse, false);
      assert.equal(l.gross, false);
      assert.equal(l.hinweis, 'block');
      if (hoehe === 844) assert.equal(Math.round(l.b), 844);
      // Schliessen löst die Beobachter
      await setzeVv(page, 500);
      await page.locator('#dlg-abbrechen').click();
      await page.locator('dialog.mangel-dialog').waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => window.__vv.zaehler), zaehlerOffen - 2, 'Beobachter (resize, scroll) nach dem Schliessen noch gesetzt');
      await setzeVv(page, hoehe);
      assert.equal(fehler.length, 0, fehler.join('; '));
      await context.close();
    }
    {
      // Android: das Fenster selbst wird kleiner (resizes-content), das Blatt steigt mit
      const { context, page } = await neueSeite(browser);
      await oeffneBlatt(page, baseUrl);
      await page.locator('#dlg-frist').focus();
      await fenster(page, 390, 480);
      const m = await page.evaluate(() => { const d = document.querySelector('dialog.mangel-dialog').getBoundingClientRect(); const k = document.querySelector('.mangel-dialog .knopfzeile').getBoundingClientRect(); const f = document.activeElement.getBoundingClientRect(); return { b: d.bottom, t: d.top, kb: k.bottom, kt: k.top, ft: f.top, fb: f.bottom, h: innerHeight }; });
      assert.ok(Math.round(m.b) === 480 && m.t >= 0 && m.kt >= 0 && m.kb <= 480.5, `Blatt bei verkleinertem Fenster: ${JSON.stringify(m)}`);
      const imBlick = await page.evaluate(() => { const i = document.querySelector('.dialog-inhalt').getBoundingClientRect(); const f = document.activeElement.getBoundingClientRect(); return f.top >= i.top - 0.5 && f.bottom <= i.bottom + 0.5; });
      assert.ok(imBlick, 'Feld mit Fokus bei verkleinertem Fenster nicht im Blick');
      // Fenster wieder gross, Eingaben sind noch da
      await page.locator('#dlg-text').fill('Kratzer im Lack');
      await fenster(page, 390, 844);
      assert.equal(await page.locator('#dlg-text').inputValue(), 'Kratzer im Lack');
      assert.equal(Math.round((await rect(page, 'dialog.mangel-dialog')).b), 844);
      await context.close();
    }

    // ==== (f) Drehen und Breite wechseln bei offenem Blatt: Eingaben bleiben, das Blatt passt sich an
    {
      const { context, page } = await neueSeite(browser);
      await oeffneBlatt(page, baseUrl);
      await page.locator('#dlg-ort').fill('Rückwand');
      await page.locator('.prio-kachel').nth(2).tap();
      await fenster(page, 844, 390);
      let d = await rect(page, 'dialog.mangel-dialog');
      assert.ok(Math.abs(d.w - 560) <= 1 && d.h <= 390 * 0.92 + 1 && d.t >= 0 && d.b <= 390, `Querformat: ${JSON.stringify(d)}`);
      const kz = await rect(page, '.mangel-dialog .knopfzeile');
      assert.ok(kz.b <= 390.5, 'Knopfbereich im Querformat nicht sichtbar');
      await fenster(page, 390, 844);
      d = await rect(page, 'dialog.mangel-dialog');
      assert.equal(Math.round(d.b), 844);
      assert.equal(await page.locator('#dlg-ort').inputValue(), 'Rückwand');
      assert.equal(await page.locator('.prio-kachel').nth(2).locator('input').isChecked(), true);
      // Übernehmen legt genau einen Mangel mit den Eingaben an
      await page.locator('#dlg-uebernehmen').click();
      await page.locator('dialog.mangel-dialog').waitFor({ state: 'detached' });
      await page.locator('.mangel').first().waitFor();
      assert.equal(await page.locator('.mangel').count(), 1);
      const angelegt = await leseMangel(page, 0);
      assert.equal(angelegt.prio, '3');
      assert.equal(angelegt.ort, 'Rückwand');
      await context.close();
    }

    // ==== (g) Zweiter Tipp kurz nach dem Schliessen trifft nicht, was unter dem Blatt liegt (Doppeltipp)
    for (const abstand of [150, 350]) {
      const { context, page } = await neueSeite(browser);
      await oeffneBlatt(page, baseUrl);
      const k = await rect(page, '#dlg-uebernehmen');
      const x = Math.round((k.l + k.r) / 2);
      const y = Math.round((k.t + k.b) / 2);
      // Das «Mangel» einer anderen Position (A02) so rollen, dass es genau unter dem Knopf liegt
      const ziel = await page.evaluate(([px, py]) => {
        const l = document.querySelector('.item[data-id="A02"] label:has(input[value="warn"])');
        const r = l.getBoundingClientRect();
        window.scrollBy(0, r.top + r.height / 2 - py);
        const n = l.getBoundingClientRect();
        return { l: n.left, r: n.right, t: n.top, b: n.bottom };
      }, [x, y]);
      assert.ok(ziel.l <= x && x <= ziel.r && ziel.t <= y && y <= ziel.b, `Aufbau: A02 «Mangel» liegt nicht unter dem Knopf ${JSON.stringify(ziel)} (${x}, ${y})`);
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(abstand);
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(600);
      assert.equal(await page.locator('dialog.mangel-dialog').count(), 0, `zweites Blatt nach Doppeltipp (${abstand} ms)`);
      assert.equal(await page.locator('.mangel').count(), 1, `Mängel nach Doppeltipp (${abstand} ms)`);
      assert.equal(await page.locator('.item[data-id="A02"] input[value="warn"]').isChecked(), false, `A02 wurde durch den zweiten Tipp «Mangel» (${abstand} ms)`);
      // Danach gilt ein Tipp wieder: das Schild ist weg
      await page.touchscreen.tap(x, y);
      await page.locator('dialog.mangel-dialog').waitFor();
      assert.equal(await page.locator('.item[data-id="A02"] input[value="warn"]').isChecked(), true, 'Tipp nach 600 ms wird verschluckt');
      await context.close();
    }
    {
      // Zwei Klicks im selben Augenblick (Skript, Tastatur) legen nur einen Mangel an
      const { context, page } = await neueSeite(browser);
      await oeffneBlatt(page, baseUrl);
      await page.evaluate(() => { const b = document.querySelector('#dlg-uebernehmen'); b.click(); b.click(); });
      await page.locator('dialog.mangel-dialog').waitFor({ state: 'detached' });
      await page.waitForTimeout(200);
      assert.equal(await page.locator('.mangel').count(), 1, 'zwei Mängel durch zwei Klicks');
      await context.close();
    }
    {
      // Doppeltipp auf das Schliessen-Symbol löst nichts in der Kopfzeile aus (360 × 640: dort liegt «Alle Abschnitte» darunter)
      const { context, page } = await neueSeite(browser, { breite: 360, hoehe: 640 });
      await oeffneBlatt(page, baseUrl);
      const z = await rect(page, '#dlg-abbrechen');
      const x = Math.round((z.l + z.r) / 2);
      const y = Math.round((z.t + z.b) / 2);
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(150);
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(600);
      assert.equal(await page.locator('dialog.mangel-dialog').count(), 0);
      assert.equal(await page.locator('dialog.abschnitts-blatt[open]').count(), 0, 'Doppeltipp auf das Kreuz öffnet «Alle Abschnitte»');
      assert.equal(await page.locator('.mangel').count(), 0);
      await context.close();
    }

    // ==== (h) Fokus nach «Mangel übernehmen», wenn das Blatt über den Knopf «Mangel erfassen» unter der Position geöffnet wurde
    {
      const { context, page } = await neueSeite(browser, { breite: 700, hoehe: 900, touch: false });
      await oeffneBlatt(page, baseUrl);
      await page.keyboard.press('Escape');
      await page.locator('dialog.mangel-dialog').waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => document.activeElement?.matches('.item[data-id="A01"] input[value="warn"]')), true, 'Fokus nach Esc nicht beim Status der Position');
      await page.waitForTimeout(450); // das Schild gegen den zweiten Tipp ist weg
      await page.locator('.item[data-id="A01"] .mangelmarke button').click();
      await page.locator('dialog.mangel-dialog[open]').waitFor();
      await page.locator('#dlg-text').fill('Kratzer');
      await page.locator('#dlg-uebernehmen').click();
      await page.locator('dialog.mangel-dialog').waitFor({ state: 'detached' });
      assert.equal(await page.locator('.mangel').count(), 1);
      assert.equal(await page.evaluate(() => document.activeElement === document.body), false, 'Fokus fällt nach «Mangel übernehmen» auf body');
      assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest('.item[data-id="A01"]'))), true, 'Fokus nicht in der Zeile der Position');
      await context.close();
    }

    // ==== (i) Reihenfolge der Tabulatortaste im Blatt, der Fokus verlässt das Blatt nie in die Seite dahinter
    {
      const { context, page } = await neueSeite(browser, { breite: 700, hoehe: 900, touch: false });
      await oeffneBlatt(page, baseUrl);
      await page.locator('#dlg-abbrechen').focus();
      const folge = [];
      for (let i = 0; i < 9; i++) {
        await page.keyboard.press('Tab');
        folge.push(await page.evaluate(() => { const a = document.activeElement; return a === document.body ? 'body' : `${a.closest('dialog.mangel-dialog') ? '' : 'AUSSERHALB:'}${a.id || a.getAttribute('name')}`; }));
      }
      assert.deepEqual(folge.slice(0, 7), ['dlg-ort', 'dlg-text', 'dlg_prio', 'dlg-frist', 'dlg-verantw', 'dlg-uebernehmen', 'dlg-uebernehmen-foto'], `Tab-Reihenfolge: ${folge}`);
      assert.ok(folge.every((x) => !x.startsWith('AUSSERHALB')), `Fokus verlässt das Blatt: ${folge}`);
      await page.locator('#dlg-abbrechen').focus();
      await page.keyboard.press('Shift+Tab');
      const zurueck = await page.evaluate(() => { const a = document.activeElement; return a === document.body ? 'body' : (a.closest('dialog.mangel-dialog') ? a.id : 'AUSSERHALB'); });
      assert.notEqual(zurueck, 'AUSSERHALB');
      await context.close();
    }

    // ==== (j) Erzwungene Farben: die gewählte Kachel bleibt erkennbar
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', forcedColors: 'active', hasTouch: true, isMobile: true });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await oeffneBlatt(page, baseUrl);
      await page.locator('.prio-kachel').nth(1).tap();
      const u = await page.locator('.prio-kachel').evaluateAll((l) => l.map((e) => getComputedStyle(e).outlineStyle));
      assert.deepEqual(u, ['none', 'solid', 'none'], `Gewählte Kachel bei erzwungenen Farben: ${u}`);
      await context.close();
    }

    // ==== (k) Verlassen des Protokolls schliesst ein offenes Blatt (Zurück-Wischen auf dem iPhone)
    {
      const { context, page } = await neueSeite(browser);
      await oeffneBlatt(page, baseUrl);
      await page.evaluate(() => { location.hash = '#protokolle'; });
      await page.locator('.liste-seite').waitFor();
      assert.equal(await page.locator('dialog.mangel-dialog').count(), 0, 'Blatt steht über der Liste');
      assert.equal(await page.locator('.mangel').count(), 0);
      await context.close();
    }

    // ==== (l) Eigene Position mit sehr langem Wort: der Inhalt rollt nicht seitwärts
    for (const breite of [320, 390, 700]) {
      const { context, page } = await neueSeite(browser, { breite, hoehe: 800 });
      await page.goto(baseUrl);
      const id = await page.evaluate(async () => { const { createDb } = await import('./js/db.js'); const fx = await import('./tests/fixtures/beispiel.js'); const db = createDb(); const p = fx.leeresProtokoll(new Date(2026, 11, 17, 9, 30)); await db.speichere(p); db.schliesse(); return p.id; });
      await page.goto(`${baseUrl}#protokoll/${id}`);
      await page.locator('#standdaten').waitFor();
      const g = page.locator('.gewerk[data-code="C"]');
      await g.locator('h3 .titel').click();
      await g.getByRole('button', { name: '+ Position' }).click();
      await g.getByPlaceholder('Eigene Position beschreiben').fill('Spezialvitrine'.repeat(9));
      await g.locator('.item.extra label', { hasText: 'Mangel' }).click();
      await page.locator('dialog.mangel-dialog[open]').waitFor();
      const m = await page.locator('.dialog-inhalt').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
      assert.ok(m.sw <= m.cw, `Inhalt rollt seitwärts bei ${breite} px: ${m.sw} > ${m.cw}`);
      await context.close();
    }

    // ==== (m) Handy quer unter 600 px mit Tastatur: die Knöpfe stehen nebeneinander und bleiben im Blatt
    {
      const { context, page } = await neueSeite(browser, { breite: 568, hoehe: 320 });
      await page.addInitScript(vvNachbau);
      await oeffneBlatt(page, baseUrl);
      await setzeVv(page, 320);
      await setzeVv(page, 120);
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
      const m = await page.evaluate(() => { const d = document.querySelector('dialog.mangel-dialog').getBoundingClientRect(); const k = document.querySelector('.mangel-dialog .knopfzeile').getBoundingClientRect(); const a = document.querySelector('#dlg-uebernehmen').getBoundingClientRect(); const b = document.querySelector('#dlg-uebernehmen-foto').getBoundingClientRect(); const i = document.querySelector('.dialog-inhalt').getBoundingClientRect(); const f = document.activeElement.getBoundingClientRect(); return { db: d.bottom, dt: d.top, kb: k.bottom, kt: k.top, nebeneinander: Math.abs(a.top - b.top) <= 1 && b.left > a.right, ih: i.height, ft: f.top, fb: f.bottom, it: i.top, ib: i.bottom }; });
      assert.ok(m.nebeneinander, 'Knöpfe im niedrigen Querformat nicht nebeneinander');
      assert.ok(m.kb <= m.db + 0.5 && m.db <= 120.5 && m.dt >= 0, `Knopfbereich ragt aus dem Blatt: ${JSON.stringify(m)}`);
      assert.ok(m.ih >= 40, `Inhalt nur ${m.ih} px hoch`);
      assert.ok(m.ft >= m.it - 0.5 && m.fb <= m.ib + 0.5, `Feld mit Fokus nicht im Blick: ${JSON.stringify(m)}`);
      await context.close();
    }

    // ==== (n) Sicherer Rand: nur am Blatt an der Fensterkante, nicht im mittigen Fenster und nicht über der Tastatur
    {
      const { context, page } = await neueSeite(browser);
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 0, right: 0, top: 47, bottom: 34 } });
      await page.addInitScript(vvNachbau);
      await oeffneBlatt(page, baseUrl);
      const pad = () => page.locator('.mangel-dialog .knopfzeile').evaluate((e) => getComputedStyle(e).paddingBottom);
      assert.equal(await pad(), '54px', 'Blatt am Handy: unten 20 px plus sicherer Rand 34 px');
      await setzeVv(page, 500);
      assert.equal(await pad(), '20px', 'über der Tastatur gibt es keinen sicheren Rand');
      await context.close();
    }
    {
      const { context, page } = await neueSeite(browser, { breite: 844, hoehe: 390 });
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 59, right: 59, top: 0, bottom: 21 } });
      await oeffneBlatt(page, baseUrl);
      const m = await page.evaluate(() => { const k = getComputedStyle(document.querySelector('.mangel-dialog .knopfzeile')); const i = getComputedStyle(document.querySelector('.dialog-inhalt')); return { kl: k.paddingLeft, kb: k.paddingBottom, il: i.paddingLeft, ir: i.paddingRight }; });
      assert.deepEqual(m, { kl: '20px', kb: '10px', il: '20px', ir: '20px' }, `mittiges Fenster mit sicherem Rand: ${JSON.stringify(m)}`);
      await context.close();
    }
    {
      const { context, page } = await neueSeite(browser, { breite: 568, hoehe: 320 });
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 44, right: 44, top: 0, bottom: 21 } });
      await oeffneBlatt(page, baseUrl);
      const m = await page.evaluate(() => { const k = getComputedStyle(document.querySelector('.mangel-dialog .knopfzeile')); const i = getComputedStyle(document.querySelector('.dialog-inhalt')); return { kl: k.paddingLeft, il: i.paddingLeft, ir: i.paddingRight }; });
      assert.deepEqual(m, { kl: '44px', il: '44px', ir: '44px' }, `Blatt quer unter 600 px: ${JSON.stringify(m)}`);
      await context.close();
    }
  },
};
