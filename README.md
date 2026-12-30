# Rezeptkarten Studio (8 × 12 cm Querformat)

100 % statische Web-App (kein Server nötig) für einheitliche Rezeptkarten im Format **8 × 12 cm Querformat** auf weissem Druckhintergrund – perfekt für **GitHub Pages**.

## Funktionen
- **Vorderseite (120 × 80 mm):** Rezeptfoto (Upload, Drag & Drop, Strg+V, URL + Zoom/Ausschnitt), Titel, Portionen und Zutatenliste mit rechtsbündigen Mengenangaben & Gruppentrennlinien (`---`).
- **Rückseite (120 × 80 mm):** Titel, Zutatenliste **ohne Mengenangaben** (automatisch von der Vorderseite synchronisiert oder manuell anpassbar), nummerierte Zubereitungsschritte und optionales Tipp-Banner.
- **Druck & Export:**
  - **300 DPI PNG** (`1417 × 945 px`) für Vorder- & Rückseite
  - **Drucken / PDF:** Einzelkarte 8 × 12 cm (2 Seiten), A4 Hochformat (Vorder- & Rückseite auf 1 Blatt) oder A4 Querformat 2×2 Duplexdruck-Bogen mit Schnittmarken
- **Import ganz ohne Server:**
  1. **Query-Parameter / AI-Workflow** (z. B. via ChatGPT oder Antigravity)
  2. **1-Klick Browser-Bookmarklet** (liest `schema.org/Recipe` direkt auf Fooby, Swissmilk, Betty Bossi, Migusto, Chefkoch usw. ohne CORS-Sperre aus und öffnet die App vorausgefüllt)
  3. **Text / HTML einfügen**

## Query-Parameter Format

Rezepte können direkt über `?` (Query-String) oder `#` (Hash, für sehr lange Rezepte) übergeben werden:

```
https://<user>.github.io/<repo>/?title=Älplermagronen&servings=für%206%20Personen&ingredients=3|Zwiebeln;600%20g|fest%20kochende%20Kartoffeln;---;7.5%20dl|Gemüsebouillon&steps=Schritt%201||Schritt%202||Schritt%203&tip=Dazu%20passt:%20Apfelmus.
```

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

## GitHub Pages aktivieren
1. Repository auf GitHub pushen (nur `index.html` nötig!).
2. Unter **Settings → Pages → Build and deployment**: Source auf **Deploy from a branch**, Branch `main` / `/ (root)` wählen.
