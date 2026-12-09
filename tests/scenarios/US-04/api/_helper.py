# Shared session helper for US-04 scenario drivers
import os, json, urllib.request, urllib.error, http.cookiejar as cookielib

BASE = os.environ.get("ASB_SVC_API_URL", os.environ.get("ASB_API_BASE", "http://127.0.0.1:3000")).rstrip("/")

class _AllowAllPolicy(cookielib.DefaultCookiePolicy):
    """Accept cookies from IP addresses and all domains."""
    def set_ok(self, cookie, request):
        return True
    def return_ok(self, cookie, request):
        return True

class Session:
    def __init__(self):
        jar = cookielib.CookieJar(policy=_AllowAllPolicy())
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def request(self, method, path, payload=None, extra_headers=None):
        data = json.dumps(payload).encode() if payload is not None else None
        headers = {}
        if data is not None:
            headers["Content-Type"] = "application/json"
        headers.update(extra_headers or {})
        req = urllib.request.Request(f"{BASE}{path}", data=data, headers=headers, method=method)
        try:
            with self.opener.open(req) as r:
                raw = r.read()
                body = json.loads(raw) if raw else {}
                return r.status, body
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                body = json.loads(raw) if raw else {}
            except Exception:
                body = {}
            return e.code, body
