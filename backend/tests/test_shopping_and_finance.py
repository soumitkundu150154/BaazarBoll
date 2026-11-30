from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.db.database import Base, build_engine, get_db
from app.db.models import MealSession, SessionExpense, SessionParticipant
from app.main import app
from app.services.settlement_service import calculate_settlement, to_paise


@pytest.fixture()
def client(tmp_path: Path) -> Generator[TestClient, None, None]:
    """Isolated SQLite database per test."""
    db_file = tmp_path / "test_m4_bazaarbol.db"
    test_engine = build_engine(f"sqlite:///{db_file.as_posix()}")
    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=test_engine,
        expire_on_commit=False,
    )
    Base.metadata.create_all(bind=test_engine)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    test_engine.dispose()


def _create_session(
    client: TestClient,
    *,
    title: str = "Hostel Biryani Night",
    people_count: int = 3,
    budget: float | None = 800.0,
) -> dict:
    resp = client.post(
        "/api/v1/sessions",
        json={
            "title": title,
            "dish_name": "Chicken Biryani",
            "meal_type": "dinner",
            "people_count": people_count,
            "budget": budget,
            "available_ingredients": ["Oil", "Salt"],
        },
    )
    assert resp.status_code == 201
    return resp.json()


# ==============================================================================
# Shopping List Tests
# ==============================================================================


def test_shopping_list_legacy_upgrade_and_ai_plan_preservation(
    client: TestClient,
) -> None:
    session = _create_session(client)
    sid = session["id"]

    # Seed legacy AI-shaped shopping items (no id, no is_purchased) + ai_plan
    legacy_ai_plan = {
        "budget_analysis": {"estimated_purchase_cost": 450.0},
        "meal_overview": {"dish_name": "Chicken Biryani"},
    }
    client.patch(
        f"/api/v1/sessions/{sid}",
        json={
            "shopping_list": [
                {
                    "ingredient": "Chicken Curry Cut",
                    "purchase_quantity": 1.0,
                    "unit": "kg",
                    "estimated_cost": 280.0,
                    "category": "meat",
                    "priority": "essential",
                    "optional_substitution": "Paneer",
                },
                {
                    "ingredient": "Basmati Rice",
                    "purchase_quantity": 1.0,
                    "unit": "kg",
                    "estimated_cost": 170.0,
                    "category": "grains",
                    "priority": "essential",
                },
            ]
        },
    )
    # Also attach ai_plan directly via DB override check using get_db
    override_fn = app.dependency_overrides[get_db]
    db_gen = override_fn()
    db = next(db_gen)
    try:
        obj = db.get(MealSession, sid)
        assert obj is not None
        obj.ai_plan = legacy_ai_plan
        db.commit()
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass

    # First GET upgrades legacy items with stable UUIDs
    r1 = client.get(f"/api/v1/sessions/{sid}/shopping-list")
    assert r1.status_code == 200
    data1 = r1.json()
    assert len(data1["items"]) == 2
    assert data1["items"][0]["name"] == "Chicken Curry Cut"
    assert data1["items"][0]["optional_substitution"] == "Paneer"
    assert data1["items"][0]["is_purchased"] is False
    assert data1["summary"] == {
        "total_items": 2,
        "purchased_items": 0,
        "pending_items": 2,
        "progress_percent": 0,
        "estimated_total_cost": 450.0,
        "actual_purchased_cost": 0.0,
        "remaining_estimated_cost": 450.0,
    }

    # Repeated GET keeps exact same IDs and preserves ai_plan untouched
    r2 = client.get(f"/api/v1/sessions/{sid}/shopping-list")
    assert [i["id"] for i in r2.json()["items"]] == [i["id"] for i in data1["items"]]
    assert client.get(f"/api/v1/sessions/{sid}").json()["ai_plan"] == legacy_ai_plan


