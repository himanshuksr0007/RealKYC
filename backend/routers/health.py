from datetime import datetime, timezone

from fastapi import APIRouter

router = APIRouter()


@router.get("/")
def health_check():
    return {"status": "ok", "service": "RealKYC", "timestamp": datetime.now(timezone.utc).isoformat()}
