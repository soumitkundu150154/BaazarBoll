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


def test_cors_allows_vercel_and_blocks_untrusted_origins() -> None:
    vercel_origin = "https://bazaarbol-frontend.vercel.app"
    preflight = client.options(
        "/api/v1/health",
        headers={
            "Origin": vercel_origin,
            "Access-Control-Request-Method": "GET",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == vercel_origin

    get_resp = client.get("/api/v1/health", headers={"Origin": vercel_origin})
    assert get_resp.status_code == 200
    assert get_resp.headers.get("access-control-allow-origin") == vercel_origin

    evil_origin = "https://vercel.app.evil.com"
    blocked_preflight = client.options(
        "/api/v1/health",
        headers={
            "Origin": evil_origin,
            "Access-Control-Request-Method": "GET",
        },
    )
    assert blocked_preflight.status_code == 400
    assert blocked_preflight.headers.get("access-control-allow-origin") is None
