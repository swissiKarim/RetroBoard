# scenario-id: US-08/SC-2
# AC-1: PATCH /groups/:id assigns cards to group → 200 with body.cardIds.length gte 1
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.8.2.1"):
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
    s = S()
    s.request("POST", "/auth/register", {"email": "sc2-grp@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login",    {"email": "sc2-grp@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf = s.request("GET", "/auth/csrf-token")
    _, team = s.request("POST", "/teams", {"name": "SC2 Group Team"}, xh={"x-csrf-token": csrf.get("csrfToken", "")})
    team_id = team.get("id", "")
    _, csrf2 = s.request("GET", "/auth/csrf-token")
    _, retro = s.request("POST", "/retros",
        {"title": "SC2 Retro", "template": "START_STOP_CONTINUE", "teamId": team_id},
        xh={"x-csrf-token": csrf2.get("csrfToken", "")})
    retro_id = retro.get("id", "")
    # Create a card in COLLECT phase
    _, csrf3 = s.request("GET", "/auth/csrf-token")
    _, card = s.request("POST", f"/retros/{retro_id}/cards",
        {"content": "Card to group", "column": "START"},
        xh={"x-csrf-token": csrf3.get("csrfToken", "")})
    card_id = card.get("id", "")
    # Advance to GROUP phase
    _, csrf4 = s.request("GET", "/auth/csrf-token")
    s.request("POST", f"/retros/{retro_id}/phase", None, xh={"x-csrf-token": csrf4.get("csrfToken", "")})
    # Create group
    _, csrf5 = s.request("GET", "/auth/csrf-token")
    _, group = s.request("POST", f"/retros/{retro_id}/groups",
        {"title": "Quick Wins"},
        xh={"x-csrf-token": csrf5.get("csrfToken", "")})
    group_id = group.get("id", "")
    group_updated_at = group.get("updatedAt", "")
    # Assign card to group using correct updatedAt
    _, csrf6 = s.request("GET", "/auth/csrf-token")
    status, body = s.request("PATCH", f"/groups/{group_id}",
        {"cardIds": [card_id], "updatedAt": group_updated_at},
        xh={"x-csrf-token": csrf6.get("csrfToken", "")})
    card_ids = body.get("cardIds", [])
    if not isinstance(card_ids, list):
        card_ids = []
    # Output cardIds as object with length field so platform can evaluate body.cardIds.length gte 1
    print(json.dumps({"status": status, "body": {"cardIds": {"length": len(card_ids)}}}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)
