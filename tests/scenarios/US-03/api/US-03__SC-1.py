# scenario-id: US-03/SC-1
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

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
    try:
        body = json.loads(e.read())
    except Exception:
        body = {}
except Exception as ex:
    print(f"EXCEPTION: {ex}", file=sys.stderr)
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)

print(json.dumps({"status": status, "body": body}))
