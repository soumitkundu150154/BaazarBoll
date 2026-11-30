import uuid
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Literal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.db.models import MealSession
from app.repositories.session_repository import SessionRepository
from app.schemas.shopping import (
    ShoppingItem,
    ShoppingItemCreate,
    ShoppingItemDeleteResponse,
    ShoppingItemUpdate,
    ShoppingListResponse,
    ShoppingProgressSummary,
)


def _round_money(value: float | Decimal) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def normalize_shopping_list_items(
    session_id: str,
    raw_items: list[dict[str, Any]] | None,
    *,
    now_iso: str | None = None,
) -> tuple[list[dict[str, Any]], bool]:
    """Upgrade legacy AI/raw shopping list entries to Milestone 4 interactive schema idempotently."""
    if not raw_items:
        return [], False

    timestamp = now_iso or datetime.now(timezone.utc).isoformat()
    normalized: list[dict[str, Any]] = []
    changed = False

    for index, raw in enumerate(raw_items):
        item = dict(raw)
        name = str(item.get("name") or item.get("ingredient") or f"Item {index + 1}").strip()
        qty_raw = item.get("quantity", item.get("purchase_quantity", 1.0))
        try:
            quantity = float(qty_raw)
            if quantity <= 0:
                quantity = 1.0
        except (TypeError, ValueError):
            quantity = 1.0

        unit = str(item.get("unit") or "pcs").strip() or "pcs"
        try:
            estimated_cost = _round_money(max(0.0, float(item.get("estimated_cost") or 0.0)))
        except (TypeError, ValueError):
            estimated_cost = 0.0

        category = str(item.get("category") or "Groceries").strip() or "Groceries"
        priority = str(item.get("priority") or "essential").strip() or "essential"

        # Deterministic ID for legacy items so repeated reads/restarts never mutate IDs
        item_id = item.get("id")
        if not item_id or not isinstance(item_id, str):
            item_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"bazaarbol:{session_id}:{index}:{name.lower()}"))
            changed = True

        is_purchased = bool(item.get("is_purchased", False))
        purchased_quantity = item.get("purchased_quantity")
        if purchased_quantity is not None:
            purchased_quantity = float(purchased_quantity)
        actual_cost = item.get("actual_cost")
        if actual_cost is not None:
            actual_cost = _round_money(float(actual_cost))

        created_at = item.get("created_at") or timestamp
        updated_at = item.get("updated_at") or created_at

        upgraded: dict[str, Any] = {
            **item,
            "id": item_id,
            "name": name,
            "quantity": quantity,
            "unit": unit,
            "estimated_cost": estimated_cost,
            "category": category,
            "priority": priority,
            "is_purchased": is_purchased,
            "purchased_quantity": purchased_quantity,
            "actual_cost": actual_cost,
            "notes": item.get("notes"),
            "ingredient": item.get("ingredient") or name,
            "purchase_quantity": item.get("purchase_quantity") or quantity,
            "created_at": created_at,
            "updated_at": updated_at,
        }
        if upgraded != raw:
            changed = True
        normalized.append(upgraded)

    return normalized, changed


def compute_shopping_summary(items: list[dict[str, Any]]) -> ShoppingProgressSummary:
    """Compute progress and cost totals from normalized shopping items."""
    total_items = len(items)
    purchased_items = sum(1 for item in items if item.get("is_purchased"))
    pending_items = total_items - purchased_items
    progress_percent = round((purchased_items / total_items) * 100) if total_items > 0 else 0

    estimated_total = Decimal("0.00")
    actual_purchased = Decimal("0.00")
    remaining_estimated = Decimal("0.00")

    for item in items:
        est = Decimal(str(item.get("estimated_cost") or 0.0))
        estimated_total += est
        if item.get("is_purchased"):
            actual_val = item.get("actual_cost")
            if actual_val is not None:
                actual_purchased += Decimal(str(actual_val))
        else:
            remaining_estimated += est

    return ShoppingProgressSummary(
        total_items=total_items,
        purchased_items=purchased_items,
        pending_items=pending_items,
        progress_percent=progress_percent,
        estimated_total_cost=_round_money(estimated_total),
        actual_purchased_cost=_round_money(actual_purchased),
        remaining_estimated_cost=_round_money(remaining_estimated),
    )


