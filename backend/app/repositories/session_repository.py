from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import MealSession, MealSessionStatus, utc_now


class SessionRepository:
    """Data-access repository for MealSession records."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, data: dict[str, Any]) -> MealSession:
        session_obj = MealSession(**data)
        self.db.add(session_obj)
        self.db.commit()
        self.db.refresh(session_obj)
        return session_obj

    def get_by_id(self, session_id: str) -> MealSession | None:
        stmt = select(MealSession).where(MealSession.id == session_id)
        return self.db.scalar(stmt)

    def list_sessions(
        self,
        *,
        status: MealSessionStatus | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[MealSession], int]:
        filters = []
        if status is not None:
            filters.append(MealSession.status == status.value)

        count_stmt = select(func.count()).select_from(MealSession).where(*filters)
        total = int(self.db.scalar(count_stmt) or 0)

        items_stmt = (
            select(MealSession)
            .where(*filters)
            .order_by(MealSession.created_at.desc(), MealSession.updated_at.desc())
            .limit(limit)
            .offset(offset)
        )
        items = list(self.db.scalars(items_stmt).all())
        return items, total

    def update(self, session_obj: MealSession, updates: dict[str, Any]) -> MealSession:
        for field, value in updates.items():
            setattr(session_obj, field, value)
        session_obj.updated_at = utc_now()
        self.db.add(session_obj)
        self.db.commit()
        self.db.refresh(session_obj)
        return session_obj

    def delete(self, session_obj: MealSession) -> None:
        self.db.delete(session_obj)
        self.db.commit()

    def get_stats(self) -> dict[str, Any]:
        total_sessions = int(
            self.db.scalar(select(func.count()).select_from(MealSession)) or 0
        )
        completed_sessions = int(
            self.db.scalar(
                select(func.count())
                .select_from(MealSession)
                .where(MealSession.status == MealSessionStatus.COMPLETED.value)
            )
            or 0
        )
        total_budget_raw = self.db.scalar(
            select(func.coalesce(func.sum(MealSession.budget), 0.0)).select_from(MealSession)
        )
        grouped = self.db.execute(
            select(MealSession.status, func.count()).group_by(MealSession.status)
        ).all()

        status_breakdown = {status.value: 0 for status in MealSessionStatus}
        for status_value, count in grouped:
            if status_value in status_breakdown:
                status_breakdown[status_value] = int(count)

        return {
            "total_sessions": total_sessions,
            "active_sessions": total_sessions - completed_sessions,
            "completed_sessions": completed_sessions,
            "total_budget": round(float(total_budget_raw or 0.0), 2),
            "status_breakdown": status_breakdown,
        }
