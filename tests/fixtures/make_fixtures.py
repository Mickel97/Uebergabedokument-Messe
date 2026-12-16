#!/usr/bin/env python3
"""Erzeugt tests/fixtures/exif6_4000x3000.jpg: rohe Pixel 4000 x 3000, EXIF-Orientierung 6 (90 Grad im Uhrzeigersinn).
Angezeigt ist das Bild also hochkant (3000 x 4000). Inhalt: Verlauf mit Formen, bewusst ohne Rauschen (kleine Datei)."""
from pathlib import Path

from PIL import Image, ImageDraw

ZIEL = Path(__file__).resolve().parent / "exif6_4000x3000.jpg"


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


if __name__ == "__main__":
    main()
