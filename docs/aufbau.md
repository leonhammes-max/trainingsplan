# Aufbau und Entscheidungen

**Ziel:** Jemand anderes nutzt die Trainingsplan-Seite mit eigenem Garmin-Schlüssel, auch am Handy.

**Gewählter Weg:** eine eigene Kopie je Person bei Cloudflare. Garmins Personal API lehnt Aufrufe direkt aus dem Browser ab, und der Schlüssel ist nur für Werkzeuge gedacht, die jemand für sich selbst betreibt. Verworfen: ein gemeinsamer Server für alle (Schlüssel ginge an Dritte), ein Programm für den Computer (nicht am Handy), eine Seite ohne Garmin.

- `src/worker.js`: Anmeldung mit dem Secret PASSWORT, Datenbank D1, Schreibzugriffe. Tabellen entstehen bei der ersten Anmeldung.
- `src/garmin.js`: Abruf und Umrechnung der Garmin-Werte.
- `public/plan.js`: baut aus den Startfragen den Plan, ohne Seite testbar.
- `public/start.js`: Anmeldung, Startfragen, Reiter „Mehr“, Datenspeicher im Browser.
- `public/app.js`: Reiter Heute, Plan und Ziele.

**Sicherheit:** Schlüssel und Zugangsmarke liegen mit AES-GCM verschlüsselt in der Tabelle `tresor`, der Schlüssel dafür kommt aus PASSWORT. Der Server gibt beide nie zurück. Anmeldung über signiertes HttpOnly-Cookie, höchstens zehn Fehlversuche je Adresse in 15 Minuten. Die Seite lädt nichts von fremden Servern.

**Ziele:** Drei Arten, alle als `ziele/…` gespeichert.
- Mit Termin (`dauer`, `fuenf`, `zehn`, `halb`, `bank`, `knie`, `heben`): `plan.js` baut danach die Wochen. Höchstens ein Maximalgewicht, `profil/ich.lift` nennt die Übung (fehlt es, ist es Bankdrücken).
- Ohne Termin (`klimm`, `muskeln`, `beweglich`, Feld `neben`): ändern nur die Übungen des Tages in `app.js`.
- Eigene (`eigen…`, Feld `eigen`): Name, Stand, Zielwert, Termin und eine selbst gewählte Übung (`tun`) an festen Tagen (`tage`). Der Plan richtet sich nicht danach, das steht auch auf der Seite.

Marathon fehlt bewusst: Die Umrechnung der Laufzeiten passt nur bis zum Halbmarathon gut.
