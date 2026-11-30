from app.core.config import Settings
from app.schemas.health import HealthResponse


def get_health_status(settings: Settings) -> HealthResponse:
    """Return current application health metadata."""
    return HealthResponse(
        status="healthy",
        app=settings.app_name,
        version=settings.app_version,
    )
