# Tiny ZRH auf Cloudflare

So läuft Tiny ZRH rund um die Uhr auf Cloudflare (kostenloser Plan), erreichbar unter einer eigenen Adresse
`https://tiny-zrh.<dein-name>.workers.dev`. Dein PC muss dafür nicht laufen.

Tiny ZRH zeichnet die Flugzeuge etwa 30 bis 75 Sekunden verzögert, dafür am Boden nur dort, wo sie wirklich gehört
wurden. Datenquellen: **FlyItalyADSB** (mit Gratis-Schlüssel; je nach Tageszeit alle 5 bis 60 Sekunden, so dass das
Monatskontingent reicht) und **adsb.lol** (ohne Schlüssel, 480-mal pro Tag). adsb.fi antwortet Cloudflare nicht.
Die Seite sammelt rund um die Uhr Daten und lernt dabei (Standplätze, Pushback-Richtungen, Rollzeiten), auch wenn
niemand zuschaut und dein PC aus ist.

## Einmalig einrichten

Voraussetzung: Node.js 20 oder neuer (https://nodejs.org).

1. **FlyItalyADSB-Schlüssel holen:** auf https://flyitalyadsb.com registrieren (gratis). Der Schlüssel kommt per
   E-Mail. Nicht weitergeben, auch nicht in einen Chat kopieren.
2. **Cloudflare-Konto anlegen:** https://dash.cloudflare.com/sign-up (gratis).
3. **Projektordner öffnen:** ZIP entpacken, im Ordner `Tiny-ZRH` eine Eingabeaufforderung öffnen (Adresszeile im
   Explorer → `cmd` → Enter).
4. **Werkzeuge installieren:**

       npm install

5. **Bei Cloudflare anmelden:** Es öffnet sich der Browser, dort «Allow» klicken.

       npx wrangler login

6. **Hochladen:** Beim ersten Mal fragt Cloudflare evtl. nach einem Namen für deine workers.dev-Adresse.

       npm run cf:deploy

   Am Schluss steht die Adresse, z. B. `https://tiny-zrh.mischa.workers.dev`.

7. **Schlüssel hinterlegen:** Der Befehl fragt nach dem Wert. Den FlyItalyADSB-Schlüssel einfügen (er wird nicht
   angezeigt) und Enter.

       npm run cf:key

8. Die Adresse im Browser öffnen. Die ersten Flugzeuge erscheinen nach etwa einer Minute.

## Nur für dich sichtbar machen (empfohlen)

Die Adresse ist öffentlich. Im Cloudflare-Dashboard unter **Workers & Pages → tiny-zrh → Settings → Domains &
Routes** lässt sich beim Eintrag `workers.dev` **Cloudflare Access** einschalten. Dann kommt vor der Seite ein Login
(z. B. Code per E-Mail an deine Adresse).

## Später aktualisieren

Neue Version entpacken (oder Dateien ersetzen), dann wieder:

    npm install
    npm run cf:deploy

Der Schlüssel bleibt gespeichert.

## Wenn etwas nicht geht

- **Logs live ansehen:** `npx wrangler tail --config worker/wrangler.toml`
- **«Exceeded CPU»** in den Logs: Der Gratis-Plan erlaubt 10 ms Rechenzeit pro Schritt. Die Zürcher Karte ist grösser
  als die von Bengaluru; tritt der Fehler oft auf, hilft der bezahlte Workers-Plan (5 USD/Monat, im Dashboard unter
  Workers & Pages → Plans).
- **Keine Flugzeuge:** Unter «About the data» im Panel sieht man, ob FlyItalyADSB und adsb.lol antworten
  (grüner/roter Punkt). Rot bei FlyItalyADSB heisst meist: Schlüssel fehlt oder falsch → `npm run cf:key` wiederholen.

## Änderungen vor dem Hochladen ausprobieren (optional)

Im Projektordner `npm start` eingeben und http://localhost:8787 öffnen. Das ist eine Testversion auf deinem PC, mit
denselben Quellen ausser FlyItalyADSB (dafür eine Datei `.env` mit `FLYITALYADSB_KEY=...` anlegen). Beenden mit
`Ctrl+C`. Für den Betrieb wird sie nicht gebraucht.

## GitHub und automatische Veröffentlichung

Das Projekt liegt auf GitHub. Cloudflare baut und veröffentlicht es bei jeder Änderung auf dem Zweig `main` selbst
(Workers Builds), `npm run cf:deploy` auf dem PC braucht es dann nicht mehr.

Einmal einrichten im Cloudflare-Dashboard:

1. **Workers & Pages** → **tiny-zrh** → **Settings** → **Build** → bei **Git repository** auf **Connect**.
2. GitHub wählen, Cloudflare den Zugriff auf das Repository `tiny-zrh` erlauben, das Repository auswählen.
3. Einstellungen:
   - **Branch:** `main`
   - **Build command:** `npm run cf:build`
   - **Deploy command:** `npx wrangler deploy --config worker/wrangler.toml`
   - **Root directory:** leer lassen
4. Speichern. Der erste Build startet sofort; unter **Deployments** sieht man, ob er durchgelaufen ist.

Der FlyItalyADSB-Schlüssel bleibt als Secret beim Worker und muss nicht neu eingetragen werden. Er gehört nie ins
Repository.
