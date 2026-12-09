# scenario-id: US-13/SC-1
import os
import urllib.request
import json

base_url = os.environ.get("ASB_SVC_WEB_URL", "http://localhost:5173")

req = urllib.request.Request(f"{base_url}/")
with urllib.request.urlopen(req) as resp:
    status = resp.status
    content_type = resp.headers.get("Content-Type", "")
    body = resp.read().decode("utf-8", errors="replace")

print(json.dumps({
    "status": status,
    "headers": {
        "content-type": content_type,
    },
    "body": body,
}))
