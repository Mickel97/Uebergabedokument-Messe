import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUserAgent } from '../../js/probe/ua.js';

// Echte Kennung eines iPhone 11 mit iOS 27: Safari 27.2, die OS-Version in der Kennung ist eingefroren (18_7)
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

test('iPhone: Safari-Version aus «Version/», OS-Version nur laut Kennung', () => {
  assert.deepEqual(parseUserAgent(IPHONE, 5), { istIOS: true, safariVersion: '27.2', iosLautKennung: '18.7' });
});

test('iPad mit Desktop-Kennung: iOS erkannt, keine OS-Version in der Kennung', () => {
  assert.deepEqual(parseUserAgent(MAC, 5), { istIOS: true, safariVersion: '18.5', iosLautKennung: null });
});

test('Mac ohne Touch ist kein iOS', () => {
  assert.deepEqual(parseUserAgent(MAC, 0), { istIOS: false, safariVersion: '18.5', iosLautKennung: null });
});

test('Android-Chrome: weder iOS noch Safari', () => {
  assert.deepEqual(parseUserAgent(ANDROID, 5), { istIOS: false, safariVersion: null, iosLautKennung: null });
});
