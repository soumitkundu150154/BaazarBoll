import json
from collections.abc import Generator
from pathlib import Path
from typing import Any
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.db.database import Base, build_engine, get_db
from app.main import app
from app.schemas.planning import OnlineReferenceItem, OnlineResearchSummary


def _make_classification(
    dish_name: str = "Chicken Biryani",
    budget_feasibility: str = "feasible",
) -> dict[str, Any]:
    return {
        "dish_name": dish_name,
        "normalized_dish_name": dish_name.lower(),
        "meal_category": "dinner",
        "cuisine": "Hyderabadi Indian",
        "dietary_classification": "non-vegetarian",
        "cooking_methods": ["boiling", "sauteing", "dum steaming"],
        "estimated_prep_time_minutes": 25,
        "estimated_cook_time_minutes": 40,
        "difficulty_level": "medium",
        "main_ingredients": ["Basmati Rice", "Chicken", "Onions", "Curd", "Biryani Masala"],
        "suitable_serving_size": 5,
        "dietary_characteristics": ["high-protein", "gluten-free"],
        "budget_feasibility": budget_feasibility,
        "budget_feasibility_reason": (
            "Feasible within ₹700 because rice, onions, and oil are already in the pantry."
            if budget_feasibility == "feasible"
            else "Exceeds tight budget due to protein and saffron costs."
        ),
    }


