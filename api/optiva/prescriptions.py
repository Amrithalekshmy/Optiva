from fastapi import APIRouter, Depends, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from .document_images import MAX_UPLOAD
from .ocr import scan_slots
from .rx_models import ConfirmedPrescription
from .rx_scan import scan_prescription
from .rx_store import read_prescription, save_prescription
from .security import require_user, throttle

router = APIRouter(prefix="/account/prescription")

@router.get("")
def private_prescription(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        prescription, confirmed_at = read_prescription(conn, request.app.state.cipher, user["id"])
    return {"prescription": prescription, "confirmed_at": confirmed_at}

@router.put("")
def confirm(data: ConfirmedPrescription, request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        confirmed_at = save_prescription(conn, request.app.state.cipher, user["id"], data)
    return {"prescription": data, "confirmed_at": confirmed_at}

@router.delete("", status_code=204)
def remove(request: Request, user=Depends(require_user)):
    with request.app.state.pool.connection() as conn:
        conn.execute("DELETE FROM member_prescriptions WHERE member_id=%s", (user["id"],))

@router.post("/scan")
async def scan(request: Request, user=Depends(require_user)):
    await run_in_threadpool(throttle, request.app.state.pool, ("scan:" + str(user["id"]), 8))
    if not scan_slots.acquire(blocking=False):
        raise HTTPException(429, "Scanners are busy. Try again shortly.", headers={"Retry-After": "10"})
    try:
        data = await request.body()
        if not data or len(data) > MAX_UPLOAD:
            raise HTTPException(422, "Choose one prescription image or PDF up to 5 MB.")
        return await run_in_threadpool(scan_prescription, data)
    finally:
        scan_slots.release()
