from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.schemas.finance import (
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
    ParticipantUpdate,
    SettlementResponse,
)
from app.services.finance_service import FinanceService

router = APIRouter(prefix="/sessions/{session_id}", tags=["Participants, Expenses & Settlement"])


def get_finance_service(db: Session = Depends(get_db)) -> FinanceService:
    """Dependency providing a FinanceService bound to the request DB session."""
    return FinanceService(db)


# --- Participants ---


@router.get(
    "/participants",
    response_model=ParticipantListResponse,
    summary="List participants in a meal session",
)
async def list_participants(
    session_id: UUID,
    service: FinanceService = Depends(get_finance_service),
) -> ParticipantListResponse:
    return service.list_participants(session_id)


@router.post(
    "/participants",
    response_model=ParticipantResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add a participant to a meal session",
)
async def add_participant(
    session_id: UUID,
    payload: ParticipantCreate,
    service: FinanceService = Depends(get_finance_service),
) -> ParticipantResponse:
    return service.add_participant(session_id, payload)


@router.post(
    "/participants/auto-setup",
    response_model=ParticipantListResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create initial default participants matching session people_count if empty",
)
async def auto_setup_participants(
    session_id: UUID,
    service: FinanceService = Depends(get_finance_service),
) -> ParticipantListResponse:
    return service.auto_setup_participants(session_id)


@router.patch(
    "/participants/{participant_id}",
    response_model=ParticipantResponse,
    summary="Rename a participant",
)
async def update_participant(
    session_id: UUID,
    participant_id: UUID,
    payload: ParticipantUpdate,
    service: FinanceService = Depends(get_finance_service),
) -> ParticipantResponse:
    return service.update_participant(session_id, participant_id, payload)


@router.delete(
    "/participants/{participant_id}",
    response_model=ParticipantDeleteResponse,
    summary="Remove a participant from a meal session",
)
async def delete_participant(
    session_id: UUID,
    participant_id: UUID,
    service: FinanceService = Depends(get_finance_service),
) -> ParticipantDeleteResponse:
    return service.delete_participant(session_id, participant_id)


# --- Expenses & Financial Summary ---


@router.get(
    "/expenses",
    response_model=ExpenseListResponse,
    summary="List recorded actual expenses for a meal session",
)
async def list_expenses(
    session_id: UUID,
    service: FinanceService = Depends(get_finance_service),
) -> ExpenseListResponse:
    return service.list_expenses(session_id)


@router.post(
    "/expenses",
    response_model=ExpenseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record a new actual expense",
)
async def add_expense(
    session_id: UUID,
    payload: ExpenseCreate,
    service: FinanceService = Depends(get_finance_service),
) -> ExpenseResponse:
    return service.add_expense(session_id, payload)


@router.get(
    "/expenses/summary",
    response_model=ExpenseSummaryResponse,
    summary="Get expense summary by category, participant, budget, and AI estimate",
)
async def get_expense_summary(
    session_id: UUID,
    service: FinanceService = Depends(get_finance_service),
) -> ExpenseSummaryResponse:
    return service.get_expense_summary(session_id)


@router.patch(
    "/expenses/{expense_id}",
    response_model=ExpenseResponse,
    summary="Update a recorded expense",
)
async def update_expense(
    session_id: UUID,
    expense_id: UUID,
    payload: ExpenseUpdate,
    service: FinanceService = Depends(get_finance_service),
) -> ExpenseResponse:
    return service.update_expense(session_id, expense_id, payload)


@router.delete(
    "/expenses/{expense_id}",
    response_model=ExpenseDeleteResponse,
    summary="Delete a recorded expense",
)
async def delete_expense(
    session_id: UUID,
    expense_id: UUID,
    service: FinanceService = Depends(get_finance_service),
) -> ExpenseDeleteResponse:
    return service.delete_expense(session_id, expense_id)


@router.get(
    "/settlement",
    response_model=SettlementResponse,
    summary="Calculate equal-split balances and minimum suggested settlement transfers",
)
async def get_settlement(
    session_id: UUID,
    service: FinanceService = Depends(get_finance_service),
) -> SettlementResponse:
    return service.get_settlement(session_id)
