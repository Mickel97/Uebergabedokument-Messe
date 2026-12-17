import test from 'node:test';
import assert from 'node:assert/strict';
import { describeError } from '../../js/errors.js';

test('Speicher voll wird verständlich gemeldet', () => {
  const e = new Error('x');
  e.name = 'QuotaExceededError';
  assert.equal(describeError(e), 'Speicher voll. Bitte Platz schaffen und erneut versuchen.');
});

test('verweigerter Zugriff wird gemeldet', () => {
  const e = new Error('x');
  e.name = 'NotAllowedError';
  assert.equal(describeError(e), 'Der Zugriff wurde nicht erlaubt.');
});

test('Abbruch durch den Nutzer wird als Abbruch gemeldet', () => {
  const e = new Error('x');
  e.name = 'AbortError';
  assert.equal(describeError(e), 'Abgebrochen.');
});

test('andere Fehler zeigen ihre Meldung', () => {
  assert.equal(describeError(new Error('Bild nicht lesbar')), 'Bild nicht lesbar');
});

test('null und Fehler ohne Meldung ergeben «Unbekannter Fehler»', () => {
  assert.equal(describeError(null), 'Unbekannter Fehler');
  assert.equal(describeError(new Error('')), 'Unbekannter Fehler');
});

test('nicht lesbares Bild wird verständlich gemeldet', () => {
  const e = new Error('The source image cannot be decoded.');
  e.name = 'EncodingError';
  assert.equal(describeError(e), 'Das Bild konnte nicht gelesen werden.');
});

test('neuere Datenbank als die App: verständlicher Hinweis zum Neustart', () => {
  const e = new Error('The requested version is less than the existing version.');
  e.name = 'VersionError';
  assert.equal(describeError(e), 'Die gespeicherten Daten stammen von einer neueren Version der App. Bitte die App ganz beenden und neu öffnen.');
});
