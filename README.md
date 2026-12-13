# Dienstplan_Website

[Architektur, Datenbankschema und Hosting im Überblick](docs/architektur.md)

Schichtzeit hat zwei gemeinsame Kalender. Festangestellte sehen ihren Kalender und können den Aushilfenkalender zum Lesen öffnen. Aushilfen sehen nur ihren Kalender. Im normalen Kalender kann jedes Mitglied nur eigene Dienste bearbeiten oder löschen.

Neue Konten werden beim Registrieren per Gruppencode zugeordnet. Bestehende Konten geben den Code einmalig nach der Anmeldung ein. Bis dahin bleiben ihre Dienste ausgeblendet. Dienste ohne Kontozuordnung werden online keiner Gruppe angezeigt. Gruppencodes nur an Mitglieder der jeweiligen Gruppe geben.

Bei normaler Arbeitszeit können Kochen, Theke, Service, Richten und Sonstiges kombiniert werden. Die Auswahl erscheint auch im Monatsnachweis.

Ein Arbeitstag reicht von 06:00 Uhr bis 06:00 Uhr am Folgetag (Europe/Berlin). Vor 06:00 Uhr gilt der Vortag als heute. Das gespeicherte Datum bezeichnet den Arbeitstag. Uhrzeiten vor 06:00 Uhr liegen am folgenden Kalendertag.

Nach der Anmeldung öffnet **Ja** die Zeiterfassung für heute. Bei neuen Einträgen sind 17:45 bis 23:15 Uhr und 30 Minuten bezahlte Pause voreingestellt. Alle drei Felder bleiben änderbar. Bei genau einem vorhandenen Arbeitszeiteintrag für heute öffnet sich dieser zum Bearbeiten. Über **Nein** kannst du ein früheres Datum wählen. **Meine Einträge bearbeiten** öffnet die persönliche Wochenliste.

Mit **Woche**, **Tag** und **Liste** wechselst du zwischen sieben Spalten, einem einzelnen Tag und der Wochenliste mit Tages- und Wochensummen. Tippe auf die Überschrift eines Wochentags, um ihn einzeln zu öffnen.

Über **Monatsnachweis** lässt sich pro Person ein PDF mit Tageszeiten, Pausen, Monatssumme und getrennten Unterschriftsfeldern für Mitarbeiter und Arbeitgeber herunterladen. Normale Arbeitszeit zählt inklusive Pausen. Schule kann nicht mehr ausgewählt werden. Bestehende Schuleinträge zählen weiterhin zur bezahlten Summe und werden beim Bearbeiten als Arbeitszeit angeboten. Krank und Urlaub sind ganztägige Einträge ohne Uhrzeiten und Pausen. Sie zählen je Person und Datum mit insgesamt 7 Stunden und 30 Minuten, auch wenn am gleichen Starttag andere Einträge vorhanden sind. Das gilt auch für bestehende Krank- und Urlaubseinträge. Seminare sind reine Vermerke ohne Zeitangabe. Für zukünftige Starttage sind ausschließlich Seminare zulässig. Maßgeblich ist das Datum in Europe/Berlin. Bestehende Einträge ohne Typ gelten als normale Arbeitszeit. Das gesamte Team sieht den Typ Krank. Die Online-Version liefert Notizen zu Krankheitseinträgen nur an das zugehörige Konto aus. Nachtdienste zählen vollständig zum Starttag. Überlappende Dienste werden einzeln gezählt.

Ein Klick auf das Datum öffnet die passende Auswahl für Monate, Tage oder Kalenderwochen. Die Liste verwendet die Wochenauswahl. Nach der Auswahl bleibt die aktuelle Ansicht aktiv. **Monat** zeigt Arbeitszeiten pro Person und Tag, auf dem Handy in Tageszeilen. Ein Klick auf den Tag öffnet die Details. Krank, Urlaub und Seminar sind separat gekennzeichnet.

## Verwaltung

Unter **Mein Konto → Admin-Zugang aktivieren** kann ein angemeldetes Gruppenmitglied einmalig mit dem separaten Secret `ADMIN_CODE` das einzige Admin-Konto festlegen. Den Code ausschließlich dem Arbeitgeber geben. Die Zuordnung bleibt auch bei einem Codewechsel bestehen.

Danach zeigt **Mein Konto → Admin-Bereich** die Arbeitszeiten beider Gruppen nach Monat, Gruppe und Person. Der Arbeitgeber kann bei bestehenden Diensten Datum, Beginn, Ende und Pausenzeit korrigieren. Die Berechtigung und die aktuelle Version des Eintrags werden auf dem Server geprüft. Die lokale HTML-Demo enthält keine Verwaltung.

## Lokal starten

Du brauchst Node.js ab 22.13 und npm. Führe die Befehle im Projektordner aus.

```sh
npm ci
npm run build
```

Lege für die lokale Entwicklung eine Datei namens `.dev.vars` mit einem eigenen Testcode an. Sie ist von Git ausgeschlossen.

```sh
printf 'STAFF_CODE=%s\nHELPERS_CODE=%s\nADMIN_CODE=%s\n' "$(openssl rand -hex 10)" "$(openssl rand -hex 10)" "$(openssl rand -hex 16)" > .dev.vars
```

Initialisiere eine **neue** lokale Datenbank einmalig mit den folgenden Befehlen. Bei einer bestehenden Datenbank nur noch nicht angewendete SQL-Dateien ausführen.

```sh
for migration in drizzle/*.sql; do
  node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB \
    --local --config dist/server/wrangler.json --persist-to .wrangler/state --file "$migration" || break
done
npm start
```

Öffne die im Terminal ausgegebene Adresse auf localhost und wähle **Konto anlegen**. Verwende den passenden lokalen Gruppencode aus `.dev.vars`. Nach Quellcodeänderungen erneut bauen und starten.

## Aufbau

- `worker/plan.html` enthält die Oberfläche, Kalenderlogik und den PDF-Export mit eingebettetem jsPDF 4.2.1. Direkt als Datei geöffnet ist sie eine lokale Demo mit Browserspeicher ohne serverseitige Zugriffskontrolle.
- `worker/index.ts` verarbeitet Anmeldung, Sitzungen, Berechtigungen und Dienste.
- `db/schema.ts` und `drizzle/` enthalten das Schema und die Migrationen für D1.
- `app/`, `components/`, `scripts/` und `vite.config.ts` gehören zur Vinext-Buildumgebung.

Für den Onlinebetrieb sind HTTPS, die D1-Bindung `DB` und zwei unterschiedliche serverseitige Secrets erforderlich. `STAFF_CODE` ist für Festangestellte, `HELPERS_CODE` für Aushilfen. Für die erstmalige Admin-Aktivierung wird zusätzlich ein eigener zufälliger `ADMIN_CODE` benötigt. Die produktiven Codes separat verwalten. Änderungen auf GitHub werden nicht automatisch auf die gehostete Website übertragen.
