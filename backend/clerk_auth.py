"""Verify a Clerk sign-in before creating a local RealKYC session."""
import base64
import binascii
import os
import re
from pathlib import Path

from clerk_backend_api import AuthenticateRequestOptions, authenticate_request
from dotenv import dotenv_values
from fastapi import HTTPException, Request

from deployment import FRONTEND_ORIGIN

CONFIG = dotenv_values(Path(__file__).resolve().parents[1] / ".env")
PUBLISHABLE_KEY = os.getenv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", CONFIG.get("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY") or "")
SECRET_KEY = os.getenv("CLERK_SECRET_KEY", CONFIG.get("CLERK_SECRET_KEY") or "")
JWT_KEY = os.getenv("CLERK_JWT_KEY", CONFIG.get("CLERK_JWT_KEY") or "")
CLERK_ROUTES = {"/login", "/register", "/auth/complete", "/auth/sign-out"}
LOCAL_ORIGINS = [
    f"http://{host}:{port}" for host in ("127.0.0.1", "localhost") for port in (8000, 5173)
]
AUTHORIZED_ORIGINS = [*LOCAL_ORIGINS, FRONTEND_ORIGIN] if FRONTEND_ORIGIN else LOCAL_ORIGINS


def issuer_from_key(key: str):
    match = re.fullmatch(r"pk_(?:test|live)_([A-Za-z0-9_-]+)", key)
    if not match:
        return None
    encoded = match[1]
    try:
        value = base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)).decode("ascii")
    except (binascii.Error, UnicodeError):
        return None
    if not re.fullmatch(r"[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+\$", value):
        return None
    return "https://" + value[:-1].lower()


ISSUER = issuer_from_key(PUBLISHABLE_KEY)


def verified_identity(request: Request):
    if not ISSUER or not (SECRET_KEY or JWT_KEY):
        raise HTTPException(503, "Clerk sign-in has not been configured on the local server.")
    if not request.headers.get("authorization", "").startswith("Bearer "):
        raise HTTPException(401, "Complete your Clerk sign-in to continue.")
    state = authenticate_request(request, AuthenticateRequestOptions(
        secret_key=SECRET_KEY or None, jwt_key=JWT_KEY or None,
        authorized_parties=AUTHORIZED_ORIGINS, accepts_token=["session_token"],
    ))
    claims = state.payload if state.is_signed_in else None
    if (
        not claims or claims.get("iss") != ISSUER or claims.get("azp") not in AUTHORIZED_ORIGINS
        or not claims.get("sid") or claims.get("sts") == "pending"
        or not isinstance(claims.get("sub"), str) or not claims["sub"]
    ):
        raise HTTPException(401, "The Clerk session could not be verified. Sign in again.")
    return ISSUER, claims["sub"]
