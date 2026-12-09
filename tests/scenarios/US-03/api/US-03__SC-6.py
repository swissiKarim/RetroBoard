# scenario-id: US-03/SC-6
import os, json, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

email = "sc6user@test.com"
password = "Secret123!"

def post_json(url, data, extra_headers=None):
    h = {"Content-Type": "application/json"}
    if extra_headers:
        h.update(extra_headers)
    req = urllib.request.Request(
        url,
        data=json.dumps(data).encode(),
        headers=h,
        method="POST",
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, dict(resp.headers), json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), json.loads(e.read())

# Register
post_json(f"{base}/auth/register", {"email": email, "password": password})

# Login to get session cookie
status, headers, body = post_json(f"{base}/auth/login", {"email": email, "password": password})
set_cookie = headers.get("Set-Cookie", headers.get("set-cookie", ""))
# Extract only the cookie name=value part (before first semicolon)
session_cookie = set_cookie.split(";")[0] if set_cookie else ""

# Logout
logout_status, _, logout_body = post_json(
    f"{base}/auth/logout",
    {},
    extra_headers={"Cookie": session_cookie},
)

print(json.dumps({"status": logout_status, "body": logout_body}))
