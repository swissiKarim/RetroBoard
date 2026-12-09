# scenario-id: US-20/SC-3
"""
GET /healthz returns 503 with {status:'degraded', db:'error'} when PostgreSQL is unreachable.
Then: status equals 503; body.status equals "degraded"; body.db equals "error"

We start a fresh API subprocess pointing to an unreachable DB host, then hit /healthz.
"""
import json
import os
import subprocess
import threading
import time
import urllib.request
import urllib.error

# Driver lives at tests/scenarios/US-20/api/ → go up 4 levels to reach workspace root
_here = os.path.dirname(os.path.abspath(__file__))
api_dir = os.path.abspath(os.path.join(_here, "..", "..", "..", "..", "api"))

env = os.environ.copy()

# Point to a non-existent DB so the health check fails
env["DATABASE_URL"] = "postgresql://nobody:nobody@127.0.0.1:19999/nonexistent"
env["PORT"] = "3098"

lines = []

proc = subprocess.Popen(
    ["node", "dist/main.js"],
    cwd=api_dir,
    stdout=subprocess.PIPE,
    stderr=subprocess.STDOUT,
    env=env,
    text=True,
)

def reader():
    for line in proc.stdout:
        lines.append(line.strip())

t = threading.Thread(target=reader, daemon=True)
t.start()

# Wait for the server to start
time.sleep(4)

status = 0
body = {}

try:
    with urllib.request.urlopen("http://127.0.0.1:3098/healthz", timeout=10) as resp:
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

proc.terminate()
try:
    proc.wait(timeout=5)
except Exception:
    proc.kill()

print(json.dumps({"status": status, "headers": {}, "body": body}))
