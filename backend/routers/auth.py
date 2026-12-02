"""Exchange verified Clerk sessions for revocable same-origin cookies."""
import hashlib
import os
import secrets
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from clerk_auth import verified_identity
from storage import database

router = APIRouter()
COOKIE = "realkyc_session"
SESSION_SECONDS = 8 * 3600


class ClerkProfile(BaseModel):
    name: str = Field(default="Member", max_length=80)


def token_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def create_login(db, user_id, name, request, response):
    now = int(time.time())
    db.execute("DELETE FROM logins WHERE expires <= ?", (now,))
    current = request.cookies.get(COOKIE)
    if current:
        db.execute("DELETE FROM logins WHERE token = ?", (token_digest(current),))
    token = secrets.token_urlsafe(32)
    db.execute("INSERT INTO logins VALUES (?, ?, ?)", (token_digest(token), user_id, now + SESSION_SECONDS))
    secure = request.url.scheme == "https" or os.getenv("REALKYC_SECURE_COOKIE") == "1"
    response.set_cookie(COOKIE, token, max_age=SESSION_SECONDS, httponly=True, samesite="strict", secure=secure)
    return {"id": user_id, "name": name, "email": None, "provider": "clerk"}


def current_user(request: Request):
    token = request.cookies.get(COOKIE)
    if token:
        with database() as db:
            user = db.execute(
                "SELECT u.id, u.name, NULL AS email, 'clerk' AS provider "
                "FROM users u JOIN logins l ON u.id = l.user_id "
                "JOIN clerk_identities c ON c.user_id = u.id "
                "WHERE l.token = ? AND l.expires > ?",
                (token_digest(token), int(time.time())),
            ).fetchone()
        if user:
            return dict(user)
    raise HTTPException(401, "Sign in to access your workspace.")


@router.post("/clerk/session")
def clerk_session(body: ClerkProfile, request: Request, response: Response):
    issuer, subject = verified_identity(request)
    name = " ".join(body.name.split()) or "Member"
    with database(write=True) as db:
        account = db.execute(
            "SELECT user_id FROM clerk_identities WHERE issuer = ? AND subject = ?", (issuer, subject),
        ).fetchone()
        if account:
            user_id = account["user_id"]
            db.execute("UPDATE users SET name = ? WHERE id = ?", (name, user_id))
        else:
            # Reserve an internal, non-email address. Never merge accounts by a supplied email.
            alias = "clerk:" + token_digest(issuer + "\0" + subject)
            user_id = db.execute(
                "INSERT INTO users(name,email,password) VALUES (?, ?, '')", (name, alias),
            ).lastrowid
            db.execute("INSERT INTO clerk_identities VALUES (?, ?, ?)", (issuer, subject, user_id))
        return create_login(db, user_id, name, request, response)


@router.get("/me")
def me(request: Request):
    return current_user(request)


@router.post("/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(COOKIE)
    if token:
        with database(write=True) as db:
            db.execute("DELETE FROM logins WHERE token = ?", (token_digest(token),))
    response.delete_cookie(COOKIE)
    return {"signed_out": True}
