"""Local identity tools. Inputs and biometric vectors stay in memory."""
import base64
import binascii
import os
import re
from functools import lru_cache
from pathlib import Path
from threading import Lock

import cv2
import httpx
from cryptography import x509
from cryptography.hazmat.primitives.serialization import Encoding
from fastapi import APIRouter, Depends, HTTPException
from lxml import etree
from pydantic import BaseModel, Field
from signxml import CanonicalizationMethod, DigestAlgorithm, SignatureConfiguration, SignatureMethod, XMLVerifier
from signxml.exceptions import SignXMLException

from clerk_auth import CONFIG
from images import decode_image
from routers.auth import current_user
from routers.studio import name_similarity

router = APIRouter(prefix="/identity", dependencies=[Depends(current_user)])
MODELS = Path(__file__).resolve().parents[2] / ".realkyc" / "identity-models"
CERT = Path(os.getenv("REALKYC_UIDAI_CERT") or CONFIG.get("REALKYC_UIDAI_CERT") or MODELS / "uidai.cer")
FACE_LOCK = Lock()
FACE_THRESHOLD = 0.363
DIGIO_HOSTS = {"sandbox": "https://ext.digio.in:444", "production": "https://api.digio.in"}
NS = {"d": "http://www.w3.org/2000/09/xmldsig#"}
SIGNATURE_POLICY = SignatureConfiguration(
    location="./", expect_references=1,
    signature_methods=frozenset({SignatureMethod.RSA_SHA256, SignatureMethod.RSA_SHA1}),
    digest_algorithms=frozenset({DigestAlgorithm.SHA256}),
    default_reference_c14n_method=CanonicalizationMethod.CANONICAL_XML_1_0,
    ignore_ambiguous_key_info=True,
)


class Names(BaseModel):
    claimed: str = Field(min_length=1, max_length=120)
    document: str = Field(min_length=1, max_length=120)


class Photos(BaseModel):
    selfie: str = Field(max_length=3_900_000)
    reference: str = Field(max_length=3_900_000)
    consent: bool


class OfflineXML(BaseModel):
    file: str = Field(max_length=1_400_000)
    consent: bool


class DigioPAN(BaseModel):
    pan: str = Field(pattern=r"^[A-Z]{5}[0-9]{4}[A-Z]$")
    consent: bool


def digio_config():
    mode = os.getenv("DIGIO_ENV") or CONFIG.get("DIGIO_ENV") or "sandbox"
    client_id = os.getenv("DIGIO_CLIENT_ID") or CONFIG.get("DIGIO_CLIENT_ID")
    secret = os.getenv("DIGIO_CLIENT_SECRET") or CONFIG.get("DIGIO_CLIENT_SECRET")
    return (DIGIO_HOSTS[mode], client_id, secret) if mode in DIGIO_HOSTS and client_id and secret else None


@lru_cache(maxsize=1)
def face_models():
    return (cv2.FaceDetectorYN.create(str(MODELS / "yunet.onnx"), "", (320, 320), 0.8),
            cv2.FaceRecognizerSF.create(str(MODELS / "sface.onnx"), ""))


def face_feature(label, value, detector, recognizer):
    image = decode_image(value, 9_000_000)
    height, width = image.shape[:2]
    if max(height, width) > 1200:
        scale = 1200 / max(height, width)
        image = cv2.resize(image, (max(1, round(width * scale)), max(1, round(height * scale))))
    detector.setInputSize((image.shape[1], image.shape[0]))
    _, faces = detector.detect(image)
    if faces is None or len(faces) != 1 or min(faces[0, 2:4]) < 40:
        raise ValueError(f"Use one clearly visible face in the {label} image.")
    return recognizer.feature(recognizer.alignCrop(image, faces[0])).copy()


def signing_certificate():
    data = CERT.read_bytes()
    if data.startswith(b"-----BEGIN CERTIFICATE-----"):
        return x509.load_pem_x509_certificate(data)
    return x509.load_der_x509_certificate(data)


@router.get("/status")
def status():
    return {
        "face_models": all((MODELS / name).is_file() for name in ("yunet.onnx", "sface.onnx")),
        "aadhaar_certificate": CERT.is_file(),
        "digio_pan": digio_config() is not None,
    }


