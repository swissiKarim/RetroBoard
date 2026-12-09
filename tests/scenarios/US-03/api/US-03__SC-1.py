# scenario-id: US-03/SC-1
import os, json, urllib.request, urllib.error

base = os.environ["ASB_API_BASE"].rstrip("/")

req = urllib.request.Request(
    f"{base}/auth/register",
    data=json.dumps({"email": "new@test.com", "password": "Secret123!"}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
try:
    with urllib.request.urlopen(req) as resp:
        status = resp.status
        body = json.loads(resp.read())
except urllib.error.HTTPError as e:
    status = e.code
    body = json.loads(e.read())

print(json.dumps({"status": status, "body": body}))
