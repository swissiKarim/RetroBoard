# scenario-id: US-04/SC-2
# AC-1: GET /teams/:id returns 403 for non-members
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
    # Owner creates a team
    owner = Session()
    owner.request("POST", "/auth/register", {"email": "sc2-owner@retroboard-test.invalid", "password": "Test1234!"})
    owner.request("POST", "/auth/login", {"email": "sc2-owner@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf_body = owner.request("GET", "/auth/csrf-token")
    _, team_body = owner.request("POST", "/teams", {"name": "SC2 Team"}, {"x-csrf-token": csrf_body.get("csrfToken", "")})
    team_id = team_body.get("id", "nonexistent")

    # Non-member tries to GET /teams/:id
    stranger = Session()
    stranger.request("POST", "/auth/register", {"email": "sc2-stranger@retroboard-test.invalid", "password": "Test1234!"})
    stranger.request("POST", "/auth/login", {"email": "sc2-stranger@retroboard-test.invalid", "password": "Test1234!"})
    status, body = stranger.request("GET", f"/teams/{team_id}")

    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)
