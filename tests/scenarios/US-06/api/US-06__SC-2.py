# scenario-id: US-06/SC-2
# AC-1: Non-team-member cannot create retro for a team → 403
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
    # Owner creates a team
    owner = S(ip="10.0.1.2")
    owner.request("POST", "/auth/register", {"email": "sc2-owner@retroboard-test.invalid", "password": "Test1234!"})
    owner.request("POST", "/auth/login",    {"email": "sc2-owner@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf_owner = owner.request("GET", "/auth/csrf-token")
    _, team = owner.request("POST", "/teams", {"name": "SC2 Team"}, xh={"x-csrf-token": csrf_owner.get("csrfToken", "")})
    team_id = team.get("id", "")

    # Stranger (non-member) tries to create a retro for that team
    stranger = S(ip="10.0.1.3")
    stranger.request("POST", "/auth/register", {"email": "sc2-stranger@retroboard-test.invalid", "password": "Test1234!"})
    stranger.request("POST", "/auth/login",    {"email": "sc2-stranger@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf_stranger = stranger.request("GET", "/auth/csrf-token")
    status, body = stranger.request("POST", "/retros",
        {"title": "Unauthorized Retro", "template": "MAD_SAD_GLAD", "teamId": team_id},
        xh={"x-csrf-token": csrf_stranger.get("csrfToken", "")})
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)
