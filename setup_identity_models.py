"""Install checksum-pinned local camera and face-comparison models."""
import argparse
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

DESTINATION = Path(__file__).resolve().parent / ".realkyc" / "identity-models"
SOURCE = "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
CAMERA = {
    "face-landmarker.task": (
        "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
    ),
}
MODELS = {
    **CAMERA,
    "yunet.onnx": (
        SOURCE + "face_detection_yunet/face_detection_yunet_2023mar.onnx",
        "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
    ),
    "sface.onnx": (
        SOURCE + "face_recognition_sface/face_recognition_sface_2021dec_int8.onnx",
        "2b0e941e6f16cc048c20aee0c8e31f569118f65d702914540f7bfdc14048d78a",
    ),
}


def install(models):
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for name, (url, expected) in models.items():
        target = DESTINATION / name
        if target.is_file() and sha256(target.read_bytes()).hexdigest() == expected:
            continue
        with urlopen(url, timeout=30) as response:
            data = response.read(12_000_001)
        if sha256(data).hexdigest() != expected:
            raise RuntimeError(f"Model checksum mismatch: {name}")
        partial = target.with_suffix(".part")
        partial.write_bytes(data)
        partial.replace(target)
    print("Local camera models are ready.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--camera-only", action="store_true", help="Install the blink detection model only.")
    args = parser.parse_args()
    install(CAMERA if args.camera_only else MODELS)
