"""Holt Aktivitäten von Strava und legt sie verschlüsselt ab.

Läuft in GitHub Actions. Umgebungsvariablen:
  STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REFRESH_TOKEN, DATA_KEY
  STRAVA_API_BASE (optional), SYNC_SINCE (optional, JJJJ-MM-TT)
Aufruf: python scripts/strava_sync.py <datenordner>
"""
import base64
import hashlib
import hmac
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

API = os.environ.get("STRAVA_API_BASE") or "https://www.strava.com/api/v3"
TOKEN_URL = os.environ.get("STRAVA_TOKEN_URL") or "https://www.strava.com/oauth/token"
RUNS = {"Run", "TrailRun", "VirtualRun"}
MAX_STREAMS = 60  # unter Stravas Limit von 100 Leseanfragen je 15 Minuten


def b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode()


def seal(key: bytes, value) -> str:
    iv = os.urandom(12)
    ct = AESGCM(key).encrypt(iv, json.dumps(value, separators=(",", ":")).encode(), None)
    return json.dumps({"v": 1, "iv": b64(iv), "ct": b64(ct)})


def unseal(key: bytes, path: Path):
    """Inhalt der Datei, oder None, wenn sie fehlt oder zu einem alten Schlüssel gehört."""
    if not path.exists():
        return None
    box = json.loads(path.read_text())
    try:
        return json.loads(AESGCM(key).decrypt(base64.b64decode(box["iv"]), base64.b64decode(box["ct"]), None))
    except InvalidTag:
        return None


def request(url, token=None, form=None):
    req = urllib.request.Request(url, data=urllib.parse.urlencode(form).encode() if form else None)
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.load(res)


def access_token(env, key: bytes, folder: Path) -> str:
    """Erneuert den Zugang. Strava kann das Refresh-Token dabei austauschen, deshalb wird es gesichert."""
    secret = env["STRAVA_CLIENT_SECRET"]
    # Eigener Schlüssel: Der Schlüssel auf dem Handy kann das Token nicht öffnen.
    token_key = hmac.new(key, secret.encode(), hashlib.sha256).digest()
    path = folder / "token.enc.json"
    initial = env["STRAVA_REFRESH_TOKEN"]
    saved = unseal(token_key, path)
    # Wurde das Secret in GitHub neu gesetzt, gilt das neue Token.
    current = saved["token"] if saved and saved["initial"] == initial else initial
    answer = request(TOKEN_URL, form={
        "client_id": env["STRAVA_CLIENT_ID"], "client_secret": secret,
        "grant_type": "refresh_token", "refresh_token": current})
    path.write_text(seal(token_key, {"initial": initial, "token": answer["refresh_token"]}))
    return answer["access_token"]


def histogram(streams) -> dict:
    """Sekunden je Pulswert. Lücken über 10 s gelten als Pause."""
    time, heart = streams.get("time", {}).get("data", []), streams.get("heartrate", {}).get("data", [])
    out = {}
    for i in range(1, min(len(time), len(heart))):
        step = time[i] - time[i - 1]
        if 0 < step <= 10:
            out[str(round(heart[i]))] = out.get(str(round(heart[i])), 0) + step
    return out


def slim(a, hist):
    """Nur, was die App braucht. Kein Ort, keine Route, kein Name."""
    item = {"id": a["id"], "date": a["start_date_local"][:10], "type": a.get("sport_type") or a["type"],
            "km": round(a["distance"] / 1000, 2), "sec": a["moving_time"], "elev": round(a.get("total_elevation_gain") or 0)}
    if a.get("average_heartrate"):
        item |= {"hr": round(a["average_heartrate"], 1), "max": round(a["max_heartrate"])}
    if hist is not None:
        item["hist"] = hist
    return item


def sync(env, folder: Path) -> dict:
    key = base64.urlsafe_b64decode(env["DATA_KEY"].strip())
    if len(key) != 32:
        raise SystemExit("DATA_KEY muss 32 Byte lang sein. Bitte mit scripts/strava_login.py erzeugen.")
    folder.mkdir(parents=True, exist_ok=True)
    token = access_token(env, key, folder)
    path = folder / "activities.enc.json"
    known = {a["id"]: a.get("hist") for a in (unseal(key, path) or {}).get("activities", [])}

    since = int(datetime.fromisoformat(env.get("SYNC_SINCE") or "2026-04-01").replace(tzinfo=timezone.utc).timestamp())
    raw, page = [], 1
    while True:
        batch = request(f"{API}/athlete/activities?after={since}&per_page=200&page={page}", token)
        raw += batch
        if len(batch) < 200:
            break
        page += 1

    budget, items = MAX_STREAMS, []
    for a in sorted(raw, key=lambda a: a["start_date_local"], reverse=True):
        hist = known.get(a["id"])
        if hist is None and budget and a.get("has_heartrate") and (a.get("sport_type") or a["type"]) in RUNS:
            budget -= 1
            try:
                hist = histogram(request(f"{API}/activities/{a['id']}/streams?keys=time,heartrate&key_by_type=true", token))
            except urllib.error.HTTPError as err:
                if err.code == 429:
                    budget = 0  # Limit erreicht: der nächste Lauf holt den Rest
                elif err.code != 404:
                    raise
        items.append(slim(a, hist))
    data = {"synced_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "activities": items}
    path.write_text(seal(key, data))
    return data


if __name__ == "__main__":
    try:
        result = sync(os.environ, Path(sys.argv[1]))
    except urllib.error.HTTPError as err:
        hint = {401: "Zugang ungültig. Bitte scripts/strava_login.py erneut ausführen.",
                400: "Token oder Client-Daten falsch. Bitte die GitHub-Secrets prüfen.",
                403: "Strava verweigert den Zugriff. Ist das Abo aktiv?", 429: "Anfragelimit erreicht."}.get(err.code, "")
        raise SystemExit(f"Strava antwortet mit {err.code}. {hint}")
    # Das Protokoll ist öffentlich: nur die Anzahl ausgeben.
    print(f"{len(result['activities'])} Aktivitäten verschlüsselt gespeichert.")
