# Funkwelle — Live-Radio aus USA, Kanada & Australien

Eine kleine, eigenständige Web-App, die du wie eine App auf deinem Handy benutzen kannst.
Sie streamt öffentlich verfügbare Internetradios aus den USA, Kanada und Australien live,
über das offene Senderverzeichnis [Radio Browser](https://www.radio-browser.info/).

## Was ist drin?

- `index.html`, `style.css`, `app.js` — die App selbst (kein Build-Schritt nötig)
- `manifest.json`, `sw.js` — machen die App auf dem Handy "installierbar" (eigenes Icon, kein Browser-Rahmen)
- `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` — App-Icons

## Warum brauchst du ein Hosting?

Damit "Zum Startbildschirm hinzufügen" wie eine echte App aussieht (eigenes Icon, kein
Adressleisten-Rahmen, Offline-fähige Oberfläche), muss die Seite über **https** erreichbar sein.
Lokale Dateien (`file://`) reichen dafür nicht aus. Drei kostenlose, unkomplizierte Optionen:

### Option 1 — Netlify Drop (am einfachsten, kein Account nötig)
1. Gehe auf https://app.netlify.com/drop
2. Ziehe den ganzen `radio-app`-Ordner per Drag & Drop auf die Seite
3. Du bekommst sofort eine Adresse wie `https://irgendwas.netlify.app`

### Option 2 — GitHub Pages
1. Lade den Ordnerinhalt in ein neues GitHub-Repository hoch
2. Repository-Einstellungen → Pages → Branch auswählen → Speichern
3. Nach ein bis zwei Minuten ist die App unter `https://DEINNAME.github.io/REPONAME/` erreichbar

### Option 3 — Vercel
1. Auf https://vercel.com einen kostenlosen Account anlegen
2. Ordner per "Add New… → Project" hochladen/verknüpfen
3. Fertig deployen lassen

## Als "App" auf dem Handy einrichten

**iPhone (Safari):** Seite öffnen → Teilen-Symbol → "Zum Home-Bildschirm" → Hinzufügen.

**Android (Chrome):** Seite öffnen → Chrome zeigt meist automatisch "App installieren" an,
sonst über das Drei-Punkte-Menü → "Zum Startbildschirm hinzufügen" bzw. "App installieren".

Danach erscheint ein eigenes Icon auf dem Homescreen, die App startet ohne Browser-Adressleiste.

## Hinweise zur Funktionsweise

- Die Senderliste kommt live von der Radio-Browser-API — du musst nichts pflegen.
- Favoriten werden lokal auf deinem Gerät gespeichert (im Browser-Speicher deines Handys),
  nicht in der Cloud. Sie sind also pro Gerät/Browser getrennt.
- Manche Sender sind zeitweise nicht erreichbar (Stream offline, Geo-Sperre o. Ä.) — einfach
  einen anderen Sender wählen.
- Die App selbst speichert und verbreitet keine Musik/Inhalte — sie verlinkt nur direkt auf die
  öffentlich bereitgestellten Streams der Sender, genau wie ein klassisches Radiogerät.

## Kurzer Test ohne Hosting

Du kannst `index.html` auch einfach doppelt anklicken und lokal im Browser öffnen, um die App
sofort auszuprobieren (Senderliste und Wiedergabe funktionieren dann schon). Nur "Installieren"
als App-Icon funktioniert zuverlässig erst nach dem Hosting über https.
