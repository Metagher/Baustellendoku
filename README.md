# Baustellendoku

Web App für Handy, iPad und Laptop: Arbeitsbesuche je Projekt dokumentieren und als PDF Bericht ausgeben.

## Funktionen

* Anmeldung nur mit Benutzer und Passwort. Konten legt ausschließlich ein Administrator an (Bereich „Benutzer“).
* Projekte mit Kunde und Adresse, archivierbar.
* Einträge mit Datum, Beginn, Ende und Inhalt. Je Eintrag lassen sich die Stunden für den Bericht ausblenden.
* PDF Bericht je Projekt und Zeitraum, reine Aufstellung ohne Unterschrift. Bei ausgeblendeten Stunden entfallen auch die Uhrzeiten, die Summe enthält nur die sichtbaren Stunden.
* Sicherung als Excel Datei (Blätter „Einträge“ und „Projekte“), die sich mit Vorschau wieder einlesen lässt. Das Einlesen ergänzt fehlende Datensätze und setzt abweichende auf Wunsch zurück, gelöscht wird nichts. Benutzer und Passwörter sind nicht enthalten.

## Rechte

| | Benutzer | Administrator |
|---|---|---|
| Alle Projekte und Einträge sehen, Projekte anlegen und bearbeiten | ja | ja |
| Eigene Einträge ändern und löschen | ja | ja |
| Fremde Einträge ändern und löschen, leere Projekte löschen | nein | ja |
| Sicherung erstellen und einlesen, damit auch fremde Einträge zurücksetzen | ja | ja |
| Benutzer verwalten | nein | ja |

Durchgesetzt wird das in der Datenbank (Row Level Security, siehe `supabase/migrations`). Der Schlüssel in `src/api.ts` ist der öffentliche Publishable Key. Passwörter und Geheimnisse gehören nicht in dieses Repository.

## Einmalige Einrichtung

1. **Selbstregistrierung abschalten:** Supabase → Authentication → Sign In / Providers → „Allow new users to sign up“ deaktivieren. Ein selbst registriertes Konto sieht zwar auch sonst keine Daten, so entsteht es aber gar nicht erst.
2. **Veröffentlichen:** GitHub → Settings → Pages → Source „GitHub Actions“. Jeder Push auf `main` veröffentlicht die App unter `https://metagher.github.io/Baustellendoku/`.
3. **Auf dem Gerät ablegen:** Seite in Safari oder Chrome öffnen, dann „Zum Home Bildschirm“ beziehungsweise „App installieren“.

## Entwicklung

```bash
npm ci
npm run dev
```

`npm test` prüft Zeitberechnung und Sicherung, `npm run build` erzeugt `dist/`. Die Edge Function `supabase/functions/benutzer` läuft mit `verify_jwt` und prüft zusätzlich das Adminrecht.
