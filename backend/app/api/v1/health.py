from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.schemas.health import HealthResponse
from app.services.health_service import get_health_status

router = APIRouter(tags=["Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health check",
    description="Returns service health status, application name, and API version.",
)
async def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Handle GET /api/v1/health."""
    return get_health_status(settings)
