from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.database import get_db
from app.schemas.planning import (
    AIProviderStatusResponse,
    DishRecommendationResponse,
    MealPlanAPIResponse,
    MealPlanRequest,
)
from app.services.planning_service import PlanningService

router = APIRouter(tags=["AI Meal Planning"])


def get_planning_service(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> PlanningService:
    """Dependency providing a PlanningService bound to the request DB session."""
    return PlanningService(db=db, settings=settings)


@router.get(
    "/ai/status",
    response_model=AIProviderStatusResponse,
    summary="Check AI planning provider availability",
)
async def ai_status(
    service: PlanningService = Depends(get_planning_service),
) -> AIProviderStatusResponse:
    return service.get_ai_status()


@router.post(
    "/sessions/quick-plan",
    response_model=MealPlanAPIResponse,
    summary="Create a session from a pasted meal note and immediately generate an AI meal plan",
)
async def quick_plan_from_note(
    payload: MealPlanRequest,
    service: PlanningService = Depends(get_planning_service),
) -> MealPlanAPIResponse:
    return service.quick_plan_from_note(payload)


@router.post(
    "/sessions/{session_id}/recommend",
    response_model=DishRecommendationResponse,
    summary="Recommend dishes based on budget, headcount, and pantry ingredients",
)
async def recommend_dishes(
    session_id: UUID,
    payload: MealPlanRequest,
    service: PlanningService = Depends(get_planning_service),
) -> DishRecommendationResponse:
    return service.recommend_dishes(session_id, payload)


@router.post(
    "/sessions/{session_id}/plan",
    response_model=MealPlanAPIResponse,
    summary="Classify meal and generate a budget-optimized AI meal plan",
)
async def generate_meal_plan(
    session_id: UUID,
    payload: MealPlanRequest,
    service: PlanningService = Depends(get_planning_service),
) -> MealPlanAPIResponse:
    return service.generate_and_save_plan(session_id, payload)


@router.get(
    "/sessions/{session_id}/plan",
    response_model=MealPlanAPIResponse,
    summary="Get persisted AI meal plan for a session",
)
async def get_meal_plan(
    session_id: UUID,
    service: PlanningService = Depends(get_planning_service),
) -> MealPlanAPIResponse:
    return service.get_saved_plan(session_id)
