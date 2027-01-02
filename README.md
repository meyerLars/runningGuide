# runningGuide

Persönliche Lauf-App für den iPhone-Home-Bildschirm: 39 Wochen Training bis zum Halbmarathon in Köln am 3. Oktober 2027, mit Zone-2-Grundlage, Krafttraining zu Hause und Daten aus Strava. Kein Abo für die App, keine Werbung, kein Framework.

## Wie es funktioniert

GitHub Actions startet tagsüber etwa alle zwei Stunden `scripts/strava_sync.py`. Das Skript holt neue Aktivitäten, verschlüsselt sie (AES-256-GCM) und veröffentlicht sie zusammen mit der App auf GitHub Pages. Entschlüsselt wird nur auf deinem Gerät. Orte, Routen und Namen von Aktivitäten werden nicht gespeichert.

Abgehakte Einheiten, Maximalpuls, Pausen, Rückmeldungen und Knie-Angaben bleiben auf dem iPhone. Löschst du die App vom Home-Bildschirm, sind sie weg.

## Einrichten

**1. App veröffentlichen**

1. Auf GitHub: *Settings → Pages → Source: GitHub Actions*.
2. Diesen Stand nach `main` bringen. Der Workflow startet von selbst.
3. Auf dem iPhone in Safari `https://meyerlars.github.io/runningGuide/` öffnen, dann *Teilen → Zum Home-Bildschirm*.

Ab hier funktioniert der Plan, auch ohne Strava.

**2. Strava verbinden** (einmalig, an einem Rechner mit Python)

1. Unter <https://www.strava.com/settings/api> eine App anlegen, *Authorization Callback Domain*: `localhost`. Strava verlangt für die API ein aktives Strava-Abo.
2. `python3 scripts/strava_login.py` ausführen und den Anweisungen folgen.
3. Die vier Werte unter *Settings → Secrets and variables → Actions* als Repository-Secrets eintragen: `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REFRESH_TOKEN`, `DATA_KEY`.
4. *Actions → Strava holen und App veröffentlichen → Run workflow*.
5. `DATA_KEY` in der App unter *Setup* einfügen.

Die Werte gehören nie in eine Datei in diesem Repository.

## Gut zu wissen

- GitHub schaltet geplante Abläufe in öffentlichen Repositories nach 60 Tagen ohne Aktivität ab. Unter *Actions* lässt sich der Ablauf wieder einschalten.
- Strava hat eine neue API-Adresse angekündigt. Wenn sie gilt: unter *Settings → Secrets and variables → Actions → Variables* `STRAVA_API_BASE` setzen.
- Pausen, verschobene Tage und Rückmeldungen verrechnet `adaptPlan` in `app/js/plan.js`. Der Renntag bleibt immer fest.
- Der Plan steht in `app/js/plan.js`, die Kilometer pro Woche in der Tabelle `KM`.

## Entwickeln

```
python3 -m http.server -d app 8000
node --test tests/*.mjs
pip install cryptography && python3 tests/test_sync.py
```

Schrift: Archivo, SIL Open Font License (`app/fonts/OFL.txt`).

## Widget

Unter *Setup → Widget* verbindet ein GitHub-Token (nur Recht „gist“) die App mit einem nicht gelisteten Gist. Dort landen Tag, Titel, Strecke, Dauer und „erledigt“ für sechs Wochen, keine Gesundheitsangaben. Das Widget liest diese Datei. Nach Änderungen am Plan: `node scripts/widget_base.mjs`.
