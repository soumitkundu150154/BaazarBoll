from collections.abc import Generator
from pathlib import Path
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from app.db.database import Base, build_engine, get_db
from app.main import app
from sqlalchemy.orm import Session, sessionmaker


@pytest.fixture()
def client(tmp_path: Path) -> Generator[TestClient, None, None]:
    """Provide a TestClient backed by an isolated temporary SQLite database."""
    db_file = tmp_path / "test_bazaarbol.db"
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


def test_create_and_get_session(client: TestClient) -> None:
    payload = {
        "title": "Sunday Hostel Dinner",
        "dish_name": "Chicken Biryani",
        "meal_type": "dinner",
        "people_count": 4,
        "budget": 600,
        "available_ingredients": ["Rice", "Onion", "Chicken", "Oil"],
    }
    create_resp = client.post("/api/v1/sessions", json=payload)
    assert create_resp.status_code == 201
    created = create_resp.json()

    UUID(created["id"])
    assert created["title"] == "Sunday Hostel Dinner"
    assert created["dish_name"] == "Chicken Biryani"
    assert created["meal_type"] == "dinner"
    assert created["people_count"] == 4
    assert created["budget"] == 600.0
    assert created["status"] == "planning"
    assert created["available_ingredients"] == ["Rice", "Onion", "Chicken", "Oil"]
    assert created["recipe"] is None
    assert created["shopping_list"] == []
    assert created["expenses"] == []

    get_resp = client.get(f"/api/v1/sessions/{created['id']}")
    assert get_resp.status_code == 200
    assert get_resp.json() == created


def test_list_sessions_ordering_filter_and_pagination(client: TestClient) -> None:
    s1 = client.post(
        "/api/v1/sessions",
        json={"title": "First Meal", "people_count": 2, "budget": 200},
    ).json()
    s2 = client.post(
        "/api/v1/sessions",
        json={"title": "Second Meal", "people_count": 3, "budget": 300},
    ).json()
    client.patch(f"/api/v1/sessions/{s1['id']}/status", json={"status": "shopping"})

    list_resp = client.get("/api/v1/sessions")
    assert list_resp.status_code == 200
    data = list_resp.json()
    assert data["total"] == 2
    assert [item["id"] for item in data["items"]] == [s2["id"], s1["id"]]

    filtered_resp = client.get("/api/v1/sessions", params={"status": "shopping"})
    assert filtered_resp.status_code == 200
    filtered = filtered_resp.json()
    assert filtered["total"] == 1
    assert filtered["items"][0]["id"] == s1["id"]

    paged_resp = client.get("/api/v1/sessions", params={"limit": 1, "offset": 1})
    assert paged_resp.status_code == 200
    paged = paged_resp.json()
    assert paged["total"] == 2
    assert len(paged["items"]) == 1
    assert paged["items"][0]["id"] == s1["id"]


