from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class ShoppingItem(BaseModel):
    """Normalized persistent shopping list item supporting AI & manual items."""

    id: str
    name: str
    quantity: float = Field(..., gt=0)
    unit: str = Field(..., min_length=1)
    estimated_cost: float = Field(default=0.0, ge=0)
    category: str = Field(default="Groceries")
    priority: str = Field(default="essential")
    is_purchased: bool = False
    purchased_quantity: float | None = Field(default=None, ge=0)
    actual_cost: float | None = Field(default=None, ge=0)
    notes: str | None = None
    # Preserved optional AI metadata fields
    ingredient: str | None = None
    purchase_quantity: float | None = None
    optional_substitution: str | None = None
    created_at: datetime
    updated_at: datetime


class ShoppingItemCreate(BaseModel):
    """Payload to manually add a custom shopping list item."""

    name: str = Field(..., min_length=1, max_length=200)
    quantity: float = Field(..., gt=0)
    unit: str = Field(..., min_length=1, max_length=40)
    estimated_cost: float = Field(default=0.0, ge=0)
    category: str = Field(default="Groceries", min_length=1, max_length=64)
    priority: Literal["essential", "recommended", "optional"] = "essential"
    notes: str | None = Field(default=None, max_length=300)

    @field_validator("name", "unit", "category")
    @classmethod
    def strip_required(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be empty.")
        return stripped

    @field_validator("notes")
    @classmethod
    def strip_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped if stripped else None


class ShoppingItemUpdate(BaseModel):
    """Partial update payload for a shopping item (edit or purchase toggle)."""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    quantity: float | None = Field(default=None, gt=0)
    unit: str | None = Field(default=None, min_length=1, max_length=40)
    estimated_cost: float | None = Field(default=None, ge=0)
    category: str | None = Field(default=None, min_length=1, max_length=64)
    priority: Literal["essential", "recommended", "optional"] | None = None
    is_purchased: bool | None = None
    purchased_quantity: float | None = Field(default=None, ge=0)
    actual_cost: float | None = Field(default=None, ge=0)
    notes: str | None = Field(default=None, max_length=300)

    @field_validator("name", "unit", "category")
    @classmethod
    def strip_optional_non_empty(cls, value: str | None) -> str | None:
        if value is None:
            raise ValueError("Field cannot be null or empty.")
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be empty.")
        return stripped

    @field_validator("notes")
    @classmethod
    def strip_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped if stripped else None


class ShoppingProgressSummary(BaseModel):
    """Aggregated shopping progress and cost totals computed from persisted items."""

    total_items: int
    purchased_items: int
    pending_items: int
    progress_percent: int
    estimated_total_cost: float
    actual_purchased_cost: float
    remaining_estimated_cost: float


class ShoppingListResponse(BaseModel):
    """Shopping list items and real-time progress summary for a session."""

    session_id: str
    items: list[ShoppingItem]
    summary: ShoppingProgressSummary


class ShoppingItemDeleteResponse(BaseModel):
    """Confirmation returned after deleting a shopping list item."""

    deleted: bool = True
    id: str
    message: str
