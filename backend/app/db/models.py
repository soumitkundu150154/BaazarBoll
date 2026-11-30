import uuid
from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum
from typing import Any

from sqlalchemy import DateTime, Float, ForeignKey, Integer, JSON, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class MealSessionStatus(str, Enum):
    """Valid workflow statuses for a meal session."""

    PLANNING = "planning"
    SHOPPING = "shopping"
    COOKING = "cooking"
    COMPLETED = "completed"


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class MealSession(Base):
    """Persistent meal session ORM model."""

    __tablename__ = "meal_sessions"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    dish_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    meal_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    people_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    budget: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=MealSessionStatus.PLANNING.value,
        index=True,
    )
    available_ingredients: Mapped[list[str]] = mapped_column(
        JSON,
        nullable=False,
        default=list,
    )
    recipe: Mapped[dict[str, Any] | list[Any] | None] = mapped_column(
        JSON,
        nullable=True,
        default=None,
    )
    shopping_list: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON,
        nullable=False,
        default=list,
    )
    expenses: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON,
        nullable=False,
        default=list,
    )
    classification: Mapped[dict[str, Any] | None] = mapped_column(
        JSON,
        nullable=True,
        default=None,
    )
    ai_plan: Mapped[dict[str, Any] | None] = mapped_column(
        JSON,
        nullable=True,
        default=None,
    )
    ai_metadata: Mapped[dict[str, Any] | None] = mapped_column(
        JSON,
        nullable=True,
        default=None,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )

    participants: Mapped[list["SessionParticipant"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    expense_records: Mapped[list["SessionExpense"]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class SessionParticipant(Base):
    """Participant belonging to a specific meal session."""

    __tablename__ = "session_participants"
    __table_args__ = (
        UniqueConstraint("session_id", "normalized_name", name="uq_participant_session_name"),
    )

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    session_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("meal_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    session: Mapped[MealSession] = relationship(back_populates="participants")
    paid_expenses: Mapped[list["SessionExpense"]] = relationship(
        back_populates="payer",
    )


class SessionExpense(Base):
    """Persisted actual expense record tied to a session and payer participant."""

    __tablename__ = "session_expenses"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    session_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("meal_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    payer_participant_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("session_participants.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False, default="Groceries")
    description: Mapped[str] = mapped_column(String(300), nullable=False)
    shopping_item_id: Mapped[str | None] = mapped_column(
        String(36),
        nullable=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
    )

    session: Mapped[MealSession] = relationship(back_populates="expense_records")
    payer: Mapped[SessionParticipant] = relationship(back_populates="paid_expenses")
