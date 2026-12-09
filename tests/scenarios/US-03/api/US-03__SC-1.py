# scenario-id: US-03/SC-1
import os, json, sys, urllib.request, urllib.error

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

email = "new@test.com"
password = "Secret123!"

req = urllib.request.Request(
    f"{base}/auth/register",
    data=json.dumps({"email": email, "password": password}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
try:
    with urllib.request.urlopen(req) as resp:
        status = resp.status
        raw = resp.read()
        body = json.loads(raw)
except urllib.error.HTTPError as e:
    status = e.code
    raw = e.read()
    try:
        body = json.loads(raw)
    except Exception:
        body = {"raw": raw.decode("utf-8", errors="replace")}
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
    sys.exit(0)

print(json.dumps({"status": status, "body": body}))
