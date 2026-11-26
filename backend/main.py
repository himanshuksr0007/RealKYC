"""
RealKYC – Backend API
Real-Time Mobile Video KYC Face Anti-Spoofing & Identity Audit Engine
FastAPI application exposing liveness detection, ID parsing, and KYC verdict endpoints.
"""

import uvicorn
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
import base64
import os
import logging

from routers import liveness, id_parser, kyc_audit, health

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(
    title="RealKYC API",
    description="Real-Time Mobile Video KYC Face Anti-Spoofing & Identity Audit Engine",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

# ---------------------------------------------------------------------------
# CORS – allow the local frontend dev server and same-origin calls
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------
app.include_router(health.router,     prefix="/api/health",   tags=["Health"])
app.include_router(liveness.router,   prefix="/api/liveness", tags=["Liveness"])
app.include_router(id_parser.router,  prefix="/api/id",       tags=["ID Parser"])
app.include_router(kyc_audit.router,  prefix="/api/kyc",      tags=["KYC Audit"])

# ---------------------------------------------------------------------------
# Serve built frontend (production)
# ---------------------------------------------------------------------------
frontend_dist = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
if os.path.isdir(frontend_dist):
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_dist, "assets")), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        index = os.path.join(frontend_dist, "index.html")
        return FileResponse(index)

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
