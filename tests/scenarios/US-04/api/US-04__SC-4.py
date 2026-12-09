# scenario-id: US-04/SC-4
# AC-2: GET /invites/:token/accept adds user to team and invalidates token → 200, body.joined = true
import sys, json, os
sys.path.insert(0, os.path.dirname(__file__))
from _helper import Session

try:
    # Owner creates team and invite
    owner = Session()
    owner.request("POST", "/auth/register", {"email": "sc4-owner@retroboard-test.invalid", "password": "Test1234!"})
    owner.request("POST", "/auth/login",    {"email": "sc4-owner@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf1 = owner.request("GET", "/auth/csrf-token")
    _, team = owner.request("POST", "/teams", {"name": "SC4 Team"}, {"x-csrf-token": csrf1.get("csrfToken", "")})
    team_id = team.get("id", "nonexistent")

    _, csrf2 = owner.request("GET", "/auth/csrf-token")
    _, invite = owner.request("POST", f"/teams/{team_id}/invites", {}, {"x-csrf-token": csrf2.get("csrfToken", "")})
    token = invite.get("token", "")

    # New user accepts invite
    joiner = Session()
    joiner.request("POST", "/auth/register", {"email": "sc4-joiner@retroboard-test.invalid", "password": "Test1234!"})
    joiner.request("POST", "/auth/login",    {"email": "sc4-joiner@retroboard-test.invalid", "password": "Test1234!"})
    status, body = joiner.request("GET", f"/invites/{token}/accept")
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
