# scenario-id: US-21/SC-2
# AC-2: DELETE /users/me removes all personal data
import json
import os
import urllib.request
import urllib.error
import urllib.parse
import http.cookiejar

base_url = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "")).rstrip("/")

# Use a cookie jar to persist the session cookie across requests
jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

email = "dsgvo-erasure@example.com"
password = "securePass123"

# 1. Register a new user
reg_data = json.dumps({"email": email, "password": password}).encode()
reg_req = urllib.request.Request(
    f"{base_url}/auth/register",
    data=reg_data,
    headers={"Content-Type": "application/json"},
    method="POST",
)
try:
    opener.open(reg_req)
except urllib.error.HTTPError:
    pass  # 409 if already exists — that's fine, we'll login anyway

# 2. Login
login_data = json.dumps({"email": email, "password": password}).encode()
login_req = urllib.request.Request(
    f"{base_url}/auth/login",
    data=login_data,
    headers={"Content-Type": "application/json"},
    method="POST",
)
login_resp = opener.open(login_req)
assert login_resp.status == 200, f"Login failed: {login_resp.status}"

# 3. DELETE /users/me
del_req = urllib.request.Request(
    f"{base_url}/users/me",
    method="DELETE",
)
del_resp = opener.open(del_req)
status = del_resp.status
body = json.loads(del_resp.read().decode())

print(json.dumps({
    "status": status,
    "headers": {},
    "body": body,
}))