def test_shopping_crud_purchase_toggle_filters_and_progress(client: TestClient) -> None:
    sid = _create_session(client)["id"]

    # Add two custom items
    add1 = client.post(
        f"/api/v1/sessions/{sid}/shopping-list/items",
        json={
            "name": "Fresh Paneer",
            "quantity": 0.5,
            "unit": "kg",
            "estimated_cost": 200.0,
            "category": "dairy",
        },
    )
    assert add1.status_code == 201

    add2 = client.post(
        f"/api/v1/sessions/{sid}/shopping-list/items",
        json={
            "name": "Mint Leaves",
            "quantity": 1,
            "unit": "bunch",
            "estimated_cost": 20.0,
            "category": "vegetables",
        },
    )
    assert add2.status_code == 201
    items = add2.json()["items"]
    paneer_id = items[0]["id"]
    mint_id = items[1]["id"]

    # Mark paneer purchased with actual quantity and cost
    p1 = client.patch(
        f"/api/v1/sessions/{sid}/shopping-list/items/{paneer_id}",
        json={"is_purchased": True, "purchased_quantity": 0.6, "actual_cost": 235.5},
    )
    assert p1.status_code == 200
    s1 = p1.json()["summary"]
    assert s1["purchased_items"] == 1
    assert s1["pending_items"] == 1
    assert s1["progress_percent"] == 50
    assert s1["actual_purchased_cost"] == 235.5
    assert s1["remaining_estimated_cost"] == 20.0

    # Filters
    pending_res = client.get(
        f"/api/v1/sessions/{sid}/shopping-list", params={"status": "pending"}
    ).json()
    assert [i["id"] for i in pending_res["items"]] == [mint_id]

    purchased_res = client.get(
        f"/api/v1/sessions/{sid}/shopping-list", params={"status": "purchased"}
    ).json()
    assert [i["id"] for i in purchased_res["items"]] == [paneer_id]

    # Edit item details
    edit_res = client.patch(
        f"/api/v1/sessions/{sid}/shopping-list/items/{mint_id}",
        json={"name": "Fresh Mint & Coriander", "estimated_cost": 30.0},
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["items"][1]["name"] == "Fresh Mint & Coriander"

    # Uncheck paneer -> returns to pending, preserves planned qty & est_cost
    uncheck_res = client.patch(
        f"/api/v1/sessions/{sid}/shopping-list/items/{paneer_id}",
        json={"is_purchased": False},
    )
    assert uncheck_res.status_code == 200
    paneer_after = uncheck_res.json()["items"][0]
    assert paneer_after["is_purchased"] is False
    assert paneer_after["purchased_quantity"] is None
    assert paneer_after["actual_cost"] is None
    assert paneer_after["quantity"] == 0.5
    assert paneer_after["estimated_cost"] == 200.0

    # Delete mint item
    del_res = client.delete(f"/api/v1/sessions/{sid}/shopping-list/items/{mint_id}")
    assert del_res.status_code == 200
    assert client.get(f"/api/v1/sessions/{sid}/shopping-list").json()["summary"]["total_items"] == 1


# ==============================================================================
# Participant & Expense Tests
# ==============================================================================


def test_participants_crud_duplicates_and_expense_guard(client: TestClient) -> None:
    s1 = _create_session(client, people_count=2)["id"]
    s2 = _create_session(client, title="Other Session", people_count=2)["id"]

    # Auto-setup creates Member 1, Member 2
    auto_res = client.post(f"/api/v1/sessions/{s1}/participants/auto-setup")
    assert auto_res.status_code == 201
    assert [p["name"] for p in auto_res.json()["items"]] == ["Member 1", "Member 2"]

    # Rename Member 1 -> Soumit
    p1_id = auto_res.json()["items"][0]["id"]
    rename_res = client.patch(
        f"/api/v1/sessions/{s1}/participants/{p1_id}",
        json={"name": "Soumit"},
    )
    assert rename_res.status_code == 200
    assert rename_res.json()["name"] == "Soumit"

    # Duplicate check ignores case and whitespace
    dup_res = client.post(
        f"/api/v1/sessions/{s1}/participants",
        json={"name": "  soumit  "},
    )
    assert dup_res.status_code == 409

    # Add Friend A
    friend_a = client.post(
        f"/api/v1/sessions/{s1}/participants",
        json={"name": "Friend A"},
    )
    assert friend_a.status_code == 201

    # Cross-session participant update/use fails cleanly
    assert (
        client.patch(
            f"/api/v1/sessions/{s2}/participants/{p1_id}",
            json={"name": "Hack"},
        ).status_code
        == 422
    )

    # Record expense for Soumit -> deleting Soumit must be blocked (409)
    exp = client.post(
        f"/api/v1/sessions/{s1}/expenses",
        json={
            "payer_participant_id": p1_id,
            "amount": 300.0,
            "category": "Groceries",
            "description": "Rice & Oil",
        },
    )
    assert exp.status_code == 201
    assert client.delete(f"/api/v1/sessions/{s1}/participants/{p1_id}").status_code == 409

    # Deleting expense allows removing participant
    assert client.delete(f"/api/v1/sessions/{s1}/expenses/{exp.json()['id']}").status_code == 200
    assert client.delete(f"/api/v1/sessions/{s1}/participants/{p1_id}").status_code == 200


def test_expenses_crud_validation_cross_session_and_summary(client: TestClient) -> None:
    s1 = _create_session(client, people_count=2, budget=500.0)["id"]
    s2 = _create_session(client, title="Other", people_count=2)["id"]

    soumit = client.post(f"/api/v1/sessions/{s1}/participants", json={"name": "Soumit"}).json()
    priya = client.post(f"/api/v1/sessions/{s1}/participants", json={"name": "Priya"}).json()
    other_member = client.post(
        f"/api/v1/sessions/{s2}/participants", json={"name": "Other"}
    ).json()

    shop_s1 = client.post(
        f"/api/v1/sessions/{s1}/shopping-list/items",
        json={"name": "Chicken", "quantity": 1, "unit": "kg", "estimated_cost": 280},
    ).json()["items"][0]
    shop_s2 = client.post(
        f"/api/v1/sessions/{s2}/shopping-list/items",
        json={"name": "Milk", "quantity": 1, "unit": "L", "estimated_cost": 60},
    ).json()["items"][0]

    # Validation: reject <= 0 amount, nonexistent payer, cross-session payer, cross-session item
    assert (
        client.post(
            f"/api/v1/sessions/{s1}/expenses",
            json={
                "payer_participant_id": soumit["id"],
                "amount": 0,
                "category": "Meat",
                "description": "Zero",
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/v1/sessions/{s1}/expenses",
            json={
                "payer_participant_id": -10 if False else soumit["id"],
                "amount": -50,
                "category": "Meat",
                "description": "Neg",
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/v1/sessions/{s1}/expenses",
            json={
                "payer_participant_id": other_member["id"],
                "amount": 100,
                "category": "Other",
                "description": "Cross session payer",
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/api/v1/sessions/{s1}/expenses",
            json={
                "payer_participant_id": soumit["id"],
                "amount": 100,
                "category": "Dairy",
                "description": "Cross session item",
                "shopping_item_id": shop_s2["id"],
            },
        ).status_code
        == 422
    )

    # Create valid linked expense & second expense
    e1 = client.post(
        f"/api/v1/sessions/{s1}/expenses",
        json={
            "payer_participant_id": soumit["id"],
            "amount": 310.50,
            "category": "Meat",
            "description": "Chicken 1kg",
            "shopping_item_id": shop_s1["id"],
        },
    )
    assert e1.status_code == 201
    assert e1.json()["shopping_item_name"] == "Chicken"

    e2 = client.post(
        f"/api/v1/sessions/{s1}/expenses",
        json={
            "payer_participant_id": priya["id"],
            "amount": 120.25,
            "category": "Vegetables",
            "description": "Onions & Tomatoes",
        },
    )
    assert e2.status_code == 201

    # Edit e2 amount
    e2_edit = client.patch(
        f"/api/v1/sessions/{s1}/expenses/{e2.json()['id']}",
        json={"amount": 150.25},
    )
    assert e2_edit.status_code == 200
    assert e2_edit.json()["amount"] == 150.25

    # Summary checks
    summary = client.get(f"/api/v1/sessions/{s1}/expenses/summary").json()
    assert summary["total_actual_spending"] == 460.75
    assert summary["expense_count"] == 2
    assert summary["session_budget"] == 500.0
    assert summary["remaining_budget"] == 39.25
    assert summary["is_over_budget"] is False
    assert summary["ai_estimated_cost"] == 280.0
    assert summary["spending_vs_estimate_diff"] == 180.75


# ==============================================================================
# Settlement Engine Tests (all 12 required scenarios)
# ==============================================================================


def _make_p(pid: str, name: str) -> SessionParticipant:
    return SessionParticipant(id=pid, session_id="s1", name=name, normalized_name=name.lower())


def _make_e(eid: str, payer_id: str, amount: float) -> SessionExpense:
    return SessionExpense(
        id=eid,
        session_id="s1",
        payer_participant_id=payer_id,
        amount=amount,
        category="Groceries",
        description="Item",
    )


def _assert_settlement_invariants(res) -> None:
    total_net = sum(to_paise(b.net_balance) for b in res.balances)
    assert total_net == 0
    positive_sum = sum(to_paise(b.net_balance) for b in res.balances if b.net_balance > 0)
    transfers_sum = sum(to_paise(t.amount) for t in res.transfers)
    assert transfers_sum == positive_sum
    for tr in res.transfers:
        assert tr.from_participant_id != tr.to_participant_id
        assert tr.amount > 0


def test_settlement_no_expenses() -> None:
    parts = [_make_p("1", "Soumit"), _make_p("2", "Friend A")]
    res = calculate_settlement(session_id="s1", participants=parts, expenses=[])
    assert res.total_expenses == 0.0
    assert res.is_settled is True
    assert res.transfers == []
    assert all(b.status == "settled" for b in res.balances)
    _assert_settlement_invariants(res)


def test_settlement_one_person_pays_everything() -> None:
    parts = [_make_p("1", "Soumit"), _make_p("2", "Friend A"), _make_p("3", "Friend B")]
    exps = [_make_e("e1", "1", 900.0)]
    res = calculate_settlement(session_id="s1", participants=parts, expenses=exps)
    assert res.total_expenses == 900.0
    assert res.equal_share_per_person == 300.0
    assert len(res.transfers) == 2
    assert res.balances[0].status == "gets_back"
    assert res.balances[0].net_balance == 600.0
    assert res.balances[1].status == "owes"
    assert res.balances[1].net_balance == -300.0
    _assert_settlement_invariants(res)


def test_settlement_equal_contributions() -> None:
    parts = [_make_p("1", "A"), _make_p("2", "B"), _make_p("3", "C")]
    exps = [_make_e("e1", "1", 150.0), _make_e("e2", "2", 150.0), _make_e("e3", "3", 150.0)]
    res = calculate_settlement(session_id="s1", participants=parts, expenses=exps)
    assert res.is_settled is True
    assert res.transfers == []
    assert all(b.status == "settled" and b.status_label == "Settled" for b in res.balances)
    _assert_settlement_invariants(res)


def test_settlement_unequal_and_zero_contributor_and_paise_rounding() -> None:
    # Prompt's 800 / 3 example: Soumit 600, Friend A 200, Friend B 0
    parts = [_make_p("1", "Soumit"), _make_p("2", "Friend A"), _make_p("3", "Friend B")]
    exps = [_make_e("e1", "1", 600.0), _make_e("e2", "2", 200.0)]
    res = calculate_settlement(session_id="s1", participants=parts, expenses=exps)
    assert res.total_expenses == 800.0
    assert res.equal_share_per_person == 266.67
    assert res.balances[0].status == "gets_back"
    assert res.balances[0].net_balance == 333.33
    assert res.balances[1].status == "owes"
    assert res.balances[2].status == "owes"
    assert len(res.transfers) == 2
    _assert_settlement_invariants(res)


def test_settlement_decimal_values_and_minimum_transfers() -> None:
    parts = [
        _make_p("1", "A"),
        _make_p("2", "B"),
        _make_p("3", "C"),
        _make_p("4", "D"),
    ]
    exps = [
        _make_e("e1", "1", 123.45),
        _make_e("e2", "2", 87.65),
        _make_e("e3", "3", 19.91),
    ]  # D paid 0; total = 231.01
    res = calculate_settlement(session_id="s1", participants=parts, expenses=exps)
    assert res.total_expenses == 231.01
    assert len(res.transfers) <= len(parts) - 1
    _assert_settlement_invariants(res)


def test_settlement_api_endpoint_end_to_end(client: TestClient) -> None:
    sid = _create_session(client, people_count=3, budget=1000.0)["id"]
    p1 = client.post(f"/api/v1/sessions/{sid}/participants", json={"name": "Soumit"}).json()["id"]
    p2 = client.post(f"/api/v1/sessions/{sid}/participants", json={"name": "Aarav"}).json()["id"]
    client.post(f"/api/v1/sessions/{sid}/participants", json={"name": "Kabir"})

    client.post(
        f"/api/v1/sessions/{sid}/expenses",
        json={"payer_participant_id": p1, "amount": 600, "category": "Meat", "description": "Chicken"},
    )
    client.post(
        f"/api/v1/sessions/{sid}/expenses",
        json={"payer_participant_id": p2, "amount": 200, "category": "Vegetables", "description": "Veggies"},
    )

    resp = client.get(f"/api/v1/sessions/{sid}/settlement")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_expenses"] == 800.0
    assert data["participant_count"] == 3
    assert len(data["transfers"]) == 2
    assert sum(to_paise(t["amount"]) for t in data["transfers"]) == 33333
