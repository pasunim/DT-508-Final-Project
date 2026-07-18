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

app = FastAPI(title="DriveGuard API")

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