def _make_plan_body(
    *,
    budget: float | None = 700.0,
    feasible: bool = True,
    duplicate_ingredient: bool = False,
    invalid_shopping_item: bool = False,
    include_peanut: bool = False,
) -> dict[str, Any]:
    ingredients = [
        {
            "name": "Basmati Rice",
            "required_quantity": 1.0,
            "unit": "kg",
            "estimated_price": 130.0,
            "already_available": True,
            "available_quantity": 0.6,
            "quantity_needed": 0.4,
            "must_purchase": True,
            "optional_substitution": "Regular sona masoori rice",
        },
        {
            "name": "Onions",
            "required_quantity": 500.0,
            "unit": "g",
            "estimated_price": 25.0,
            "already_available": True,
            "available_quantity": 500.0,
            "quantity_needed": 0.0,
            "must_purchase": False,
            "optional_substitution": None,
        },
        {
            "name": "Chicken (Curry Cut)",
            "required_quantity": 1.0,
            "unit": "kg",
            "estimated_price": 280.0 if feasible else 550.0,
            "already_available": False,
            "available_quantity": 0.0,
            "quantity_needed": 1.0,
            "must_purchase": True,
            "optional_substitution": "Soy chunks + paneer for lower cost",
        },
        {
            "name": "Curd & Biryani Masala",
            "required_quantity": 1.0,
            "unit": "pack",
            "estimated_price": 95.0,
            "already_available": False,
            "available_quantity": 0.0,
            "quantity_needed": 1.0,
            "must_purchase": True,
            "optional_substitution": "Whole spices from pantry",
        },
    ]

    if duplicate_ingredient:
        ingredients.append(dict(ingredients[1]))

    if include_peanut:
        ingredients.append(
            {
                "name": "Roasted Peanut Garnish",
                "required_quantity": 50.0,
                "unit": "g",
                "estimated_price": 20.0,
                "already_available": False,
                "available_quantity": 0.0,
                "quantity_needed": 50.0,
                "must_purchase": True,
                "optional_substitution": None,
            }
        )

    shopping_list = [
        {
            "ingredient": "Basmati Rice",
            "purchase_quantity": 0.4,
            "unit": "kg",
            "estimated_cost": 55.0,
            "category": "grains",
            "priority": "essential",
        },
        {
            "ingredient": "Chicken (Curry Cut)",
            "purchase_quantity": 1.0,
            "unit": "kg",
            "estimated_cost": 280.0 if feasible else 550.0,
            "category": "meat",
            "priority": "essential",
        },
        {
            "ingredient": "Curd & Biryani Masala",
            "purchase_quantity": 1.0,
            "unit": "pack",
            "estimated_cost": 95.0,
            "category": "dairy",
            "priority": "essential",
        },
    ]

    if invalid_shopping_item:
        shopping_list.append(
            {
                "ingredient": "Onions",
                "purchase_quantity": 0.5,
                "unit": "kg",
                "estimated_cost": 25.0,
                "category": "vegetables",
                "priority": "optional",
            }
        )

    purchase_cost = 430.0 if feasible else 700.0
    total_cost = 530.0 if feasible else 800.0

    return {
        "meal_overview": {
            "dish_name": "Chicken Biryani",
            "description": "Fragrant hostel-friendly Hyderabadi chicken biryani cooked in one handi.",
            "cuisine": "Hyderabadi Indian",
            "meal_category": "dinner",
            "servings": 5,
            "difficulty": "medium",
            "prep_time_minutes": 25,
            "cook_time_minutes": 40,
            "total_estimated_time_minutes": 65,
        },
        "ingredients": ingredients,
        "budget_analysis": {
            "user_budget": budget,
            "total_estimated_ingredient_cost": total_cost,
            "estimated_available_ingredients_value": 100.0,
            "estimated_purchase_cost": purchase_cost,
            "remaining_budget": round((budget or 0.0) - purchase_cost, 2) if budget is not None else None,
            "estimated_cost_per_person": round(purchase_cost / 5, 2),
            "budget_feasible": feasible,
            "budget_status": "under_budget" if feasible else "over_budget",
            "budget_notes": (
                "Comfortably under ₹700 leaving a ₹270 buffer."
                if feasible
                else "Exceeds budget; consider Egg Biryani or Soy Pulao."
            ),
            "price_estimate_disclaimer": "Estimated prices.",
        },
        "available_ingredients_analysis": {
            "completely_available": ["Onions"],
            "partially_available": ["Basmati Rice"],
            "missing": ["Chicken (Curry Cut)", "Curd & Biryani Masala"],
            "requiring_additional_purchase": ["Basmati Rice", "Chicken (Curry Cut)", "Curd & Biryani Masala"],
            "pantry_assumptions": ["Assumed water and basic salt are available."],
        },
        "shopping_list": shopping_list,
        "cooking_strategy": {
            "summary": "Marinate chicken while rice parboils to finish in 65 minutes with one heavy pot.",
            "prep_order": ["Slice onions", "Wash & soak rice 20m", "Marinate chicken"],
            "cooking_steps": [
                {
                    "step_number": 1,
                    "title": "Marinate chicken",
                    "instruction": "Mix chicken with curd, biryani masala, and half the fried onions.",
                    "estimated_minutes": 15,
                    "equipment": "Mixing bowl",
                    "parallel_tip": "Soak basmati rice while marinating.",
                },
                {
                    "step_number": 2,
                    "title": "Parboil rice & dum cook",
                    "instruction": "Cook rice 70%, layer over marinated chicken, seal lid, cook 25 min until chicken reaches 75C.",
                    "estimated_minutes": 40,
                    "equipment": "Heavy bottom pot / pressure handi",
                    "parallel_tip": "Prepare onion raita while dum steams.",
                },
            ],
            "equipment_tips": ["Use pressure cooker without whistle for even dum steam."],
            "time_saving_tips": ["Parboil rice on high while chicken browns."],
            "waste_reduction_tips": ["Use leftover curd for cucumber raita."],
        },
        "recommendations": {
            "lower_cost_alternatives": ["Replace saffron with turmeric-infused warm milk."],
            "alternative_dishes": [
                {
                    "dish_name": "Egg Dum Biryani",
                    "cuisine": "Indian",
                    "estimated_cost": 320.0,
                    "estimated_cost_per_person": 64.0,
                    "estimated_time_minutes": 45,
                    "reason": "Saves ~₹180 while keeping the same rice and spices.",
                    "uses_available_ingredients": ["Basmati Rice", "Onions"],
                }
            ],
            "pantry_utilization_tips": ["Uses existing rice and onions first."],
            "quantity_adjustments": ["Buy 400g loose basmati rice to top up your 600g stock."],
            "batch_cooking_suggestions": ["Portion leftovers into airtight boxes for next-day lunch."],
            "prep_shortcuts": ["Use store-bought ginger-garlic paste."],
            "waste_reduction_ideas": ["Freeze unused chicken bones for stock."],
            "budget_saving_recommendations": ["Buy bone-in curry cut instead of boneless breast."],
        },
        "warnings": ["Ensure chicken is cooked thoroughly to safe internal temperature."],
        "assumptions": ["Assumed 600g of rice available since exact quantity was unspecified."],
    }


