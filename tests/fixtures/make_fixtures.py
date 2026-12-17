#!/usr/bin/env python3
"""Erzeugt tests/fixtures/exif6_4000x3000.jpg: rohe Pixel 4000 x 3000, EXIF-Orientierung 6 (90 Grad im Uhrzeigersinn).
Angezeigt ist das Bild also hochkant (3000 x 4000). Inhalt: Verlauf mit Formen, bewusst ohne Rauschen (kleine Datei).

Dazu tests/fixtures/fotos.js: drei kleine JPEG-Fotos für das PDF (Querformat 800 x 600, Hochformat 600 x 800,
Quadrat 600 x 600), je mit eigenem Muster und einer grossen Zahl, damit man auf gerenderten Seiten sieht, welches
Foto wo steht. Feste Zufallswerte, JPEG-Qualität 80."""
import base64
from io import BytesIO
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ORDNER = Path(__file__).resolve().parent
ZIEL = ORDNER / "exif6_4000x3000.jpg"
FOTOS_JS = ORDNER / "fotos.js"
SCHRIFT = ORDNER.parents[1] / "assets" / "fonts" / "Inter-700.ttf"


def main() -> None:
    bild = Image.new("RGB", (4000, 3000))
    zeichner = ImageDraw.Draw(bild)
    for x in range(0, 4000, 20):
        zeichner.rectangle([x, 0, x + 20, 3000], fill=(x * 255 // 4000, 80, 255 - x * 255 // 4000))
    for i in range(12):
        zeichner.ellipse([200 + i * 280, 400 + (i % 4) * 500, 600 + i * 280, 800 + (i % 4) * 500], outline=(255, 255, 255), width=24)
    zeichner.rectangle([0, 0, 600, 300], fill=(16, 16, 17))  # Markierung oben links in den rohen Pixeln
    exif = Image.Exif()
    exif[0x0112] = 6
    bild.save(ZIEL, "JPEG", quality=70, exif=exif)
    print(f"{ZIEL.name}: {ZIEL.stat().st_size // 1024} KB")


# Querformat: Streifen, Hochformat: Schachbrett, Quadrat: Ringe. Rauschen, damit die Dateien wie Fotos rund 100 KB haben.
FOTOS = [(1, 800, 600, (80, 54, 137)), (2, 600, 800, (179, 158, 137)), (3, 600, 600, (16, 16, 17))]


def foto(nummer: int, breite: int, hoehe: int, farbe: tuple) -> bytes:
    zufall = random.Random(4711 + nummer)
    bild = Image.new("RGB", (breite, hoehe), (231, 230, 230))
    zeichner = ImageDraw.Draw(bild)
    if nummer == 1:
        for x in range(0, breite, 50):
            zeichner.rectangle([x, 0, x + 24, hoehe], fill=farbe)
    elif nummer == 2:
        for y in range(0, hoehe, 75):
            for x in range(0, breite, 75):
                if (x // 75 + y // 75) % 2 == 0:
                    zeichner.rectangle([x, y, x + 74, y + 74], fill=farbe)
    else:
        for r in range(280, 0, -40):
            zeichner.ellipse([300 - r, 300 - r, 300 + r, 300 + r], outline=farbe, width=14)
    # Rauschen in festen Zufallswerten
    pixel = bild.load()
    for _ in range(breite * hoehe // 6):
        x, y = zufall.randrange(breite), zufall.randrange(hoehe)
        r, g, b = pixel[x, y]
        d = zufall.randint(-40, 40)
        pixel[x, y] = (max(0, min(255, r + d)), max(0, min(255, g + d)), max(0, min(255, b + d)))
    # Rahmen und grosse Zahl in der Mitte auf weissem Feld
    zeichner.rectangle([0, 0, breite - 1, hoehe - 1], outline=(16, 16, 17), width=8)
    schrift = ImageFont.truetype(str(SCHRIFT), 260)
    text = str(nummer)
    links, oben, rechts, unten = zeichner.textbbox((0, 0), text, font=schrift)
    w, h = rechts - links, unten - oben
    x0, y0 = (breite - w) // 2 - links, (hoehe - h) // 2 - oben
    zeichner.rectangle([x0 + links - 30, y0 + oben - 30, x0 + rechts + 30, y0 + unten + 30], fill=(255, 255, 255), outline=(16, 16, 17), width=6)
    zeichner.text((x0, y0), text, font=schrift, fill=(16, 16, 17))
    puffer = BytesIO()
    bild.save(puffer, "JPEG", quality=80)
    return puffer.getvalue()


def fotos_js() -> None:
    zeilen = [
        "// Erzeugt von tests/fixtures/make_fixtures.py, nicht von Hand ändern. Drei JPEG-Fotos für PDF-Tests:",
        "// 1 Querformat 800 x 600 (Streifen), 2 Hochformat 600 x 800 (Schachbrett), 3 Quadrat 600 x 600 (Ringe).",
        "const b64 = (s) => (typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(s, 'base64')) : Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));",
        "",
        "export const FOTO_MASSE = [",
    ]
    daten = []
    for nummer, breite, hoehe, farbe in FOTOS:
        roh = foto(nummer, breite, hoehe, farbe)
        zeilen.append(f"  {{ breite: {breite}, hoehe: {hoehe}, bytes: {len(roh)} }},")
        daten.append(base64.b64encode(roh).decode("ascii"))
        print(f"Foto {nummer}: {breite} x {hoehe}, {len(roh) // 1024} KB")
    zeilen.append("];")
    zeilen.append("")
    zeilen.append("export const FOTO_JPEGS = [")
    zeilen += [f"  b64('{d}')," for d in daten]
    zeilen.append("];")
    zeilen.append(HILFEN_JS)
    FOTOS_JS.write_text("\n".join(zeilen) + "\n", encoding="utf-8")


HILFEN_JS = r"""
// Foto Nummer n (ab 1) ist Bild (n - 1) % 3 mit einem JPEG-Kommentar «Foto n» direkt nach dem Dateianfang. So hat
// jedes Foto eigene Bytes (gleiche Bytes legt pdfmake nur einmal ab), die Bilddaten selbst bleiben gleich.
export const fotoMasse = (n) => FOTO_MASSE[(n - 1) % FOTO_MASSE.length];

export function fotoBytes(n) {
  const roh = FOTO_JPEGS[(n - 1) % FOTO_JPEGS.length];
  const kommentar = new TextEncoder().encode(`Foto ${n}`);
  const segment = [0xFF, 0xFE, 0, kommentar.length + 2, ...kommentar];
  const aus = new Uint8Array(roh.length + segment.length);
  aus.set(roh.subarray(0, 2));
  aus.set(segment, 2);
  aus.set(roh.subarray(2), 2 + segment.length);
  return aus;
}

export function fotoDatenUrl(n) {
  const daten = fotoBytes(n);
  if (typeof Buffer !== 'undefined') return `data:image/jpeg;base64,${Buffer.from(daten).toString('base64')}`;
  let binaer = '';
  for (let i = 0; i < daten.length; i += 0x8000) binaer += String.fromCharCode.apply(null, daten.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(binaer)}`;
}

// Foto-ID der Beispielprotokolle: «foto-n»
export const fotoNummer = (id) => Number(/^foto-(\d+)$/.exec(id)?.[1] ?? NaN);"""


if __name__ == "__main__":
    main()
    fotos_js()
