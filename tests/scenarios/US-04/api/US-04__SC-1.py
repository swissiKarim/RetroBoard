# scenario-id: US-04/SC-1
# AC-1: POST /teams creates team and creator becomes owner → 201, body.name = "Team Alpha"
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
    s = Session()
    email = "sc1-owner@retroboard-test.invalid"
    s.request("POST", "/auth/register", {"email": email, "password": "Test1234!"})
    s.request("POST", "/auth/login", {"email": email, "password": "Test1234!"})
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf_token = csrf_body.get("csrfToken", "")

    status, body = s.request("POST", "/teams", {"name": "Team Alpha"}, {"x-csrf-token": csrf_token})
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)
