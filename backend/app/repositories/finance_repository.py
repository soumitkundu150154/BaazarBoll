from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.db.models import MealSession, SessionExpense, SessionParticipant, utc_now


class FinanceRepository:
    """Data-access repository for session participants and expenses."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_session(self, session_id: str) -> MealSession | None:
        return self.db.scalar(select(MealSession).where(MealSession.id == session_id))

    # --- Participants ---

    def list_participants(self, session_id: str) -> list[SessionParticipant]:
        stmt = (
            select(SessionParticipant)
            .where(SessionParticipant.session_id == session_id)
            .order_by(SessionParticipant.created_at.asc(), SessionParticipant.name.asc())
        )
        return list(self.db.scalars(stmt).all())

    def get_participant(self, participant_id: str) -> SessionParticipant | None:
        return self.db.scalar(
            select(SessionParticipant).where(SessionParticipant.id == participant_id)
        )

    def get_participant_by_normalized_name(
        self, session_id: str, normalized_name: str
    ) -> SessionParticipant | None:
        stmt = select(SessionParticipant).where(
            SessionParticipant.session_id == session_id,
            SessionParticipant.normalized_name == normalized_name,
        )
        return self.db.scalar(stmt)

    def create_participant(
        self, session_obj: MealSession, name: str, *, sync_people_count: bool = True
    ) -> SessionParticipant:
        participant = SessionParticipant(
            session_id=session_obj.id,
            name=name,
            normalized_name=name.lower(),
        )
        self.db.add(participant)
        self.db.flush()

        if sync_people_count:
            count = int(
                self.db.scalar(
                    select(func.count())
                    .select_from(SessionParticipant)
                    .where(SessionParticipant.session_id == session_obj.id)
                )
                or 0
            )
            if count > session_obj.people_count:
                session_obj.people_count = count
                session_obj.updated_at = utc_now()
                self.db.add(session_obj)

        self.db.commit()
        self.db.refresh(participant)
        return participant

    def create_many_participants(
        self, session_obj: MealSession, names: list[str]
    ) -> list[SessionParticipant]:
        created: list[SessionParticipant] = []
        for name in names:
            participant = SessionParticipant(
                session_id=session_obj.id,
                name=name,
                normalized_name=name.lower(),
            )
            self.db.add(participant)
            created.append(participant)
        self.db.commit()
        for p in created:
            self.db.refresh(p)
        return created

    def update_participant(
        self, participant: SessionParticipant, name: str
    ) -> SessionParticipant:
        participant.name = name
        participant.normalized_name = name.lower()
        self.db.add(participant)
        self.db.commit()
        self.db.refresh(participant)
        return participant

    def count_expenses_for_participant(self, participant_id: str) -> int:
        return int(
            self.db.scalar(
                select(func.count())
                .select_from(SessionExpense)
                .where(SessionExpense.payer_participant_id == participant_id)
            )
            or 0
        )

    def delete_participant(
        self, session_obj: MealSession, participant: SessionParticipant
    ) -> None:
        self.db.delete(participant)
        self.db.flush()
        remaining_count = int(
            self.db.scalar(
                select(func.count())
                .select_from(SessionParticipant)
                .where(SessionParticipant.session_id == session_obj.id)
            )
            or 0
        )
        if remaining_count >= 1 and session_obj.people_count > remaining_count:
            session_obj.people_count = remaining_count
            session_obj.updated_at = utc_now()
            self.db.add(session_obj)
        self.db.commit()

    # --- Expenses ---

    def _sync_session_expenses_snapshot(self, session_obj: MealSession) -> None:
        """Keep MealSession.expenses JSON mirror synced with SessionExpense rows."""
        rows = self.list_expenses(session_obj.id)
        snapshot: list[dict[str, Any]] = [
            {
                "id": row.id,
                "payer_participant_id": row.payer_participant_id,
                "payer_name": row.payer.name if row.payer else "Unknown",
                "amount": float(row.amount),
                "category": row.category,
                "description": row.description,
                "shopping_item_id": row.shopping_item_id,
                "created_at": row.created_at.isoformat(),
            }
            for row in rows
        ]
        session_obj.expenses = snapshot
        session_obj.updated_at = utc_now()
        self.db.add(session_obj)

    def list_expenses(self, session_id: str) -> list[SessionExpense]:
        stmt = (
            select(SessionExpense)
            .options(joinedload(SessionExpense.payer))
            .where(SessionExpense.session_id == session_id)
            .order_by(SessionExpense.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())

    def get_expense(self, expense_id: str) -> SessionExpense | None:
        stmt = (
            select(SessionExpense)
            .options(joinedload(SessionExpense.payer))
            .where(SessionExpense.id == expense_id)
        )
        return self.db.scalar(stmt)

    def create_expense(
        self,
        session_obj: MealSession,
        *,
        payer_participant_id: str,
        amount: Decimal,
        category: str,
        description: str,
        shopping_item_id: str | None,
    ) -> SessionExpense:
        expense = SessionExpense(
            session_id=session_obj.id,
            payer_participant_id=payer_participant_id,
            amount=amount,
            category=category,
            description=description,
            shopping_item_id=shopping_item_id,
        )
        self.db.add(expense)
        self.db.flush()
        self._sync_session_expenses_snapshot(session_obj)
        self.db.commit()
        return self.get_expense(expense.id) or expense

    def update_expense(
        self,
        session_obj: MealSession,
        expense: SessionExpense,
        updates: dict[str, Any],
    ) -> SessionExpense:
        for field, value in updates.items():
            setattr(expense, field, value)
        expense.updated_at = utc_now()
        self.db.add(expense)
        self.db.flush()
        self._sync_session_expenses_snapshot(session_obj)
        self.db.commit()
        return self.get_expense(expense.id) or expense

    def delete_expense(
        self, session_obj: MealSession, expense: SessionExpense
    ) -> None:
        self.db.delete(expense)
        self.db.flush()
        self._sync_session_expenses_snapshot(session_obj)
        self.db.commit()
