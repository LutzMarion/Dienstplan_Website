# Schichtzeit verstehen

Die beiden wichtigsten Dateien sind [worker/plan.html](../worker/plan.html) für alles, was Mitarbeiter im Browser sehen, und [worker/index.ts](../worker/index.ts) für die Serverlogik. Wer eine Funktion nachvollziehen möchte, kann in diesen beiden Dateien beginnen.

## Vom Handy bis zur Datenbank

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| W[Cloudflare Worker]
  W -->|HTML und JSON| B
  W <-->|SQL über DB| D[(Cloudflare D1)]
  B -->|jsPDF| P[PDF auf dem Gerät]
  S[ChatGPT Sites] -->|veröffentlicht| W
```

[Schichtzeit](https://schichtzeit-team-7k4p.rosyjewel4.chatgpt.site/) wird über ChatGPT Sites veröffentlicht. Der Hostinganbieter ist Cloudflare. Der Mac muss für den Betrieb nicht eingeschaltet sein. Das Team braucht für die Anmeldung ein Schichtzeit-Konto. Die Anmeldeseite ist öffentlich, die Kalenderdaten erfordern eine gültige Sitzung und Gruppenzuordnung.

1. Beim Aufruf von `/` liefert der Worker die HTML-Datei mit CSS und JavaScript. Die Kalenderansicht wird im Browser aufgebaut.
2. Beim Login prüft der Worker das Passwort anhand von Salt und PBKDF2-Hash. Der Browser erhält ein sicheres HttpOnly-Cookie für sieben Tage. In der Sitzungstabelle steht der Hash des Tokens.
3. Der Browser lädt per `GET /api?team=staff` oder `GET /api?team=helpers` die Einträge der gewählten Gruppe. Der Worker prüft die Berechtigung und entfernt fremde Krankheitsnotizen. Die Kalenderansicht filtert den Zeitraum im Browser. Bei sichtbarer Seite werden die Daten alle 15 Sekunden und bei erneutem Fokus abgefragt.
4. Beim Speichern schickt der Browser JSON an `POST /api`. Der Worker prüft unter anderem Konto, Eigentümer, Datum, Uhrzeiten und Pause. Änderungen müssen zur aktuellen Revision passen. Ein Konflikt liefert HTTP 409, damit eine veraltete Bearbeitung keine neuere Änderung überschreibt.
5. Die Monatsabrechnung entsteht im Browser aus den geladenen Einträgen. jsPDF erzeugt den Download. Die App speichert keine Kopie des PDFs auf dem Server.

## Wo ändere ich was?

| Aufgabe | Einstiegspunkt |
| --- | --- |
| Kalender, Eingabeformulare und Design | [worker/plan.html](../worker/plan.html) enthält HTML, CSS und JavaScript. Suche nach `showPicker`, `renderMonth`, `renderWeek`, `render` und `openForm`. |
| Zeitberechnung, Nachweise | In derselben Datei stehen `workClock`, `paidTotal`, `monthly` und der PDF-Code. Am Ende ist die Bibliothek jsPDF eingebettet. |
| Login, Berechtigungen und Datenzugriff | [worker/index.ts](../worker/index.ts) enthält die HTTP-Routen und SQL-Abfragen. Die 06-Uhr-Grenze wird auch hier berechnet. Änderungen an dieser Regel auf beiden Seiten prüfen. |
| Tabellen und Änderungen am Schema | [db/schema.ts](../db/schema.ts), [drizzle.config.ts](../drizzle.config.ts) und [drizzle/](../drizzle/). Der Worker nutzt direkt vorbereitete SQL-Abfragen über `env.DB`. Der Drizzle-Helfer in `db/index.ts` wird dafür aktuell nicht aufgerufen. |
| Hosting und Build | [.openai/hosting.json](../.openai/hosting.json) ordnet das Projekt und die D1-Bindung zu. [vite.config.ts](../vite.config.ts) legt den Worker-Einstieg fest. [package.json](../package.json) und [scripts/](../scripts/) definieren Build und lokale Vorschau mit Vite, Vinext und Wrangler. |
| Weitere Ordner | `app/`, `components/`, `hooks/` und `lib/` stammen überwiegend aus der Projektvorlage. Die Kalenderoberfläche liegt in `worker/plan.html`. |

## Datenmodell

[Cloudflare D1](https://developers.cloudflare.com/d1/) ist eine verwaltete SQL-Datenbank mit SQLite-Semantik. Beide Gruppen teilen sich die Bindung `DB`. Die Gruppe wird über das Konto des Diensteigentümers ermittelt. Es gibt fünf Anwendungstabellen.

| Tabelle | Spalten und Typen | Zweck |
| --- | --- | --- |
| `profiles` | TEXT für `user_id` (Primärschlüssel), `login`, `name`, `normalized`, `hash`, `salt`, `team` | Konten. Login und normalisierter Name sind jeweils eindeutig. Team ist `staff`, `helpers` oder vor der Zuordnung leer. |
| `shifts` | TEXT für `id` (Primärschlüssel), `owner`, `payload`. INTEGER für `rev` | Ein Datensatz je Dienst oder Vermerk. `owner` verweist auf die Konto-ID. Alte Einträge ohne Eigentümer sind im Teamkalender unsichtbar. |
| `sessions` | TEXT für `token` (Primärschlüssel), `user_id`. INTEGER für `expires` | Aktive Anmeldungen mit Ablaufzeit in Unix-Millisekunden. |
| `attempts` | TEXT für `bucket` (Primärschlüssel). INTEGER für `count`, `expires` | Zeitlich begrenzte Zähler für Anmelde-, Registrierungs- und Aktivierungsversuche. |
| `administrator` | INTEGER für `id` (Primärschlüssel). TEXT für `user_id` | Der Worker verwendet den Datensatz mit ID 1 für den einmalig vergebenen Admin-Zugang. |

Die Verweise auf `profiles.user_id` werden im Anwendungscode genutzt. Das Schema definiert dafür keine Fremdschlüssel. `shifts.payload` enthält JSON als Text. Ein fiktiver Eintrag sieht so aus.

```json
{
  "name": "Alex Beispiel",
  "kind": "work",
  "day": "2026-12-10",
  "start": "17:45",
  "end": "23:15",
  "pause": 30,
  "tasks": ["Service", "Theke"],
  "note": ""
}
```

Der Arbeitstag beginnt um 06:00 Uhr in Europe/Berlin. Die Pause wird in Minuten erfasst und bezahlt. Im Beispiel ergeben sich 5 Stunden 30 Minuten. Bei `sick`, `vacation` und `seminar` bleiben die Uhrzeiten leer. Krank und Urlaub ergeben jeweils 450 Minuten pro Person und Tag, auch bei weiteren Einträgen am selben Tag. Seminar ist ein Vermerk ohne Stunden. Nur Seminare können für zukünftige Arbeitstage angelegt werden.

Es gibt keine separate Monatstabelle. Die App berechnet Summen aus den aktuellen Einträgen. Die Revision zählt Änderungen, speichert aber keine früheren Fassungen. Wer einen abgezeichneten Monatsstand behalten möchte, sollte das PDF separat ablegen.

## Rollen und API

| Route | Aufgabe |
| --- | --- |
| `POST /api/register`, `/api/login`, `/api/logout`, `/api/join` | Registrieren, anmelden, abmelden und bestehende Konten einer Gruppe zuordnen. |
| `GET /api`, `POST /api` | Teamdaten lesen und eigene Einträge anlegen, bearbeiten oder löschen. Festangestellte dürfen zusätzlich den Aushilfenkalender lesen. |
| `POST /api/activate` | Den einmaligen Admin-Zugang mit einem angemeldeten Gruppenkonto verknüpfen. |
| `GET /api/admin?month=2026-12`, `POST /api/admin` | Normale Arbeitszeiten beider Gruppen nach Monat laden und Datum, Start, Ende oder Pause korrigieren. Eigentümer, Tätigkeiten und Notiz bleiben erhalten. |

## Entwicklung und Veröffentlichung

- **GitHub** versioniert Quellcode, SQL-Migrationen und Dokumentation. Ein Push löst in diesem Projekt keine automatische Veröffentlichung aus. Ein Klon enthält weder die Produktionsdaten noch die produktiven Zugangscodes.
- **Lokal** verwendet die [Startanleitung](../README.md#lokal-starten) Wrangler mit einer eigenen Datenbank unter `.wrangler/state`. Beim direkten Öffnen der HTML-Datei läuft dagegen eine Demo mit Browser-Speicher ohne serverseitige Rechteprüfung.
- **Schemaänderungen** beginnen in `db/schema.ts`. Mit `npm run db:generate` entstehen SQL-Migrationen. SQL vor der Anwendung prüfen und bereits angewendete Migrationen unverändert lassen. Die Dateien 0000 bis 0003 führten Dienste, Konten und Sitzungen, Gruppenzuordnung und Admin-Zugang ein.
- **Online** werden die geprüften Quellen über Sites als Version veröffentlicht. Die App nutzt die D1-Bindung `DB`. Für R2-Objektspeicher ist keine Bindung eingerichtet. Die Werte für `STAFF_CODE`, `HELPERS_CODE` und `ADMIN_CODE` werden als serverseitige Secrets verwaltet. Lokale Testwerte gehören in die von Git ausgeschlossene Datei `.dev.vars`.
