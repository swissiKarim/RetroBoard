# scenario-id: US-04/SC-2
# AC-1: GET /teams/:id returns 403 for non-members
import sys, json, os
sys.path.insert(0, os.path.dirname(__file__))
from _helper import Session

try:
    # Owner creates team
    owner = Session()
    owner.request("POST", "/auth/register", {"email": "sc2-owner@retroboard-test.invalid", "password": "Test1234!"})
    owner.request("POST", "/auth/login",    {"email": "sc2-owner@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf = owner.request("GET", "/auth/csrf-token")
    _, team = owner.request("POST", "/teams", {"name": "SC2 Team"}, {"x-csrf-token": csrf.get("csrfToken", "")})
    team_id = team.get("id", "nonexistent")

    # Non-member tries GET /teams/:id
    stranger = Session()
    stranger.request("POST", "/auth/register", {"email": "sc2-stranger@retroboard-test.invalid", "password": "Test1234!"})
    stranger.request("POST", "/auth/login",    {"email": "sc2-stranger@retroboard-test.invalid", "password": "Test1234!"})
    status, body = stranger.request("GET", f"/teams/{team_id}")
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
