from fastapi import APIRouter

from app.api.v1.finance import router as finance_router
from app.api.v1.health import router as health_router
from app.api.v1.planning import router as planning_router
from app.api.v1.sessions import router as sessions_router
from app.api.v1.shopping import router as shopping_router

api_v1_router = APIRouter()
api_v1_router.include_router(health_router)
api_v1_router.include_router(sessions_router)
api_v1_router.include_router(planning_router)
api_v1_router.include_router(shopping_router)
api_v1_router.include_router(finance_router)
