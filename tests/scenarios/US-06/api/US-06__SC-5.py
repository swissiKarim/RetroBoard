# scenario-id: US-06/SC-5
# AC-2: Non-facilitator cannot advance phase → 403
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
    # Facilitator creates team and retro
    fac = S(ip="10.0.1.4")
    fac.request("POST", "/auth/register", {"email": "sc5-fac@retroboard-test.invalid", "password": "Test1234!"})
    fac.request("POST", "/auth/login",    {"email": "sc5-fac@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf_fac = fac.request("GET", "/auth/csrf-token")
    _, team = fac.request("POST", "/teams", {"name": "SC5 Team"}, xh={"x-csrf-token": csrf_fac.get("csrfToken", "")})
    team_id = team.get("id", "")
    _, csrf_fac2 = fac.request("GET", "/auth/csrf-token")
    _, retro = fac.request("POST", "/retros",
        {"title": "SC5 Retro", "template": "START_STOP_CONTINUE", "teamId": team_id},
        xh={"x-csrf-token": csrf_fac2.get("csrfToken", "")})
    retro_id = retro.get("id", "")

    # Generate invite for participant
    _, csrf_inv = fac.request("GET", "/auth/csrf-token")
    _, inv_body = fac.request("POST", f"/teams/{team_id}/invites", None,
        xh={"x-csrf-token": csrf_inv.get("csrfToken", "")})
    token = inv_body.get("token", "")

    # Participant joins via invite
    part = S(ip="10.0.1.5")
    part.request("POST", "/auth/register", {"email": "sc5-part@retroboard-test.invalid", "password": "Test1234!"})
    part.request("POST", "/auth/login",    {"email": "sc5-part@retroboard-test.invalid", "password": "Test1234!"})
    part.request("GET", f"/invites/{token}/accept")

    # Participant tries to advance phase → 403
    _, csrf_part = part.request("GET", "/auth/csrf-token")
    status, body = part.request("POST", f"/retros/{retro_id}/phase", None,
        xh={"x-csrf-token": csrf_part.get("csrfToken", "")})
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)
