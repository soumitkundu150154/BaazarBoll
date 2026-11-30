from collections import defaultdict
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.db.models import MealSession, SessionExpense, SessionParticipant
from app.repositories.finance_repository import FinanceRepository
from app.schemas.finance import (
    CategorySpendItem,
    ExpenseCreate,
    ExpenseDeleteResponse,
    ExpenseListResponse,
    ExpenseResponse,
    ExpenseSummaryResponse,
    ExpenseUpdate,
    ParticipantCreate,
    ParticipantDeleteResponse,
    ParticipantListResponse,
    ParticipantResponse,
    ParticipantSpendItem,
    ParticipantUpdate,
    SettlementResponse,
)
from app.services.settlement_service import calculate_settlement, from_paise, to_paise
from app.services.shopping_service import normalize_shopping_list_items


class FinanceService:
    """Service coordinating session participants, expenses, financial summaries, and settlements."""

    def __init__(self, db: Session) -> None:
        self.repo = FinanceRepository(db)

    def _get_session_or_404(self, session_id: UUID) -> MealSession:
        session_obj = self.repo.get_session(str(session_id))
        if session_obj is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Meal session '{session_id}' was not found.",
            )
        return session_obj

    def _get_participant_for_session_or_error(
        self, session_id: str, participant_id: str
    ) -> SessionParticipant:
        participant = self.repo.get_participant(participant_id)
        if participant is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Participant '{participant_id}' was not found.",
            )
        if participant.session_id != session_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Participant does not belong to this meal session.",
            )
        return participant

    def _validate_shopping_item_for_session(
        self, session_obj: MealSession, shopping_item_id: str | None
    ) -> str | None:
        if shopping_item_id is None:
            return None
        items, _ = normalize_shopping_list_items(session_obj.id, session_obj.shopping_list)
        for item in items:
            if item.get("id") == shopping_item_id:
                return str(item.get("name") or item.get("ingredient") or "")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Shopping item '{shopping_item_id}' does not belong to this meal session.",
        )

    def _shopping_item_name_map(self, session_obj: MealSession) -> dict[str, str]:
        items, _ = normalize_shopping_list_items(session_obj.id, session_obj.shopping_list)
        return {
            str(item["id"]): str(item.get("name") or item.get("ingredient") or "")
            for item in items
            if item.get("id")
        }

    def _to_expense_response(
        self, exp: SessionExpense, item_names: dict[str, str]
    ) -> ExpenseResponse:
        return ExpenseResponse(
            id=exp.id,
            session_id=exp.session_id,
            payer_participant_id=exp.payer_participant_id,
            payer_name=exp.payer.name if exp.payer else "Unknown",
            amount=float(exp.amount),
            category=exp.category,
            description=exp.description,
            shopping_item_id=exp.shopping_item_id,
            shopping_item_name=(
                item_names.get(exp.shopping_item_id) if exp.shopping_item_id else None
            ),
            created_at=exp.created_at,
            updated_at=exp.updated_at,
        )

    # --- Participants ---

    def list_participants(self, session_id: UUID) -> ParticipantListResponse:
        session_obj = self._get_session_or_404(session_id)
        items = self.repo.list_participants(session_obj.id)
        return ParticipantListResponse(
            session_id=session_obj.id,
            items=[ParticipantResponse.model_validate(p) for p in items],
            total=len(items),
        )

    def add_participant(
        self, session_id: UUID, payload: ParticipantCreate
    ) -> ParticipantResponse:
        session_obj = self._get_session_or_404(session_id)
        existing = self.repo.get_participant_by_normalized_name(
            session_obj.id, payload.name.lower()
        )
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Participant '{payload.name}' already exists in this meal session.",
            )
        created = self.repo.create_participant(session_obj, payload.name)
        return ParticipantResponse.model_validate(created)

    def auto_setup_participants(self, session_id: UUID) -> ParticipantListResponse:
        """Create initial Member 1..N participants if session currently has none."""
        session_obj = self._get_session_or_404(session_id)
        existing = self.repo.list_participants(session_obj.id)
        if existing:
            return ParticipantListResponse(
                session_id=session_obj.id,
                items=[ParticipantResponse.model_validate(p) for p in existing],
                total=len(existing),
            )
        count = max(1, session_obj.people_count)
        names = [f"Member {idx}" for idx in range(1, count + 1)]
        created = self.repo.create_many_participants(session_obj, names)
        return ParticipantListResponse(
            session_id=session_obj.id,
            items=[ParticipantResponse.model_validate(p) for p in created],
            total=len(created),
        )

    def update_participant(
        self, session_id: UUID, participant_id: UUID, payload: ParticipantUpdate
    ) -> ParticipantResponse:
        session_obj = self._get_session_or_404(session_id)
        participant = self._get_participant_for_session_or_error(
            session_obj.id, str(participant_id)
        )
        duplicate = self.repo.get_participant_by_normalized_name(
            session_obj.id, payload.name.lower()
        )
        if duplicate is not None and duplicate.id != participant.id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Participant '{payload.name}' already exists in this meal session.",
            )
        updated = self.repo.update_participant(participant, payload.name)
        return ParticipantResponse.model_validate(updated)

    def delete_participant(
        self, session_id: UUID, participant_id: UUID
    ) -> ParticipantDeleteResponse:
        session_obj = self._get_session_or_404(session_id)
        participant = self._get_participant_for_session_or_error(
            session_obj.id, str(participant_id)
        )
        expense_count = self.repo.count_expenses_for_participant(participant.id)
        if expense_count > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Cannot remove '{participant.name}' because they have "
                    f"{expense_count} recorded expense(s). Reassign or delete those expenses first."
                ),
            )
        deleted_id = participant.id
        self.repo.delete_participant(session_obj, participant)
        return ParticipantDeleteResponse(
            deleted=True,
            id=deleted_id,
            message=f"Participant '{deleted_id}' removed.",
        )

    # --- Expenses ---

    def list_expenses(self, session_id: UUID) -> ExpenseListResponse:
        session_obj = self._get_session_or_404(session_id)
        rows = self.repo.list_expenses(session_obj.id)
        item_names = self._shopping_item_name_map(session_obj)
        total_paise = sum(to_paise(row.amount) for row in rows)
        return ExpenseListResponse(
            session_id=session_obj.id,
            items=[self._to_expense_response(row, item_names) for row in rows],
            total_count=len(rows),
            total_amount=from_paise(total_paise),
        )

    def add_expense(
        self, session_id: UUID, payload: ExpenseCreate
    ) -> ExpenseResponse:
        session_obj = self._get_session_or_404(session_id)
        self._get_participant_for_session_or_error(
            session_obj.id, payload.payer_participant_id
        )
        self._validate_shopping_item_for_session(session_obj, payload.shopping_item_id)

        created = self.repo.create_expense(
            session_obj,
            payer_participant_id=payload.payer_participant_id,
            amount=Decimal(str(payload.amount)),
            category=payload.category,
            description=payload.description,
            shopping_item_id=payload.shopping_item_id,
        )
        item_names = self._shopping_item_name_map(session_obj)
        return self._to_expense_response(created, item_names)

    def update_expense(
        self, session_id: UUID, expense_id: UUID, payload: ExpenseUpdate
    ) -> ExpenseResponse:
        session_obj = self._get_session_or_404(session_id)
        expense = self.repo.get_expense(str(expense_id))
        if expense is None or expense.session_id != session_obj.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Expense '{expense_id}' was not found in session '{session_id}'.",
            )

        updates = payload.model_dump(exclude_unset=True)
        if "payer_participant_id" in updates:
            self._get_participant_for_session_or_error(
                session_obj.id, updates["payer_participant_id"]
            )
        if "shopping_item_id" in updates:
            self._validate_shopping_item_for_session(
                session_obj, updates["shopping_item_id"]
            )
        if "amount" in updates:
            updates["amount"] = Decimal(str(updates["amount"]))

        if not updates:
            item_names = self._shopping_item_name_map(session_obj)
            return self._to_expense_response(expense, item_names)

        updated = self.repo.update_expense(session_obj, expense, updates)
        item_names = self._shopping_item_name_map(session_obj)
        return self._to_expense_response(updated, item_names)

    def delete_expense(
        self, session_id: UUID, expense_id: UUID
    ) -> ExpenseDeleteResponse:
        session_obj = self._get_session_or_404(session_id)
        expense = self.repo.get_expense(str(expense_id))
        if expense is None or expense.session_id != session_obj.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Expense '{expense_id}' was not found in session '{session_id}'.",
            )
        deleted_id = expense.id
        self.repo.delete_expense(session_obj, expense)
        return ExpenseDeleteResponse(
            deleted=True,
            id=deleted_id,
            message=f"Expense '{deleted_id}' deleted.",
        )

    # --- Summary & Settlement ---

    def get_expense_summary(self, session_id: UUID) -> ExpenseSummaryResponse:
        session_obj = self._get_session_or_404(session_id)
        participants = self.repo.list_participants(session_obj.id)
        expenses = self.repo.list_expenses(session_obj.id)

        total_paise = sum(to_paise(e.amount) for e in expenses)

        cat_paise: dict[str, int] = defaultdict(int)
        cat_count: dict[str, int] = defaultdict(int)
        payer_paise: dict[str, int] = {p.id: 0 for p in participants}
        payer_count: dict[str, int] = {p.id: 0 for p in participants}

        for exp in expenses:
            paise = to_paise(exp.amount)
            cat_paise[exp.category] += paise
            cat_count[exp.category] += 1
            if exp.payer_participant_id in payer_paise:
                payer_paise[exp.payer_participant_id] += paise
                payer_count[exp.payer_participant_id] += 1

        by_category = sorted(
            [
                CategorySpendItem(
                    category=cat,
                    total=from_paise(amount_p),
                    count=cat_count[cat],
                )
                for cat, amount_p in cat_paise.items()
            ],
            key=lambda item: item.total,
            reverse=True,
        )

        by_participant = [
            ParticipantSpendItem(
                participant_id=p.id,
                name=p.name,
                total_paid=from_paise(payer_paise[p.id]),
                expense_count=payer_count[p.id],
            )
            for p in participants
        ]

        ai_estimated_cost: float | None = None
        if isinstance(session_obj.ai_plan, dict):
            budget_info = session_obj.ai_plan.get("budget_analysis")
            if isinstance(budget_info, dict) and budget_info.get("estimated_purchase_cost") is not None:
                ai_estimated_cost = from_paise(to_paise(float(budget_info["estimated_purchase_cost"])))
        if ai_estimated_cost is None and session_obj.shopping_list:
            items, _ = normalize_shopping_list_items(session_obj.id, session_obj.shopping_list)
            est_paise = sum(to_paise(float(it.get("estimated_cost") or 0.0)) for it in items)
            ai_estimated_cost = from_paise(est_paise)

        total_actual = from_paise(total_paise)
        diff = (
            from_paise(total_paise - to_paise(ai_estimated_cost))
            if ai_estimated_cost is not None
            else None
        )

        session_budget = (
            from_paise(to_paise(session_obj.budget))
            if session_obj.budget is not None
            else None
        )
        remaining_budget = (
            from_paise(to_paise(session_budget) - total_paise)
            if session_budget is not None
            else None
        )
        is_over_budget = remaining_budget is not None and remaining_budget < 0

        return ExpenseSummaryResponse(
            session_id=session_obj.id,
            total_actual_spending=total_actual,
            expense_count=len(expenses),
            by_category=by_category,
            by_participant=by_participant,
            ai_estimated_cost=ai_estimated_cost,
            spending_vs_estimate_diff=diff,
            session_budget=session_budget,
            remaining_budget=remaining_budget,
            is_over_budget=is_over_budget,
        )

    def get_settlement(self, session_id: UUID) -> SettlementResponse:
        session_obj = self._get_session_or_404(session_id)
        participants = self.repo.list_participants(session_obj.id)
        expenses = self.repo.list_expenses(session_obj.id)
        return calculate_settlement(
            session_id=session_obj.id,
            participants=participants,
            expenses=expenses,
        )
