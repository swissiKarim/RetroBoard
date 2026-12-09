# scenario-id: US-04/SC-4
# AC-2: GET /invites/:token/accept adds user to team and invalidates token → 200, body.joined = true
import os, json, sys, urllib.request, urllib.error
import http.cookiejar as cookielib

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class Session:
    def __init__(self):
        self.jar = cookielib.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def request(self, method, path, payload=None, extra_headers=None):
        data = json.dumps(payload).encode() if payload is not None else None
        headers = {"Content-Type": "application/json", **(extra_headers or {})}
        req = urllib.request.Request(f"{base}{path}", data=data, headers=headers, method=method)
        try:
            with self.opener.open(req) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            try:
                body = json.loads(e.read())
            except Exception:
                body = {}
            return e.code, body

try:
    # Owner creates team and invite
    owner = Session()
    owner.request("POST", "/auth/register", {"email": "sc4-owner@retroboard-test.invalid", "password": "Test1234!"})
    owner.request("POST", "/auth/login", {"email": "sc4-owner@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf1 = owner.request("GET", "/auth/csrf-token")
    _, team_body = owner.request("POST", "/teams", {"name": "SC4 Team"}, {"x-csrf-token": csrf1.get("csrfToken", "")})
    team_id = team_body.get("id", "nonexistent")

    _, csrf2 = owner.request("GET", "/auth/csrf-token")
    _, invite_body = owner.request("POST", f"/teams/{team_id}/invites", None, {"x-csrf-token": csrf2.get("csrfToken", "")})
    token = invite_body.get("token", "")

    # New user accepts invite
    joiner = Session()
    joiner.request("POST", "/auth/register", {"email": "sc4-joiner@retroboard-test.invalid", "password": "Test1234!"})
    joiner.request("POST", "/auth/login", {"email": "sc4-joiner@retroboard-test.invalid", "password": "Test1234!"})
    status, body = joiner.request("GET", f"/invites/{token}/accept")

    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)
