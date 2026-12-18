// Unterschriftenfeld: Zeichnen mit Finger, Stift oder Maus auf einem Canvas (Pointer Events).
//
// Die Zeichnung liegt als Modell vor (geladenes Bild plus Striche in einem festen Bezugsrahmen)
// und wird bei jeder Grössenänderung neu auf das Canvas gebracht, zentriert eingepasst und
// unverzerrt. Dadurch geht beim Drehen des Geräts nichts verloren, auch nicht bei mehrfachem Drehen.
//
// Das Modul greift beim Laden weder auf DOM noch auf window zu, damit skaliere und einpassen
// in Node testbar sind.

const FARBE = '#101011';
const BREITE_CSS = 2;

// Pixelgrösse des Canvas für eine CSS-Grösse und einen devicePixelRatio, gerundet, mindestens 1.
export function skaliere(cssBreite, cssHoehe, dpr) {
  const f = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  return {
    breite: Math.max(1, Math.round(cssBreite * f)),
    hoehe: Math.max(1, Math.round(cssHoehe * f)),
  };
}

// Passt eine Fläche quellBreite mal quellHoehe unverzerrt und zentriert in die Zielfläche ein.
// Ergebnis: Faktor und Versatz, Zielpunkt = Versatz + Quellpunkt * Faktor.
export function einpassen(quellBreite, quellHoehe, zielBreite, zielHoehe) {
  if (!(quellBreite > 0 && quellHoehe > 0)) return { faktor: 1, x: 0, y: 0 };
  const faktor = Math.min(zielBreite / quellBreite, zielHoehe / quellHoehe);
  return {
    faktor,
    x: (zielBreite - quellBreite * faktor) / 2,
    y: (zielHoehe - quellHoehe * faktor) / 2,
  };
}

function bildLaden(dataUrl) {
  return new Promise((resolve, reject) => {
    const bild = new Image();
    bild.onload = () => (bild.naturalWidth > 0 ? resolve(bild) : reject(new Error('Unterschrift ist leer oder beschädigt')));
    bild.onerror = () => reject(new Error('Unterschrift konnte nicht geladen werden'));
    bild.src = dataUrl;
  });
}

