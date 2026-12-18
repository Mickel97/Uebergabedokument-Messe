// Fussleiste im Protokoll: Welche Aktion steht je Abschnitt rechts (Spec 5.11).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fussAktion } from '../../js/form/rahmen-regeln.js';
import { ABSCHNITTE } from '../../js/schema.js';

test('fussAktion: Mängelliste bietet «Mangel», Unterschriften «Abschliessen», alle anderen «PDF»', () => {
  for (const a of ABSCHNITTE) {
    const erwartet = a.id === 'maengel' ? 'mangel' : a.id === 'unterschriften' ? 'abschliessen' : 'pdf';
    assert.equal(fussAktion(a.id, {}), erwartet, a.id);
  }
});

test('fussAktion: abgeschlossen oder nur lesbar gibt in jedem Abschnitt «PDF»', () => {
  for (const modus of [{ gesperrt: true }, { nurLesen: true }, { gesperrt: true, nurLesen: true }]) {
    for (const a of ABSCHNITTE) assert.equal(fussAktion(a.id, modus), 'pdf', `${a.id} ${JSON.stringify(modus)}`);
  }
});

test('fussAktion: unbekannter oder fehlender Abschnitt gibt «PDF»', () => {
  assert.equal(fussAktion('gibtsnicht', {}), 'pdf');
  assert.equal(fussAktion(undefined, {}), 'pdf');
  assert.equal(fussAktion('maengel'), 'mangel');
});

// ---- Aktueller Abschnitt beim Scrollen
import { aktuellerAbschnitt, tastaturVerdeckt } from '../../js/form/rahmen-regeln.js';

// Neun Abschnitte untereinander, jeder 200 px hoch, der erste beginnt bei 'start'
const tops = (start) => Array.from({ length: 9 }, (_, i) => start + i * 200);

test('aktuellerAbschnitt: ohne Treffer der erste, genau auf der Linie zählt, der letzte Treffer gewinnt', () => {
  assert.equal(aktuellerAbschnitt(tops(500), { linie: 100, hoehe: 800 }), 0);
  assert.equal(aktuellerAbschnitt(tops(100), { linie: 100, hoehe: 800 }), 0);
  assert.equal(aktuellerAbschnitt(tops(-250), { linie: 100, hoehe: 800 }), 1); // Tops -250, -50, 150: der zweite hat die Linie zuletzt überschritten
  assert.equal(aktuellerAbschnitt(tops(-1000), { linie: 100, hoehe: 800 }), 5); // Tops -1000 ... 600: der sechste (Top 0) ist der letzte über der Linie
  assert.equal(aktuellerAbschnitt(tops(-2000), { linie: 100, hoehe: 800 }), 8);
});

test('aktuellerAbschnitt: am Seitenende gewinnt der letzte Abschnitt, der im Fenster beginnt', () => {
  // Kurze Seite: alle Abschnitte stehen unter der Linie, der letzte beginnt aber im Fenster
  assert.equal(aktuellerAbschnitt(tops(150), { linie: 100, hoehe: 1800, amEnde: true }), 8);
  // Der letzte beginnt unter dem Fenster: der letzte sichtbare gilt
  assert.equal(aktuellerAbschnitt(tops(150), { linie: 100, hoehe: 900, amEnde: true }), 3); // Tops 150, 350, 550, 750 (< 900), 950
  // Ohne Seitenende bleibt es bei der Linie
  assert.equal(aktuellerAbschnitt(tops(150), { linie: 100, hoehe: 1800, amEnde: false }), 0);
});

test('aktuellerAbschnitt: mit Seitenende nie weiter vorne als mit der Linie', () => {
  assert.equal(aktuellerAbschnitt(tops(-1500), { linie: 100, hoehe: 800, amEnde: true }), 8);
});

test('aktuellerAbschnitt: leere Liste ergibt 0', () => {
  assert.equal(aktuellerAbschnitt([], { linie: 100, hoehe: 800 }), 0);
  assert.equal(aktuellerAbschnitt([], { linie: 100, hoehe: 800, amEnde: true }), 0);
});

// ---- Fussleiste und Tastatur
const gut = { coarse: true, textfeld: true, innenHoehe: 480, grundHoehe: 780, fehlerSichtbar: false };

test('tastaturVerdeckt: nur mit Textfeld, Touch, verkleinertem Fenster und ohne sichtbaren Fehler', () => {
  assert.equal(tastaturVerdeckt(gut), true);
  assert.equal(tastaturVerdeckt({ ...gut, coarse: false }), false);
  assert.equal(tastaturVerdeckt({ ...gut, textfeld: false }), false);
  assert.equal(tastaturVerdeckt({ ...gut, fehlerSichtbar: true }), false);
  assert.equal(tastaturVerdeckt({ ...gut, innenHoehe: 780 }), false); // iOS: das Fenster bleibt gleich hoch
});

test('tastaturVerdeckt: kleine Änderungen der Höhe (Adressleiste) zählen nicht, ab mehr als 120 px schon', () => {
  assert.equal(tastaturVerdeckt({ ...gut, innenHoehe: 700 }), false); // 80 px weniger
  assert.equal(tastaturVerdeckt({ ...gut, innenHoehe: 660 }), false); // genau 120 px weniger
  assert.equal(tastaturVerdeckt({ ...gut, innenHoehe: 659 }), true);
});

test('aktuellerAbschnitt: ein Abschnitt knapp unter der Leiste (Sprungziel mit Abstand) zählt als erreicht, wenn die Linie Luft hat', () => {
  // Leiste endet bei 100, das Ziel liegt nach dem Sprung 10 px darunter, die Linie 24 px darunter
  assert.equal(aktuellerAbschnitt(tops(-990), { linie: 124, hoehe: 800 }), 5); // Tops ... 0, 200: der Abschnitt bei 10 ist das Ziel
  assert.equal(aktuellerAbschnitt([-300, 110, 400], { linie: 124, hoehe: 800 }), 1);
  assert.equal(aktuellerAbschnitt([-300, 150, 400], { linie: 124, hoehe: 800 }), 0);
});
