# scenario-id: US-12/SC-3
# AC-3: SSE delivers vote_cast event when a vote is cast
# then={event.type equals "vote_cast"}
# then[] paths resolve on root: root["event"]["type"]
import os, json, sys, urllib.request, urllib.error, threading, time

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.12.3.1"):
        self._cookies = {}
        self._ip = ip
    def _update(self, all_sc):
        for sc in (all_sc or []):
            part = sc.split(";")[0].strip()
            if "=" in part:
                n, v = part.split("=", 1)
                self._cookies[n.strip()] = v.strip()
    def _ch(self):
        return "; ".join(f"{k}={v}" for k, v in self._cookies.items())
    def request(self, method, path, payload=None, xh=None):
        data = json.dumps(payload).encode() if payload is not None else None
        h = {"X-Forwarded-For": self._ip}
        if data is not None:
            h["Content-Type"] = "application/json"
        ch = self._ch()
        if ch:
            h["Cookie"] = ch
        if xh:
            h.update(xh)
        r = urllib.request.Request(f"{base}{path}", data=data, headers=h, method=method)
        try:
            with urllib.request.urlopen(r) as resp:
                raw = resp.read()
                self._update(resp.headers.get_all("Set-Cookie") or [])
                try:
                    return resp.status, json.loads(raw) if raw else {}
                except Exception:
                    return resp.status, {}
        except urllib.error.HTTPError as e:
            raw = e.read()
            self._update(e.headers.get_all("Set-Cookie") or [])
            try:
                return e.code, json.loads(raw) if raw else {}
            except Exception:
                return e.code, {}

try:
    s = S()
    s.request("POST", "/auth/register", {"email": "sc3-sse-vote@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login", {"email": "sc3-sse-vote@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")

    _, team = s.request("POST", "/teams", {"name": "SC3 SSE Vote Team"}, xh={"x-csrf-token": csrf})
    team_id = team.get("id", "")

    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")
    _, retro = s.request("POST", "/retros",
        {"title": "SC3 SSE Vote Retro", "template": "FOUR_LS", "teamId": team_id},
        xh={"x-csrf-token": csrf})
    retro_id = retro.get("id", "")

    # COLLECT -> GROUP
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")
    s.request("POST", f"/retros/{retro_id}/phase", None, xh={"x-csrf-token": csrf})

    # Create a group
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")
    _, group = s.request("POST", f"/retros/{retro_id}/groups",
        {"title": "SSE Vote Group"}, xh={"x-csrf-token": csrf})
    group_id = group.get("id", "")

    # GROUP -> VOTE
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")
    s.request("POST", f"/retros/{retro_id}/phase", None, xh={"x-csrf-token": csrf})

    received = {}

    def listen_sse():
        cookie_hdr = s._ch()
        h = {"Cookie": cookie_hdr, "Accept": "text/event-stream"}
        req = urllib.request.Request(f"{base}/retros/{retro_id}/events", headers=h)
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                current_type = ""
                for raw_line in resp:
                    line = raw_line.decode("utf-8", errors="replace").rstrip("\n\r")
                    if line.startswith("event:"):
                        current_type = line.split(":", 1)[1].strip()
                    if line.startswith("data:") and current_type == "vote_cast":
                        received["type"] = current_type
                        break
        except Exception as ex:
            received["error"] = str(ex)

    t = threading.Thread(target=listen_sse, daemon=True)
    t.start()
    time.sleep(0.5)

    # Cast a vote
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")
    s.request("POST", f"/retros/{retro_id}/votes",
        {"groupId": group_id}, xh={"x-csrf-token": csrf})

    t.join(timeout=3.0)

    event_type = received.get("type", "")

    # then[] path: event.type -> root["event"]["type"]
    print(json.dumps({
        "status": 200,
        "headers": {},
        "body": {},
        "event": {
            "type": event_type,
        }
    }))
except Exception as ex:
    print(json.dumps({"status": 0, "headers": {}, "body": {}, "event": {"type": ""}}))
    sys.exit(0)
