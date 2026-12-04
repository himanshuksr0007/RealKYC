"""Generate policy checks and optionally cross-audit them with an on-device SLM."""
import json
import logging
import os
from datetime import datetime, timezone
from uuid import uuid4

import httpx
from routers.studio import Policy, evaluate

logger = logging.getLogger(__name__)
MODEL = "qwen2.5-0.5b-instruct"
MODEL_ENDPOINT = "http://127.0.0.1:8081/v1/chat/completions"


def model_review(facts):
    """Only anonymous facts go to the local model. Its response cannot set the verdict."""
    available = []
    if not facts["face_usable"]:
        available.append("presentation")
    if not facts["number_format_read"] or not facts["identity_fields_read"]:
        available.append("document")
    if not available:
        available.append("ownership")
    schema = {
        "type": "object",
        "properties": {"focus": {"type": "string", "enum": available}},
        "required": ["focus"], "additionalProperties": False,
    }
    prompt = (
        "Select the priority for human verification from these eligible checks: "
        + ", ".join(available) + ". Camera presentation is first when both camera and document are weak. "
        "Review the anonymous evidence and return the structured focus field. " + json.dumps(facts)
    )
    try:
        key = os.getenv("REALKYC_SLM_KEY")
        headers = {"Authorization": f"Bearer {key}"} if key else {}
        with httpx.Client(trust_env=False, headers=headers, timeout=httpx.Timeout(20, connect=1)) as client:
            response = client.post(MODEL_ENDPOINT, json={
                "model": MODEL,
                "messages": [{"role": "user", "content": prompt}],
                "stream": False,
                "response_format": {"type": "json_schema", "schema": schema},
                "temperature": 0,
                "max_tokens": 32,
            })
            response.raise_for_status()
        focus = json.loads(response.json()["choices"][0]["message"]["content"])["focus"]
        if focus in available:
            return {"model": MODEL, "focus": focus}
    except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError):
        logger.info("Local SLM unavailable or malformed response")
    return None


def make_verdict(run_id, face, document, *, sample=False, policy=None):
    policy = policy or {**Policy().model_dump(), "revision": 0}
    assessment = evaluate(policy, face, document)
    face_ok = bool(face["usable"])
    doc_ok = document["has_number"] and document["confidence"] >= policy["minimum_ocr"]
    fields_ok = document["has_name"] and document["has_dob"]
    checks = [
        *assessment["checks"],
        {"name": "Identity fields", "passed": fields_ok,
         "detail": "Name and date of birth extracted." if fields_ok else "Name or date of birth could not be extracted."},
        {"name": "Face-to-ID ownership", "passed": False,
         "detail": "Manual comparison and document authenticity checks are required."},
    ]
    facts = {"face_usable": face_ok, "texture": face["texture_score"], "frequency": face["frequency_score"], "motion_observed": face.get("motion", False),
             "blink_detected": face.get("blink_detected", False),
             "document_type": document["doc_type"], "ocr_confidence": document["confidence"],
             "number_format_read": doc_ok, "identity_fields_read": fields_ok}
    review = None if os.getenv("REALKYC_POLICY_ONLY") == "1" else model_review(facts)
    verdict = assessment["outcome"]
    return {
        "verdict": verdict,
        "audit_id": str(uuid4()),
        "session_id": run_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "sample": sample,
        "checks": checks,
        "signals": facts,
        "workflow": policy,
        "retry_stage": assessment["retry_stage"],
        "slm": review,
        "rationale": (
            "The face and document screening signals were usable. An operator must confirm ownership and document authenticity."
            if verdict == "REVIEW" else
            "A configured workflow check failed. Review the checks and capture the requested evidence again."
        ),
    }
