"""Authenticated local verification workflow."""
import json
import logging
import time
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field

from images import MAX_IMAGE, decode_image
from routers import id_parser, kyc_audit, liveness, studio
from routers.auth import current_user
from storage import append_audit, audit_record, canonical, chain_valid, database

router = APIRouter()
logger = logging.getLogger(__name__)


class Frame(BaseModel):
    image: str = Field(max_length=1_500_000)
    attempt: str = Field(min_length=36, max_length=36)


class Document(BaseModel):
    image: str = Field(max_length=MAX_IMAGE)
    doc_type: id_parser.DocumentType = "auto"
    claimed_name: str = Field(default="", max_length=120)


def run_policy(run):
    return json.loads(run["policy"]) if run["policy"] else {**studio.Policy().model_dump(), "revision": 0}


def require_first_stage(run, stage, first_evidence):
    if run_policy(run)["capture_order"][0] == stage:
        return
    required = "document" if first_evidence == "document" else "camera"
    flag = "ready" if first_evidence == "document" else "blink_detected"
    if not run[first_evidence] or not json.loads(run[first_evidence]).get(flag):
        raise HTTPException(409, f"Complete the {required} stage first.")


def get_run(db, run_id, user_id):
    run = db.execute("SELECT * FROM runs WHERE id = ? AND user_id = ?", (run_id, user_id)).fetchone()
    if run is None or run["expires"] <= int(time.time()):
        raise HTTPException(404, "Verification session expired or could not be found.")
    return run


def get_existing(db, run_id, user_id):
    return db.execute("SELECT * FROM audits WHERE run_id = ? AND user_id = ?", (run_id, user_id)).fetchone()


def image_or_error(data, max_pixels):
    try:
        return decode_image(data, max_pixels)
    except ValueError as error:
        raise HTTPException(422, str(error))


def prepare_model(stage):
    try:
        if stage == "camera":
            with liveness.FACE_LOCK:
                liveness.landmarker()
        else:
            with id_parser.OCR_LOCK:
                id_parser.engine()
    except Exception:
        logger.exception("Could not prepare the %s model", stage)


@router.post("/runs", status_code=201)
def start(background_tasks: BackgroundTasks, user=Depends(current_user)):
    run_id = str(uuid4())
    now = int(time.time())
    with database(write=True) as db:
        db.execute("DELETE FROM runs WHERE expires <= ?", (now,))
        policy = studio.load_policy(db, user["id"])
        db.execute("INSERT INTO runs (id, user_id, expires, policy) VALUES (?, ?, ?, ?)",
                   (run_id, user["id"], now + 1800, canonical(policy)))
    background_tasks.add_task(prepare_model, policy["capture_order"][0])
    return {"id": run_id, "workflow": policy}


@router.post("/runs/{run_id}/camera-attempt", status_code=201)
def start_camera_attempt(run_id: str, user=Depends(current_user)):
    attempt = str(uuid4())
    with database(write=True) as db:
        run = get_run(db, run_id, user["id"])
        require_first_stage(run, "camera", "document")
        db.execute(
            "UPDATE runs SET face = NULL, camera_attempt = ?, camera_state = ? WHERE id = ?",
            (attempt, canonical({}), run_id),
        )
    try:
        with liveness.FACE_LOCK:
            liveness.landmarker()
    except (ValueError, RuntimeError, OSError):
        logger.exception("Local blink model could not load")
        raise HTTPException(503, "The local blink model could not load. Restart RealKYC and try again.")
    return {"attempt": attempt}


def check_attempt(run, attempt):
    require_first_stage(run, "camera", "document")
    if run["camera_attempt"] != attempt or not run["camera_state"]:
        raise HTTPException(409, "This camera attempt ended. Start the camera and try again.")


@router.post("/runs/{run_id}/frame")
def frame(run_id: str, payload: Frame, background_tasks: BackgroundTasks, user=Depends(current_user)):
    with database() as db:
        run = get_run(db, run_id, user["id"])
        check_attempt(run, payload.attempt)
    data = liveness.analyze(image_or_error(payload.image, 1_000_000))
    with database(write=True) as db:
        run = get_run(db, run_id, user["id"])
        check_attempt(run, payload.attempt)
        state, result = liveness.observe(json.loads(run["camera_state"]), data, time.time())
        done = result["phase"] == "passed"
        finished = done or result["phase"] == "failed"
        evidence = {
            "usable": True, "blink_detected": True, "motion": result.get("motion", False),
            "texture_score": data["texture_score"], "frequency_score": data["frequency_score"],
        }
        db.execute(
            "UPDATE runs SET face = ?, camera_attempt = ?, camera_state = ? WHERE id = ?",
            (canonical(evidence) if done else None, None if finished else payload.attempt,
             None if finished else canonical(state), run_id),
        )
    if done and run_policy(run)["capture_order"][0] == "camera":
        background_tasks.add_task(prepare_model, "document")
    return {**result, "latency_ms": data["latency_ms"], "ready": done}


