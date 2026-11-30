from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.db.models import MealSessionStatus


def _clean_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


def _clean_ingredients(items: list[str]) -> list[str]:
    cleaned: list[str] = []
    for item in items:
        stripped = item.strip()
        if stripped:
            cleaned.append(stripped)
    return cleaned


class MealSessionCreate(BaseModel):
    """Payload to create a new persistent meal session."""

    title: str = Field(..., min_length=1, max_length=200)
    dish_name: str | None = Field(default=None, max_length=200)
    meal_type: str | None = Field(default=None, max_length=64)
    people_count: int = Field(default=1, ge=1, le=500)
    budget: float | None = Field(default=None, ge=0)
    status: MealSessionStatus = Field(default=MealSessionStatus.PLANNING)
    available_ingredients: list[str] = Field(default_factory=list)
    recipe: dict[str, Any] | list[Any] | None = None
    shopping_list: list[dict[str, Any]] = Field(default_factory=list)
    expenses: list[dict[str, Any]] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Title cannot be empty.")
        return stripped

    @field_validator("dish_name", "meal_type")
    @classmethod
    def validate_optional_strings(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)

    @field_validator("available_ingredients")
    @classmethod
    def validate_ingredients(cls, value: list[str]) -> list[str]:
        return _clean_ingredients(value)


class MealSessionUpdate(BaseModel):
    """Partial update payload for a meal session."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    dish_name: str | None = Field(default=None, max_length=200)
    meal_type: str | None = Field(default=None, max_length=64)
    people_count: int | None = Field(default=None, ge=1, le=500)
    budget: float | None = Field(default=None, ge=0)
    available_ingredients: list[str] | None = None
    recipe: dict[str, Any] | list[Any] | None = None
    shopping_list: list[dict[str, Any]] | None = None
    expenses: list[dict[str, Any]] | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        if value is None:
            raise ValueError("Title cannot be null or empty.")
        stripped = value.strip()
        if not stripped:
            raise ValueError("Title cannot be empty.")
        return stripped

    @field_validator("people_count")
    @classmethod
    def validate_people_count(cls, value: int | None) -> int | None:
        if value is None:
            raise ValueError("People count cannot be null and must be at least 1.")
        return value

    @field_validator("dish_name", "meal_type")
    @classmethod
    def validate_optional_strings(cls, value: str | None) -> str | None:
        return _clean_optional_text(value)

    @field_validator("available_ingredients")
    @classmethod
    def validate_ingredients(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            raise ValueError("Available ingredients cannot be null.")
        return _clean_ingredients(value)

    @field_validator("shopping_list", "expenses")
    @classmethod
    def validate_non_null_lists(
        cls, value: list[dict[str, Any]] | None
    ) -> list[dict[str, Any]] | None:
        if value is None:
            raise ValueError("Field cannot be null.")
        return value


class MealSessionStatusUpdate(BaseModel):
    """Payload to update a meal session's workflow status."""

    status: MealSessionStatus


class MealSessionResponse(BaseModel):
    """Full meal session representation returned by the API."""

    id: str
    title: str
    dish_name: str | None
    meal_type: str | None
    people_count: int
    budget: float | None
    status: MealSessionStatus
    available_ingredients: list[str]
    recipe: dict[str, Any] | list[Any] | None
    shopping_list: list[dict[str, Any]]
    expenses: list[dict[str, Any]]
    classification: dict[str, Any] | None = None
    ai_plan: dict[str, Any] | None = None
    ai_metadata: dict[str, Any] | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MealSessionListResponse(BaseModel):
    """Paginated list of saved meal sessions."""

    items: list[MealSessionResponse]
    total: int
    limit: int
    offset: int


class MealSessionResumeResponse(BaseModel):
    """Response returned when resuming a saved meal session."""

    resumed: bool = True
    message: str
    session: MealSessionResponse


class MealSessionDeleteResponse(BaseModel):
    """Response returned after deleting a meal session."""

    deleted: bool = True
    id: str
    message: str


class MealSessionStatsResponse(BaseModel):
    """Aggregated meal session statistics computed from SQLite."""

    total_sessions: int
    active_sessions: int
    completed_sessions: int
    total_budget: float
    status_breakdown: dict[str, int]
