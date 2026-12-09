# scenario-id: US-03/SC-2
import os, json, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

payload = json.dumps({"email": "dup@test.com", "password": "Secret123!"}).encode()

def register():
    req = urllib.request.Request(
        f"{base}/auth/register",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

# First registration
register()
# Second registration — must be 409
status, body = register()

print(json.dumps({"status": status, "body": body}))
