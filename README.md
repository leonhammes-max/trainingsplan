# Trainingsplan

Dein eigener Trainingsplan als Webseite: Startplan nach deinen Zielen (Laufen, Maximalgewicht, Klimmzüge, Muskelaufbau, Beweglichkeit oder eigene), tägliche Morgenfragen, Sätze und Läufe eintragen. Mit einem Garmin-Schlüssel kommen Schlaf, Herzfrequenzvariabilität, Ruhepuls und Trainings von deiner Uhr dazu.

Jede Person betreibt ihre eigene Kopie. Deine Daten und dein Garmin-Schlüssel liegen nur in deinem Cloudflare-Konto. Wer dir diesen Link geschickt hat, kann sie nicht sehen.

## Einrichten

Du brauchst ein kostenloses Konto bei [GitHub](https://github.com/signup) und bei [Cloudflare](https://dash.cloudflare.com/sign-up).

1. Ist dein Cloudflare-Konto neu, öffne darin einmal [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages). Dabei legt Cloudflare die Adresse fest, unter der deine Seite später läuft.
2. Klicke auf den Knopf und melde dich bei Cloudflare an.

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/leonhammes-max/trainingsplan)

3. Verbinde dein GitHub-Konto, wenn Cloudflare danach fragt. Dort wird deine Kopie des Programms abgelegt.
4. Trag bei **PASSWORT** ein neues Passwort mit mindestens 12 Zeichen ein. Damit meldest du dich später auf deiner Seite an. Lass alles andere, wie es ist.
5. Klicke auf **Deploy** und warte, bis Cloudflare fertig ist. Danach siehst du die Adresse deiner Seite. Sie endet auf `workers.dev`.
6. Öffne die Adresse, melde dich mit deinem Passwort an und beantworte die Startfragen.
7. Öffne **Mehr** und trag deinen Garmin-Schlüssel ein. Du erstellst ihn auf der [Schlüssel-Seite von Garmin](https://connect.garmin.com/app/settings/personalApiToken). Ohne Garmin lässt du diesen Schritt aus.

Auf dem Handy kannst du die Seite über das Teilen-Menü des Browsers zum Startbildschirm hinzufügen.

## Gut zu wissen

- **Garmin-Schlüssel:** Er gilt höchstens ein Jahr. Danach trägst du unter **Mehr** einen neuen ein. Gib ihn niemandem, auch nicht der Person, von der du diesen Link hast.
- **Passwort vergessen:** Lege bei Cloudflare in deinem Projekt unter **Settings**, **Variables and Secrets** ein neues PASSWORT fest. Plan und Einträge bleiben. Den Garmin-Schlüssel trägst du danach neu ein.
- **Kosten:** Für eine Person reicht nach heutigem Stand der [kostenlose Tarif von Cloudflare](https://developers.cloudflare.com/workers/platform/limits/).
- **Alles löschen:** Lösche bei Cloudflare das Projekt `trainingsplan` und die gleichnamige D1-Datenbank. Widerrufe den Schlüssel bei Garmin.
- **Gesundheit:** Der Plan ist für gesunde Erwachsene gedacht und ersetzt keine ärztliche oder physiotherapeutische Beratung.

Dies ist ein privates Projekt ohne Verbindung zu Garmin oder Cloudflare.

## Für Entwickler

`npm install`, dann `.dev.vars` mit `PASSWORT=…` anlegen und `npm run dev`. Tests: `npm test`. Aufbau und Entscheidungen stehen in [docs/aufbau.md](docs/aufbau.md).
