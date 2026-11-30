from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.session import MealSessionResponse

PRICE_ESTIMATE_DISCLAIMER = (
    "All prices are AI-generated approximate estimates for planning only, "
    "not live grocery store or market prices."
)


def _clean_str_list(values: list[str]) -> list[str]:
    cleaned: list[str] = []
    for v in values:
        s = v.strip()
        if s:
            cleaned.append(s)
    return cleaned


class AIProviderStatusResponse(BaseModel):
    """Public AI readiness status (never exposes secrets)."""

    configured: bool
    provider: str = "groq"
    model: str
    message: str


class MealPlanRequest(BaseModel):
    """Input payload for AI meal recommendation or structured meal planning."""

    scenario: Literal["specific_dish", "recommend_dish"] = "specific_dish"
    natural_language_prompt: str | None = Field(default=None, max_length=2000)
    dish_name: str | None = Field(default=None, max_length=200)
    selected_recommendation: str | None = Field(default=None, max_length=200)
    meal_type: str | None = Field(default=None, max_length=64)
    people_count: int | None = Field(default=None, ge=1, le=500)
    budget: float | None = Field(default=None, ge=0)
    available_ingredients: list[str] | None = None
    dietary_preferences: list[str] = Field(default_factory=list)
    dietary_restrictions: list[str] = Field(default_factory=list)
    allergies: list[str] = Field(default_factory=list)
    cooking_equipment: list[str] = Field(default_factory=list)
    max_cooking_time_minutes: int | None = Field(default=None, ge=5, le=600)
    cuisine_preference: str | None = Field(default=None, max_length=100)
    additional_instructions: str | None = Field(default=None, max_length=1000)

    @field_validator(
        "natural_language_prompt",
        "dish_name",
        "selected_recommendation",
        "meal_type",
        "cuisine_preference",
        "additional_instructions",
    )
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped if stripped else None

    @field_validator(
        "available_ingredients",
        "dietary_preferences",
        "dietary_restrictions",
        "allergies",
        "cooking_equipment",
    )
    @classmethod
    def clean_lists(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return _clean_str_list(value)


class DishClassification(BaseModel):
    """Step 1 AI dish/meal classification."""

    dish_name: str = Field(..., min_length=1)
    normalized_dish_name: str = Field(..., min_length=1)
    meal_category: str = Field(..., min_length=1)
    cuisine: str = Field(..., min_length=1)
    dietary_classification: Literal[
        "vegetarian", "non-vegetarian", "vegan", "eggetarian", "other"
    ]
    cooking_methods: list[str] = Field(default_factory=list)
    estimated_prep_time_minutes: int = Field(..., ge=0, le=1440)
    estimated_cook_time_minutes: int = Field(..., ge=0, le=1440)
    difficulty_level: Literal["easy", "medium", "hard"]
    main_ingredients: list[str] = Field(default_factory=list)
    suitable_serving_size: int = Field(..., ge=1, le=500)
    dietary_characteristics: list[str] = Field(default_factory=list)
    budget_feasibility: Literal["feasible", "tight", "infeasible"]
    budget_feasibility_reason: str = Field(..., min_length=1)


class MealOverview(BaseModel):
    """High-level meal plan overview."""

    dish_name: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    cuisine: str = Field(..., min_length=1)
    meal_category: str = Field(..., min_length=1)
    servings: int = Field(..., ge=1, le=500)
    difficulty: Literal["easy", "medium", "hard"]
    prep_time_minutes: int = Field(..., ge=0, le=1440)
    cook_time_minutes: int = Field(..., ge=0, le=1440)
    total_estimated_time_minutes: int = Field(..., ge=0, le=2880)


class PlanIngredient(BaseModel):
    """Scaled ingredient requirement and availability breakdown."""

    name: str = Field(..., min_length=1)
    required_quantity: float = Field(..., gt=0)
    unit: str = Field(..., min_length=1)
    estimated_price: float = Field(..., ge=0)
    already_available: bool
    available_quantity: float | None = Field(default=None, ge=0)
    quantity_needed: float = Field(..., ge=0)
    must_purchase: bool
    optional_substitution: str | None = None

    @model_validator(mode="after")
    def validate_purchase_consistency(self) -> "PlanIngredient":
        if not self.must_purchase and self.quantity_needed > 0:
            raise ValueError(
                f"Ingredient '{self.name}' has quantity_needed > 0 but must_purchase is False."
            )
        if self.must_purchase and self.quantity_needed == 0:
            raise ValueError(
                f"Ingredient '{self.name}' has must_purchase=True but quantity_needed is 0."
            )
        return self


class BudgetAnalysis(BaseModel):
    """Budget breakdown and feasibility assessment."""

    user_budget: float | None = Field(default=None, ge=0)
    total_estimated_ingredient_cost: float = Field(..., ge=0)
    estimated_available_ingredients_value: float = Field(..., ge=0)
    estimated_purchase_cost: float = Field(..., ge=0)
    remaining_budget: float | None = None
    estimated_cost_per_person: float = Field(..., ge=0)
    budget_feasible: bool
    budget_status: Literal["under_budget", "on_budget", "over_budget", "no_budget_set"]
    budget_notes: str = Field(..., min_length=1)
    price_estimate_disclaimer: str = Field(default=PRICE_ESTIMATE_DISCLAIMER)


class AvailableIngredientsAnalysis(BaseModel):
    """Comparison between declared pantry items and recipe requirements."""

    completely_available: list[str] = Field(default_factory=list)
    partially_available: list[str] = Field(default_factory=list)
    missing: list[str] = Field(default_factory=list)
    requiring_additional_purchase: list[str] = Field(default_factory=list)
    pantry_assumptions: list[str] = Field(default_factory=list)


class ShoppingListItem(BaseModel):
    """Purchase-only shopping list entry derived from missing quantities."""

    ingredient: str = Field(..., min_length=1)
    purchase_quantity: float = Field(..., gt=0)
    unit: str = Field(..., min_length=1)
    estimated_cost: float = Field(..., ge=0)
    category: str = Field(..., min_length=1)
    priority: Literal["essential", "recommended", "optional"]


class CookingStep(BaseModel):
    """Actionable preparation or cooking step."""

    step_number: int = Field(..., ge=1)
    title: str = Field(..., min_length=1)
    instruction: str = Field(..., min_length=1)
    estimated_minutes: int = Field(..., ge=0, le=600)
    equipment: str | None = None
    parallel_tip: str | None = None


class CookingStrategy(BaseModel):
    """Practical cooking strategy tailored to hostel/flat kitchens."""

    summary: str = Field(..., min_length=1)
    prep_order: list[str] = Field(default_factory=list)
    cooking_steps: list[CookingStep] = Field(..., min_length=1)
    equipment_tips: list[str] = Field(default_factory=list)
    time_saving_tips: list[str] = Field(default_factory=list)
    waste_reduction_tips: list[str] = Field(default_factory=list)


class DishAlternative(BaseModel):
    """Alternative or recommended dish idea."""

    dish_name: str = Field(..., min_length=1)
    cuisine: str | None = None
    estimated_cost: float = Field(..., ge=0)
    estimated_cost_per_person: float = Field(..., ge=0)
    estimated_time_minutes: int | None = Field(default=None, ge=1)
    reason: str = Field(..., min_length=1)
    uses_available_ingredients: list[str] = Field(default_factory=list)


class AIRecommendations(BaseModel):
    """Actionable optimizations and alternatives."""

    lower_cost_alternatives: list[str] = Field(default_factory=list)
    alternative_dishes: list[DishAlternative] = Field(default_factory=list)
    pantry_utilization_tips: list[str] = Field(default_factory=list)
    quantity_adjustments: list[str] = Field(default_factory=list)
    batch_cooking_suggestions: list[str] = Field(default_factory=list)
    prep_shortcuts: list[str] = Field(default_factory=list)
    waste_reduction_ideas: list[str] = Field(default_factory=list)
    budget_saving_recommendations: list[str] = Field(default_factory=list)


def validate_ingredients_and_shopping_list(
    ingredients: list[PlanIngredient],
    shopping_list: list[ShoppingListItem],
) -> None:
    """Validate unique ingredients and ensure shopping list excludes fully available items."""
    seen_names: set[str] = set()
    for ing in ingredients:
        key = ing.name.strip().lower()
        if key in seen_names:
            raise ValueError(f"Duplicate ingredient '{ing.name}' in ingredients list.")
        seen_names.add(key)

    non_purchase_names = {
        ing.name.strip().lower() for ing in ingredients if not ing.must_purchase
    }
    for item in shopping_list:
        item_key = item.ingredient.strip().lower()
        if item_key in non_purchase_names:
            raise ValueError(
                f"Shopping list item '{item.ingredient}' is already fully available and does not need purchase."
            )


class OnlineReferenceItem(BaseModel):
    """Culinary reference retrieved from an online recipe database."""

    source: str
    title: str
    category: str | None = None
    cuisine: str | None = None
    url: str | None = None
    reference_ingredients: list[str] = Field(default_factory=list)
    instruction_excerpt: str | None = None


class OnlineResearchSummary(BaseModel):
    """Summary of live online culinary lookup performed before planning."""

    checked: bool
    sources_checked: list[str] = Field(default_factory=list)
    matched_references: list[OnlineReferenceItem] = Field(default_factory=list)
    summary: str


class StructuredMealPlan(BaseModel):
    """Complete validated AI meal planning response."""

    classification: DishClassification
    meal_overview: MealOverview
    ingredients: list[PlanIngredient] = Field(..., min_length=1)
    budget_analysis: BudgetAnalysis
    available_ingredients_analysis: AvailableIngredientsAnalysis
    shopping_list: list[ShoppingListItem] = Field(default_factory=list)
    cooking_strategy: CookingStrategy
    recommendations: AIRecommendations
    online_research: OnlineResearchSummary | None = None
    warnings: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_plan_consistency(self) -> "StructuredMealPlan":
        validate_ingredients_and_shopping_list(self.ingredients, self.shopping_list)
        return self


class DishRecommendationResponse(BaseModel):
    """Scenario B response offering dish options before full plan generation."""

    recommendations: list[DishAlternative] = Field(..., min_length=1)
    budget_notes: str = Field(..., min_length=1)
    available_ingredients_considered: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    price_estimate_disclaimer: str = Field(default=PRICE_ESTIMATE_DISCLAIMER)
    ai_metadata: dict[str, Any] = Field(default_factory=dict)


class MealPlanAPIResponse(BaseModel):
    """Persisted AI plan response returned by POST/GET /sessions/{id}/plan."""

    session: MealSessionResponse
    plan: StructuredMealPlan
    ai_metadata: dict[str, Any] = Field(default_factory=dict)
