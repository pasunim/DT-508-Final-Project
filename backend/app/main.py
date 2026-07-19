from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.auth import router as auth_router
from app.api.drivers import router as drivers_router
from app.api.events import router as events_router
from app.api.reports import router as reports_router
from app.api.rule_models import router as rule_models_router
from app.api.trips import router as trips_router
from app.core.config import settings
from app.core.db import get_db
from app.core.ws_manager import control_center_manager, driver_connection_manager


@asynccontextmanager
async def lifespan(app: FastAPI):
    # เริ่ม background listener ฟัง Redis pub/sub (no-op ถ้าไม่ได้ตั้ง REDIS_URL —
    # ระบบยังทำงานแบบ local-only WebSocket เหมือนเดิมได้)
    await control_center_manager.start()
    await driver_connection_manager.start()
    yield
    await control_center_manager.stop()
    await driver_connection_manager.stop()


app = FastAPI(title="DriveGuard API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(drivers_router)
app.include_router(trips_router)
app.include_router(events_router)
app.include_router(reports_router)
app.include_router(rule_models_router)


@app.get("/api/health")
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}
