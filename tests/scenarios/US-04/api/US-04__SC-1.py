# scenario-id: US-04/SC-1
# AC-1: POST /teams creates team and creator becomes owner → 201, body.name = "Team Alpha"
import sys, json, os
sys.path.insert(0, os.path.dirname(__file__))
from _helper import Session

try:
    s = Session()
    s.request("POST", "/auth/register", {"email": "sc1-owner@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login",    {"email": "sc1-owner@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf = s.request("GET", "/auth/csrf-token")
    status, body = s.request("POST", "/teams", {"name": "Team Alpha"}, {"x-csrf-token": csrf.get("csrfToken", "")})
    print(json.dumps({"status": status, "body": body}))
except Exception as ex:
    print(json.dumps({"status": 0, "body": {"error": str(ex)}}))
