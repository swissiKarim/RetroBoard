# scenario-id: US-04/SC-6
# AC-3: DELETE /teams/:id returns 403 for non-owner
import sys, json, os
sys.path.insert(0, os.path.dirname(__file__))
from _helper import Session

try:
    # Owner creates team
    owner = Session()
    owner.request("POST", "/auth/register", {"email": "sc6-owner@retroboard-test.invalid", "password": "Test1234!"})
    owner.request("POST", "/auth/login",    {"email": "sc6-owner@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf1 = owner.request("GET", "/auth/csrf-token")
    _, team = owner.request("POST", "/teams", {"name": "SC6 Team"}, {"x-csrf-token": csrf1.get("csrfToken", "")})
    team_id = team.get("id", "nonexistent")

    # Non-owner tries to delete
    stranger = Session()
    stranger.request("POST", "/auth/register", {"email": "sc6-stranger@retroboard-test.invalid", "password": "Test1234!"})
    stranger.request("POST", "/auth/login",    {"email": "sc6-stranger@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf2 = stranger.request("GET", "/auth/csrf-token")
    status, body = stranger.request("DELETE", f"/teams/{team_id}", {}, {"x-csrf-token": csrf2.get("csrfToken", "")})
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
