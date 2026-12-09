# scenario-id: US-21/SC-1
# AC-1: API responses include X-Content-Type-Options and X-Frame-Options headers
import json
import os
import urllib.request

base_url = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "")).rstrip("/")

req = urllib.request.Request(f"{base_url}/healthz")
with urllib.request.urlopen(req) as resp:
    status = resp.status
    headers = {k.lower(): v for k, v in resp.getheaders()}
    body = json.loads(resp.read().decode())

print(json.dumps({
    "status": status,
    "headers": headers,
    "body": body,
}))
