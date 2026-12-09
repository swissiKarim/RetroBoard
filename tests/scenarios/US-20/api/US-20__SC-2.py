# scenario-id: US-20/SC-2
"""
GET /healthz returns 200 with {status:'ok', db:'ok'} when PostgreSQL is reachable.
Then: status equals 200; body.status equals "ok"; body.db equals "ok"
"""
import json
import os
import urllib.request
import urllib.error

base_url = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000"))
url = base_url.rstrip("/") + "/healthz"

try:
    with urllib.request.urlopen(url, timeout=10) as resp:
        status = resp.status
        body = json.loads(resp.read().decode())
except urllib.error.HTTPError as e:
    status = e.code
    try:
        body = json.loads(e.read().decode())
    except Exception:
        body = {}
except Exception as e:
    status = 0
    body = {"error": str(e)}

print(json.dumps({"status": status, "headers": {}, "body": body}))
