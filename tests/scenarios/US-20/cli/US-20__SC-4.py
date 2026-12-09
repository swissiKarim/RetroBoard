# scenario-id: US-20/SC-4
"""
docker compose api container outputs structured log lines (not plain text).
Then: stdout contains '"level"'

We verify by starting the API subprocess and checking its stdout contains JSON
log lines with a "level" field (pino JSON format).
"""
import json
import os
import subprocess
import threading
import time
import urllib.request

# Driver lives at tests/scenarios/US-20/cli/ → go up 4 levels to reach workspace root
_here = os.path.dirname(os.path.abspath(__file__))
api_dir = os.path.abspath(os.path.join(_here, "..", "..", "..", "..", "api"))

env = os.environ.copy()

# Ensure DATABASE_URL is set
if not env.get("DATABASE_URL"):
    host = env.get("DB_HOST", "pg")
    port = env.get("DB_PORT", "5432")
    user = env.get("DB_USER", "retroboard")
    pwd  = env.get("DB_PASSWORD", "retroboard")
    name = env.get("DB_NAME", "retroboard")
    env["DATABASE_URL"] = f"postgresql://{user}:{pwd}@{host}:{port}/{name}"

env["PORT"] = "3097"

raw_output = []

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
        raw_output.append(line)

t = threading.Thread(target=reader, daemon=True)
t.start()

# Wait for startup
time.sleep(4)

# Hit endpoint to generate more log output
try:
    with urllib.request.urlopen("http://127.0.0.1:3097/healthz", timeout=5) as r:
        r.read()
except Exception:
    pass

time.sleep(1)
proc.terminate()
try:
    proc.wait(timeout=5)
except Exception:
    proc.kill()

combined = "".join(raw_output)

# Output the combined stdout so the platform can check: stdout contains '"level"'
print(json.dumps({"stdout": combined}))
