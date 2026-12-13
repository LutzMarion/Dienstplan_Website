# Dienstplan_Website

Schichtzeit ist ein gemeinsamer Wochenkalender für Dienstzeiten. Mitglieder legen mit einem Teamcode ein eigenes Konto an. Der gespeicherte Name wird bei jedem Dienst automatisch übernommen. Im gemeinsamen Kalender können Mitglieder neue eigene Dienste ändern und löschen. Ältere Online-Einträge ohne Kontozuordnung bleiben lesbar.

Ein Arbeitstag reicht von 06:00 Uhr bis 06:00 Uhr am Folgetag (Europe/Berlin). Vor 06:00 Uhr gilt der Vortag als heute. Das gespeicherte Datum bezeichnet den Arbeitstag. Uhrzeiten vor 06:00 Uhr liegen am folgenden Kalendertag.

Nach der Anmeldung öffnet **Ja** die Zeiterfassung für heute. Bei neuen Einträgen sind 17:45 bis 23:15 Uhr und 30 Minuten bezahlte Pause voreingestellt. Alle drei Felder bleiben änderbar. Bei genau einem vorhandenen Arbeitszeiteintrag für heute öffnet sich dieser zum Bearbeiten. Über **Nein** kannst du ein früheres Datum wählen. **Meine Einträge bearbeiten** öffnet die persönliche Wochenliste.

Mit **Woche**, **Tag** und **Liste** wechselst du zwischen sieben Spalten, einem einzelnen Tag und der Wochenliste mit Tages- und Wochensummen. Tippe auf die Überschrift eines Wochentags, um ihn einzeln zu öffnen.

Über **Monatsnachweis** lässt sich pro Person ein PDF mit Tageszeiten, Pausen, Monatssumme und getrennten Unterschriftsfeldern für Mitarbeiter und Arbeitgeber herunterladen. Normale Arbeitszeit zählt inklusive Pausen. Schule kann nicht mehr ausgewählt werden. Bestehende Schuleinträge zählen weiterhin zur bezahlten Summe und werden beim Bearbeiten als Arbeitszeit angeboten. Krank und Urlaub sind ganztägige Einträge ohne Uhrzeiten und Pausen. Sie zählen je Person und Datum mit insgesamt 7 Stunden und 30 Minuten, auch wenn am gleichen Starttag andere Einträge vorhanden sind. Das gilt auch für bestehende Krank- und Urlaubseinträge. Seminare sind reine Vermerke ohne Zeitangabe. Für zukünftige Starttage sind ausschließlich Seminare zulässig. Maßgeblich ist das Datum in Europe/Berlin. Bestehende Einträge ohne Typ gelten als normale Arbeitszeit. Das gesamte Team sieht den Typ Krank. Die Online-Version liefert Notizen zu Krankheitseinträgen nur an das zugehörige Konto aus. Nachtdienste zählen vollständig zum Starttag. Überlappende Dienste werden einzeln gezählt.

## Lokal starten

Du brauchst Node.js ab 22.13 und npm. Führe die Befehle im Projektordner aus.

```sh
npm ci
npm run build
```

Lege für die lokale Entwicklung eine Datei namens `.dev.vars` mit einem eigenen Testcode an. Sie ist von Git ausgeschlossen.

```sh
printf 'TEAM_CODE=%s\n' "$(openssl rand -hex 10)" > .dev.vars
```

Initialisiere eine **neue** lokale Datenbank einmalig mit den folgenden Befehlen. Bei einer bestehenden Datenbank nur noch nicht angewendete SQL-Dateien ausführen.

```sh
for migration in drizzle/*.sql; do
  node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB \
    --local --config dist/server/wrangler.json --persist-to .wrangler/state --file "$migration" || break
done
npm start
```

Öffne die im Terminal ausgegebene Adresse auf localhost und wähle **Konto anlegen**. Verwende den lokalen Teamcode aus `.dev.vars`. Nach Quellcodeänderungen erneut bauen und starten.

## Aufbau

- `worker/plan.html` enthält die Oberfläche, Kalenderlogik und den PDF-Export mit eingebettetem jsPDF 4.2.1. Direkt als Datei geöffnet ist sie eine lokale Demo mit Browserspeicher ohne serverseitige Zugriffskontrolle.
- `worker/index.ts` verarbeitet Anmeldung, Sitzungen, Berechtigungen und Dienste.
- `db/schema.ts` und `drizzle/` enthalten das Schema und die Migrationen für D1.
- `app/`, `components/`, `scripts/` und `vite.config.ts` gehören zur Vinext-Buildumgebung.

Für den Onlinebetrieb sind HTTPS, die D1-Bindung `DB` und das serverseitige Secret `TEAM_CODE` erforderlich. Den produktiven Code separat verwalten. Alle registrierten Mitglieder sehen den gesamten Teamplan. Änderungen auf GitHub werden nicht automatisch auf die gehostete Website übertragen.
