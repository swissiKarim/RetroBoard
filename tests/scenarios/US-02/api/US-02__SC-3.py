# scenario-id: US-02/SC-3
import os
import json
import urllib.request
import urllib.error

base_url = os.environ.get("ASB_SVC_API_URL", "http://localhost:3000")

def request(method, path, body=None):
    url = f"{base_url}{path}"
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"} if data else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            raw = resp.read()
            try:
                return resp.status, json.loads(raw) if raw else {}
            except Exception:
                return resp.status, {}
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw) if raw else {}
        except Exception:
            return e.code, {}

# 1. Create a team
status, team = request("POST", "/teams", {"name": "Test Team"})
assert status == 201, f"Expected 201 creating team, got {status}"
team_id = team["id"]

# 2. Delete the team (cascade should remove all dependent rows)
del_status, _ = request("DELETE", f"/teams/{team_id}")
assert del_status == 204, f"Expected 204 on delete, got {del_status}"

# 3. Verify team no longer exists
exists_status, exists_body = request("GET", f"/teams/{team_id}/exists")
assert exists_status == 200, f"Expected 200 on exists check, got {exists_status}"

team_exists = exists_body.get("teamExists", True)

print(json.dumps({
    "status": del_status,
    "headers": {},
    "body": {
        "teamExists": team_exists,
    },
}))
