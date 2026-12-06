import os
from io import BytesIO
from uuid import uuid4

import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from PIL import Image
from psycopg.conninfo import conninfo_to_dict

from optiva.main import app

ORIGIN = "http://localhost:3000"
PASSWORD = "optiva testing phrase"

@pytest.fixture
def api(monkeypatch):
    dsn = os.environ.get("OPTIVA_TEST_DATABASE_URL")
    if not dsn:
        pytest.skip("Set OPTIVA_TEST_DATABASE_URL for PostgreSQL integration tests")
    assert conninfo_to_dict(dsn).get("dbname", "").endswith("_test"), "Use a dedicated *_test database"
    monkeypatch.setenv("DATABASE_URL", dsn)
    monkeypatch.setenv("PRESCRIPTION_KEY", Fernet.generate_key().decode())
    monkeypatch.setenv("APP_ORIGIN", ORIGIN)
    monkeypatch.setenv("COOKIE_SECURE", "false")
    with TestClient(app, headers={"Origin": ORIGIN}) as client:
        with app.state.pool.connection() as conn:
            conn.execute("TRUNCATE auth_attempts,members CASCADE")
        yield client

def register(client, name):
    email = f"{uuid4()}@example.com"
    response = client.post("/account/register", json={"email": email, "password": PASSWORD, "display_name": name})
    assert response.status_code == 201, response.text
    assert "HttpOnly" in response.headers["set-cookie"]
    assert "SameSite=lax" in response.headers["set-cookie"]
    return response.json()["id"], email

def publish(client, title, price, shared):
    data = {
        "title": title, "brand": "Studio", "description": "Acetate frame in excellent condition.",
        "price": price, "condition": "Very good", "shape": "Round", "lens_type": "Single vision",
        "prescription": {"right": {"sphere": -1.5}, "left": {"sphere": -1.75}},
        "share_prescription": shared,
    }
    import json
    picture = BytesIO()
    Image.new("RGB", (24, 16), "beige").save(picture, format="WEBP")
    response = client.post("/listings", data={"payload": json.dumps(data)}, files={"photos": ("frames.webp", picture.getvalue(), "image/webp")})
    assert response.status_code == 201, response.text
    return response.json()["id"]

def test_marketplace_access_and_lifecycle(api):
    seller, seller_email = register(api, "Seller")
    assert api.put("/account", json={"display_name": "Seller", "city": "Kochi", "bio": "Eyewear enthusiast."}).status_code == 200
    assert "email" not in api.get(f"/members/{seller}").json()
    shared = publish(api, "Amber acetate", 1200, True)
    private = publish(api, "Clear acetate", 700, False)
    detail_url = f"/listings/{shared}"
    private_url = f"/listings/{private}"
    assert api.get(private_url).json()["prescription"]["left"]["sphere"] == -1.75
    with app.state.pool.connection() as conn:
        stored = conn.execute("SELECT prescription FROM listings WHERE id=%s", (shared,)).fetchone()["prescription"]
        assert b"sphere" not in bytes(stored)
    assert api.get(detail_url + "/photos/0").headers["content-type"] == "image/jpeg"
    assert api.post("/account/logout", content=b"x").status_code == 204
    guest = api.get(detail_url)
    assert guest.json()["prescription"] is None
    assert guest.json()["can_sign_in_to_view"]
    assert guest.headers["cache-control"] == "private, no-store"

    register(api, "Buyer")
    results = api.get("/listings", params={"q": "acetate Kochi", "shape": "Round", "sort": "price-asc"}).json()["items"]
    assert [listing["id"] for listing in results] == [private, shared]
    assert [listing["id"] for listing in api.get("/listings?max_price=900").json()["items"]] == [private]
    assert all("prescription" not in item for item in results)
    assert api.get(detail_url).json()["prescription"]["right"]["sphere"] == -1.5
    assert api.get(private_url).json()["prescription"] is None
    assert api.put(f"/saved/{shared}", content=b"x").status_code == 204
    assert api.put(f"/saved/{shared}", content=b"x").status_code == 204
    assert len(api.get("/saved").json()) == 1
    assert api.delete(f"/saved/{shared}", headers={"Content-Length": "0"}).status_code == 204
    assert not api.get("/saved").json()
    assert api.delete(detail_url, headers={"Content-Length": "0"}).status_code == 404
    assert api.post(detail_url + "/inquiries", json={"body": "Is this pair still available?"}).status_code == 201
    inquiry = api.get("/account/inquiries").json()[0]
    assert not inquiry["received"]
    reply = "/account/inquiries/" + inquiry["id"] + "/reply"
    assert api.put(reply, json={"body": "Yes, it is available."}).status_code == 404

    assert api.post("/account/login", json={"email": seller_email, "password": PASSWORD}).status_code == 200
    assert api.get("/account/inquiries").json()[0]["received"]
    assert api.put(reply, json={"body": "Yes, it is available."}).status_code == 204
    assert api.put(reply, json={"body": "Duplicate reply"}).status_code == 404
    assert api.delete(detail_url, headers={"Content-Length": "0"}).status_code == 204
    assert api.get(detail_url).json()["prescription"] is None
    assert api.post("/account/logout", content=b"x").status_code == 204
    assert api.get(detail_url).status_code == 404
    assert api.get(detail_url + "/photos/0").status_code == 404

def test_auth_rejects_cross_origin_requests_and_has_generic_login_error(api):
    data = {"email": "unknown@example.com", "password": PASSWORD}
    assert api.post("/account/login", json=data, headers={"Origin": "https://elsewhere.example"}).status_code == 403
    for _ in range(10):
        result = api.post("/account/login", json=data)
        assert result.status_code == 401
        assert result.json()["detail"] == "Email or password is incorrect."
    assert api.post("/account/login", json=data).status_code == 429
