// ================= RELEASE NOTES (SINGLE SOURCE OF TRUTH FOR VERSION) =================
import { $ } from './state.js';

export const RELEASE_NOTES = [
  {
    version: 'v1.9.1',
    kind: 'Patch',
    title: 'Massen-Export als Repo-ZIP, Bookmarklet zuerst & Rückseiten-Reset',
    changes: [
      'Neuer Massen-Export als .zip (im Export- und Rezepte-Dialog): packt alle Rezepte als recipes/*.md, die dazugehörigen Bilder unter recipes/images/ sowie eine aktualisierte recipes/index.json direkt commit-fertig in ein Archiv.',
      'Im Import-Dialog wird jetzt das «1-Klick Bookmarklet» direkt als erster Tab angezeigt und aktiv hervorgehoben.',
      'Zutatenliste auf der Rückseite: neue Reset-Buttons («Auf automatisch zurücksetzen» sowie «Stand Automatisch laden» im manuellen Textfeld), um manuelle Änderungen mit einem Klick wieder auf den aktuellen Vorderseiten-Stand zurückzusetzen.'
    ]
  },
  {
    version: 'v1.9.0',
    kind: 'Minor',
    title: 'Kompakteres Header-Menü, Rezepte-Dialog & synchronisierte Tabs',
    changes: [
      '«Rezepte» (Repo-Rezepte & lokale Karten inkl. Suche, .md-Import & JSON-Backup) aus dem Editor in ein eigenes Modal im Header-Menü verschoben.',
      'Header platzsparend auf eine Zeile verschlankt: «Neues Rezept», «Import / AI-Link», «Teilen» und «Export (.md / PNG)» sind sauber im «Mehr»-Popover gebündelt (mobil weiterhin direkt im Hamburger-Menü).',
      'Vorschau-Ansicht und Editor-Tabs («Vorderseite» / «Rückseite») sind jetzt bidirektional synchronisiert – nur bei «Beide Seiten» bleibt der Sync pausiert.'
    ]
  },
  {
    version: 'v1.8.6',
    kind: 'Patch',
    title: 'URL beim Laden eines Rezepts & nach Import-Speichern zurücksetzen',
    changes: [
      'Beim Laden/Öffnen eines Rezepts (Repo, lokale Sammlung, Duplizieren, Neues Rezept, .md-/JSON-Datei oder Modal-Import) werden vorhandene Import-Query-Parameter bzw. der URL-Hash automatisch aus der Adresszeile entfernt.',
      'Auch beim Speichern eines per URL/Bookmarklet importierten Rezepts wird die URL auf die saubere App-Adresse zurückgesetzt, damit ein späterer Reload das gespeicherte oder neu geöffnete Rezept nicht überschreibt.'
    ]
  },
  {
    version: 'v1.8.5',
    kind: 'Patch',
    title: 'Weisser Fotorahmen auf Vorderseite an Rahmenstärke angepasst',
    changes: [
      'Der weisse Innenrahmen über dem Foto auf der Vorderseite hat jetzt exakt dieselbe Strichstärke (0.28 cqi) wie der beige Kartenrahmen rechts und auf der Rückseite – für einen nahtlosen Übergang in Vorschau, Druck und 300-DPI-PNG-Export.'
    ]
  },
  {
    version: 'v1.8.4',
    kind: 'Patch',
    title: 'Höherer Druckkontrast für Rahmen, Linien, Punkte & Zutaten-Box',
    changes: [
      'Kartenfarben für besseren Druckkontrast (auch auf kontrastschwachen Druckern) im warmen Editorial-Stil vertieft: Zutaten-Kopfzeile (#dac7ae), äusserer Rahmen vorne & hinten (#a69074, leicht kräftiger), Zutaten- & Spalten-Trennlinien (#9c8568), Schritt-Trennlinien (#a48e72) sowie Schritt-Kreise 1, 2, 3 und Zutaten-Punkte (#856a49, Punkte leicht vergrössert).',
      'Druck-Stylesheet (@media print) und 300-DPI-PNG-Export verwenden abgestimmte Linienbreiten, damit keine feinen Trennlinien beim Drucken verschluckt werden.'
    ]
  },
  {
    version: 'v1.8.3',
    kind: 'Patch',
    title: 'Swissmilk- & Schema.org-Microdata-Import behoben',
    changes: [
      '1-Klick-Bookmarklet und HTML-Import unterstützen jetzt neben JSON-LD auch Schema.org-Microdata (z. B. Swissmilk.ch) inkl. sauber getrennter Mengenspalten, Zutatengruppen-Trennlinien, Live-Portionen ohne Doppel-Umrechnung sowie hochauflösender, PNG-Export-kompatibler Rezeptfotos.',
      'Hinweis: Damit die Änderung im Browser-Bookmarklet aktiv wird, bitte den Button «📌 An Rezeptkarten senden» einmal neu in die Lesezeichenleiste ziehen (oder den kopierten Code im bestehenden Lesezeichen ersetzen).'
    ]
  },
  {
    version: 'v1.8.2',
    kind: 'Patch',
    title: 'Zeilenumbrüche in Zubereitungsschritten unterstützt',
    changes: [
      'Manuelle Zeilenumbrüche und Leerzeilen in den Zubereitungsschritten werden jetzt in der Live-Vorschau, beim Drucken, im 300-DPI-PNG-Export, im Markdown-Export/-Import sowie in geteilten Rezept-Links zuverlässig übernommen.'
    ]
  },
  {
    version: 'v1.8.1',
    kind: 'Patch',
    title: 'Einkaufsliste vereinfacht (Rezeptauswahl · einzigartige Zutaten ohne Mengen)',
    changes: [
      'Kochmodus entfernt für eine noch schlankere, fokussierte Oberfläche.',
      'Einkaufsliste vereinfacht: Rezepte direkt per Checkbox auswählen (inkl. «Alle» / «Keine») – alle Zutaten werden einmalig (unique) und ohne Mengenangaben aufgelistet, gruppiert nach Supermarkt-Abteilungen.'
    ]
  },
  {
    version: 'v1.8.0',
    kind: 'Minor',
    title: 'Interaktiver Kochmodus (mit Schritt-Timern) & Smarte Einkaufsliste',
    changes: [
      'Neuer Kochmodus direkt über der Vorschau: grosse, küchentaugliche Darstellung mit Bildschirm-Wachhaltefunktion (Screen Wake Lock), Live-Portionenrechner ohne die Karte zu überschreiben, abhakbaren Zutaten und Schritt-für-Schritt-Fokus.',
      'Automatische Küchentimer-Erkennung in den Zubereitungsschritten (z. B. «ca. 10 Min.», «15–20 Minuten», «1 Std. 30 Min.») mit 1-Klick-Start, parallelen Countdowns, Schnell-Timern und angenehmem Signalton.',
      'Neue Multi-Rezept-Einkaufsliste im Header und in «3. Rezepte»: kombiniert mehrere Rezepte mit individueller Portionswahl, rechnet gleiche Zutaten & Schweizer Einheiten (g/kg, ml/dl/l, EL/TL, Stück) automatisch zusammen, sortiert nach Supermarkt-Abteilungen und kopiert/teilt die Liste mit einem Klick.',
      'Schnellsuche unter «3. Rezepte» zum Filtern nach Rezeptname oder Zutaten.'
    ]
  },
  {
    version: 'v1.7.1',
    kind: 'Patch',
    title: 'iOS Safari Druckfix (exakt 2 Seiten & 120 × 80 mm Grösse)',
    changes: [
      'Behoben, dass iOS Safari / AirPrint im Querformat 2 leere Zusatzseiten (Seite 2 & 4) erzeugt und die Karten durch die starre 297-mm-Box auf ca. 91.6 % (110 × 73 mm) verkleinert hat.',
      'Druckbögen passen sich jetzt an die iOS-Druckränder an (`width: 100%`, `180 mm` Höhe im Querformat / `268 mm` im Hochformat), sodass die Karten bei 100 % wieder exakt `120 × 80 mm` gross gedruckt werden.',
      'Neuer optionaler Punkt «D · Kartengrösse korrigieren» im Drucker-Assistenten: gemessene Kartenbreite (mm) eingeben → automatische Skalierung (%) für beide Seiten.'
    ]
  },
  {
    version: 'v1.7.0',
    kind: 'Minor',
    title: 'Drucker-Assistent (180°-Drehung & mm-Versatz) + Mobile Modale',
    changes: [
      'Neuer 3-Schritte-Drucker-Assistent im Druckdialog: Testdruck 1–4 mit Achsen-Markierungen (← X− / X+ → und ↑ Y− / ↓ Y+) ausdrucken und direkt anhand des Ergebnisses kalibrieren.',
      'Unterstützt jetzt alle 4 Duplex-Spiegelungen (inkl. Diagonal), optionale 180°-Drehung der Rückseitenkarten sowie feinen mm-Versatz für lange Kante (X) und kurze Kante (Y) in 0.5-mm-Schritten.',
      'Die gespeicherte Drucker-Kalibrierung wird automatisch auf alle künftigen 4-Karten-Rezeptbögen angewendet.',
      'Horizontales Scrollen in allen Modalen (Drucken, Drucker-Assistent, Import, Export, Teilen, Release Notes) auf Mobilgeräten und iOS Safari vollständig behoben.'
    ]
  },
  {
    version: 'v1.6.0',
    kind: 'Minor',
    title: 'Safari-Update-Mechanismus & Cache-Busting',
    changes: [
      'Automatische Update-Prüfung über version.json beim Start und beim Zurückkehren in den Tab – bei neuen Versionen erscheint ein Update-Banner und ein Hinweis-Punkt an der Versionsanzeige.',
      'Im Release-Notes-Dialog gibt es neu «Nach Updates suchen» sowie «App frisch laden (Cache umgehen)», um in Safari (iOS & macOS) jederzeit zuverlässig die neueste Version ohne Datenverlust zu laden.',
      'Alle CSS-Dateien und ES-Module werden zentral über Versions-Parameter (?v=...) und eine Import Map geladen, damit Safari keine veralteten Skripte aus dem Cache mischt.'
    ]
  },
  {
    version: 'v1.5.0',
    kind: 'Minor',
    title: 'Toner-/tintensparender 4-Karten-Duplex-Testdruck (Umrisse 1–4)',
    changes: [
      'Neue Option «Testdruck · 4 Karten Duplexdruck (nur Umrisse 1–4)» direkt im Druckdialog.',
      'Druckt 4 Karten (2 × 2, exakt 120 × 80 mm) im A4-Querformat beidseitig nur mit dünnen Vektor-Umrissen und grossen Umriss-Zahlen 1–4 – ohne Farbflächen oder Fotos.',
      'Enthält «↑ OBEN»-Markierungen, symmetrische Ausrichtstriche, Seitenbeschriftung (Vorderseite/Rückseite) sowie die gewählte Duplex-Wendung zum schnellen Prüfen von Passgenauigkeit und Drehrichtung.'
    ]
  },
  {
    version: 'v1.4.0',
    kind: 'Minor',
    title: 'Aufgeräumte Code-Struktur & echtes Hamburger-Icon',
    changes: [
      'Stylesheets sauber getrennt in css/styles.css (App & Mobile), css/card.css (12 × 8 cm Karten) und css/print.css (Drucklayout).',
      'JavaScript in übersichtliche ES-Module unter js/ aufgeteilt (state, parser, markdown, scaler, card-renderer, canvas-export, print, bookmarklet, editor, releases, app).',
      'Auf dem Handy ziert den Menü-Button jetzt ein echter kleiner Hamburger statt drei Strichen.',
      'Weiterhin 100 % statisch ohne Build-Schritt – direkt lauffähig auf GitHub Pages.'
    ]
  },
  {
    version: 'v1.3.0',
    kind: 'Minor',
    title: 'Portionen- & Mengenumrechnung (z. B. Personen, 1 Brot, Stück)',
    changes: [
      'Neuer Anzahl-Stepper (− / Zahl / +) mit frei wählbarer Einheit (Vorschläge: Personen, Portionen, Brot, Stück, Blech, Form, Kuchen, Zopf, Gläser u. a. oder eigener Text).',
      'Automatische, verlustfreie Live-Umrechnung aller Zutatenmengen inkl. Brüche (½, ¼, ¾) und Bereiche (2–3 EL) beim Ändern der Anzahl (per Checkbox abschaltbar).',
      'Automatische Singular-/Plural-Anpassung (z. B. «1 Brot» ↔ «2 Brote», «für 1 Person» ↔ «für 4 Personen»).'
    ]
  },
  {
    version: 'v1.2.0',
    kind: 'Minor',
    title: 'Handy-Optimierung, Hamburger-Menü & Touch-Foto-Steuerung',
    changes: [
      'Auf dem Handy verschwinden die oberen Aktions-Buttons jetzt platzsparend hinter einem Hamburger-Menü mit Hamburger-Icon.',
      'Seiten-Zoomen (Pinch/Auto-Zoom bei Eingabefeldern) deaktiviert für ein ruhiges App-Gefühl auf dem Smartphone.',
      'Karten-Überschriften («Vorderseite» / «Foto · Titel · …» sowie «Rückseite» / «Zutaten …») werden auf schmalen Bildschirmen sauber untereinander dargestellt.',
      'Foto-Verschieben per Finger deutlich flüssiger (ohne DOM-Neuaufbau beim Ziehen) inkl. 2-Finger-Pinch-Zoom direkt auf dem Bild.'
    ]
  },
  {
    version: 'v1.1.2',
    kind: 'Patch',
    title: 'Fix für Textgrösse mit Tipp-Banner & einheitliche Rückseiten-Titel',
    changes: [
      'Fehler behoben, bei dem ein aktives Tipp-Banner die «Zubereitung»-Schritte stark verkleinert hat.',
      'Die Überschriften «Zutaten» und «Zubereitung» auf der Rückseite bleiben jetzt immer exakt gleich gross – nur der Text darunter passt sich bei langen Rezepten an.'
    ]
  },
  {
    version: 'v1.1.1',
    kind: 'Patch',
    title: 'Vollständiger Druck & automatische Anpassung für lange Rezepte',
    changes: [
      'Druckkarten werden vor dem Druck jetzt exakt im Format 120 × 80 mm ausgemessen, sodass auch lange Rezepte mit vielen Zutaten (z. B. Lasagne) vollständig und ohne Abschneiden gedruckt werden.',
      'Auf der Rückseite skalieren «Zutaten» und «Zubereitung» neu unabhängig voneinander, damit lange Zutatenlisten ganz hineinpassen, ohne die Schritte unnötig zu verkleinern.',
      'Direktes Drucken via Ctrl/Cmd+P befüllt den Druckbereich automatisch mit der aktuellen Karte.'
    ]
  },
  {
    version: 'v1.1.0',
    kind: 'Minor',
    title: 'Release Notes direkt über die Version',
    changes: [
      'Klick auf die Versions-Anzeige im Header öffnet jetzt das Release-Notes-Fenster mit allen Änderungen pro Version.',
      'Versionsnummer wird automatisch aus den Release Notes synchronisiert.'
    ]
  },
  {
    version: 'v1.0.3',
    kind: 'Patch',
    title: 'Einheitliche Linien & zentrierte Schritt-Zahlen',
    changes: [
      'Alle Zutaten- und Schritt-Trennlinien auf Vorder- und Rückseite (inkl. 300-DPI-PNG-Export) werden jetzt exakt gleich dick dargestellt.',
      'Die runden Schritt-Nummern (1, 2, 3, …) sind nun auch beim Editieren auf der rechten Seite mittig zentriert.'
    ]
  },
  {
    version: 'v1.0.2',
    kind: 'Patch',
    title: 'Hochauflösende Fotos von Migusto',
    changes: [
      'Das Bookmarklet lädt auf Migusto neu das scharfe 4:3-Hauptbild (1920w) statt des 300-px-Vorschaubilds.',
      'Ältere Migusto-Links und eingefügte Bild-URLs mit kleiner Auflösung werden in der App automatisch hochskaliert.'
    ]
  },
  {
    version: 'v1.0.1',
    kind: 'Patch',
    title: 'Portionen-Skalierung für Betty Bossi & Migusto',
    changes: [
      'Das Bookmarklet erkennt geänderte Personen-/Portionenzahlen auf Betty Bossi und Migusto zuverlässig und rechnet alle Zutatenmengen um.',
      'Erweiterte Mengenerkennung für Schweizer Einheiten (z. B. Zweiglein, Bund, Dose, Becher).'
    ]
  },
  {
    version: 'v1.0.0',
    kind: 'Release',
    title: 'Erster vollständiger Release (12 × 8 cm Querformat)',
    changes: [
      'Einheitliche 12 × 8 cm Rezeptkarten im Querformat mit weissem Druckhintergrund, Vorderseite (Foto & Zutaten) und Rückseite (Zutaten ohne Menge, Schritte, Tipp-Banner).',
      'Header mit «+ Neues Rezept», Versionsanzeige, «Teilen»-Dialog (Direkt-Link) und Foto-Übernahme von anderen Rezepten.',
      'Foto direkt per Ziehen verschieben & per Mausrad zoomen, Markdown-Export/-Import für GitHub-Repo-Rezepte (recipes/*.md) sowie Duplex-Druck mit Rezeptauswahl.'
    ]
  }
];

export function renderReleaseNotes() {
  const list = $('releaseNotesList');
  if (!list) return;
  list.innerHTML = '';
  RELEASE_NOTES.forEach((rel, idx) => {
    const card = document.createElement('section');
    card.className = 'release-entry' + (idx === 0 ? ' latest' : '');

    const head = document.createElement('div');
    head.className = 'release-entry-head';

    const verTag = document.createElement('span');
    verTag.className = 'release-ver-tag';
    verTag.textContent = rel.version;

    const kindTag = document.createElement('span');
    kindTag.className = 'release-kind-tag';
    kindTag.textContent = rel.kind;

    const title = document.createElement('span');
    title.className = 'release-entry-title';
    title.textContent = rel.title;

    head.append(verTag, kindTag, title);

    const ul = document.createElement('ul');
    ul.className = 'release-changes';
    rel.changes.forEach((txt) => {
      const li = document.createElement('li');
      li.textContent = txt;
      ul.appendChild(li);
    });

    card.append(head, ul);
    list.appendChild(card);
  });
}
