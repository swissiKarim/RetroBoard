# scenario-id: US-11/SC-1
# AC-1: GET /retros/:id/export/markdown returns markdown with groups sorted by votes then "## "
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.7.1.1"):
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
                ct = resp.headers.get("Content-Type", "")
                return resp.status, raw, ct
        except urllib.error.HTTPError as e:
            raw = e.read()
            self._update(e.headers.get_all("Set-Cookie") or [])
            ct = e.headers.get("Content-Type", "")
            return e.code, raw, ct

try:
    s = S()
    # Register + login
    s.request("POST", "/auth/register", {"email": "sc1-export-md@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login", {"email": "sc1-export-md@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf_raw, _ = s.request("GET", "/auth/csrf-token")
    csrf = json.loads(csrf_raw).get("csrfToken", "")

    # Create team
    _, team_raw, _ = s.request("POST", "/teams", {"name": "SC1 Export MD Team"}, xh={"x-csrf-token": csrf})
    team_id = json.loads(team_raw).get("id", "")

    # Create retro
    _, csrf_raw, _ = s.request("GET", "/auth/csrf-token")
    csrf = json.loads(csrf_raw).get("csrfToken", "")
    _, retro_raw, _ = s.request("POST", "/retros",
        {"title": "SC1 Export Retro", "template": "START_STOP_CONTINUE", "teamId": team_id},
        xh={"x-csrf-token": csrf})
    retro_id = json.loads(retro_raw).get("id", "")

    # Advance to DONE (4 phase transitions)
    for _ in range(4):
        _, csrf_raw, _ = s.request("GET", "/auth/csrf-token")
        csrf = json.loads(csrf_raw).get("csrfToken", "")
        s.request("POST", f"/retros/{retro_id}/phase", None, xh={"x-csrf-token": csrf})

    # GET export/markdown
    status, body_raw, content_type = s.request("GET", f"/retros/{retro_id}/export/markdown")
    body_text = body_raw.decode("utf-8", errors="replace") if isinstance(body_raw, bytes) else body_raw

    print(json.dumps({
        "status": status,
        "headers": {"content-type": content_type},
        "body": body_text,
    }))
except Exception as ex:
    print(json.dumps({"status": 0, "headers": {}, "body": str(ex)}))
    sys.exit(0)
