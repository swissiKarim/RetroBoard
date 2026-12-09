# scenario-id: US-04/SC-4
# AC-2: GET /invites/:token/accept adds user to team and invalidates token → 200, body.joined = true
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.0.1.1"):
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
                return resp.status, json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            raw = e.read()
            self._update(e.headers.get_all("Set-Cookie") or [])
            try: body = json.loads(raw) if raw else {}
            except: body = {}
            return e.code, body

try:
    owner = S(ip="10.0.4.1")
    owner.request("POST", "/auth/register", {"email": "sc4-owner@retroboard-test.invalid", "password": "Test1234!"})
    owner.request("POST", "/auth/login",    {"email": "sc4-owner@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf1 = owner.request("GET", "/auth/csrf-token")
    _, team = owner.request("POST", "/teams", {"name": "SC4 Team"}, xh={"x-csrf-token": csrf1.get("csrfToken", "")})
    team_id = team.get("id", "nonexistent")
    _, csrf2 = owner.request("GET", "/auth/csrf-token")
    _, invite = owner.request("POST", f"/teams/{team_id}/invites", {}, xh={"x-csrf-token": csrf2.get("csrfToken", "")})
    token = invite.get("token", "")

    joiner = S(ip="10.0.4.2")
    joiner.request("POST", "/auth/register", {"email": "sc4-joiner@retroboard-test.invalid", "password": "Test1234!"})
    joiner.request("POST", "/auth/login",    {"email": "sc4-joiner@retroboard-test.invalid", "password": "Test1234!"})
    status, body = joiner.request("GET", f"/invites/{token}/accept")
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)
