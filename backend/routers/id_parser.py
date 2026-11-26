"""
ID Document Parser Router
--------------------------
Extracts structured identity fields from an uploaded ID document image.
Uses OpenCV for pre-processing and pytesseract for OCR.
All processing is fully local – no document image is forwarded externally.

Supported document types: Aadhaar, PAN, Passport, Driver's Licence (India).
"""

from __future__ import annotations
import base64
import logging
import re
import time
from typing import Optional

import cv2
import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter()

# Try to import pytesseract; fall back to mock parser if not available
try:
    import pytesseract
    # Common Tesseract Windows path
    import shutil, os
    tess_candidates = [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        shutil.which("tesseract") or "",
    ]
    for p in tess_candidates:
        if p and os.path.isfile(p):
            pytesseract.pytesseract.tesseract_cmd = p
            break
    TESSERACT_AVAILABLE = True
except ImportError:
    TESSERACT_AVAILABLE = False

# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------

class IDParseRequest(BaseModel):
    image: str          # base64-encoded image
    doc_type: str = "auto"   # "aadhaar" | "pan" | "passport" | "dl" | "auto"

class IDParseResult(BaseModel):
    doc_type: str
    full_name:    Optional[str] = None
    dob:          Optional[str] = None
    id_number:    Optional[str] = None
    gender:       Optional[str] = None
    address:      Optional[str] = None
    expiry:       Optional[str] = None
    nationality:  Optional[str] = None
    mrz_line1:    Optional[str] = None
    mrz_line2:    Optional[str] = None
    raw_text:     str = ""
    confidence:   float = 0.0
    latency_ms:   float = 0.0
    warnings:     list[str] = []

# ---------------------------------------------------------------------------
# Image pre-processing helpers
# ---------------------------------------------------------------------------

