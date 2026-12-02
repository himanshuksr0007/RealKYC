"""Account registration and revocable same-origin cookie sessions."""
import hashlib
import hmac
import os
import re
import secrets
import sqlite3
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from clerk_auth import verified_identity
from storage import database

router = APIRouter()
COOKIE = "realkyc_session"
SESSION_SECONDS = 8 * 3600
EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class Registration(Credentials):
    name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=10, max_length=128)


class ClerkProfile(BaseModel):
    name: str = Field(default="Member", max_length=80)


def token_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**15, r=8, p=1, maxmem=64 * 1024**2).hex()


def limit_auth(request):
    now = int(time.time())
    ip = request.client.host if request.client else "local"
    with database(write=True) as db:
        db.execute("DELETE FROM auth_limits WHERE expires <= ?", (now,))
        bucket = db.execute("SELECT attempts FROM auth_limits WHERE bucket = ?", (ip,)).fetchone()
        if bucket and bucket["attempts"] >= 20:
            raise HTTPException(429, "Too many attempts. Try again in 15 minutes.")
        db.execute(
            "INSERT INTO auth_limits VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1",
            (ip, now + 900),
        )


def create_login(db, user, request, response, provider="local"):
    now = int(time.time())
    db.execute("DELETE FROM logins WHERE expires <= ?", (now,))
    current = request.cookies.get(COOKIE)
    if current:
        db.execute("DELETE FROM logins WHERE token = ?", (token_digest(current),))
    token = secrets.token_urlsafe(32)
    db.execute("INSERT INTO logins VALUES (?, ?, ?)", (token_digest(token), user["id"], now + SESSION_SECONDS))
    secure = request.url.scheme == "https" or os.getenv("REALKYC_SECURE_COOKIE") == "1"
    response.set_cookie(COOKIE, token, max_age=SESSION_SECONDS, httponly=True, samesite="strict", secure=secure)
    return {"id": user["id"], "name": user["name"], "email": user["email"], "provider": provider}


def current_user(request: Request):
    token = request.cookies.get(COOKIE)
    if token:
        with database() as db:
            user = db.execute(
                "SELECT u.id, u.name, CASE WHEN c.user_id IS NULL THEN u.email END AS email, "
                "CASE WHEN c.user_id IS NULL THEN 'local' ELSE 'clerk' END AS provider "
                "FROM users u JOIN logins l ON u.id = l.user_id "
                "LEFT JOIN clerk_identities c ON c.user_id = u.id "
                "WHERE l.token = ? AND l.expires > ?",
                (token_digest(token), int(time.time())),
            ).fetchone()
        if user:
            return dict(user)
    raise HTTPException(401, "Sign in to access your workspace.")


@router.post("/register", status_code=201)
def register(body: Registration, request: Request, response: Response):
    limit_auth(request)
    name, email = body.name.strip(), body.email.strip().lower()
    if not name or not EMAIL.fullmatch(email):
        raise HTTPException(422, "Enter a name and a valid email address.")
    salt = secrets.token_bytes(16)
    stored = f"{salt.hex()}:{password_hash(body.password, salt)}"
    try:
        with database(write=True) as db:
            user_id = db.execute("INSERT INTO users(name,email,password) VALUES (?, ?, ?)", (name, email, stored)).lastrowid
            return create_login(db, {"id": user_id, "name": name, "email": email}, request, response)
    except sqlite3.IntegrityError:
        raise HTTPException(409, "An account already exists for this email.")


@router.post("/login")
def login(body: Credentials, request: Request, response: Response):
    limit_auth(request)
    with database() as db:
        user = db.execute(
            "SELECT * FROM users WHERE email = ? AND id NOT IN (SELECT user_id FROM clerk_identities)",
            (body.email.strip().lower(),),
        ).fetchone()
    salt, expected = user["password"].split(":") if user else ("00" * 16, "00" * 64)
    valid = hmac.compare_digest(password_hash(body.password, bytes.fromhex(salt)), expected)
    if not user or not valid:
        raise HTTPException(401, "Email or password is incorrect.")
    with database(write=True) as db:
        return create_login(db, user, request, response)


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
        return create_login(db, {"id": user_id, "name": name, "email": None}, request, response, "clerk")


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