def _make_full_plan(
    *,
    budget: float | None = 700.0,
    feasible: bool = True,
    duplicate_ingredient: bool = False,
    invalid_shopping_item: bool = False,
    include_peanut: bool = False,
    budget_feasibility: str = "feasible",
) -> dict[str, Any]:
    body = _make_plan_body(
        budget=budget,
        feasible=feasible,
        duplicate_ingredient=duplicate_ingredient,
        invalid_shopping_item=invalid_shopping_item,
        include_peanut=include_peanut,
    )
    body["classification"] = _make_classification(budget_feasibility=budget_feasibility)
    return body


def _mock_httpx_response(status_code: int, content_obj: Any = None, raw_text: str | None = None) -> httpx.Response:
    req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    if raw_text is not None:
        return httpx.Response(
            status_code,
            request=req,
            json={"choices": [{"message": {"content": raw_text}}]},
        )
    if status_code >= 400:
        return httpx.Response(status_code, request=req, json={"error": {"message": "error"}})
    return httpx.Response(
        status_code,
        request=req,
        json={"choices": [{"message": {"content": json.dumps(content_obj)}}]},
    )


def _patch_groq_http(*, return_value: Any = None, side_effect: Any = None):
    """Patch httpx.Client inside groq_client without affecting FastAPI TestClient."""
    mock_client_cls = patch("app.services.groq_client.httpx.Client")
    class _PatchCtx:
        def __enter__(self_ctx):
            cls_mock = mock_client_cls.__enter__()
            instance = cls_mock.return_value.__enter__.return_value
            if side_effect is not None:
                instance.post.side_effect = side_effect
            else:
                instance.post.return_value = return_value
            return instance

        def __exit__(self_ctx, exc_type, exc_val, exc_tb):
            return mock_client_cls.__exit__(exc_type, exc_val, exc_tb)

    return _PatchCtx()


@pytest.fixture()
def test_env(tmp_path: Path) -> Generator[tuple[TestClient, dict[str, Any]], None, None]:
    db_file = tmp_path / "test_ai_bazaarbol.db"
    test_engine = build_engine(f"sqlite:///{db_file.as_posix()}")
    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=test_engine,
        expire_on_commit=False,
    )
    Base.metadata.create_all(bind=test_engine)

    state: dict[str, Any] = {
        "settings": Settings(
            groq_api_key="gsk_test_fake_key_12345",
            groq_model="openai/gpt-oss-120b",
            groq_max_retries=1,
        )
    }

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    def override_get_settings() -> Settings:
        return state["settings"]

    mock_online = OnlineResearchSummary(
        checked=True,
        sources_checked=["TheMealDB"],
        matched_references=[
            OnlineReferenceItem(
                source="TheMealDB",
                title="Lamb Biryani",
                category="Lamb",
                cuisine="Indian",
                url="https://www.themealdb.com/",
                reference_ingredients=["Basmati Rice (500g)", "Onions (2)"],
                instruction_excerpt="Parboil rice and layer with spiced meat.",
            )
        ],
        summary="Checked TheMealDB online recipe database and grounded planning with reference data from: Lamb Biryani.",
    )

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = override_get_settings
    with patch("app.services.online_lookup_service.OnlineCulinaryLookupService.lookup", return_value=mock_online):
        with TestClient(app) as client:
            yield client, state
    app.dependency_overrides.clear()
    test_engine.dispose()