@router.post("/runs/{run_id}/document")
def document(run_id: str, payload: Document, background_tasks: BackgroundTasks, user=Depends(current_user)):
    with database(write=True) as db:
        run = get_run(db, run_id, user["id"])
        require_first_stage(run, "document", "face")
        db.execute("UPDATE runs SET document = NULL WHERE id = ?", (run_id,))
    image = image_or_error(payload.image, 16_000_000)
    try:
        data = id_parser.parse(image, payload.doc_type)
    except Exception:
        logger.exception("Local OCR inference failed")
        raise HTTPException(503, "The local OCR engine is unavailable. Check the backend setup and retry.")
    similarity = studio.name_similarity(payload.claimed_name, data.get("full_name") or "")
    policy = run_policy(run)
    error = ""
    if not data.get("id_suffix") or data["confidence"] < policy["minimum_ocr"]:
        error = "Could not read the document number clearly. Upload a sharper photo and try again."
    elif data["doc_type"] == "aadhaar" and not data.get("full_name"):
        error = "Could not read the Aadhaar holder’s name. Upload a close, clear photo of the front of the card and try again."
    elif policy["require_name_match"] and (similarity is None or similarity < 0.88):
        error = "The claimed name did not match the extracted name. Check both names and scan again."
    elif policy["require_birth_date"] and not data.get("dob"):
        error = "Could not read a required date of birth. Upload a clearer photo and try again."
    evidence = {"doc_type": data["doc_type"], "confidence": data["confidence"], "name_similarity": similarity, "ready": not error,
                "has_number": bool(data.get("id_suffix")), "has_name": bool(data.get("full_name")),
                "has_dob": bool(data.get("dob"))}
    with database(write=True) as db:
        latest = get_run(db, run_id, user["id"])
        require_first_stage(latest, "document", "face")
        db.execute("UPDATE runs SET document = ? WHERE id = ?", (canonical(evidence) if not error else None, run_id))
    if not error and policy["capture_order"][0] == "document":
        background_tasks.add_task(prepare_model, "camera")
    return {**data, "name_similarity": similarity, "ready": not error, "warning": error}


@router.post("/runs/{run_id}/audit")
def audit(run_id: str, user=Depends(current_user)):
    owner = user["id"]
    with database() as db:
        existing = get_existing(db, run_id, owner)
        if existing:
            return audit_record(existing)
        run = get_run(db, run_id, owner)
        if (not run["face"] or not json.loads(run["face"]).get("blink_detected")
                or not run["document"] or not json.loads(run["document"]).get("ready")):
            raise HTTPException(409, "Complete the camera blink check and scan a usable document before running the audit.")
    result = kyc_audit.make_verdict(run_id, json.loads(run["face"]), json.loads(run["document"]), policy=run_policy(run))
    with database(write=True) as db:
        existing = get_existing(db, run_id, owner)
        if existing:
            return audit_record(existing)
        latest = get_run(db, run_id, owner)
        if latest["face"] != run["face"] or latest["document"] != run["document"]:
            raise HTTPException(409, "Evidence changed during the audit. Run the audit again.")
        record = append_audit(db, owner, result)
        db.execute("DELETE FROM runs WHERE id = ?", (run_id,))
        return record


@router.post("/demo", status_code=201)
def demo(user=Depends(current_user)):
    face = {"usable": True, "texture_score": 0.74, "frequency_score": 0.68, "motion": True, "blink_detected": True}
    document = {"doc_type": "pan", "confidence": 0.96, "has_number": True, "has_name": True, "has_dob": True}
    result = kyc_audit.make_verdict(str(uuid4()), face, document, sample=True)
    with database(write=True) as db:
        return append_audit(db, user["id"], result)


@router.get("/audits")
def history(user=Depends(current_user)):
    with database() as db:
        rows = db.execute("SELECT * FROM audits WHERE user_id = ? ORDER BY sequence DESC LIMIT 200", (user["id"],))
        return [audit_record(row) for row in rows]


@router.get("/audits/integrity")
def integrity(_user=Depends(current_user)):
    with database() as db:
        return {"valid": chain_valid(db)}


@router.get("/audits/{audit_id}")
def detail(audit_id: str, user=Depends(current_user)):
    with database() as db:
        row = db.execute("SELECT * FROM audits WHERE id = ? AND user_id = ?", (audit_id, user["id"])).fetchone()
        if not row:
            raise HTTPException(404, "Audit record could not be found.")
        return audit_record(row)
