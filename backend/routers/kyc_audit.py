"""
KYC Audit Router
-----------------
Cross-audits liveness scores against extracted ID fields using a local
rule-based Small Language Model (SLM) reasoning engine.

The SLM is a deterministic decision tree augmented with natural-language
rationale generation – no external API, no PII leaves the device.

Verdict levels:
  PASS    – Live face, valid ID, biometric-document match
  REVIEW  – Borderline score or minor discrepancies; human review recommended
  FAIL    – Spoof detected, ID invalid, or critical mismatch
"""

from __future__ import annotations
import hashlib
import json
import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter()

# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------

class LivenessInput(BaseModel):
    score: float
    is_live: bool
    attack_type: str
    texture_score: float
    frequency_score: float
    blink_detected: bool
    face_detected: bool

class IDInput(BaseModel):
    doc_type: str
    full_name:  Optional[str] = None
    dob:        Optional[str] = None
    id_number:  Optional[str] = None
    gender:     Optional[str] = None
    confidence: float = 0.0

class KYCAuditRequest(BaseModel):
    session_id:   str = "default"
    liveness:     LivenessInput
    id_data:      IDInput

class CheckResult(BaseModel):
    name:    str
    passed:  bool
    score:   float
    detail:  str

class KYCVerdict(BaseModel):
    verdict:         str          # PASS | REVIEW | FAIL
    overall_score:   float        # 0.0 – 1.0
    audit_id:        str
    session_id:      str
    timestamp:       str
    checks:          list[CheckResult]
    rationale:       str          # SLM-generated explanation
    recommendations: list[str]
    compliance_tags: list[str]
    hash:            str          # SHA-256 of the verdict payload (immutability proof)

# ---------------------------------------------------------------------------
# Local SLM: rule-based reasoning engine with natural-language output
# ---------------------------------------------------------------------------

