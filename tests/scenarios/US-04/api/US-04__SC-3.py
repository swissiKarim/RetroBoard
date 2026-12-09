# scenario-id: US-04/SC-3
# AC-2: POST /teams/:id/invites generates time-limited invite token → 201, body.token exists
import sys, json, os
sys.path.insert(0, os.path.dirname(__file__))
from _helper import Session

try:
    s = Session()
    s.request("POST", "/auth/register", {"email": "sc3-owner@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login",    {"email": "sc3-owner@retroboard-test.invalid", "password": "Test1234!"})

    # Create team
    _, csrf1 = s.request("GET", "/auth/csrf-token")
    _, team = s.request("POST", "/teams", {"name": "SC3 Team"}, {"x-csrf-token": csrf1.get("csrfToken", "")})
    team_id = team.get("id", "nonexistent")

    # Generate invite — send {} not None to avoid empty-body rejection
    _, csrf2 = s.request("GET", "/auth/csrf-token")
    status, body = s.request("POST", f"/teams/{team_id}/invites", {}, {"x-csrf-token": csrf2.get("csrfToken", "")})
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
