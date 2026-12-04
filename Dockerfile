FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 REALKYC_SECURE_COOKIE=1
ENV MALLOC_ARENA_MAX=2 MALLOC_TRIM_THRESHOLD_=131072 \
    OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 OPENCV_FOR_THREADS_NUM=1 REALKYC_OCR_THREADS=1
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 libportaudio2 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt backend/requirements.txt
RUN python -m pip install --no-cache-dir -r backend/requirements.txt

RUN useradd --create-home realkyc && chown realkyc:realkyc /app
COPY --chown=realkyc:realkyc backend/ backend/
COPY --chown=realkyc:realkyc setup_identity_models.py .
USER realkyc
RUN python setup_identity_models.py && PYTHONPATH=backend python -c 'import main'

EXPOSE 10000
CMD ["sh", "-c", "exec uvicorn --app-dir backend main:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1"]
