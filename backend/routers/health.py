from fastapi import APIRouter
from datetime import datetime

router = APIRouter()

@router.get("/")
async def health_check():
    return {
        "status": "ok",
        "service": "RealKYC API",
        "timestamp": datetime.utcnow().isoformat() + "Z",
        "version": "1.0.0",
    }