@router.post("/name-match")
def compare_names(body: Names):
    score = name_similarity(body.claimed, body.document)
    if score is None:
        raise HTTPException(422, "Enter letters in both names.")
    return {"similarity": score, "similar": score >= 0.88}


@router.post("/face-compare")
def compare_faces(body: Photos):
    if not body.consent:
        raise HTTPException(422, "Agree to local image comparison first.")
    if not status()["face_models"]:
        raise HTTPException(503, "Install the local face models to enable this check.")
    try:
        with FACE_LOCK:
            detector, recognizer = face_models()
            selfie = face_feature("selfie", body.selfie, detector, recognizer)
            reference = face_feature("reference", body.reference, detector, recognizer)
            score = float(recognizer.match(selfie, reference, cv2.FaceRecognizerSF_FR_COSINE))
    except ValueError as error:
        raise HTTPException(422, str(error))
    except cv2.error:
        raise HTTPException(422, "Face comparison could not process the selected images.")
    return {"score": round(score, 4), "threshold": FACE_THRESHOLD, "similar": score >= FACE_THRESHOLD}


@router.post("/aadhaar-xml")
def verify_aadhaar(body: OfflineXML):
    if not body.consent:
        raise HTTPException(422, "Agree to local signature verification first.")
    try:
        certificate = signing_certificate()
    except (OSError, ValueError):
        raise HTTPException(503, "Configure a trusted UIDAI signing certificate to verify offline XML.")
    try:
        xml = base64.b64decode(body.file, validate=True)
        parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False)
        root = etree.fromstring(xml, parser)
        references = root.findall("./d:Signature/d:SignedInfo/d:Reference", NS)
        transforms = root.findall("./d:Signature/d:SignedInfo/d:Reference/d:Transforms/d:Transform", NS)
        if (
            root.getroottree().docinfo.doctype or root.tag != "OfflinePaperlessKyc" or len(references) != 1
            or references[0].get("URI") != "" or len(transforms) not in (1, 2)
            or transforms[0].get("Algorithm") != NS["d"] + "enveloped-signature"
            or (len(transforms) == 2 and transforms[1].get("Algorithm") not in {
                CanonicalizationMethod.CANONICAL_XML_1_0.value, CanonicalizationMethod.CANONICAL_XML_1_1.value,
            })
        ):
            raise ValueError("Unsupported signature shape")
        verified = XMLVerifier().verify(root, x509_cert=certificate.public_bytes(Encoding.PEM),
                                        expect_config=SIGNATURE_POLICY, parser=parser).signed_xml
        identifier = verified.get("referenceId", "") if verified is not None else ""
        if verified is None or verified.tag != "OfflinePaperlessKyc" or not re.fullmatch(r"[0-9]{21}", identifier):
            raise ValueError("Missing signed reference")
    except (ValueError, binascii.Error, etree.LxmlError, SignXMLException):
        raise HTTPException(422, "The XML did not verify against the configured UIDAI certificate.")
    return {"signature_valid": True, "masked_number": "XXXX XXXX " + identifier[:4]}


@router.post("/digio-pan")
def digio_pan(body: DigioPAN):
    if not body.consent:
        raise HTTPException(422, "Consent is required before sending a PAN to Digio.")
    config = digio_config()
    if not config:
        raise HTTPException(503, "Digio PAN credentials are not configured.")
    host, client_id, secret = config
    try:
        with httpx.Client(timeout=12, trust_env=False) as client:
            response = client.post(host + "/v3/client/kyc/fetch_id_data/PAN", auth=(client_id, secret),
                                   json={"id_no": body.pan})
            response.raise_for_status()
            payload = response.json()
        if not isinstance(payload, dict) or not isinstance(payload.get("status"), str):
            raise ValueError("Invalid provider response")
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "Digio could not return a PAN status. Check the provider configuration and retry.")
    status = payload["status"].strip().upper()
    verified = payload.get("pan") == body.pan and status in {"VALID", "ACTIVE", "VALID PAN"}
    return {"verified": verified}
