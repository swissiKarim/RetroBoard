# scenario-id: US-01/SC-1
import os
import urllib.request
import json

base_url = os.environ.get("ASB_SVC_API_URL", "http://localhost:3000")

req = urllib.request.Request(f"{base_url}/healthz")
with urllib.request.urlopen(req) as resp:
    status = resp.status
    body = json.loads(resp.read().decode())

print(json.dumps({
    "status": status,
    "headers": {},
    "body": body,
}))
