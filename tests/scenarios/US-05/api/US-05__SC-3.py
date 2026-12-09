# scenario-id: US-05/SC-3
# AC-2: Locked user session is rejected with 401
import os, json, sys, urllib.request, urllib.error, time

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

ADMIN_EMAIL = "admin@retroboard.test"
ADMIN_PASSWORD = "AdminSeed123!"

def http(method, path, payload=None, extra_headers=None, cookies=None):
    h = {"Content-Type": "application/json"}
    if extra_headers:
        h.update(extra_headers)
    if cookies:
        h["Cookie"] = cookies
    req = urllib.request.Request(
        f"{base}{path}",
        data=json.dumps(payload).encode() if payload is not None else None,
        headers=h,
        method=method,
    )
    try:
        with urllib.request.urlopen(req) as resp:
            body = json.loads(resp.read())
            return resp.status, body, resp.headers
    except urllib.error.HTTPError as e:
        try:
            body = json.loads(e.read())
        except Exception:
            body = {}
        return e.code, body, e.headers

ts = int(time.time() * 1000)

# Register a victim user
victim_email = f"sc3-victim-{ts}@test.com"
victim_password = "VictimPass123!"
status, body, _ = http("POST", "/auth/register", {"email": victim_email, "password": victim_password})
if status not in (201, 409):
    print(json.dumps({"status": status, "body": body}))
    sys.exit(0)
victim_id = body.get("id", "unknown")

# Login as victim to get a valid session cookie
status, body, login_headers = http(
    "POST", "/auth/login",
    {"email": victim_email, "password": victim_password},
    extra_headers={"X-Forwarded-For": f"10.7.1.{ts % 200 + 1}"},
)
if status != 200:
    print(json.dumps({"status": status, "body": body}))
    sys.exit(0)
raw_cookie = login_headers.get("Set-Cookie", "")
victim_cookie = raw_cookie.split(";")[0] if raw_cookie else ""

# Login as seeded admin
status, body, admin_login_headers = http(
    "POST", "/auth/login",
    {"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
    extra_headers={"X-Forwarded-For": f"10.7.2.{ts % 200 + 1}"},
)
if status != 200:
    print(json.dumps({"status": status, "body": {"error": "admin login failed", "detail": body}}))
    sys.exit(0)
raw_admin_cookie = admin_login_headers.get("Set-Cookie", "")
admin_cookie = raw_admin_cookie.split(";")[0] if raw_admin_cookie else ""

# Admin locks the victim
status, body, _ = http("PATCH", f"/admin/users/{victim_id}", {"locked": True}, cookies=admin_cookie)
if status != 200:
    print(json.dumps({"status": status, "body": {"error": "lock failed", "detail": body}}))
    sys.exit(0)

# Victim's existing session should now be rejected with 401
status, body, _ = http("GET", "/protected", cookies=victim_cookie)

print(json.dumps({"status": status, "body": body}))
