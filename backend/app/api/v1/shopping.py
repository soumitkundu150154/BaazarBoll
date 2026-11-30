from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.schemas.shopping import (
    ShoppingItemCreate,
    ShoppingItemDeleteResponse,
    ShoppingItemUpdate,
    ShoppingListResponse,
)
from app.services.shopping_service import ShoppingService

router = APIRouter(prefix="/sessions/{session_id}/shopping-list", tags=["Shopping List"])


def get_shopping_service(db: Session = Depends(get_db)) -> ShoppingService:
    """Dependency providing a ShoppingService bound to the request DB session."""
    return ShoppingService(db)


@router.get(
    "",
    response_model=ShoppingListResponse,
    summary="Get interactive shopping list and progress summary",
)
async def get_shopping_list(
    session_id: UUID,
    status_filter: Literal["all", "pending", "purchased"] = Query(
        default="all",
        alias="status",
    ),
    service: ShoppingService = Depends(get_shopping_service),
) -> ShoppingListResponse:
    return service.get_shopping_list(session_id, status_filter=status_filter)


@router.post(
    "/items",
    response_model=ShoppingListResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add a custom shopping list item",
)
async def add_shopping_item(
    session_id: UUID,
    payload: ShoppingItemCreate,
    service: ShoppingService = Depends(get_shopping_service),
) -> ShoppingListResponse:
    return service.add_item(session_id, payload)


@router.patch(
    "/items/{item_id}",
    response_model=ShoppingListResponse,
    summary="Update or mark a shopping list item as purchased",
)
async def update_shopping_item(
    session_id: UUID,
    item_id: str,
    payload: ShoppingItemUpdate,
    service: ShoppingService = Depends(get_shopping_service),
) -> ShoppingListResponse:
    return service.update_item(session_id, item_id, payload)


@router.delete(
    "/items/{item_id}",
    response_model=ShoppingItemDeleteResponse,
    summary="Delete a shopping list item",
)
async def delete_shopping_item(
    session_id: UUID,
    item_id: str,
    service: ShoppingService = Depends(get_shopping_service),
) -> ShoppingItemDeleteResponse:
    return service.delete_item(session_id, item_id)
