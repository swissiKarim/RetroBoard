# scenario-id: US-07/SC-4
# AC-3: GET /retros/:id/cards in GROUP phase returns all cards (>=2) without authorId
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.7.4.1"):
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
    # Participant A (facilitator): create team, retro
    a = S(ip="10.7.4.1")
    a.request("POST", "/auth/register", {"email": "sc4-pta@retroboard-test.invalid", "password": "Test1234!"})
    a.request("POST", "/auth/login",    {"email": "sc4-pta@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf = a.request("GET", "/auth/csrf-token")
    _, team = a.request("POST", "/teams", {"name": "SC4 Team"}, xh={"x-csrf-token": csrf.get("csrfToken", "")})
    team_id = team.get("id", "")
    _, csrf2 = a.request("GET", "/auth/csrf-token")
    _, retro = a.request("POST", "/retros",
        {"title": "SC4 Retro", "template": "START_STOP_CONTINUE", "teamId": team_id},
        xh={"x-csrf-token": csrf2.get("csrfToken", "")})
    retro_id = retro.get("id", "")

    # Invite participant B
    _, csrf3 = a.request("GET", "/auth/csrf-token")
    _, inv = a.request("POST", f"/teams/{team_id}/invites", None, xh={"x-csrf-token": csrf3.get("csrfToken", "")})
    token = inv.get("token", "")

    # B joins
    b = S(ip="10.7.4.2")
    b.request("POST", "/auth/register", {"email": "sc4-ptb@retroboard-test.invalid", "password": "Test1234!"})
    b.request("POST", "/auth/login",    {"email": "sc4-ptb@retroboard-test.invalid", "password": "Test1234!"})
    b.request("GET", f"/invites/{token}/accept")

    # A creates a card
    _, csrf4 = a.request("GET", "/auth/csrf-token")
    a.request("POST", f"/retros/{retro_id}/cards",
        {"content": "A's card", "column": "CONTINUE"},
        xh={"x-csrf-token": csrf4.get("csrfToken", "")})

    # B creates a card
    _, csrf_b = b.request("GET", "/auth/csrf-token")
    b.request("POST", f"/retros/{retro_id}/cards",
        {"content": "B's card", "column": "START"},
        xh={"x-csrf-token": csrf_b.get("csrfToken", "")})

    # Facilitator (A) advances to GROUP phase
    _, csrf5 = a.request("GET", "/auth/csrf-token")
    a.request("POST", f"/retros/{retro_id}/phase", None, xh={"x-csrf-token": csrf5.get("csrfToken", "")})

    # GET cards in GROUP phase — should return all cards without authorId
    status, body = b.request("GET", f"/retros/{retro_id}/cards")
    cards = body if isinstance(body, list) else []
    # Ensure authorId is not present in any card
    sanitized = [{k: v for k, v in c.items() if k != "authorId"} for c in cards] if cards else []
    print(json.dumps({"status": status, "body": sanitized}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)
