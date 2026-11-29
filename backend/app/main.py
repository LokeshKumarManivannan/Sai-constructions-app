from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import admin, auth, bank, books, change_orders, customers, documents, exports, files, invites, milestones, money_requests, notifications, payments, progress, agreements, projects, quotes, supervisors, team, trade_status

app = FastAPI(title="Sai Constructions API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth, customers, projects, milestones, team, supervisors, money_requests, quotes, agreements, invites, files, payments, change_orders, progress, books, bank, documents, exports, notifications, trade_status, admin):
    app.include_router(r.router)


@app.get("/health")
def health() -> dict:
    return {"ok": True}
