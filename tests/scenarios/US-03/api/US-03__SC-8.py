# scenario-id: US-03/SC-8
import os, json, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

# POST to a state-changing endpoint without a CSRF token
# /teams is a state-changing POST that requires CSRF
req = urllib.request.Request(
    f"{base}/teams",
    data=json.dumps({"name": "csrf-test-team"}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
try:
    with urllib.request.urlopen(req) as resp:
        status = resp.status
        body = json.loads(resp.read())
except urllib.error.HTTPError as e:
    status = e.code
    try:
        body = json.loads(e.read())
    except Exception:
        body = {}

print(json.dumps({"status": status, "body": body}))
