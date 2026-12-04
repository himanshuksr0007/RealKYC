"""Offline OCR and format-based extraction for supported Indian ID layouts."""
import os
import re
import time
import unicodedata
from datetime import date, datetime
from functools import lru_cache
from threading import Lock
from typing import Literal

import cv2
import numpy as np

DocumentType = Literal["auto", "aadhaar", "pan", "passport", "dl"]
OCR_LOCK = Lock()
QUICK_SCAN_SIDE = 704

PATTERNS = {
    "aadhaar": re.compile(r"(?<!\d)\d{4}[ \t]?\d{4}[ \t]?\d{4}(?!\d)"),
    "pan": re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b"),
    "passport": re.compile(r"\b[A-Z]\d{7}\b"),
    "dl": re.compile(r"\b[A-Z]{2}[ -]?\d{2}[ -]?\d{4}[ -]?\d{7}\b"),
}
DATE = re.compile(r"\b(?:\d{4}[./-]\d{2}[./-]\d{2}|\d{2}[./-]\d{2}[./-]\d{4})\b")
NAME_LABEL = re.compile(r"^(?:FULL\s+NAME|GIVEN\s+NAME(?:S)?|NAME)\b\s*[:.-]?\s*(.*)$", re.I)
DOB_LABEL = re.compile(r"\b(?:D[. ]?O[. ]?B\.?|DATE OF BIRTH|BIRTH DATE)\b", re.I)
AADHAAR_ANCHOR = re.compile(r"\b(?:D[. ]?O[. ]?B|DATE OF BIRTH|BIRTH DATE|YEAR OF BIRTH|YOB)\b", re.I)
NON_NAME = re.compile(
    r"\b(?:government|govt|india|aadhaar|aadhar|authority|identification|identity|address|"
    r"issued|issue|birth|dob|yob|gender|female|male|citizen|download|signature|"
    r"verification|enrolment|enrollment|father|mother|husband|wife|uidai|unreadable|"
    r"unknown|unavailable|confidence|document|number)\b|\b[CSWD]\s*/\s*O\b",
    re.I,
)


def clean_name(value):
    value = " ".join(value.strip(" :.-").split())
    if not 2 <= len(value) <= 80 or NON_NAME.search(value):
        return None
    if not any(unicodedata.category(char).startswith("L") for char in value):
        return None
    if not all(char in " .-'’" or unicodedata.category(char)[0] in ("L", "M") for char in value):
        return None
    if len(value.split()) > 5:
        return None
    return value.title()


def aadhaar_name(lines, confidences):
    # Newer Aadhaar cards commonly print the holder's name above DOB with no name label.
    for index, line in enumerate(lines):
        anchor = AADHAAR_ANCHOR.search(line)
        if not anchor or (not DATE.search(line) and not re.search(r"\b(?:19|20)\d{2}\b", line)):
            continue
        prefix = line[:anchor.start()]
        if prefix and confidences[index] >= 0.62 and (name := clean_name(prefix)):
            return name
        for previous in range(index - 1, max(-1, index - 4), -1):
            candidate = lines[previous]
            label = NAME_LABEL.fullmatch(candidate)
            if label:
                candidate = label[1]
            if confidences[previous] >= 0.62 and (name := clean_name(candidate)):
                return name
            if re.search(r"\d{4}|\baddress\b|\b[CSWD]\s*/\s*O\b", candidate, re.I):
                break
    return None


@lru_cache(maxsize=1)
def engine():
    from rapidocr_onnxruntime import RapidOCR

    # Resize before detection and disable short-edge enlargement. RapidOCR's
    # detector selects its own limits in "max" mode.
    # The hosted worker uses one inference thread to fit its CPU quota.
    return RapidOCR(
        intra_op_num_threads=int(os.getenv("REALKYC_OCR_THREADS", "2")),
        inter_op_num_threads=1,
        max_side_len=896,
        det_limit_type="max",
        rec_batch_num=1,
    )


