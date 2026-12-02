"""Exact public origins for the optional split deployment."""
import os
from urllib.parse import urlsplit


def configured_frontend_origin():
    value = os.getenv("REALKYC_FRONTEND_ORIGIN", "").strip().rstrip("/")
    if not value:
        return ""
    url = urlsplit(value)
    if (url.scheme != "https" or not url.hostname or url.username or url.password
            or url.path or url.query or url.fragment or "*" in url.netloc):
        raise ValueError("REALKYC_FRONTEND_ORIGIN must be an exact HTTPS origin without a path.")
    return f"https://{url.netloc.lower()}"


FRONTEND_ORIGIN = configured_frontend_origin()
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "[::1]", "testserver"]
for hostname in (os.getenv("RENDER_EXTERNAL_HOSTNAME"), urlsplit(FRONTEND_ORIGIN).hostname):
    if hostname:
        ALLOWED_HOSTS.append(hostname)
