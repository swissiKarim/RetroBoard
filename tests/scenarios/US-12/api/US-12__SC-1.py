# scenario-id: US-12/SC-1
# AC-1: SSE connection delivers card_created event within 2 seconds
# then={event.type equals "card_created"; event.latencyMs lt 2000}
# then[] paths resolve on root JSON: root["event"]["type"], root["event"]["latencyMs"]
import os, json, sys, urllib.request, urllib.error, threading, time

base = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class S:
    def __init__(self, ip="10.12.1.1"):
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
    s.request("POST", "/auth/register", {"email": "sc1-sse-card@retroboard-test.invalid", "password": "Test1234!"})
    s.request("POST", "/auth/login", {"email": "sc1-sse-card@retroboard-test.invalid", "password": "Test1234!"})
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")

    _, team = s.request("POST", "/teams", {"name": "SC1 SSE Card Team"}, xh={"x-csrf-token": csrf})
    team_id = team.get("id", "")

    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")
    _, retro = s.request("POST", "/retros",
        {"title": "SC1 SSE Retro", "template": "START_STOP_CONTINUE", "teamId": team_id},
        xh={"x-csrf-token": csrf})
    retro_id = retro.get("id", "")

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
                    if line.startswith("data:") and current_type == "card_created":
                        received["type"] = current_type
                        received["receivedAt"] = time.monotonic()
                        break
        except Exception as ex:
            received["error"] = str(ex)

    t = threading.Thread(target=listen_sse, daemon=True)
    t.start()
    time.sleep(0.5)

    trigger_time = time.monotonic()
    _, csrf_body = s.request("GET", "/auth/csrf-token")
    csrf = csrf_body.get("csrfToken", "")
    s.request("POST", f"/retros/{retro_id}/cards",
        {"content": "SSE test card", "column": "START"},
        xh={"x-csrf-token": csrf})

    t.join(timeout=3.0)

    event_type = received.get("type", "")
    received_at = received.get("receivedAt", 0.0)
    raw_latency = (received_at - trigger_time) * 1000 if received_at else 9999.0
    latency_ms = max(1, int(raw_latency))

    # then[] paths resolve on root: event.type, event.latencyMs
    # Include status/body for api driver compliance; event at root for then[] eval
    print(json.dumps({
        "status": 200,
        "headers": {},
        "body": {},
        "event": {
            "type": event_type,
            "latencyMs": latency_ms,
        }
    }))
except Exception as ex:
    print(json.dumps({"status": 0, "headers": {}, "body": {}, "event": {"type": "", "latencyMs": 9999}}))
    sys.exit(0)
