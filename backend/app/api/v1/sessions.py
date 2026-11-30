from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import MealSessionStatus
from app.schemas.session import (
    MealSessionCreate,
    MealSessionDeleteResponse,
    MealSessionListResponse,
    MealSessionResponse,
    MealSessionResumeResponse,
    MealSessionStatsResponse,
    MealSessionStatusUpdate,
    MealSessionUpdate,
)
from app.services.session_service import SessionService

router = APIRouter(prefix="/sessions", tags=["Meal Sessions"])


def get_session_service(db: Session = Depends(get_db)) -> SessionService:
    """Dependency returning a MealSession service bound to the request DB session."""
    return SessionService(db)


@router.post(
    "",
    response_model=MealSessionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a meal session",
)
async def create_session(
    payload: MealSessionCreate,
    service: SessionService = Depends(get_session_service),
) -> MealSessionResponse:
    return service.create_session(payload)


@router.get(
    "",
    response_model=MealSessionListResponse,
    summary="List saved meal sessions",
)
async def list_sessions(
    status_filter: MealSessionStatus | None = Query(
        default=None,
        alias="status",
        description="Optional workflow status filter",
    ),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    service: SessionService = Depends(get_session_service),
) -> MealSessionListResponse:
    return service.list_sessions(status_filter=status_filter, limit=limit, offset=offset)


@router.get(
    "/stats",
    response_model=MealSessionStatsResponse,
    summary="Get dashboard statistics from persisted sessions",
)
async def get_session_stats(
    service: SessionService = Depends(get_session_service),
) -> MealSessionStatsResponse:
    return service.get_stats()


@router.get(
    "/{session_id}",
    response_model=MealSessionResponse,
    summary="Get a meal session by ID",
)
async def get_session(
    session_id: UUID,
    service: SessionService = Depends(get_session_service),
) -> MealSessionResponse:
    return service.get_session(session_id)


@router.patch(
    "/{session_id}",
    response_model=MealSessionResponse,
    summary="Partially update a meal session",
)
async def update_session(
    session_id: UUID,
    payload: MealSessionUpdate,
    service: SessionService = Depends(get_session_service),
) -> MealSessionResponse:
    return service.update_session(session_id, payload)


@router.patch(
    "/{session_id}/status",
    response_model=MealSessionResponse,
    summary="Update a meal session workflow status",
)
async def update_session_status(
    session_id: UUID,
    payload: MealSessionStatusUpdate,
    service: SessionService = Depends(get_session_service),
) -> MealSessionResponse:
    return service.update_status(session_id, payload)


@router.post(
    "/{session_id}/resume",
    response_model=MealSessionResumeResponse,
    summary="Resume an existing meal session",
)
async def resume_session(
    session_id: UUID,
    service: SessionService = Depends(get_session_service),
) -> MealSessionResumeResponse:
    return service.resume_session(session_id)


@router.delete(
    "/{session_id}",
    response_model=MealSessionDeleteResponse,
    summary="Delete a meal session",
)
async def delete_session(
    session_id: UUID,
    service: SessionService = Depends(get_session_service),
) -> MealSessionDeleteResponse:
    return service.delete_session(session_id)
