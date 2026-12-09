# scenario-id: US-03/SC-5
import os, json, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

email = "ratelimit@test.com"
password = "Secret123!"

# Register user first
reg_req = urllib.request.Request(
    f"{base}/auth/register",
    data=json.dumps({"email": email, "password": password}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
try:
    with urllib.request.urlopen(reg_req) as r:
        pass
except urllib.error.HTTPError:
    pass  # already registered from a prior scenario is fine

# Make 6 login attempts with wrong password
last_status = 0
last_body = {}
for i in range(6):
    req = urllib.request.Request(
        f"{base}/auth/login",
        data=json.dumps({"email": email, "password": "wrongpass"}).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req) as resp:
            last_status = resp.status
            last_body = json.loads(resp.read())
    except urllib.error.HTTPError as e:
        last_status = e.code
        last_body = json.loads(e.read())

print(json.dumps({"status": last_status, "body": last_body}))
