# scenario-id: US-05/SC-1
# AC-1: PATCH /admin/users/:id returns 403 for non-admin
import os, json, sys, urllib.request, urllib.error, time

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

def http(method, path, payload=None, headers=None, cookies=None):
    h = {"Content-Type": "application/json"}
    if headers:
        h.update(headers)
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

# Register a participant (non-admin)
participant_email = f"sc1-part-{ts}@test.com"
status, body, _ = http("POST", "/auth/register", {"email": participant_email, "password": "Pass123!"})
if status not in (201, 409):
    print(json.dumps({"status": status, "body": body}))
    sys.exit(0)

# Register a target user
target_email = f"sc1-target-{ts}@test.com"
status, body, _ = http("POST", "/auth/register", {"email": target_email, "password": "Pass123!"})
target_id = body.get("id", "unknown")

# Login as participant
status, body, login_headers = http("POST", "/auth/login",
    {"email": participant_email, "password": "Pass123!"},
    headers={"X-Forwarded-For": f"10.5.1.{ts % 200 + 1}"})
if status != 200:
    print(json.dumps({"status": status, "body": body}))
    sys.exit(0)

raw_cookie = login_headers.get("Set-Cookie", "")
session_cookie = raw_cookie.split(";")[0] if raw_cookie else ""

# Participant tries PATCH /admin/users/:id — should get 403
status, body, _ = http("PATCH", f"/admin/users/{target_id}", {"locked": True}, cookies=session_cookie)

print(json.dumps({"status": status, "body": body}))
