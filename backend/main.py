"""RealKYC API and optional locally served frontend."""
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

import uvicorn
from anyio import CapacityLimiter, WouldBlock
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from clerk_auth import CLERK_ROUTES, ISSUER
from deployment import ALLOWED_HOSTS, FRONTEND_ORIGIN
from routers import auth, health, identity, studio, workspace
from storage import initialize


@asynccontextmanager
async def lifespan(app):
    initialize()
    app.state.image_requests = CapacityLimiter(1)
    yield


app = FastAPI(title="RealKYC API", version="2.0.0", docs_url=None, redoc_url=None,
              openapi_url=None, lifespan=lifespan)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)


@app.exception_handler(RequestValidationError)
async def validation_error(_request, _error):
    # Validation responses must not echo passwords, selfies or document images.
    return JSONResponse({"detail": "Check that all fields are filled and within the allowed size."}, status_code=422)


@app.middleware("http")
async def protect_requests(request: Request, call_next):
    if request.method == "POST":
        origin = request.headers.get("origin")
        same_host = False
        if origin:
            try:
                parsed_origin = urlsplit(origin)
                same_host = (parsed_origin.scheme in ("http", "https")
                             and parsed_origin.netloc == request.headers.get("host"))
            except ValueError:
                pass
        if request.headers.get("sec-fetch-site") == "cross-site" or (
            origin and origin != FRONTEND_ORIGIN and not same_host
        ):
            return JSONResponse({"detail": "Cross-origin requests are forbidden."}, status_code=403)
        length = request.headers.get("content-length")
        if length is None:
            return JSONResponse({"detail": "A content length is required."}, status_code=411)
        if not length.isdecimal() or int(length) > 8_010_000:
            return JSONResponse({"detail": "Request is too large."}, status_code=413)
    path = request.url.path.rstrip("/")
    uses_image_model = request.method == "POST" and (
        path == "/api/identity/face-compare"
        or (path.startswith("/api/runs/") and path.rsplit("/", 1)[-1] in {"camera-attempt", "frame", "document"})
    )
    if uses_image_model:
        # Limit admission before FastAPI buffers image bodies and decodes pixels.
        image_requests = request.app.state.image_requests
        try:
            image_requests.acquire_nowait()
        except WouldBlock:
            return JSONResponse(
                {"detail": "Another image is being processed. Please try again in a moment."},
                status_code=503,
                headers={"Retry-After": "1"},
            )
        try:
            response = await call_next(request)
        finally:
            image_requests.release()
    else:
        response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=(self)"
    response.headers["Referrer-Policy"] = "no-referrer"
    features = ""
    images = "'self' data: blob:"
    if ISSUER and request.url.path.rstrip("/") in CLERK_ROUTES:
        challenge = "https://challenges.cloudflare.com https://*.protect.clerk.com"
        images += " https://img.clerk.com"
        features = (
            f"script-src 'self' {ISSUER} {challenge}; "
            f"connect-src 'self' {ISSUER} https://*.protect.clerk.com:*; "
            f"frame-src 'self' {challenge}; worker-src 'self' blob:; "
        )
    response.headers["Content-Security-Policy"] = (
        f"default-src 'self'; img-src {images}; media-src 'self' blob:; "
        f"{features}style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; "
        "frame-ancestors 'none'; form-action 'self'"
    )
    if not request.url.path.startswith("/assets/"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(health.router, prefix="/api/health")
app.include_router(auth.router, prefix="/api/auth")
app.include_router(workspace.router, prefix="/api")
app.include_router(identity.router, prefix="/api")
app.include_router(studio.router, prefix="/api")

dist = Path(__file__).resolve().parents[1] / "frontend" / "build"
if (dist / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def serve_frontend(path: str):
    if path == "api" or path.startswith("api/"):
        raise HTTPException(404, "API route not found.")
    entry = dist / "index.html"
    if not entry.is_file():
        raise HTTPException(503, "Build the frontend with npm run build in the frontend directory.")
    return FileResponse(entry)


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)
