from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.db.models import MealSession, MealSessionStatus
from app.repositories.session_repository import SessionRepository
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


class SessionService:
    """Business logic for managing persistent meal sessions."""

    def __init__(self, db: Session) -> None:
        self.repo = SessionRepository(db)

    def _get_or_404(self, session_id: UUID) -> MealSession:
        session_obj = self.repo.get_by_id(str(session_id))
        if session_obj is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Meal session '{session_id}' was not found.",
            )
        return session_obj

    def create_session(self, payload: MealSessionCreate) -> MealSessionResponse:
        data = payload.model_dump()
        data["status"] = payload.status.value
        created = self.repo.create(data)
        return MealSessionResponse.model_validate(created)

    def list_sessions(
        self,
        *,
        status_filter: MealSessionStatus | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> MealSessionListResponse:
        items, total = self.repo.list_sessions(
            status=status_filter,
            limit=limit,
            offset=offset,
        )
        return MealSessionListResponse(
            items=[MealSessionResponse.model_validate(item) for item in items],
            total=total,
            limit=limit,
            offset=offset,
        )

    def get_session(self, session_id: UUID) -> MealSessionResponse:
        session_obj = self._get_or_404(session_id)
        return MealSessionResponse.model_validate(session_obj)

    def update_session(
        self, session_id: UUID, payload: MealSessionUpdate
    ) -> MealSessionResponse:
        session_obj = self._get_or_404(session_id)
        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            return MealSessionResponse.model_validate(session_obj)
        updated = self.repo.update(session_obj, updates)
        return MealSessionResponse.model_validate(updated)

    def update_status(
        self, session_id: UUID, payload: MealSessionStatusUpdate
    ) -> MealSessionResponse:
        session_obj = self._get_or_404(session_id)
        updated = self.repo.update(session_obj, {"status": payload.status.value})
        return MealSessionResponse.model_validate(updated)

    def resume_session(self, session_id: UUID) -> MealSessionResumeResponse:
        session_obj = self._get_or_404(session_id)
        return MealSessionResumeResponse(
            resumed=True,
            message=f"Resumed meal session '{session_obj.title}' in '{session_obj.status}' stage.",
            session=MealSessionResponse.model_validate(session_obj),
        )

    def delete_session(self, session_id: UUID) -> MealSessionDeleteResponse:
        session_obj = self._get_or_404(session_id)
        deleted_id = session_obj.id
        self.repo.delete(session_obj)
        return MealSessionDeleteResponse(
            deleted=True,
            id=deleted_id,
            message=f"Meal session '{deleted_id}' deleted.",
        )

    def get_stats(self) -> MealSessionStatsResponse:
        stats = self.repo.get_stats()
        return MealSessionStatsResponse(**stats)
