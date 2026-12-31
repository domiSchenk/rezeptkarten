# Rezeptkarten Studio (12 × 8 cm Querformat)

100 % statische Web-App (kein Server nötig) für einheitliche Rezeptkarten im Format **12 × 8 cm Querformat** auf weissem Druckhintergrund – perfekt für **GitHub Pages**.

Live-App: **https://domischenk.github.io/rezeptkarten/**

## Funktionen
- **Vorderseite (120 × 80 mm):** Rezeptfoto (Upload, Drag & Drop, Strg+V, URL – **direkt in der Vorschau verschiebbar & per Mausrad zoombar**), Titel, Portionen und rahmenlose Zutatenliste mit rechtsbündigen Mengenangaben & Gruppentrennlinien (`---`).
- **Rückseite (120 × 80 mm):** Cleanes Layout ohne Rezepttitel – links die Zutatenliste **ohne Mengenangaben** (automatisch von der Vorderseite synchronisiert oder manuell anpassbar), rechts die nummerierte Zubereitung und das optionale Tipp-Banner.
- **Markdown-Rezepte im Repo (`recipes/*.md`):**
  - Exportiere jedes Rezept über **«Export (.md / PNG)»** als Markdown-Datei (`.md`, optional inkl. `.jpg`-Foto).
  - Lege die `.md`-Datei im Ordner `recipes/` (und das Bild unter `recipes/images/`) ab und pushe ins Repo – die App lädt neue `.md`-Rezepte automatisch unter **«3. Rezepte»** und im Druckdialog!
- **Druck & Export:**
  - **300 DPI PNG** (`1417 × 945 px`) für Vorder- & Rückseite
  - **Drucken / PDF:** Einzelkarte 12 × 8 cm (2 Seiten), A4 Hochformat (Vorder- & Rückseite auf 1 Blatt), **A4 Hochformat 1×3 Duplexdruck (3 wählbare Rezepte)**, **A4 Querformat 2×2 Duplexdruck (4 wählbare Rezepte)** sowie ein **toner-/tintensparender 4-Karten-Duplex-Testdruck (nur Umrisse mit Zahlen 1–4)** mit Live-Reihenfolge-Vorschau und Schnittmarken.
- **Interaktiver Kochmodus:** Ablenkungsfreie Küchenansicht mit **Screen Wake Lock** (Display bleibt wach), Live-Portionenrechner, abhakbaren Zutaten, Schritt-für-Schritt-Fokus und **automatisch erkannten 1-Klick-Küchentimern** aus den Zubereitungsschritten (inkl. Signalton).
- **Smarte Multi-Rezept-Einkaufsliste:** Mehrere Rezepte mit eigener Portionszahl kombinieren – gleiche Zutaten & Schweizer Einheiten (`g`/`kg`, `ml`/`dl`/`l`, `EL`/`TL`, Stück) werden automatisch zusammengerechnet, nach Supermarkt-Abteilungen sortiert, lokal gespeichert und per 1-Klick kopiert oder geteilt.
- **Import ganz ohne Server:**
  1. **AI-Prompt & Query-Link** (für ChatGPT / Antigravity)
  2. **1-Klick Browser-Bookmarklet** (liest `schema.org/Recipe` direkt auf Fooby, Swissmilk, Betty Bossi, Migusto, Chefkoch usw. – **inkl. automatischer Erkennung & Umrechnung geänderter Portionen!**)
  3. **Text / Markdown / HTML einfügen**

## Markdown-Format (`recipes/<name>.md`)

```markdown
---
title: Älplermagronen
servings: für 6 Personen
image: recipes/images/aelplermagronen.jpg
photoZoom: 108
photoX: 50
photoY: 52
tip: Dazu passt: Apfelmus.
---

## Zutaten
- 3 | Zwiebeln
- 600 g | fest kochende Kartoffeln
---
- 7.5 dl | Gemüsebouillon

## Zubereitung
1. Zwiebeln und Kartoffeln schneiden und anbraten.
2. Bouillon aufkochen und alles weich garen.
```

## Query-Parameter Format

Rezepte können direkt über `?` (Query-String) oder `#` (Hash, für sehr lange Rezepte) übergeben werden:

| Parameter | Aliase | Format |
|---|---|---|
| `title` | `titel`, `name` | Rezeptname |
| `servings` | `portionen`, `personen` | z. B. `für 4 Personen` |
| `ingredients` | `zutaten` | Mit `;` getrennt, `Menge\|Zutat` (oder frei `600 g Kartoffeln`), `---` für Trennlinie |
| `backIngredients` | `zutaten_rueckseite` | Optional: eigene Zutatenliste ohne Mengen für Rückseite (`;`-getrennt) |
| `steps` | `anleitung`, `zubereitung` | Mit `\|\|` getrennt |
| `tip` | `tipp` | Optionaler Tipp |
| `image` | `bild`, `img` | Optionale Bild-URL |
| `recipe` | `data` | Optional: URL-encodiertes JSON-Objekt |