export function createSignaturePad(canvas, opts = {}) {
  const onChange = typeof opts.onChange === 'function' ? opts.onChange : () => {};
  const onLaden = typeof opts.onLaden === 'function' ? opts.onLaden : () => {}; // load() ist durch: der Zustand «leer» kann sich geändert haben, ohne dass onChange kam
  const ctx = canvas.getContext('2d');

  // Modell: Bezugsrahmen, geladenes Bild (füllt den Rahmen), Striche in Rahmenkoordinaten
  let rahmen = null; // { w, h }
  let basis = null; // Bild aus load()
  let striche = []; // { breite, punkte: [x0, y0, x1, y1, ...] }
  let aktiv = null; // { id, typ, strich }
  let gesperrt = false;
  let ladeLauf = 0;
  let css = { w: 0, h: 0 };
  let px = { w: canvas.width, h: canvas.height };

  canvas.style.touchAction = 'none';
  canvas.style.userSelect = 'none';
  canvas.style.webkitUserSelect = 'none';
  canvas.style.webkitTouchCallout = 'none';

  function abbildung() {
    const e = einpassen(rahmen.w, rahmen.h, css.w, css.h);
    return { k: e.faktor, ox: e.x, oy: e.y, sx: px.w / css.w, sy: px.h / css.h };
  }

  function stil() {
    ctx.strokeStyle = FARBE;
    ctx.fillStyle = FARBE;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  function strichZeichnen(s, ab = 0) {
    const p = s.punkte;
    ctx.lineWidth = s.breite;
    if (p.length === 2) {
      // Einzelner Punkt: als Kreis, weil Linien der Länge null nicht überall gezeichnet werden
      ctx.beginPath();
      ctx.arc(p[0], p[1], s.breite / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const start = Math.max(0, ab - 2);
    ctx.beginPath();
    ctx.moveTo(p[start], p[start + 1]);
    for (let i = start + 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke();
  }

  function allesZeichnen() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!rahmen || !(css.w > 0 && css.h > 0)) return;
    const a = abbildung();
    ctx.setTransform(a.k * a.sx, 0, 0, a.k * a.sy, a.ox * a.sx, a.oy * a.sy);
    stil();
    if (basis) ctx.drawImage(basis, 0, 0, rahmen.w, rahmen.h);
    for (const s of striche) strichZeichnen(s);
  }

  // Liest die CSS-Grösse und passt die Pixelgrösse an. Ein ausgeblendetes Feld (Grösse 0)
  // behält Grösse und Inhalt, damit toDataURL auch dann die Unterschrift liefert.
  function messen() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!(w > 0 && h > 0)) return;
    const ziel = skaliere(w, h, globalThis.devicePixelRatio);
    if (w === css.w && h === css.h && ziel.breite === px.w && ziel.hoehe === px.h) return;
    css = { w, h };
    px = { w: ziel.breite, h: ziel.hoehe };
    canvas.width = px.w;
    canvas.height = px.h;
    allesZeichnen();
  }

  // Zeigerposition in Rahmenkoordinaten (berücksichtigt Rahmenlinie und CSS-Transformationen)
  function position(e) {
    const r = canvas.getBoundingClientRect();
    const fx = r.width > 0 ? canvas.offsetWidth / r.width : 1;
    const fy = r.height > 0 ? canvas.offsetHeight / r.height : 1;
    const x = (e.clientX - r.left) * fx - canvas.clientLeft;
    const y = (e.clientY - r.top) * fy - canvas.clientTop;
    const a = abbildung();
    return [(x - a.ox) / a.k, (y - a.oy) / a.k];
  }

  function fangen(id) {
    try {
      canvas.setPointerCapture(id);
    } catch {
      /* Zeiger existiert nicht mehr (oder synthetisches Ereignis): ohne Capture weiterzeichnen */
    }
  }

  function freigeben(id) {
    try {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    } catch {
      /* nichts zu tun */
    }
  }

  function beenden() {
    if (!aktiv) return;
    freigeben(aktiv.id);
    aktiv = null;
    onChange(api.toDataURL());
  }

  function unten(e) {
    if (gesperrt) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (aktiv) {
      // Nur ein Zeiger zeichnet. Ausnahme: setzt der Stift auf, während ein Finger zeichnet,
      // war der Finger der Handballen. Sein Strich wird verworfen, der Stift übernimmt.
      if (!(e.pointerType === 'pen' && aktiv.typ === 'touch')) return;
      striche = striche.filter((s) => s !== aktiv.strich);
      freigeben(aktiv.id);
      aktiv = null;
      allesZeichnen();
    }
    messen();
    if (!(css.w > 0 && css.h > 0)) return;
    if (!rahmen) rahmen = { w: css.w, h: css.h };
    const a = abbildung();
    const strich = { breite: BREITE_CSS / a.k, punkte: position(e) };
    striche.push(strich);
    aktiv = { id: e.pointerId, typ: e.pointerType, strich };
    fangen(e.pointerId);
    ctx.setTransform(a.k * a.sx, 0, 0, a.k * a.sy, a.ox * a.sx, a.oy * a.sy);
    stil();
    strichZeichnen(strich);
  }

  function bewegt(e) {
    if (!aktiv || e.pointerId !== aktiv.id) return;
    const liste = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    const ereignisse = liste && liste.length ? liste : [e];
    const p = aktiv.strich.punkte;
    const ab = p.length;
    for (const ev of ereignisse) {
      const [x, y] = position(ev);
      if (x === p[p.length - 2] && y === p[p.length - 1]) continue;
      p.push(x, y);
    }
    if (p.length > ab) strichZeichnen(aktiv.strich, ab);
  }

  function oben(e) {
    if (aktiv && e.pointerId === aktiv.id) beenden();
  }

  canvas.addEventListener('pointerdown', unten);
  canvas.addEventListener('pointermove', bewegt);
  canvas.addEventListener('pointerup', oben);
  canvas.addEventListener('pointercancel', oben);
  canvas.addEventListener('lostpointercapture', oben);

  let beobachter = null;
  if (typeof ResizeObserver === 'function') {
    beobachter = new ResizeObserver(() => messen());
    beobachter.observe(canvas);
  }
  // Fenster, Drehen und Zoomen (devicePixelRatio ändert sich ohne ResizeObserver-Meldung)
  globalThis.addEventListener('resize', messen);
  globalThis.addEventListener('orientationchange', messen);
  messen();

  const api = {
    async load(dataUrl) {
      const lauf = ++ladeLauf;
      if (!dataUrl) {
        rahmen = null;
        basis = null;
        striche = [];
        aktiv = null;
        allesZeichnen();
        onLaden();
        return;
      }
      const bild = await bildLaden(dataUrl);
      if (lauf !== ladeLauf) return;
      rahmen = { w: bild.naturalWidth, h: bild.naturalHeight };
      basis = bild;
      striche = [];
      aktiv = null;
      messen();
      allesZeichnen();
      onLaden();
    },

    clear() {
      ladeLauf++;
      if (aktiv) freigeben(aktiv.id);
      rahmen = null;
      basis = null;
      striche = [];
      aktiv = null;
      allesZeichnen();
      onChange(null);
    },

    toDataURL() {
      return api.istLeer() ? null : canvas.toDataURL('image/png');
    },

    istLeer() {
      return !basis && striche.length === 0;
    },

    setzeSchreibschutz(an) {
      gesperrt = !!an;
      if (gesperrt) beenden();
      // Gesperrt darf man über die Unterschrift hinweg scrollen
      canvas.style.touchAction = gesperrt ? 'auto' : 'none';
    },

    // Zusatz: Beobachter und Fenster-Ereignisse lösen, wenn das Feld aus der Seite entfernt wird
    zerstoere() {
      if (beobachter) beobachter.disconnect();
      globalThis.removeEventListener('resize', messen);
      globalThis.removeEventListener('orientationchange', messen);
      canvas.removeEventListener('pointerdown', unten);
      canvas.removeEventListener('pointermove', bewegt);
      canvas.removeEventListener('pointerup', oben);
      canvas.removeEventListener('pointercancel', oben);
      canvas.removeEventListener('lostpointercapture', oben);
    },
  };
  return api;
}
