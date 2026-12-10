# scenario-id: US-12/SC-2
# AC-2: SSE delivers phase_changed event when facilitator advances phase
import os, json, sys, urllib.request, urllib.error, threading, time

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.12.2.1"):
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
    # Register + login
    s.request("POST", "/auth/register", {"email": "sc2-sse-phase@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login", {"email": "sc2-sse-phase@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")

    # Create team
    _, team = s.request("POST", "/teams", {"name": "SC2 SSE Phase Team"}, xh={"x-csrf-token": csrf})
    team_id = team.get("id", "")

    # Create retro (starts in COLLECT phase)
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")
    _, retro = s.request("POST", "/retros",
        {"title": "SC2 SSE Phase Retro", "template": "MAD_SAD_GLAD", "teamId": team_id},
        xh={"x-csrf-token": csrf})
    retro_id = retro.get("id", "")

    # Collect SSE events in background
    received_event = {}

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
                    if line.startswith("data:") and current_type == "phase_changed":
                        try:
                            data = json.loads(line.split(":", 1)[1].strip())
                            received_event["type"] = current_type
                            received_event["data"] = data
                        except Exception:
                            received_event["type"] = current_type
                            received_event["data"] = {}
                        break
        except Exception as ex:
            received_event["error"] = str(ex)

    t = threading.Thread(target=listen_sse, daemon=True)
    t.start()

    # Give SSE time to connect
    time.sleep(0.5)

    # Advance phase COLLECT → GROUP (triggers phase_changed with phase="GROUP")
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")
    s.request("POST", f"/retros/{retro_id}/phase", None, xh={"x-csrf-token": csrf})

    # Wait up to 3s for the SSE event
    t.join(timeout=3.0)

    event_type = received_event.get("type", "")
    event_data = received_event.get("data", {})

    print(json.dumps({
        "status": 200,
        "headers": {},
        "body": {
            "event": {
                "type": event_type,
                "data": event_data,
            }
        }
    }))
except Exception as ex:
    print(json.dumps({"status": 0, "headers": {}, "body": {"event": {"type": "", "data": {}}, "error": str(ex)}}))
    sys.exit(0)
