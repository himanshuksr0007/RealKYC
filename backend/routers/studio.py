"""Account-scoped workflow policy and deterministic preview scenarios."""
import json
import re
import unicodedata
from difflib import SequenceMatcher
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from routers.auth import current_user
from storage import canonical, database

router = APIRouter()


class Policy(BaseModel):
    capture_order: list[Literal["camera", "document"]] = Field(default_factory=lambda: ["camera", "document"])
    minimum_ocr: float = Field(default=0.55, ge=0.5, le=0.95)
    require_name_match: bool = False
    require_birth_date: bool = False

    @field_validator("capture_order")
    @classmethod
    def validate_order(cls, value):
        if sorted(value) != ["camera", "document"]:
            raise ValueError("Include camera and document once each")
        return value


class SavePolicy(Policy):
    revision: int = Field(ge=0)


class Preview(Policy):
    scenario: Literal["usable", "camera", "ocr", "name", "date"]


def load_policy(db, owner):
    row = db.execute("SELECT revision, policy FROM workflow_policies WHERE user_id = ?", (owner,)).fetchone()
    return {**json.loads(row["policy"]), "revision": row["revision"]} if row else {
        **Policy().model_dump(), "revision": 0,
    }


def name_similarity(first, second):
    def normalize(value):
        value = unicodedata.normalize("NFC", value.casefold())
        value = "".join(char if unicodedata.category(char)[0] in ("L", "M") else " " for char in value)
        return " ".join(sorted(re.split(r"\s+", value.strip())))

    left, right = normalize(first), normalize(second)
    if not left or not right:
        return None
    return round(SequenceMatcher(None, left, right, autojunk=False).ratio(), 4)


def evaluate(policy, face, document):
    face_ok = bool(face["usable"])
    doc_ok = bool(document["has_number"] and document["confidence"] >= policy["minimum_ocr"])
    name_score = document.get("name_similarity")
    name_ok = name_score is not None and name_score >= 0.88
    checks = [
        {"stage": "camera", "name": "Face presentation", "passed": face_ok,
         "detail": "Usable texture and frequency signals captured with a detected blink." if face_ok else "Capture camera evidence again."},
        {"stage": "document", "name": "Document number and OCR confidence", "passed": doc_ok,
         "detail": "The number format and OCR threshold were met." if doc_ok else "Scan a clearer document with a readable number."},
    ]
    if policy["require_name_match"] or name_score is not None:
        checks.append({"stage": "document", "name": "Claimed name comparison", "passed": name_ok,
                       "detail": "Names are similar." if name_ok else "Check the claimed name and the name extracted from the document."})
    if policy["require_birth_date"]:
        checks.append({"stage": "document", "name": "Date of birth extraction", "passed": document["has_dob"],
                       "detail": "Date of birth was read." if document["has_dob"] else "Scan a document with a visible date of birth."})
    blocker = next((stage for stage in policy["capture_order"] if any(
        check["stage"] == stage and not check["passed"] and
        (check["name"] != "Claimed name comparison" or policy["require_name_match"])
        for check in checks
    )), None)
    return {"checks": checks, "outcome": "FAIL" if blocker else "REVIEW", "retry_stage": blocker}


@router.get("/workflow")
def get_workflow(user=Depends(current_user)):
    with database() as db:
        return load_policy(db, user["id"])


@router.post("/workflow")
def save_workflow(payload: SavePolicy, user=Depends(current_user)):
    policy = payload.model_dump(exclude={"revision"})
    with database(write=True) as db:
        current = load_policy(db, user["id"])
        if current["revision"] != payload.revision:
            raise HTTPException(409, "This workflow changed in another tab. Reload before saving.")
        revision = payload.revision + 1
        db.execute("INSERT INTO workflow_policies VALUES (?, ?, ?) ON CONFLICT(user_id) "
                   "DO UPDATE SET revision=excluded.revision, policy=excluded.policy",
                   (user["id"], revision, canonical(policy)))
    return {**policy, "revision": revision}


@router.post("/workflow/preview")
def preview_workflow(payload: Preview, _user=Depends(current_user)):
    values = payload.model_dump(exclude={"scenario"})
    return evaluate(values, {"usable": payload.scenario != "camera"}, {
        "has_number": True,
        "confidence": 0.51 if payload.scenario == "ocr" else 0.97,
        "name_similarity": 0.61 if payload.scenario == "name" else 0.96,
        "has_dob": payload.scenario != "date",
    })