def _create_sample_session(client: TestClient, budget: float | None = 700.0) -> str:
    resp = client.post(
        "/api/v1/sessions",
        json={
            "title": "Sunday Hostel Biryani",
            "dish_name": "Chicken Biryani",
            "meal_type": "dinner",
            "people_count": 5,
            "budget": budget,
            "available_ingredients": ["Basmati Rice", "Onions", "Oil"],
        },
    )
    assert resp.status_code == 201
    return resp.json()["id"]


def test_missing_groq_api_key_graceful_behavior(
    test_env: tuple[TestClient, dict[str, Any]],
) -> None:
    client, state = test_env
    state["settings"] = Settings(groq_api_key=None)

    status_resp = client.get("/api/v1/ai/status")
    assert status_resp.status_code == 200
    assert status_resp.json()["configured"] is False

    # Health and session CRUD must still work without API key
    assert client.get("/api/v1/health").status_code == 200
    sid = _create_sample_session(client)

    plan_resp = client.post(
        f"/api/v1/sessions/{sid}/plan",
        json={"scenario": "specific_dish", "dish_name": "Chicken Biryani"},
    )
    assert plan_resp.status_code == 503
    assert "GROQ_API_KEY" in plan_resp.json()["detail"]


def test_invalid_groq_credentials_and_never_leaks_key(
    test_env: tuple[TestClient, dict[str, Any]],
) -> None:
    client, _ = test_env
    sid = _create_sample_session(client)

    with _patch_groq_http(return_value=_mock_httpx_response(401)):
        resp = client.post(
            f"/api/v1/sessions/{sid}/plan",
            json={"scenario": "specific_dish", "dish_name": "Chicken Biryani"},
        )
    assert resp.status_code == 502
    assert "gsk_test_fake_key_12345" not in resp.text

    # Deterministic 404 model_not_found fails fast with 400 and clear provider message
    with _patch_groq_http(
        return_value=httpx.Response(
            404,
            request=httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions"),
            json={"error": {"message": "The model `bad-model` does not exist."}},
        )
    ):
        resp_404 = client.post(
            f"/api/v1/sessions/{sid}/plan",
            json={"scenario": "specific_dish", "dish_name": "Chicken Biryani"},
        )
    assert resp_404.status_code == 400
    assert "bad-model" in resp_404.json()["detail"]


def test_groq_timeout_and_rate_limit_preserve_session(
    test_env: tuple[TestClient, dict[str, Any]],
) -> None:
    client, _ = test_env
    sid = _create_sample_session(client)

    with _patch_groq_http(side_effect=httpx.ReadTimeout("timed out")):
        timeout_resp = client.post(
            f"/api/v1/sessions/{sid}/plan",
            json={"scenario": "specific_dish", "dish_name": "Chicken Biryani"},
        )
    assert timeout_resp.status_code == 504

    with patch("app.services.groq_client.time.sleep"):
        with _patch_groq_http(return_value=_mock_httpx_response(429)):
            rate_resp = client.post(
                f"/api/v1/sessions/{sid}/plan",
                json={"scenario": "specific_dish", "dish_name": "Chicken Biryani"},
            )
    assert rate_resp.status_code == 429

    # Existing session remains intact
    saved = client.get(f"/api/v1/sessions/{sid}").json()
    assert saved["title"] == "Sunday Hostel Biryani"
    assert saved["ai_plan"] is None