def test_partial_update_and_status_update(client: TestClient) -> None:
    created = client.post(
        "/api/v1/sessions",
        json={
            "title": "Hostel Dal Tadka",
            "dish_name": "Dal Tadka",
            "meal_type": "lunch",
            "people_count": 3,
            "budget": 300,
            "available_ingredients": ["Toor Dal", "Turmeric"],
        },
    ).json()

    patch_resp = client.patch(
        f"/api/v1/sessions/{created['id']}",
        json={
            "people_count": 5,
            "budget": 450,
            "recipe": {"steps": ["Wash dal", "Pressure cook"]},
            "shopping_list": [{"item": "Ghee", "qty": "100g"}],
            "expenses": [{"item": "Ghee", "amount": 85}],
        },
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["title"] == "Hostel Dal Tadka"
    assert updated["dish_name"] == "Dal Tadka"
    assert updated["people_count"] == 5
    assert updated["budget"] == 450.0
    assert updated["available_ingredients"] == ["Toor Dal", "Turmeric"]
    assert updated["recipe"] == {"steps": ["Wash dal", "Pressure cook"]}
    assert updated["shopping_list"] == [{"item": "Ghee", "qty": "100g"}]
    assert updated["expenses"] == [{"item": "Ghee", "amount": 85}]

    status_resp = client.patch(
        f"/api/v1/sessions/{created['id']}/status",
        json={"status": "cooking"},
    )
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "cooking"


def test_resume_session_does_not_duplicate(client: TestClient) -> None:
    created = client.post(
        "/api/v1/sessions",
        json={"title": "Maggi Study Night", "people_count": 4, "budget": 180},
    ).json()
    client.patch(f"/api/v1/sessions/{created['id']}/status", json={"status": "shopping"})

    resume_resp = client.post(f"/api/v1/sessions/{created['id']}/resume")
    assert resume_resp.status_code == 200
    resumed_payload = resume_resp.json()
    assert resumed_payload["resumed"] is True
    assert resumed_payload["session"]["id"] == created["id"]
    assert resumed_payload["session"]["status"] == "shopping"

    list_resp = client.get("/api/v1/sessions")
    assert list_resp.json()["total"] == 1


def test_delete_session_and_stats(client: TestClient) -> None:
    s1 = client.post(
        "/api/v1/sessions",
        json={"title": "Meal A", "people_count": 2, "budget": 250},
    ).json()
    s2 = client.post(
        "/api/v1/sessions",
        json={"title": "Meal B", "people_count": 4, "budget": 500},
    ).json()
    client.patch(f"/api/v1/sessions/{s1['id']}/status", json={"status": "completed"})

    stats_resp = client.get("/api/v1/sessions/stats")
    assert stats_resp.status_code == 200
    stats = stats_resp.json()
    assert stats["total_sessions"] == 2
    assert stats["active_sessions"] == 1
    assert stats["completed_sessions"] == 1
    assert stats["total_budget"] == 750.0
    assert stats["status_breakdown"] == {
        "planning": 1,
        "shopping": 0,
        "cooking": 0,
        "completed": 1,
    }

    del_resp = client.delete(f"/api/v1/sessions/{s2['id']}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True

    assert client.get(f"/api/v1/sessions/{s2['id']}").status_code == 404

    stats_after = client.get("/api/v1/sessions/stats").json()
    assert stats_after["total_sessions"] == 1
    assert stats_after["active_sessions"] == 0
    assert stats_after["completed_sessions"] == 1
    assert stats_after["total_budget"] == 250.0


def test_not_found_and_validation_errors(client: TestClient) -> None:
    missing_id = "00000000-0000-0000-0000-000000000000"
    assert client.get(f"/api/v1/sessions/{missing_id}").status_code == 404
    assert client.patch(f"/api/v1/sessions/{missing_id}", json={"title": "X"}).status_code == 404
    assert (
        client.patch(f"/api/v1/sessions/{missing_id}/status", json={"status": "planning"}).status_code
        == 404
    )
    assert client.post(f"/api/v1/sessions/{missing_id}/resume").status_code == 404
    assert client.delete(f"/api/v1/sessions/{missing_id}").status_code == 404

    assert client.get("/api/v1/sessions/not-a-uuid").status_code == 422
    assert client.post("/api/v1/sessions", json={"title": "   ", "people_count": 2}).status_code == 422
    assert client.post("/api/v1/sessions", json={"title": "Valid", "people_count": 0}).status_code == 422
    assert client.post("/api/v1/sessions", json={"title": "Valid", "budget": -10}).status_code == 422

    created = client.post(
        "/api/v1/sessions",
        json={"title": "Valid Meal", "people_count": 2},
    ).json()
    assert (
        client.patch(
            f"/api/v1/sessions/{created['id']}/status",
            json={"status": "invalid_stage"},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            f"/api/v1/sessions/{created['id']}",
            json={"title": None},
        ).status_code
        == 422
    )