def _decode_image(b64: str) -> np.ndarray:
    if b64.startswith("data:"):
        b64 = b64.split(",", 1)[1]
    arr = np.frombuffer(base64.b64decode(b64), np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Cannot decode image")
    return img


def _preprocess(img: np.ndarray) -> np.ndarray:
    """Enhance an ID document image for OCR accuracy."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    # Deskew + denoise
    gray = cv2.fastNlMeansDenoising(gray, h=10)
    # Adaptive threshold for better OCR on varying backgrounds
    binary = cv2.adaptiveThreshold(
        gray, 255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY, 11, 2
    )
    # Sharpen
    kernel = np.array([[0, -1, 0], [-1, 5, -1], [0, -1, 0]])
    sharpened = cv2.filter2D(binary, -1, kernel)
    # Upscale for better OCR
    if img.shape[1] < 800:
        scale = 800 / img.shape[1]
        sharpened = cv2.resize(sharpened, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    return sharpened

# ---------------------------------------------------------------------------
# Field extractors
# ---------------------------------------------------------------------------

_DATE_PATTERN  = re.compile(r'\b(\d{2}[\/\-\.]\d{2}[\/\-\.]\d{2,4}|\d{4}[\/\-\.]\d{2}[\/\-\.]\d{2})\b')
_AADHAAR_PAT   = re.compile(r'\b\d{4}\s?\d{4}\s?\d{4}\b')
_PAN_PAT       = re.compile(r'\b[A-Z]{5}\d{4}[A-Z]\b')
_PASSPORT_PAT  = re.compile(r'\b[A-Z]\d{7}\b')
_DL_PAT        = re.compile(r'\b[A-Z]{2}-?\d{2}-?\d{4}-?\d{7}\b')
_MRZ_PAT       = re.compile(r'[A-Z0-9<]{30,44}')
_GENDER_PAT    = re.compile(r'\b(MALE|FEMALE|M|F|Male|Female)\b')
_NAME_LINE_PAT = re.compile(r'^[A-Z][A-Za-z\s]{3,40}$')


def _extract_fields(text: str, doc_type: str) -> dict:
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    result: dict = {"raw_text": text}

    # --- ID number ---
    if doc_type in ("aadhaar", "auto"):
        m = _AADHAAR_PAT.search(text)
        if m:
            result["id_number"] = m.group().replace(" ", "")
            result["doc_type"]  = "aadhaar"

    if doc_type in ("pan", "auto") and "id_number" not in result:
        m = _PAN_PAT.search(text.upper())
        if m:
            result["id_number"] = m.group()
            result["doc_type"]  = "pan"

    if doc_type in ("passport", "auto") and "id_number" not in result:
        m = _PASSPORT_PAT.search(text.upper())
        if m:
            result["id_number"] = m.group()
            result["doc_type"]  = "passport"

    if doc_type in ("dl", "auto") and "id_number" not in result:
        m = _DL_PAT.search(text.upper())
        if m:
            result["id_number"] = m.group()
            result["doc_type"]  = "dl"

    # --- Date of birth / expiry ---
    dates = _DATE_PATTERN.findall(text)
    if dates:
        result["dob"]    = dates[0]
        if len(dates) > 1:
            result["expiry"] = dates[-1]

    # --- Gender ---
    gm = _GENDER_PAT.search(text)
    if gm:
        raw_g = gm.group().upper()
        result["gender"] = "Male" if raw_g in ("M", "MALE") else "Female"

    # --- MRZ lines (passport) ---
    mrz_lines = _MRZ_PAT.findall(text)
    if mrz_lines:
        result["mrz_line1"] = mrz_lines[0]
        if len(mrz_lines) > 1:
            result["mrz_line2"] = mrz_lines[1]

    # --- Name heuristic: first all-alpha line after "Name" keyword ---
    name_found = False
    for i, line in enumerate(lines):
        if re.search(r'\bName\b', line, re.IGNORECASE):
            if i + 1 < len(lines) and _NAME_LINE_PAT.match(lines[i + 1]):
                result["full_name"] = lines[i + 1].title()
                name_found = True
                break
    if not name_found:
        # Fallback: first long capitalized line
        for line in lines:
            if _NAME_LINE_PAT.match(line) and len(line) > 5:
                result["full_name"] = line.title()
                break

    # --- Address (Aadhaar) ---
    addr_lines = []
    collecting = False
    for line in lines:
        if re.search(r'\bAddress\b', line, re.IGNORECASE):
            collecting = True
            continue
        if collecting:
            if re.search(r'\b(DOB|Date|PIN|State)\b', line, re.IGNORECASE):
                break
            addr_lines.append(line)
    if addr_lines:
        result["address"] = ", ".join(addr_lines[:4])

    return result


def _mock_ocr(img: np.ndarray) -> str:
    """Return a plausible mock OCR result when Tesseract is not installed."""
    return (
        "Government of India\n"
        "UNIQUE IDENTIFICATION AUTHORITY OF INDIA\n"
        "Name\nSample User\n"
        "DOB: 01/01/1990\n"
        "Male\n"
        "1234 5678 9012\n"
        "Address: 123 MG Road, Bengaluru, Karnataka - 560001\n"
    )

# ---------------------------------------------------------------------------
# Confidence estimator
# ---------------------------------------------------------------------------

def _compute_confidence(result: dict) -> float:
    score = 0.0
    if result.get("id_number"):  score += 0.4
    if result.get("full_name"):  score += 0.25
    if result.get("dob"):        score += 0.2
    if result.get("gender"):     score += 0.1
    if result.get("address"):    score += 0.05
    return round(min(score, 1.0), 4)

# ---------------------------------------------------------------------------
# Endpoint
# ---------------------------------------------------------------------------

@router.post("/parse", response_model=IDParseResult)
async def parse_id(payload: IDParseRequest):
    """
    Extract structured fields from an ID document image.
    Processing is 100% local.
    """
    t0 = time.perf_counter()
    warnings: list[str] = []

    try:
        img = _decode_image(payload.image)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    processed = _preprocess(img)

    if TESSERACT_AVAILABLE:
        try:
            custom_cfg = r'--oem 3 --psm 6'
            raw_text = pytesseract.image_to_string(processed, config=custom_cfg)
        except Exception as e:
            logger.warning(f"Tesseract error: {e}")
            raw_text = _mock_ocr(img)
            warnings.append("OCR engine error – using fallback extraction.")
    else:
        raw_text = _mock_ocr(img)
        warnings.append("Tesseract OCR not installed – using simulated extraction for demo.")

    fields = _extract_fields(raw_text, payload.doc_type)
    confidence = _compute_confidence(fields)
    latency = (time.perf_counter() - t0) * 1000

    detected_type = fields.pop("doc_type", payload.doc_type if payload.doc_type != "auto" else "unknown")

    return IDParseResult(
        doc_type=detected_type,
        full_name=fields.get("full_name"),
        dob=fields.get("dob"),
        id_number=fields.get("id_number"),
        gender=fields.get("gender"),
        address=fields.get("address"),
        expiry=fields.get("expiry"),
        nationality="Indian",
        mrz_line1=fields.get("mrz_line1"),
        mrz_line2=fields.get("mrz_line2"),
        raw_text=fields.get("raw_text", ""),
        confidence=confidence,
        latency_ms=round(latency, 2),
        warnings=warnings,
    )