class ShoppingService:
    """Service managing interactive shopping list items on a MealSession."""

    def __init__(self, db: Session) -> None:
        self.repo = SessionRepository(db)

    def _get_session_and_items(self, session_id: UUID) -> tuple[MealSession, list[dict[str, Any]]]:
        session_obj = self.repo.get_by_id(str(session_id))
        if session_obj is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Meal session '{session_id}' was not found.",
            )
        items, changed = normalize_shopping_list_items(session_obj.id, session_obj.shopping_list)
        if changed:
            session_obj = self.repo.update(session_obj, {"shopping_list": items})
        return session_obj, items

    def get_shopping_list(
        self,
        session_id: UUID,
        status_filter: Literal["all", "pending", "purchased"] = "all",
    ) -> ShoppingListResponse:
        session_obj, all_items = self._get_session_and_items(session_id)
        summary = compute_shopping_summary(all_items)

        if status_filter == "pending":
            filtered = [item for item in all_items if not item.get("is_purchased")]
        elif status_filter == "purchased":
            filtered = [item for item in all_items if item.get("is_purchased")]
        else:
            filtered = all_items

        return ShoppingListResponse(
            session_id=session_obj.id,
            items=[ShoppingItem.model_validate(item) for item in filtered],
            summary=summary,
        )

    def add_item(self, session_id: UUID, payload: ShoppingItemCreate) -> ShoppingListResponse:
        session_obj, items = self._get_session_and_items(session_id)
        now_iso = datetime.now(timezone.utc).isoformat()
        new_item: dict[str, Any] = {
            "id": str(uuid.uuid4()),
            "name": payload.name,
            "quantity": payload.quantity,
            "unit": payload.unit,
            "estimated_cost": _round_money(payload.estimated_cost),
            "category": payload.category,
            "priority": payload.priority,
            "is_purchased": False,
            "purchased_quantity": None,
            "actual_cost": None,
            "notes": payload.notes,
            "ingredient": payload.name,
            "purchase_quantity": payload.quantity,
            "optional_substitution": None,
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        updated_items = [*items, new_item]
        self.repo.update(session_obj, {"shopping_list": updated_items})
        return ShoppingListResponse(
            session_id=session_obj.id,
            items=[ShoppingItem.model_validate(item) for item in updated_items],
            summary=compute_shopping_summary(updated_items),
        )

    def update_item(
        self,
        session_id: UUID,
        item_id: str,
        payload: ShoppingItemUpdate,
    ) -> ShoppingListResponse:
        session_obj, items = self._get_session_and_items(session_id)
        updates = payload.model_dump(exclude_unset=True)
        now_iso = datetime.now(timezone.utc).isoformat()

        target_index = next((idx for idx, it in enumerate(items) if it.get("id") == item_id), None)
        if target_index is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Shopping item '{item_id}' was not found in session '{session_id}'.",
            )

        current = dict(items[target_index])
        for field in ("name", "quantity", "unit", "category", "priority", "notes"):
            if field in updates:
                current[field] = updates[field]
        if "name" in updates:
            current["ingredient"] = updates["name"]
        if "quantity" in updates:
            current["purchase_quantity"] = updates["quantity"]
        if "estimated_cost" in updates:
            current["estimated_cost"] = _round_money(updates["estimated_cost"])

        if "is_purchased" in updates:
            purchased = bool(updates["is_purchased"])
            current["is_purchased"] = purchased
            if purchased:
                if "purchased_quantity" in updates:
                    current["purchased_quantity"] = updates["purchased_quantity"]
                elif current.get("purchased_quantity") is None:
                    current["purchased_quantity"] = current["quantity"]

                if "actual_cost" in updates:
                    current["actual_cost"] = (
                        _round_money(updates["actual_cost"])
                        if updates["actual_cost"] is not None
                        else None
                    )
                elif current.get("actual_cost") is None:
                    current["actual_cost"] = current["estimated_cost"]
            else:
                # Returning item to pending clears actual purchase fields cleanly
                current["purchased_quantity"] = None
                current["actual_cost"] = None
        else:
            if "purchased_quantity" in updates:
                current["purchased_quantity"] = updates["purchased_quantity"]
            if "actual_cost" in updates:
                current["actual_cost"] = (
                    _round_money(updates["actual_cost"])
                    if updates["actual_cost"] is not None
                    else None
                )

        current["updated_at"] = now_iso
        updated_items = [*items]
        updated_items[target_index] = current
        self.repo.update(session_obj, {"shopping_list": updated_items})

        return ShoppingListResponse(
            session_id=session_obj.id,
            items=[ShoppingItem.model_validate(item) for item in updated_items],
            summary=compute_shopping_summary(updated_items),
        )

    def delete_item(self, session_id: UUID, item_id: str) -> ShoppingItemDeleteResponse:
        session_obj, items = self._get_session_and_items(session_id)
        remaining = [item for item in items if item.get("id") != item_id]
        if len(remaining) == len(items):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Shopping item '{item_id}' was not found in session '{session_id}'.",
            )
        self.repo.update(session_obj, {"shopping_list": remaining})
        return ShoppingItemDeleteResponse(
            deleted=True,
            id=item_id,
            message=f"Shopping item '{item_id}' deleted.",
        )
