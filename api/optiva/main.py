import os
from contextlib import asynccontextmanager

from cryptography.fernet import Fernet
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg import OperationalError
from psycopg_pool import PoolTimeout
from starlette.concurrency import run_in_threadpool

from .accounts import router as accounts
from .db import make_pool, migrate
from .market import router as market
from .inquiries import router as inquiries
from .frames import router as frames
from .prescriptions import router as prescriptions
from .recommendations import router as recommendations
from .security import session_user
from .try_on import router as try_on
from .frame_requests import router as frame_requests
from .swaps import router as swaps
from .passports import router as passports
from .verification import router as verification

UPLOAD_LIMITS = {
    "/listings": 21 * 1024 * 1024,
    "/account/prescription/scan": 5 * 1024 * 1024,
    "/frames/digitize": 11 * 1024 * 1024,
}

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.origin = os.environ["APP_ORIGIN"].rstrip("/")
    app.state.cipher = Fernet(os.environ["PRESCRIPTION_KEY"].encode())
    pool = make_pool()
    app.state.pool = pool
    try:
        pool.open(wait=True, timeout=15)
        if os.environ.get("AUTO_MIGRATE", "true").lower() == "true":
            migrate(pool)
        yield
    finally:
        pool.close()

app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(accounts)
app.include_router(market)
app.include_router(inquiries)
app.include_router(frames)
app.include_router(prescriptions)
app.include_router(recommendations)
app.include_router(try_on)
app.include_router(frame_requests)
app.include_router(swaps)
app.include_router(passports)
app.include_router(verification)

@app.middleware("http")
async def protect_requests(request: Request, call_next):
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        if request.headers.get("origin") != request.app.state.origin:
            return JSONResponse({"detail": "Request origin is not allowed."}, status_code=403)
        max_size = UPLOAD_LIMITS.get(request.url.path, 16 * 1024)
        length = request.headers.get("content-length", "0")
        if request.headers.get("transfer-encoding") or not length.isdecimal():
            return JSONResponse({"detail": "Content length is required."}, status_code=411)
        if len(length) > 12 or int(length) > max_size:
            return JSONResponse({"detail": "Upload is too large."}, status_code=413)
        if request.url.path in UPLOAD_LIMITS:
            try:
                request.state.upload_user = await run_in_threadpool(session_user, request)
            except (OperationalError, PoolTimeout):
                return JSONResponse({"detail": "Optiva is temporarily unavailable."}, status_code=503)
            if request.state.upload_user is None:
                return JSONResponse({"detail": "Please sign in to continue."}, status_code=401)
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response

@app.exception_handler(RequestValidationError)
async def invalid_request(_request, _error):
    return JSONResponse({"detail": "Check the required fields, values and lengths."}, status_code=422)

@app.exception_handler(PoolTimeout)
@app.exception_handler(OperationalError)
async def unavailable(_request, _error):
    return JSONResponse({"detail": "Optiva is temporarily unavailable. Please try again."}, status_code=503)

@app.get("/health")
def health(request: Request):
    with request.app.state.pool.connection() as conn:
        conn.execute("SELECT 1")
    return {"status": "ok"}
