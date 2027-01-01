"""Einmalig auf dem eigenen Rechner ausführen: python3 scripts/strava_login.py

Verbindet deine Strava-App und gibt die vier Werte für die GitHub-Secrets aus.
Braucht nur Python, keine Pakete.
"""
import base64
import getpass
import json
import os
import urllib.parse
import urllib.request
import webbrowser

print("Lege zuerst unter https://www.strava.com/settings/api eine App an.")
print("Bei 'Authorization Callback Domain' trägst du localhost ein.\n")
client_id = input("Client ID: ").strip()
secret = getpass.getpass("Client Secret (bleibt unsichtbar): ").strip()
state = os.urandom(8).hex()
url = "https://www.strava.com/oauth/authorize?" + urllib.parse.urlencode({
    "client_id": client_id, "redirect_uri": "http://localhost/fertig", "response_type": "code",
    "approval_prompt": "force", "scope": "activity:read_all", "state": state})
print("\nÖffne diese Adresse und erlaube den Zugriff:\n" + url)
webbrowser.open(url)
print("\nDanach zeigt der Browser eine Fehlerseite. Das ist richtig so.")
query = urllib.parse.parse_qs(urllib.parse.urlparse(input("Kopiere die komplette Adresse dieser Seite hierher: ").strip()).query)
if query.get("state") != [state] or "code" not in query:
    raise SystemExit("Die Adresse passt nicht. Bitte noch einmal von vorn.")
if "activity:read_all" not in query.get("scope", [""])[0]:
    raise SystemExit("Der Haken bei den Aktivitäten fehlte. Bitte noch einmal von vorn.")
form = urllib.parse.urlencode({"client_id": client_id, "client_secret": secret,
                               "code": query["code"][0], "grant_type": "authorization_code"}).encode()
with urllib.request.urlopen("https://www.strava.com/oauth/token", data=form, timeout=30) as res:
    token = json.load(res)["refresh_token"]
print("\nTrage diese vier Werte in GitHub ein (Settings → Secrets and variables → Actions):\n")
print(f"STRAVA_CLIENT_ID      {client_id}\nSTRAVA_CLIENT_SECRET  (das Secret von eben)")
print(f"STRAVA_REFRESH_TOKEN  {token}\nDATA_KEY              {base64.urlsafe_b64encode(os.urandom(32)).decode()}")
print("\nDATA_KEY brauchst du auch in der App. Teile diese Werte mit niemandem.")
