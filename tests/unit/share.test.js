import test from 'node:test';
import assert from 'node:assert/strict';
import { mailtoUrl, probeMail, shareOrDownload } from '../../js/probe/share.js';

const datei = { name: 'probe.pdf', type: 'application/pdf' };

function fehler(name) {
  const e = new Error(name);
  e.name = name;
  return e;
}

function aufbau(nav) {
  const heruntergeladen = [];
  const geteilt = [];
  const deps = {
    file: datei,
    title: 'Titel',
    text: 'Text',
    nav,
    download: (f) => heruntergeladen.push(f),
  };
  return { deps, heruntergeladen, geteilt };
}

test('(a) ohne canShare wird heruntergeladen', async () => {
  const { deps, heruntergeladen } = aufbau({});
  assert.equal(await shareOrDownload(deps), 'downloaded');
  assert.deepEqual(heruntergeladen, [datei]);
});

test('(a) canShare liefert false: herunterladen, share wird nicht aufgerufen', async () => {
  let aufgerufen = false;
  const { deps, heruntergeladen } = aufbau({ canShare: () => false, share: async () => { aufgerufen = true; } });
  assert.equal(await shareOrDownload(deps), 'downloaded');
  assert.equal(aufgerufen, false);
  assert.equal(heruntergeladen.length, 1);
});

test('(b) share löst auf: geteilt, mit Datei, Titel und Text', async () => {
  let daten = null;
  const { deps, heruntergeladen } = aufbau({ canShare: () => true, share: async (d) => { daten = d; } });
  assert.equal(await shareOrDownload(deps), 'shared');
  assert.deepEqual(daten, { files: [datei], title: 'Titel', text: 'Text' });
  assert.equal(heruntergeladen.length, 0);
});

test('(c) AbortError ist ein Abbruch, kein Download', async () => {
  const { deps, heruntergeladen } = aufbau({ canShare: () => true, share: async () => { throw fehler('AbortError'); } });
  assert.equal(await shareOrDownload(deps), 'cancelled');
  assert.equal(heruntergeladen.length, 0);
});

test('(e) InvalidStateError (Teilen läuft bereits) ist ein Abbruch, kein Download', async () => {
  const { deps, heruntergeladen } = aufbau({ canShare: () => true, share: async () => { throw fehler('InvalidStateError'); } });
  assert.equal(await shareOrDownload(deps), 'cancelled');
  assert.equal(heruntergeladen.length, 0);
});

test('(d) NotAllowedError führt zum Download', async () => {
  const { deps, heruntergeladen } = aufbau({ canShare: () => true, share: async () => { throw fehler('NotAllowedError'); } });
  assert.equal(await shareOrDownload(deps), 'downloaded');
  assert.equal(heruntergeladen.length, 1);
});

test('canShare wirft: Download statt Absturz', async () => {
  const { deps, heruntergeladen } = aufbau({ canShare: () => { throw new TypeError('kaputt'); }, share: async () => {} });
  assert.equal(await shareOrDownload(deps), 'downloaded');
  assert.equal(heruntergeladen.length, 1);
});

test('Mailtext in Sie-Form mit Notfallnummer, mailto kodiert Umlaute', () => {
  const m = probeMail();
  assert.match(m.subject, /^Standübergabeprotokoll /);
  assert.match(m.body, /^Guten Tag/);
  assert.match(m.body, /erreichen Sie uns unter \+41/);
  assert.match(m.body, /Freundliche Grüsse/);
  const url = mailtoUrl('kunde@example.com', m.subject, m.body);
  assert.ok(url.startsWith('mailto:kunde%40example.com?subject='));
  assert.ok(!/[ äöü\n]/.test(url));
  assert.equal(decodeURIComponent(url.split('&body=')[1]), m.body);
});
