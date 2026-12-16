// Zeigt auf iPhone und iPad den Hinweis zum Installieren, solange die App im Browser läuft.
// iOS bietet keinen Installationsdialog an.

export function shouldShowInstallHint({ userAgent, maxTouchPoints, standalone, dismissed }) {
  const istIOS =
    /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return istIOS && !standalone && !dismissed;
}
