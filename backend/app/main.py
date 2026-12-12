"""FastAPI application entry point for Smart Email Triage & Action Board System."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import router as api_router
from .database import Base, SessionLocal, engine
from .services.sla_engine import seed_sla_configurations
from .services.triage_pipeline import seed_application_settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize SQLite tables and default SLA/application settings on startup."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_sla_configurations(db)
        seed_application_settings(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Smart Email Triage & Action Board System",
    description="Intelligent customer-support email triage, NLP classification, duplicate prevention, and SLA management API.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/health")
def health_check():
    """Simple health probe."""
    return {"status": "ok", "service": "Smart Email Triage & Action Board System"}
