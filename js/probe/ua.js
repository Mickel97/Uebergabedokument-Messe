// Liest aus der Browserkennung, was sich daraus zuverlässig ablesen lässt.
// Seit iOS 26 friert Apple die OS-Version in der Kennung ein (z. B. 18_7 bei Safari 27.2).
// Verlässlich ist deshalb nur «Version/» (Safari), die OS-Version gilt nur «laut Kennung».

export function parseUserAgent(userAgent, maxTouchPoints = 0) {
  const istIOS = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  const safari = /Version\/(\d+(?:\.\d+)?)/.exec(userAgent);
  const os = /(?:iPhone|iPad|iPod).*? OS (\d+)[_.](\d+)/.exec(userAgent);
  return {
    istIOS,
    safariVersion: safari ? safari[1] : null,
    iosLautKennung: os ? `${os[1]}.${os[2]}` : null,
  };
}
