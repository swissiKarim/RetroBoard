# scenario-id: US-11/SC-2
# AC-2: GET /retros/:id/export/pdf returns a PDF binary (status 200, content-type application/pdf)
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.7.1.2"):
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
    s.request("POST", "/auth/register", {"email": "sc2-export-pdf@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login", {"email": "sc2-export-pdf@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf_raw, _ = s.request("GET", "/auth/csrf-token")
    csrf = json.loads(csrf_raw).get("csrfToken", "")

    # Create team
    _, team_raw, _ = s.request("POST", "/teams", {"name": "SC2 Export PDF Team"}, xh={"x-csrf-token": csrf})
    team_id = json.loads(team_raw).get("id", "")

    # Create retro
    _, csrf_raw, _ = s.request("GET", "/auth/csrf-token")
    csrf = json.loads(csrf_raw).get("csrfToken", "")
    _, retro_raw, _ = s.request("POST", "/retros",
        {"title": "SC2 Export PDF Retro", "template": "MAD_SAD_GLAD", "teamId": team_id},
        xh={"x-csrf-token": csrf})
    retro_id = json.loads(retro_raw).get("id", "")

    # Advance to DONE (4 phase transitions)
    for _ in range(4):
        _, csrf_raw, _ = s.request("GET", "/auth/csrf-token")
        csrf = json.loads(csrf_raw).get("csrfToken", "")
        s.request("POST", f"/retros/{retro_id}/phase", None, xh={"x-csrf-token": csrf})

    # GET export/pdf
    status, body_raw, content_type = s.request("GET", f"/retros/{retro_id}/export/pdf")

    # Represent body as a flag (PDF binary is not JSON-serialisable)
    is_pdf = isinstance(body_raw, bytes) and body_raw[:4] == b"%PDF"

    print(json.dumps({
        "status": status,
        "headers": {"content-type": content_type},
        "body": {"is_pdf": is_pdf, "size": len(body_raw) if isinstance(body_raw, bytes) else 0},
    }))
except Exception as ex:
    print(json.dumps({"status": 0, "headers": {}, "body": {"error": str(ex)}}))
    sys.exit(0)
