# scenario-id: US-11/SC-3
# AC-3: Export is not accessible before retro reaches DONE phase — returns 422
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.7.1.3"):
        self._cookies = {}
        self._ip = ip
    def _update(self, all_sc):
        for sc in (all_sc or []):
            part = sc.split(";")[0].strip()
            if "=" in part:
                n, v = part.split("=", 1)
                self._cookies[n.strip()] = v.strip()
    def _ch(self):
        return "; ".join(f"{k}={v}" for k, v in self._cookies.items())
    def request(self, method, path, payload=None, xh=None):
        data = json.dumps(payload).encode() if payload is not None else None
        h = {"X-Forwarded-For": self._ip}
        if data is not None: h["Content-Type"] = "application/json"
        ch = self._ch()
        if ch: h["Cookie"] = ch
        if xh: h.update(xh)
        r = urllib.request.Request(f"{base}{path}", data=data, headers=h, method=method)
        try:
            with urllib.request.urlopen(r) as resp:
                raw = resp.read()
                self._update(resp.headers.get_all("Set-Cookie") or [])
                try:
                    body = json.loads(raw) if raw else {}
                except Exception:
                    body = {}
                return resp.status, body
        except urllib.error.HTTPError as e:
            raw = e.read()
            self._update(e.headers.get_all("Set-Cookie") or [])
            try:
                body = json.loads(raw) if raw else {}
            except Exception:
                body = {}
            return e.code, body

try:
    s = S()
    # Register + login
    s.request("POST", "/auth/register", {"email": "sc3-export-phase@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login", {"email": "sc3-export-phase@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf = s.request("GET", "/auth/csrf-token")
    csrf_token = csrf.get("csrfToken", "")

    # Create team
    _, team = s.request("POST", "/teams", {"name": "SC3 Phase Gate Team"}, xh={"x-csrf-token": csrf_token})
    team_id = team.get("id", "")

    # Create retro — starts in COLLECT phase (not DONE)
    _, csrf = s.request("GET", "/auth/csrf-token")
    csrf_token = csrf.get("csrfToken", "")
    _, retro = s.request("POST", "/retros",
        {"title": "SC3 Phase Gate Retro", "template": "FOUR_LS", "teamId": team_id},
        xh={"x-csrf-token": csrf_token})
    retro_id = retro.get("id", "")

    # Attempt export while still in COLLECT phase — must return 422
    status, body = s.request("GET", f"/retros/{retro_id}/export/markdown")

    print(json.dumps({
        "status": status,
        "headers": {},
        "body": body,
    }))
except Exception as ex:
    print(json.dumps({"status": 0, "headers": {}, "body": {"error": str(ex)}}))
    sys.exit(0)
