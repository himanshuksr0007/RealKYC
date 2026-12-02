"""CPU-only texture and frequency signals for a presentation attack screening demo."""
import time
from functools import lru_cache
from pathlib import Path
from threading import Lock

import cv2
import mediapipe as mp
import numpy as np

FACE_LOCK = Lock()
LANDMARKS_MODEL = Path(__file__).resolve().parents[2] / ".realkyc" / "identity-models" / "face-landmarker.task"
BLINK_SECONDS = 5
ASSESSMENT_SECONDS = 8
STABLE_FRAMES = 5


@lru_cache(maxsize=1)
def landmarker():
    options = mp.tasks.vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(LANDMARKS_MODEL)),
        output_face_blendshapes=True, num_faces=2,
    )
    return mp.tasks.vision.FaceLandmarker.create_from_options(options)


def observe(state, sample, now):
    """Require usable frames and an open → closed → open blink within the challenge."""
    if state.get("error"):
        return state, {"phase": "failed", "warning": state["error"]}
    deadline = state.get("deadline")
    warning = sample["warning"]
    if deadline is not None and now >= deadline:
        state["error"] = warning or "No blink detected. Camera check stopped. Please try again."
    elif deadline is None and now - state.setdefault("started", now) >= ASSESSMENT_SECONDS:
        state["error"] = warning or "Could not capture clear open eyes. Look directly at the camera and try again."
    if state.get("error"):
        return state, {"phase": "failed", "warning": state["error"]}

    state["stable"] = state.get("stable", 0) + 1 if sample["usable"] else 0
    if sample["usable"]:
        center = sample["face_center"]
        anchor = state.setdefault("anchor", center)
        state["shift"] = max(state.get("shift", 0), abs(center - anchor))
    eyes = sample["eyes"]
    if deadline is None and state["stable"] >= STABLE_FRAMES and eyes == "open":
        deadline = state["deadline"] = now + BLINK_SECONDS
        state["open_seen"] = True
    if deadline is None:
        return state, {"phase": "assessing", "warning": warning or "Look at the camera with your eyes open."}

    if not sample["usable"]:
        state["open_seen"] = False
        state.pop("closed_at", None)
    elif eyes == "closed" and state.get("open_seen"):
        state.setdefault("closed_at", now)
    elif eyes == "open":
        closed = state.pop("closed_at", None)
        if closed is not None and now - closed <= 0.9:
            return state, {"phase": "passed", "warning": "", "motion": state.get("shift", 0) >= 0.045}
        state["open_seen"] = True
    return state, {"phase": "blink", "warning": warning, "remaining_ms": max(0, round((deadline - now) * 1000))}


def texture_score(gray):
    """Measure the diversity of local binary patterns around face pixels."""
    small = cv2.resize(gray, (96, 96))
    center = small[1:-1, 1:-1]
    codes = np.zeros(center.shape, dtype=np.uint8)
    positions = [(0, 0), (0, 1), (0, 2), (1, 2), (2, 2), (2, 1), (2, 0), (1, 0)]
    height, width = center.shape
    for bit, (y, x) in enumerate(positions):
        codes |= (small[y:y + height, x:x + width] >= center).astype(np.uint8) << bit
    counts = np.bincount(codes.ravel(), minlength=256)
    distribution = counts[counts > 0] / codes.size
    entropy = -np.sum(distribution * np.log2(distribution))
    return float(np.clip((entropy - 2.0) / 5.0, 0, 1))


def frequency_score(gray):
    """Measure the balance between middle and high spatial frequencies."""
    small = cv2.resize(gray, (96, 96)).astype(np.float32) / 255
    window = np.outer(np.hanning(96), np.hanning(96))
    magnitude = np.log1p(np.abs(np.fft.fftshift(np.fft.fft2((small - small.mean()) * window))))
    y, x = np.ogrid[-48:48, -48:48]
    radius = np.sqrt(x*x + y*y)
    mid = magnitude[(radius >= 12) & (radius < 32)].mean()
    high = magnitude[radius >= 32].mean()
    return float(np.clip(1.2 - high / (mid + 1e-6), 0, 1))


def analyze(frame):
    start = time.perf_counter()
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    height, width = gray.shape
    center_region = gray[height // 4:3 * height // 4, width // 4:3 * width // 4]
    warning = "Please move to better lighting and try again." if center_region.size and float(center_region.mean()) < 44 else ""
    face_detected = False
    texture = frequency = score = 0.0
    center = None
    eyes = "unknown"
    if not warning:
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        with FACE_LOCK:
            result = landmarker().detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
        faces = result.face_landmarks
        if len(faces) == 1:
            points = np.array([(point.x * width, point.y * height) for point in faces[0]], dtype=np.float32)
            x1, y1 = np.maximum(points.min(axis=0).astype(int), (0, 0))
            x2, y2 = np.minimum(points.max(axis=0).astype(int), (width, height))
            face_detected = True
            center = float(x1 + x2) / (2 * width)
            if min(x2 - x1, y2 - y1) < 48:
                warning = "Move closer and keep your face inside the frame."
            else:
                face = gray[y1:y2, x1:x2]
                texture, frequency = texture_score(face), frequency_score(face)
                score = (texture + frequency) / 2
                if float(face.mean()) < 56:
                    warning = "Please move to better lighting and try again."
                elif score < 0.56:
                    warning = "Camera detail is too low. Hold still in even light and try again."
                if result.face_blendshapes:
                    shapes = {item.category_name: item.score for item in result.face_blendshapes[0]}
                    closing = [shapes.get("eyeBlinkLeft"), shapes.get("eyeBlinkRight")]
                    if None not in closing:
                        eyes = "closed" if min(closing) >= 0.48 else "open" if max(closing) <= 0.28 else "unknown"
        else:
            warning = "Keep exactly one face in view." if faces else "Center your face in the frame and try again."
    return {
        "face_detected": face_detected,
        "score": round(score, 4),
        "texture_score": round(texture, 4),
        "frequency_score": round(frequency, 4),
        "face_center": center,
        "eyes": eyes,
        "usable": face_detected and not warning,
        "warning": warning,
        "latency_ms": round((time.perf_counter() - start) * 1000, 1),
    }
