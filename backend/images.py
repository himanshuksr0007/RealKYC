"""Decode bounded camera and document images in memory."""
import base64
from io import BytesIO

import cv2
import numpy as np
from PIL import Image

MAX_IMAGE = 8_000_000


def decode_image(value, max_pixels):
    try:
        encoded = value.split(",", 1)[1] if value.startswith("data:") else value
        data = base64.b64decode(encoded, validate=True)
        with Image.open(BytesIO(data)) as header:
            if header.format not in ("JPEG", "PNG", "WEBP"):
                raise ValueError("Unsupported format")
            if header.width * header.height > max_pixels:
                raise ValueError("Image is too large")
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        if image is not None:
            return image
    except (ValueError, IndexError, OSError, Image.DecompressionBombError):
        pass
    raise ValueError("Use a readable JPEG, PNG or WebP image within the size limit.")
