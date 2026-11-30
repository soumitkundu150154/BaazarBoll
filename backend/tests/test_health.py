from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "healthy",
        "app": "BazaarBol",
        "version": "0.1.0",
    }


def test_root_endpoint() -> None:
    response = client.get("/")
    assert response.status_code == 200
    payload = response.json()
    assert payload["app"] == "BazaarBol"
    assert payload["version"] == "0.1.0"
    assert payload["health"] == "/api/v1/health"
