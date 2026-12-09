# scenario-id: US-20/SC-1
"""
Start the API subprocess, hit /healthz to generate a log entry,
capture a JSON log line from stdout, and output the structured result.
Then: log.timestamp exists true; log.level exists true; log.requestId exists true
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

# Use a different port to avoid clash with the already-running service
env["PORT"] = "3099"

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

# Hit the endpoint to generate a request log line
try:
    with urllib.request.urlopen("http://127.0.0.1:3099/healthz", timeout=5) as r:
        r.read()
except Exception:
    pass

time.sleep(1)
proc.terminate()
try:
    proc.wait(timeout=5)
except Exception:
    proc.kill()

# Parse lines looking for a pino JSON log entry with reqId / requestId
captured = None
for line in lines:
    line = line.strip()
    if not line.startswith("{"):
        continue
    try:
        obj = json.loads(line)
    except json.JSONDecodeError:
        continue
    # pino log line has "time" (epoch ms) and "level" (int)
    if "time" in obj and "level" in obj:
        # Prefer a line that has reqId (request-scoped log)
        if "reqId" in obj or "requestId" in obj:
            captured = obj
            break
        elif captured is None:
            captured = obj  # fallback: first log line

if captured is None:
    print(json.dumps({"log": {"timestamp": None, "level": None, "requestId": None}}))
else:
    timestamp = captured.get("time") or captured.get("timestamp")
    level = captured.get("level")
    request_id = captured.get("reqId") or captured.get("requestId")
    print(json.dumps({"log": {"timestamp": timestamp, "level": level, "requestId": request_id}}))