def test_malformed_json_and_schema_validation_retry_and_fail_safely(
    test_env: tuple[TestClient, dict[str, Any]],
) -> None:
    client, _ = test_env
    sid = _create_sample_session(client)

    # Malformed JSON across retries -> 502 and session preserved
    with _patch_groq_http(
        return_value=_mock_httpx_response(200, raw_text="{not valid json"),
    ):
        resp = client.post(
            f"/api/v1/sessions/{sid}/plan",
            json={"scenario": "specific_dish", "dish_name": "Chicken Biryani"},
        )
    assert resp.status_code == 502
    assert client.get(f"/api/v1/sessions/{sid}").json()["ai_plan"] is None

    # Duplicate ingredient / inconsistent shopping list fails schema validation cleanly
    bad_plan = _make_full_plan(duplicate_ingredient=True, invalid_shopping_item=True)
    with _patch_groq_http(
        side_effect=[
            _mock_httpx_response(200, bad_plan),
            _mock_httpx_response(200, bad_plan),
        ],
    ):
        schema_resp = client.post(
            f"/api/v1/sessions/{sid}/plan",
            json={"scenario": "specific_dish", "dish_name": "Chicken Biryani"},
        )
    assert schema_resp.status_code == 502
    assert client.get(f"/api/v1/sessions/{sid}").json()["ai_plan"] is None


