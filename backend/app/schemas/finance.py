from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

EXPENSE_CATEGORIES: tuple[str, ...] = (
    "Groceries",
    "Vegetables",
    "Meat",
    "Dairy",
    "Spices",
    "Cooking supplies",
    "Other",
)


def _quantize_inr(value: float | Decimal) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


class ParticipantCreate(BaseModel):
    """Payload to add a participant to a meal session."""

    name: str = Field(..., min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        stripped = " ".join(value.split())
        if not stripped:
            raise ValueError("Participant name cannot be empty.")
        return stripped


class ParticipantUpdate(BaseModel):
    """Payload to rename a participant."""

    name: str = Field(..., min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        stripped = " ".join(value.split())
        if not stripped:
            raise ValueError("Participant name cannot be empty.")
        return stripped


class ParticipantResponse(BaseModel):
    """Persisted session participant."""

    id: str
    session_id: str
    name: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ParticipantListResponse(BaseModel):
    """List of participants for a meal session."""

    session_id: str
    items: list[ParticipantResponse]
    total: int


class ParticipantDeleteResponse(BaseModel):
    """Confirmation returned when a participant is deleted."""

    deleted: bool = True
    id: str
    message: str


class ExpenseCreate(BaseModel):
    """Payload to record an actual expense in INR."""

    payer_participant_id: str = Field(..., min_length=1, max_length=36)
    amount: float = Field(..., gt=0, le=1000000)
    category: str = Field(default="Groceries", min_length=1, max_length=64)
    description: str = Field(..., min_length=1, max_length=300)
    shopping_item_id: str | None = Field(default=None, max_length=36)

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: float) -> float:
        rounded = _quantize_inr(value)
        if rounded <= 0:
            raise ValueError("Expense amount must be greater than ₹0.")
        return rounded

    @field_validator("category", "description")
    @classmethod
    def strip_text(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be empty.")
        return stripped

    @field_validator("shopping_item_id")
    @classmethod
    def clean_optional_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped if stripped else None


class ExpenseUpdate(BaseModel):
    """Partial update payload for a recorded expense."""

    payer_participant_id: str | None = Field(default=None, min_length=1, max_length=36)
    amount: float | None = Field(default=None, gt=0, le=1000000)
    category: str | None = Field(default=None, min_length=1, max_length=64)
    description: str | None = Field(default=None, min_length=1, max_length=300)
    shopping_item_id: str | None = Field(default=None, max_length=36)

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: float | None) -> float | None:
        if value is None:
            raise ValueError("Expense amount cannot be null and must be > 0.")
        rounded = _quantize_inr(value)
        if rounded <= 0:
            raise ValueError("Expense amount must be greater than ₹0.")
        return rounded

    @field_validator("payer_participant_id", "category", "description")
    @classmethod
    def strip_non_null(cls, value: str | None) -> str | None:
        if value is None:
            raise ValueError("Field cannot be null or empty.")
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be empty.")
        return stripped

    @field_validator("shopping_item_id")
    @classmethod
    def clean_optional_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped if stripped else None


class ExpenseResponse(BaseModel):
    """Persisted expense record enriched with payer name and optional item name."""

    id: str
    session_id: str
    payer_participant_id: str
    payer_name: str
    amount: float
    category: str
    description: str
    shopping_item_id: str | None = None
    shopping_item_name: str | None = None
    created_at: datetime
    updated_at: datetime


class ExpenseListResponse(BaseModel):
    """List of recorded expenses for a meal session."""

    session_id: str
    items: list[ExpenseResponse]
    total_count: int
    total_amount: float


class ExpenseDeleteResponse(BaseModel):
    """Confirmation returned after deleting an expense."""

    deleted: bool = True
    id: str
    message: str


class CategorySpendItem(BaseModel):
    """Total actual spend aggregated by expense category."""

    category: str
    total: float
    count: int


class ParticipantSpendItem(BaseModel):
    """Total actual contribution aggregated by participant."""

    participant_id: str
    name: str
    total_paid: float
    expense_count: int


class ExpenseSummaryResponse(BaseModel):
    """Financial summary comparing actual spending against AI estimate and session budget."""

    session_id: str
    total_actual_spending: float
    expense_count: int
    by_category: list[CategorySpendItem]
    by_participant: list[ParticipantSpendItem]
    ai_estimated_cost: float | None = None
    spending_vs_estimate_diff: float | None = None
    session_budget: float | None = None
    remaining_budget: float | None = None
    is_over_budget: bool = False


class SettlementBalanceItem(BaseModel):
    """Net balance calculation for a single session participant."""

    participant_id: str
    name: str
    total_paid: float
    fair_share: float
    net_balance: float
    status: Literal["gets_back", "owes", "settled"]
    status_label: str


class SettlementTransferItem(BaseModel):
    """Suggested settlement payment from a debtor to a creditor."""

    from_participant_id: str
    from_name: str
    to_participant_id: str
    to_name: str
    amount: float


class SettlementResponse(BaseModel):
    """Complete equal-split settlement breakdown and suggested transfers."""

    session_id: str
    participant_count: int
    total_expenses: float
    equal_share_per_person: float
    balances: list[SettlementBalanceItem]
    transfers: list[SettlementTransferItem]
    is_settled: bool
    note: str
