# scenario-id: US-03/SC-3
import os, json, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

email = "sc3user@test.com"
password = "Secret123!"

# Register first
def do_request(url, data, method="POST", headers=None, cookies=None):
    h = {"Content-Type": "application/json"}
    if headers:
        h.update(headers)
    if cookies:
        h["Cookie"] = cookies
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data else None, headers=h, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, dict(resp.headers), json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), json.loads(e.read())

do_request(f"{base}/auth/register", {"email": email, "password": password})

# Login
status, headers, body = do_request(f"{base}/auth/login", {"email": email, "password": password})

# Extract Set-Cookie header
set_cookie = headers.get("Set-Cookie", headers.get("set-cookie", ""))

print(json.dumps({
    "status": status,
    "headers": {"set-cookie": set_cookie},
    "body": body,
}))