def test_valid_structured_plan_and_persistence(
    test_env: tuple[TestClient, dict[str, Any]],
) -> None:
    client, _ = test_env
    sid = _create_sample_session(client, budget=700.0)

    with _patch_groq_http(
        return_value=_mock_httpx_response(200, _make_full_plan(budget=700.0, feasible=True)),
    ):
        resp = client.post(
            f"/api/v1/sessions/{sid}/plan",
            json={
                "scenario": "specific_dish",
                "dish_name": "Chicken Biryani",
                "dietary_restrictions": ["Halal"],
            },
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["plan"]["classification"]["normalized_dish_name"] == "chicken biryani"
    assert data["plan"]["budget_analysis"]["budget_feasible"] is True
    assert data["plan"]["budget_analysis"]["remaining_budget"] == 270.0
    assert "not live grocery store" in data["plan"]["budget_analysis"]["price_estimate_disclaimer"]

    # Partial rice availability check
    rice = next(i for i in data["plan"]["ingredients"] if i["name"] == "Basmati Rice")
    assert rice["already_available"] is True
    assert rice["available_quantity"] == 0.6
    assert rice["quantity_needed"] == 0.4
    assert rice["must_purchase"] is True

    # Onions fully available -> not in shopping list
    shopping_names = {item["ingredient"] for item in data["plan"]["shopping_list"]}
    assert "Onions" not in shopping_names
    assert "Chicken (Curry Cut)" in shopping_names

    # Persisted on session and retrievable via GET /sessions/{id}/plan without duplicate sessions
    assert client.get("/api/v1/sessions").json()["total"] == 1
    saved_plan_resp = client.get(f"/api/v1/sessions/{sid}/plan")
    assert saved_plan_resp.status_code == 200
    assert saved_plan_resp.json()["plan"]["meal_overview"]["dish_name"] == "Chicken Biryani"


def test_infeasible_budget_and_allergy_safety(
    test_env: tuple[TestClient, dict[str, Any]],
) -> None:
    client, _ = test_env
    sid = _create_sample_session(client, budget=350.0)

    # Budget infeasible plan
    with _patch_groq_http(
        return_value=_mock_httpx_response(
            200,
            _make_full_plan(budget=350.0, feasible=False, budget_feasibility="infeasible"),
        ),
    ):
        infeasible_resp = client.post(
            f"/api/v1/sessions/{sid}/plan",
            json={
                "scenario": "specific_dish",
                "dish_name": "Chicken Biryani",
                "budget": 350.0,
                "allergies": ["Dairy"],
            },
        )
    assert infeasible_resp.status_code == 200
    infeasible_data = infeasible_resp.json()
    assert infeasible_data["plan"]["budget_analysis"]["budget_feasible"] is False
    assert infeasible_data["plan"]["budget_analysis"]["budget_status"] == "over_budget"
    assert len(infeasible_data["plan"]["recommendations"]["alternative_dishes"]) >= 1
    assert any("Allergy caveat" in w for w in infeasible_data["plan"]["warnings"])

    # Allergen violation check (peanut in ingredient when Peanut allergy declared)
    with _patch_groq_http(
        return_value=_mock_httpx_response(200, _make_full_plan(include_peanut=True)),
    ):
        allergy_resp = client.post(
            f"/api/v1/sessions/{sid}/plan",
            json={
                "scenario": "specific_dish",
                "dish_name": "Chicken Biryani",
                "allergies": ["Peanut"],
            },
        )
    assert allergy_resp.status_code == 502
    assert "Peanut" in allergy_resp.json()["detail"]


def test_scenario_b_recommendations(
    test_env: tuple[TestClient, dict[str, Any]],
) -> None:
    client, _ = test_env
    sid = _create_sample_session(client, budget=450.0)

    mock_rec = {
        "recommendations": [
            {
                "dish_name": "Egg Aloo Masala Pulao",
                "cuisine": "North Indian",
                "estimated_cost": 260.0,
                "estimated_cost_per_person": 65.0,
                "estimated_time_minutes": 35,
                "reason": "Uses rice, onions, potatoes, and eggs already in pantry.",
                "uses_available_ingredients": ["Rice", "Potatoes", "Eggs", "Onions"],
            },
            {
                "dish_name": "Egg Curry & Steamed Rice",
                "cuisine": "Indian Home Style",
                "estimated_cost": 290.0,
                "estimated_cost_per_person": 72.5,
                "estimated_time_minutes": 40,
                "reason": "Comforting hostel dinner well under ₹450.",
                "uses_available_ingredients": ["Rice", "Eggs", "Onions"],
            },
        ],
        "budget_notes": "Both suggestions fit comfortably within your ₹450 budget.",
        "available_ingredients_considered": ["Rice", "Potatoes", "Eggs", "Onions"],
        "assumptions": ["Basic cooking oil and salt assumed available."],
        "warnings": [],
    }

    with _patch_groq_http(return_value=_mock_httpx_response(200, mock_rec)):
        resp = client.post(
            f"/api/v1/sessions/{sid}/recommend",
            json={
                "scenario": "recommend_dish",
                "people_count": 4,
                "budget": 450,
                "available_ingredients": ["Rice", "Potatoes", "Eggs", "Onions"],
            },
        )

    assert resp.status_code == 200
    data = resp.json()
    assert len(data["recommendations"]) == 2
    assert data["recommendations"][0]["dish_name"] == "Egg Aloo Masala Pulao"
    assert "not live grocery store" in data["price_estimate_disclaimer"]


def test_quick_plan_from_pasted_note(
    test_env: tuple[TestClient, dict[str, Any]],
) -> None:
    client, _ = test_env

    extracted_intent = {
        "session_title": "Hostel Biryani Night",
        "scenario": "specific_dish",
        "dish_name": "Chicken Biryani",
        "meal_type": "dinner",
        "people_count": 5,
        "budget": 700.0,
        "available_ingredients": ["Basmati Rice", "Onions", "Oil"],
        "dietary_preferences": [],
        "dietary_restrictions": [],
        "allergies": [],
        "cooking_equipment": ["Pressure cooker"],
        "max_cooking_time_minutes": None,
        "cuisine_preference": "Indian",
        "additional_instructions": None,
    }

    with _patch_groq_http(
        side_effect=[
            _mock_httpx_response(200, extracted_intent),
            _mock_httpx_response(200, _make_full_plan(budget=700.0, feasible=True)),
        ],
    ):
        resp = client.post(
            "/api/v1/sessions/quick-plan",
            json={
                "natural_language_prompt": (
                    "We are making chicken biryani for 5 people under 700 rupees. "
                    "We have basmati rice, onions and oil, cooking in a pressure cooker."
                )
            },
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["session"]["title"] == "Hostel Biryani Night"
    assert data["session"]["people_count"] == 5
    assert data["plan"]["online_research"]["checked"] is True
    assert "TheMealDB" in data["plan"]["online_research"]["sources_checked"]
    assert len(data["plan"]["cooking_strategy"]["cooking_steps"]) == 2