def extract(lines, requested, confidences=None):
    text = "\n".join(lines)
    fields = {"doc_type": requested if requested != "auto" else "unknown"}
    candidates = PATTERNS if requested == "auto" else {requested: PATTERNS[requested]}
    for kind, pattern in candidates.items():
        match = pattern.search(text.upper())
        if match:
            normalized = re.sub(r"\s|-", "", match.group())
            fields.update({"doc_type": kind, "id_suffix": normalized[-4:]})
            break

    for index, line in enumerate(lines):
        following = lines[index + 1] if index + 1 < len(lines) else ""
        name_match = NAME_LABEL.match(line)
        if name_match and "full_name" not in fields:
            candidate = name_match[1].strip() or following
            if name := clean_name(candidate):
                fields["full_name"] = name
        if DOB_LABEL.search(line) and "dob" not in fields:
            match = DATE.search(f"{line} {following}")
            if match:
                parts = re.split(r"[./-]", match.group())
                try:
                    normalized = "-".join(parts)
                    pattern = "%Y-%m-%d" if len(parts[0]) == 4 else "%d-%m-%Y"
                    parsed = datetime.strptime(normalized, pattern).date()
                    if date(1900, 1, 1) <= parsed <= date.today():
                        fields["dob"] = parsed.isoformat()
                except ValueError:
                    pass
    if fields["doc_type"] == "aadhaar" and "full_name" not in fields:
        if name := aadhaar_name(lines, confidences if confidences is not None else [1.0] * len(lines)):
            fields["full_name"] = name
    return fields


def read_aadhaar_name_near_birth(image, recognized):
    height, width = image.shape[:2]
    anchors = [row for row in recognized if AADHAAR_ANCHOR.search(row[1]) and re.search(r"[0-9]", row[1])]
    for box, _, _ in sorted(anchors, key=lambda row: float(row[2]), reverse=True)[:2]:
        points = np.asarray(box)
        left, top = points.min(axis=0).astype(int)
        right, bottom = points.max(axis=0).astype(int)
        line_height = max(bottom - top, 7)
        crop = image[max(0, top - 4 * line_height):min(height, bottom + line_height),
                     max(0, left - 2 * line_height):min(width, max(right, left + 18 * line_height))]
        if not crop.size:
            continue
        scale = min(3, max(1, 34 / line_height))
        enlarged = cv2.resize(crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        rows, _ = engine()(enlarged, use_cls=False)
        rows = rows or []
        fields = extract([row[1].strip() for row in rows], "aadhaar", [float(row[2]) for row in rows])
        if fields.get("full_name"):
            return fields["full_name"]
    return None


def scan_fields(image, requested):
    lines, _ = engine()(image, use_cls=False)
    recognized = lines or []
    fields = extract([item[1].strip() for item in recognized], requested, [float(item[2]) for item in recognized])
    confidence = sum(float(item[2]) for item in recognized) / len(recognized) if recognized else 0
    return {**fields, "confidence": round(confidence, 4)}, recognized


def parse(image: np.ndarray, requested: DocumentType, *, minimum_confidence=0.55, name_matches=None):
    start = time.perf_counter()
    height, width = image.shape[:2]
    scale = QUICK_SCAN_SIDE / max(height, width)

    with OCR_LOCK:
        if scale < 1 and min(height, width) * scale >= 32:
            preview = cv2.resize(image, (max(1, round(width * scale)), max(1, round(height * scale))),
                                 interpolation=cv2.INTER_AREA)
            quick, _ = scan_fields(preview, requested)
            if (quick.get("id_suffix") and quick.get("full_name") and quick.get("dob")
                    and quick["confidence"] >= max(0.85, minimum_confidence)
                    and (name_matches is None or name_matches(quick["full_name"]))):
                return {**quick, "latency_ms": round((time.perf_counter() - start) * 1000, 1)}

        fields, recognized = scan_fields(image, requested)
        if (fields["doc_type"] == "aadhaar" and not fields.get("full_name")
                and fields.get("id_suffix") and fields["confidence"] >= minimum_confidence):
            if name := read_aadhaar_name_near_birth(image, recognized):
                fields["full_name"] = name

    return {**fields, "latency_ms": round((time.perf_counter() - start) * 1000, 1)}
