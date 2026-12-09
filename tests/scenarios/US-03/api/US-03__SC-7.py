# scenario-id: US-03/SC-7
import os, json, urllib.request, urllib.error

base = os.environ["ASB_API_BASE"].rstrip("/")

# Access protected endpoint without any session cookie
req = urllib.request.Request(
    f"{base}/protected",
    headers={"Content-Type": "application/json"},
    method="GET",
)
try:
    with urllib.request.urlopen(req) as resp:
        status = resp.status
        body = json.loads(resp.read())
except urllib.error.HTTPError as e:
    status = e.code
    body = json.loads(e.read())

print(json.dumps({"status": status, "body": body}))
