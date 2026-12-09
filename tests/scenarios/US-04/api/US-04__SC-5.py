# scenario-id: US-04/SC-5
# AC-3: DELETE /teams/:id cascades all related data → 204
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    """Stateful HTTP session that tracks cookies across requests."""
    def __init__(self):
        self._cookies = {}  # name -> value

    def _update_cookies(self, all_sc):
        for sc in (all_sc or []):
            part = sc.split(";")[0].strip()
            if "=" in part:
                name, val = part.split("=", 1)
                self._cookies[name.strip()] = val.strip()

    def _cookie_header(self):
        return "; ".join(f"{k}={v}" for k, v in self._cookies.items())

    def request(self, method, path, payload=None, extra_headers=None):
        data = json.dumps(payload).encode() if payload is not None else None
        headers = {}
        if data is not None:
            headers["Content-Type"] = "application/json"
        cookie_str = self._cookie_header()
        if cookie_str:
            headers["Cookie"] = cookie_str
        if extra_headers:
            headers.update(extra_headers)
        r = urllib.request.Request(f"{base}{path}", data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(r) as resp:
                raw = resp.read()
                body = json.loads(raw) if raw else {}
                self._update_cookies(resp.headers.get_all("Set-Cookie") or [])
                return resp.status, body
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                body = json.loads(raw) if raw else {}
            except Exception:
                body = {}
            self._update_cookies(e.headers.get_all("Set-Cookie") or [])
            return e.code, body

try:
    s = S()
    s.request("POST", "/auth/register", {"email": "sc5-owner@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login", {"email": "sc5-owner@retroboard-test.invalid", "password": "Test1234!"})

    # Create team
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf_token = csrf_body.get("csrfToken", "")
    _, team = s.request("POST", "/teams", {"name": "SC5 Team"}, extra_headers={"x-csrf-token": csrf_token})
    team_id = team.get("id", "nonexistent")

    # Delete team — fresh CSRF
    _, csrf_body2 = s.request("GET", "/auth/csrf-token")
    csrf_token2 = csrf_body2.get("csrfToken", "")
    status, body = s.request("DELETE", f"/teams/{team_id}", None, extra_headers={"x-csrf-token": csrf_token2})
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)
