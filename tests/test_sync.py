import base64
import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

calls, tokens = [], []


class Fake(BaseHTTPRequestHandler):
    """Steht für Strava: tauscht bei jeder Anmeldung das Refresh-Token."""
    def reply(self, value, code=200):
        self.send_response(code); self.end_headers(); self.wfile.write(json.dumps(value).encode())

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"])).decode()
        tokens.append(body.split("refresh_token=")[-1])
        self.reply({"access_token": "a", "refresh_token": f"neu{len(tokens)}"})

    def do_GET(self):
        calls.append(self.path)
        if self.headers["Authorization"] != "Bearer a":
            return self.reply({}, 401)
        if "streams" in self.path:
            return self.reply({"time": {"data": [0, 1, 3, 60]}, "heartrate": {"data": [100, 140, 140, 150]}})
        base = {"start_date_local": "2027-01-01T10:00:00Z", "distance": 5205, "moving_time": 2134, "name": "GEHEIM", "start_latlng": [1, 2]}
        self.reply([base | {"id": 1, "sport_type": "Run", "has_heartrate": True, "average_heartrate": 150.2, "max_heartrate": 170}, base | {"id": 2, "sport_type": "Ride"}])

    def log_message(self, *args): pass


class SyncTest(unittest.TestCase):
    def test_sync(self):
        server = HTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}"
        os.environ |= {"STRAVA_API_BASE": url, "STRAVA_TOKEN_URL": url + "/token", "NO_PROXY": "127.0.0.1", "no_proxy": "127.0.0.1"}
        sys.path.insert(0, str(Path(__file__).parents[1] / "scripts"))
        import strava_sync as s
        key = os.urandom(32)
        env = {"STRAVA_CLIENT_ID": "1", "STRAVA_CLIENT_SECRET": "s", "STRAVA_REFRESH_TOKEN": "start", "DATA_KEY": base64.urlsafe_b64encode(key).decode()}
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            data = s.sync(env, folder)
            self.assertEqual(data["activities"][0], {"id": 1, "date": "2027-01-01", "type": "Run", "km": 5.21, "sec": 2134, "elev": 0, "hr": 150.2, "max": 170, "hist": {"140": 3}})
            s.sync(env, folder)
            self.assertEqual(tokens, ["start", "neu1"], "getauschtes Token wird weiterverwendet")
            self.assertEqual(sum("streams" in c for c in calls), 1, "Pulsdaten nur einmal laden")
            s.sync(env | {"STRAVA_REFRESH_TOKEN": "frisch"}, folder)
            self.assertEqual(tokens[-1], "frisch", "neu gesetztes Secret hat Vorrang")
            self.assertEqual(s.unseal(key, folder / "activities.enc.json")["activities"][1]["type"], "Ride")
            self.assertIsNone(s.unseal(key, folder / "token.enc.json"), "App-Schlüssel öffnet das Token nicht")
            self.assertNotIn("GEHEIM", json.dumps(data))
        server.shutdown()


if __name__ == "__main__":
    unittest.main()
