def test_API_07_health_returns_ok(client):
    response = client.get("/api/health")

    assert (response.status_code, response.json()) == (200, {"status": "ok"})
