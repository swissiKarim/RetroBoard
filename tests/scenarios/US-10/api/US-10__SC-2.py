# scenario-id: US-10/SC-2
# AC-2: GET /retros/:id/actions shows carried-over open actions at top (carriedOver=true)
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.10.2.1"):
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
    s.request("POST", "/auth/register", {"email": "sc2-action@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login",    {"email": "sc2-action@retroboard-test.invalid", "password": "Test1234!"})

    _, csrf = s.request("GET", "/auth/csrf-token")
    _, team = s.request("POST", "/teams", {"name": "SC2 Carry Team"}, xh={"x-csrf-token": csrf.get("csrfToken", "")})
    team_id = team.get("id", "")

    # --- Retro N ---
    _, csrf2 = s.request("GET", "/auth/csrf-token")
    _, retro_n = s.request("POST", "/retros",
        {"title": "Retro N", "template": "START_STOP_CONTINUE", "teamId": team_id},
        xh={"x-csrf-token": csrf2.get("csrfToken", "")})
    retro_n_id = retro_n.get("id", "")

    # Advance retro N to ACTIONS (COLLECT→GROUP→VOTE→ACTIONS)
    for _ in range(3):
        _, csrf_p = s.request("GET", "/auth/csrf-token")
        s.request("POST", f"/retros/{retro_n_id}/phase", None, xh={"x-csrf-token": csrf_p.get("csrfToken", "")})

    # Create an open action in retro N
    _, csrf3 = s.request("GET", "/auth/csrf-token")
    s.request("POST", f"/retros/{retro_n_id}/actions",
        {"title": "Carry me forward", "dueDate": "2025-06-01"},
        xh={"x-csrf-token": csrf3.get("csrfToken", "")})

    # --- Retro N+1 (same team) ---
    _, csrf4 = s.request("GET", "/auth/csrf-token")
    _, retro_n1 = s.request("POST", "/retros",
        {"title": "Retro N+1", "template": "START_STOP_CONTINUE", "teamId": team_id},
        xh={"x-csrf-token": csrf4.get("csrfToken", "")})
    retro_n1_id = retro_n1.get("id", "")

    # Advance retro N+1 to ACTIONS
    for _ in range(3):
        _, csrf_p = s.request("GET", "/auth/csrf-token")
        s.request("POST", f"/retros/{retro_n1_id}/phase", None, xh={"x-csrf-token": csrf_p.get("csrfToken", "")})

    # GET actions for retro N+1 — carried-over action must be first
    status, body = s.request("GET", f"/retros/{retro_n1_id}/actions")

    first = body[0] if isinstance(body, list) and len(body) > 0 else {}
    print(json.dumps({"status": status, "body": [{"carriedOver": first.get("carriedOver", False)}]}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": [{"carriedOver": False, "error": str(ex)}]}))
    sys.exit(0)