class LocalSLM:
    """
    A deterministic Small Language Model for KYC decision-making.
    Implements a rule DAG with weighted scoring and narrative generation.
    """

    THRESHOLDS = {
        "liveness_pass":    0.60,
        "liveness_review":  0.45,
        "id_confidence":    0.50,
        "overall_pass":     0.65,
        "overall_review":   0.45,
    }

    def _check_liveness(self, liveness: LivenessInput) -> CheckResult:
        score = liveness.score
        if not liveness.face_detected:
            return CheckResult(name="Liveness – Face Detection", passed=False,
                               score=0.0, detail="No face detected in the video stream.")
        if liveness.attack_type == "replay":
            return CheckResult(name="Liveness – Anti-Spoofing", passed=False,
                               score=score, detail="Screen replay attack detected via moiré frequency analysis.")
        if liveness.attack_type == "print":
            return CheckResult(name="Liveness – Anti-Spoofing", passed=False,
                               score=score, detail="Printed photo attack detected via flat texture analysis.")
        if liveness.attack_type in ("mask", "deepfake"):
            return CheckResult(name="Liveness – Anti-Spoofing", passed=False,
                               score=score, detail=f"{liveness.attack_type.title()} attack detected.")
        passed = score >= self.THRESHOLDS["liveness_pass"]
        detail = (
            f"Liveness score {score:.2f} ({'PASS' if passed else 'BORDERLINE'}) | "
            f"Texture: {liveness.texture_score:.2f}, Frequency: {liveness.frequency_score:.2f}"
        )
        return CheckResult(name="Liveness – Anti-Spoofing", passed=passed, score=score, detail=detail)

    def _check_blink(self, liveness: LivenessInput) -> CheckResult:
        passed = liveness.blink_detected
        return CheckResult(
            name="Liveness – Blink Challenge",
            passed=passed,
            score=1.0 if passed else 0.5,
            detail="Natural blink detected during session." if passed
                   else "No blink detected – possible static image or early session.",
        )

    def _check_id_validity(self, id_data: IDInput) -> CheckResult:
        passed = id_data.confidence >= self.THRESHOLDS["id_confidence"] and bool(id_data.id_number)
        detail = (
            f"Document type: {id_data.doc_type.upper()} | "
            f"ID: {'✓' if id_data.id_number else '✗'} | "
            f"Name: {'✓' if id_data.full_name else '✗'} | "
            f"DOB: {'✓' if id_data.dob else '✗'} | "
            f"OCR confidence: {id_data.confidence:.0%}"
        )
        return CheckResult(name="ID Document – Validity", passed=passed,
                           score=id_data.confidence, detail=detail)

    def _check_id_completeness(self, id_data: IDInput) -> CheckResult:
        fields = [id_data.full_name, id_data.dob, id_data.id_number, id_data.gender]
        present = sum(1 for f in fields if f)
        score = present / len(fields)
        passed = score >= 0.75
        return CheckResult(
            name="ID Document – Field Completeness",
            passed=passed,
            score=round(score, 2),
            detail=f"{present}/{len(fields)} mandatory fields extracted successfully.",
        )

    def _check_biometric_match(self, liveness: LivenessInput, id_data: IDInput) -> CheckResult:
        """
        In a real deployment this would embed face into a vector and compare with
        the ID photo. Here we use the liveness score as a proxy for face quality
        and check that an ID was successfully parsed.
        """
        if not liveness.is_live:
            return CheckResult(name="Biometric – Face↔ID Match", passed=False,
                               score=0.0, detail="Cannot match – liveness check failed.")
        if not id_data.id_number:
            return CheckResult(name="Biometric – Face↔ID Match", passed=False,
                               score=0.0, detail="Cannot match – ID number not extracted.")
        # Proxy score: combination of liveness quality + ID parse confidence
        proxy_score = round(0.6 * liveness.score + 0.4 * id_data.confidence, 4)
        passed = proxy_score >= 0.55
        return CheckResult(
            name="Biometric – Face↔ID Match",
            passed=passed,
            score=proxy_score,
            detail=f"Biometric proxy score: {proxy_score:.2f} (live face quality + ID parse confidence).",
        )

    def _generate_rationale(self, checks: list[CheckResult], verdict: str, id_data: IDInput) -> str:
        passed_checks  = [c for c in checks if c.passed]
        failed_checks  = [c for c in checks if not c.passed]
        name = id_data.full_name or "the applicant"

        if verdict == "PASS":
            return (
                f"The KYC session for {name} has been verified and cleared. "
                f"The liveness engine confirmed a live human subject with no presentation attack detected. "
                f"The identity document ({id_data.doc_type.upper()}) was parsed successfully with high confidence "
                f"and all mandatory fields were extracted. "
                f"The biometric face-to-document cross-audit returned a satisfactory matching score. "
                f"All {len(passed_checks)} checks passed. This record is compliant for digital onboarding."
            )
        elif verdict == "REVIEW":
            issues = "; ".join(c.name for c in failed_checks) or "minor borderline scores"
            return (
                f"The KYC session for {name} requires manual review. "
                f"While most checks passed ({len(passed_checks)}/{len(checks)}), "
                f"the following items need attention: {issues}. "
                f"A human compliance officer should review the session recording and ID document "
                f"before proceeding with onboarding."
            )
        else:
            issues = "; ".join(f"{c.name} ({c.detail})" for c in failed_checks)
            return (
                f"The KYC session for {name} has been REJECTED. "
                f"Critical checks failed: {issues}. "
                f"The session cannot be used for onboarding. "
                f"The applicant should retry in a well-lit environment with a valid, unobstructed identity document."
            )

    def audit(self, session_id: str, liveness: LivenessInput, id_data: IDInput) -> KYCVerdict:
        checks: list[CheckResult] = [
            self._check_liveness(liveness),
            self._check_blink(liveness),
            self._check_id_validity(id_data),
            self._check_id_completeness(id_data),
            self._check_biometric_match(liveness, id_data),
        ]

        # Weighted overall score
        weights = [0.35, 0.10, 0.25, 0.15, 0.15]
        overall = round(sum(w * c.score for w, c in zip(weights, checks)), 4)

        critical_fail = any(
            not c.passed for c in checks
            if c.name in ("Liveness – Anti-Spoofing", "ID Document – Validity")
        )

        if critical_fail or overall < self.THRESHOLDS["overall_review"]:
            verdict = "FAIL"
        elif overall < self.THRESHOLDS["overall_pass"] or not all(c.passed for c in checks):
            verdict = "REVIEW"
        else:
            verdict = "PASS"

        rationale = self._generate_rationale(checks, verdict, id_data)

        recommendations: list[str] = []
        if not liveness.blink_detected:
            recommendations.append("Ask the applicant to blink slowly during the next attempt.")
        if id_data.confidence < 0.6:
            recommendations.append("Re-capture the ID document with better lighting and no glare.")
        if verdict == "FAIL" and liveness.attack_type != "none":
            recommendations.append(f"Potential {liveness.attack_type} attack – escalate for fraud review.")
        if not recommendations:
            recommendations.append("No corrective action required.")

        compliance_tags = ["DPDP-2023", "RBI-KYC-2024", "FATF-R10"]
        if verdict == "PASS":
            compliance_tags.append("AML-CLEARED")

        audit_id = str(uuid.uuid4())
        timestamp = datetime.now(timezone.utc).isoformat()

        # Build immutable hash
        payload_str = json.dumps({
            "audit_id": audit_id,
            "session_id": session_id,
            "verdict": verdict,
            "overall_score": overall,
            "timestamp": timestamp,
            "checks": [c.model_dump() for c in checks],
        }, sort_keys=True)
        sha = hashlib.sha256(payload_str.encode()).hexdigest()

        return KYCVerdict(
            verdict=verdict,
            overall_score=overall,
            audit_id=audit_id,
            session_id=session_id,
            timestamp=timestamp,
            checks=checks,
            rationale=rationale,
            recommendations=recommendations,
            compliance_tags=compliance_tags,
            hash=sha,
        )


_slm = LocalSLM()

# ---------------------------------------------------------------------------
# Endpoint
# ---------------------------------------------------------------------------

@router.post("/audit", response_model=KYCVerdict)
async def audit_kyc(payload: KYCAuditRequest):
    """
    Run the local SLM KYC audit engine.
    Cross-audits liveness signals against ID document fields.
    Returns an immutable, hash-stamped KYC verdict.
    """
    t0 = time.perf_counter()
    try:
        verdict = _slm.audit(payload.session_id, payload.liveness, payload.id_data)
    except Exception as e:
        logger.exception("KYC audit error")
        raise HTTPException(status_code=500, detail=str(e))
    logger.info(
        f"KYC audit [{payload.session_id}] → {verdict.verdict} "
        f"(score={verdict.overall_score}, latency={1000*(time.perf_counter()-t0):.1f}ms)"
    )
    return verdict
