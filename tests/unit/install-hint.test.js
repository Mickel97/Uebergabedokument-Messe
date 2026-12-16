import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowInstallHint } from '../../js/install-hint.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const basis = { userAgent: IPHONE, maxTouchPoints: 5, standalone: false, dismissed: false };

test('iPhone im Browser, nicht abgelehnt: Hinweis wird gezeigt', () => {
  assert.equal(shouldShowInstallHint(basis), true);
});

test('installierte App: kein Hinweis', () => {
  assert.equal(shouldShowInstallHint({ ...basis, standalone: true }), false);
});

test('Hinweis wurde abgelehnt: kein Hinweis', () => {
  assert.equal(shouldShowInstallHint({ ...basis, dismissed: true }), false);
});

test('Android-Chrome: kein Hinweis, Android hat einen eigenen Installationsdialog', () => {
  assert.equal(shouldShowInstallHint({ ...basis, userAgent: ANDROID }), false);
});

test('iPadOS mit Desktop-Kennung und Touch: Hinweis wird gezeigt', () => {
  assert.equal(shouldShowInstallHint({ ...basis, userAgent: MAC_UA, maxTouchPoints: 5 }), true);
});

test('Desktop-Mac ohne Touch: kein Hinweis', () => {
  assert.equal(shouldShowInstallHint({ ...basis, userAgent: MAC_UA, maxTouchPoints: 0 }), false);
});
