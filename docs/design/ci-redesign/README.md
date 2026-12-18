# CI-Redesign: Referenz-Screens

Stand 18.12.2026. Vorlage für die neue Oberfläche der App. Die Spezifikation dazu steht in `docs/superpowers/specs/2026-12-18-ci-redesign-design.md`.

## Inhalt

| Ordner | Inhalt |
|---|---|
| `screens/` | Sechs Screens, je als `.html` und `.png` |
| `assets/` | `logo-weiss.png` und `konturen.png`, die der App heute fehlen |

| Screen | Gerät | Grösse |
|---|---|---|
| `01-handy-meine-protokolle` | Handy | 390 × 844 |
| `02-handy-checkliste` | Handy | 390 × 844 |
| `03-handy-mangel-erfassen` | Handy | 390 × 844 |
| `04-handy-maengelliste` | Handy | 390 × 844 |
| `05-tablet-abnahme-unterschriften` | Tablet quer | 1180 × 820 |
| `06-laptop-meine-protokolle` | Laptop | fliessend, Bild bei 1440 × 900 |

## Ansehen

Die HTML-Dateien direkt im Browser öffnen, sie laden die Schriften aus `assets/fonts/` und brauchen kein Netz. Die vier Handy-Screens sind miteinander verlinkt (Liste, Checkliste, Mangel erfassen, Mängelliste).

## Regeln

- Die Screens sind Vorlage für die Gestaltung und kein App-Code. Markup nicht übernehmen, sondern die bestehenden Bausteine in `js/` und `css/` anpassen.
- Alle Masse stehen als Inline-Stil im Markup. Bei Widerspruch gilt für Masse der Screen, für Farben und Texte die Spezifikation.
- Beispieldaten sind erfunden. Einige Beschriftungen sind gekürzt, massgebend sind die Texte in `js/schema.js` (Spezifikation, Abschnitt 8).
- Der Ordner liegt unter `docs/` und kommt deshalb nicht in die Liste des Service Workers.
