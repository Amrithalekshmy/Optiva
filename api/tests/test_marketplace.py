import os
import json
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

def publish(client, title, price, shared, shape="Round", width=None):
    data = {
        "title": title, "brand": "Studio", "description": "Acetate frame in excellent condition.",
        "price": price, "condition": "Very good", "shape": shape, "lens_type": "Single vision",
        "frame": {"frame_width": width} if width is not None else None,
        "prescription": {"right": {"sphere": -1.5}, "left": {"sphere": -1.75}},
        "share_prescription": shared,
    }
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
    assert api.post("/account/logout").status_code == 204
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
    assert api.put(f"/saved/{shared}").status_code == 204
    assert api.put(f"/saved/{shared}").status_code == 204
    assert len(api.get("/saved").json()) == 1
    assert api.delete(f"/saved/{shared}").status_code == 204
    assert not api.get("/saved").json()
    assert api.delete(detail_url).status_code == 404
    assert api.post(detail_url + "/inquiries", json={"body": "Is this pair still available?"}).status_code == 201
    inquiry = api.get("/account/inquiries").json()[0]
    assert not inquiry["received"]
    reply = "/account/inquiries/" + inquiry["id"] + "/reply"
    assert api.put(reply, json={"body": "Yes, it is available."}).status_code == 404

    assert api.post("/account/login", json={"email": seller_email, "password": PASSWORD}).status_code == 200
    assert api.get("/account/inquiries").json()[0]["received"]
    assert api.put(reply, json={"body": "Yes, it is available."}).status_code == 204
    assert api.put(reply, json={"body": "Duplicate reply"}).status_code == 404
    assert api.delete(detail_url).status_code == 204
    assert api.get(detail_url).json()["prescription"] is None
    assert api.post("/account/logout").status_code == 204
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

def test_phase_one_rejects_postgres_incompatible_text(api):
    register(api, "Buyer")
    assert api.get("/listings?q=%00").status_code == 422
    assert api.put("/account", json={"display_name": "Buyer", "city": "Kochi\0", "bio": ""}).status_code == 422

def test_private_prescription_and_marketplace_recommendations(api):
    seller, _ = register(api, "Seller")
    base = {
        "title": "Amber reading glasses", "brand": "Studio", "description": "A complete listing for comparison.",
        "price": 1200, "condition": "Good", "shape": "Round", "lens_type": "Single vision",
        "prescription": {"right": {"sphere": -1.5, "cylinder": 0}, "left": {"sphere": -1.75, "cylinder": 0},
                         "has_prism": False},
        "share_prescription": True,
    }
    picture = BytesIO()
    Image.new("RGB", (24, 16), "beige").save(picture, format="PNG")
    def add_listing(payload):
        response = api.post("/listings", data={"payload": json.dumps(payload)},
                            files={"photos": ("frames.png", picture.getvalue(), "image/png")})
        assert response.status_code == 201, response.text
        return response.json()["id"]

    potential = add_listing(base)
    hidden = add_listing({**base, "share_prescription": False})
    different = add_listing({**base, "prescription": {**base["prescription"], "right": {"sphere": -1, "cylinder": 0}}})
    frame_only = add_listing({**base, "prescription": None, "lens_type": "Frame only"})
    api.post("/account/logout")
    assert api.get("/account/prescription").status_code == 401
    assert api.post("/account/prescription/scan", content=b"x").status_code == 401
    buyer, _ = register(api, "Buyer")
    assert not api.get("/recommendations").json()["has_prescription"]
    rx = {**base["prescription"], "lens_type": "Single vision", "confirmed": True}
    assert api.put("/account/prescription", json={**rx, "confirmed": False}).status_code == 422
    assert api.put("/account/prescription", json=rx).status_code == 200
    with app.state.pool.connection() as conn:
        row = conn.execute("SELECT encrypted FROM member_prescriptions WHERE member_id=%s", (buyer,)).fetchone()
        assert b"sphere" not in bytes(row["encrypted"])
        assert conn.execute("SELECT 1 FROM member_prescriptions WHERE member_id=%s", (seller,)).fetchone() is None
    assert api.get("/account/prescription").json()["prescription"]["right"]["sphere"] == -1.5
    assert "prescription" not in api.get(f"/members/{buyer}").json()
    recs = api.get("/recommendations").json()["items"]
    assert [(item["id"], item["compatibility"]) for item in recs] == [
        (potential, "potential"), (frame_only, "new_lenses"), (hidden, "unknown"), (different, "incompatible"),
    ]
    assert all("prescription" not in item and "matching_rx" not in item for item in recs)
    assert api.get(f"/listings/{potential}/compatibility").json()["compatibility"] == "potential"
    assert api.delete("/account/prescription").status_code == 204
    assert api.get("/account/prescription").json()["prescription"] is None

def test_frame_drafts_are_consumed_only_by_their_seller(api):
    from test_frame_vision import synthetic_frame

    _, seller_email = register(api, "Seller")
    picture = BytesIO()
    synthetic_frame().save(picture, format="PNG")
    upload = ("frames.png", picture.getvalue(), "image/png")
    response = api.post("/frames/digitize", data={"reference_lens_mm": 50}, files={"front": upload})
    assert response.status_code == 200, response.text
    result = response.json()
    draft = f'/frames/drafts/{result["scan_id"]}/asset'
    assert result["measurements"]["frame_width"]["source"] == "photo_estimate"
    assert api.get(draft).headers["content-type"] == "image/png"
    payload = {
        "title": "Measured frame", "brand": "Studio", "description": "A measured frame with a transparent cutout.",
        "price": 1200, "condition": "Good", "shape": "Round", "lens_type": "Frame only",
        "frame": {"scan_id": result["scan_id"], "lens_width": 50, "lens_height": 35,
                  "frame_width": result["measurements"]["frame_width"]["value"]},
    }
    api.post("/account/logout")
    register(api, "Other buyer")
    assert api.get(draft).status_code == 404
    assert api.post("/listings", data={"payload": json.dumps(payload)}, files={"photos": upload}).status_code == 422
    assert not api.get("/account/listings").json()
    assert api.put("/account/comfortable-frame", json={"lens_width": 47}).status_code == 200
    assert api.get("/account/comfortable-frame").json()["frame"]["lens_width"] == 47
    assert api.post("/account/login", json={"email": seller_email, "password": PASSWORD}).status_code == 200
    assert api.get("/account/comfortable-frame").json()["frame"] is None
    listing = api.post("/listings", data={"payload": json.dumps(payload)}, files={"photos": upload})
    assert listing.status_code == 201, listing.text
    url = f'/listings/{listing.json()["id"]}'
    assert api.get(draft).status_code == 404
    assert api.get(url + "/frame-asset").headers["content-type"] == "image/png"
    api.post("/account/logout")
    detail = api.get(url).json()
    assert detail["frame"]["dimensions"]["frame_width"]["source"] == "photo_estimate"
    assert detail["frame"]["dimensions"]["lens_height"]["source"] == "manual"
    assert not detail["has_frame_asset"]
    assert api.get(url + "/frame-asset").status_code == 401
    assert api.get(url + "/try-on-asset").status_code == 401

    buyer_email = register(api, "Preview buyer")[1]
    assert api.get(url + "/try-on-asset").status_code == 404
    assert api.put(url + "/try-on", json={"enabled": True}).status_code == 404
    assert api.post("/account/login", json={"email": seller_email, "password": PASSWORD}).status_code == 200
    assert api.put(url + "/try-on", json={"enabled": True}).status_code == 204
    assert api.post("/account/login", json={"email": buyer_email, "password": PASSWORD}).status_code == 200
    geometry = api.get(url).json()["try_on_geometry"]
    assert 0 < geometry["eyes"][0][0] < geometry["eyes"][1][0] < geometry["width"]
    assert api.get(url + "/try-on-asset").headers["cache-control"] == "private, no-store"
    assert api.get(url + "/frame-asset").status_code == 404
    assert api.post("/account/login", json={"email": seller_email, "password": PASSWORD}).status_code == 200
    assert api.put(url + "/try-on", json={"enabled": False}).status_code == 204
    assert api.get(url + "/try-on-asset").status_code == 404
    assert api.put(url + "/try-on", json={"enabled": True}).status_code == 204
    assert api.delete(url).status_code == 204
    assert api.get(url + "/try-on-asset").status_code == 404

def sign_in(api, email):
    response = api.post("/account/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.text

def create_request(api, **criteria):
    response = api.post("/frame-requests", json=criteria)
    assert response.status_code == 201, response.text
    return response.json()["id"]

def test_requests_match_width_and_budget_and_isolate_opted_in_alerts(api):
    _, buyer = register(api, "Buyer")
    request_id = create_request(api, shape="Round", max_price=800, min_width=125, alerts=True)
    register(api, "Another buyer")
    quiet = create_request(api, shape="Round", max_price=800, alerts=False)
    register(api, "Seller")
    publish(api, "Unmeasured", 700, False)
    publish(api, "Over budget", 850, False, width=130)
    hit = publish(api, "Fits criteria", 700, False, width=130)
    assert api.get("/frame-requests").json()["alerts"] == []
    assert api.put(f"/frame-requests/{quiet}/alerts", json={"enabled":True}).status_code == 404
    sign_in(api,buyer)
    data = api.get("/frame-requests").json()
    assert [item["id"] for item in data["matches"]] == [hit]
    assert [item["id"] for item in data["alerts"]] == [hit]
    assert api.put(f"/frame-requests/{request_id}/alerts/{hit}").status_code == 204
    assert api.get("/frame-requests").json()["alerts"][0]["seen_at"]
    assert api.put(f"/frame-requests/{request_id}/alerts",json={"enabled":False}).status_code == 204
    assert api.get("/frame-requests").json()["alerts"] == []

def test_three_person_handoff_transfers_passport_and_protects_verified_records(api):
    first_id, first = register(api, "First person")
    first_offer = publish(api, "Round offer", 500, False, shape="Round", width=130)
    passport = api.post(f"/listings/{first_offer}/passport").json()["id"]
    path = f"/passports/{passport}"
    assert api.post(path + "/repairs", json={"description":"Replaced a temple screw."}).status_code == 201
    first_request = create_request(api, shape="Square", offer_id=first_offer)
    _, second = register(api, "Second person")
    second_offer = publish(api, "Square offer", 500, False, shape="Square")
    create_request(api, shape="Rectangle",offer_id=second_offer)
    _, third = register(api, "Third person")
    third_offer = publish(api, "Rectangle offer", 500, False, shape="Rectangle")
    create_request(api,shape="Round",offer_id=third_offer)
    optician_id, optician = register(api, "Optician")
    assert api.get(path).status_code == 404
    assert not api.get("/optician-checks").json()["eligible"]
    with app.state.pool.connection() as conn:
        conn.execute("INSERT INTO opticians (member_id,clinic) VALUES (%s,'Approved Test Clinic')",(optician_id,))
    sign_in(api,first)
    assert api.post(path + "/checks",json={"optician_id":optician_id}).status_code == 201
    assert api.get(path).json()["checks"][0]["status"] == "pending"
    sign_in(api,optician)
    check_id=api.get("/optician-checks").json()["checks"][0]["id"]
    assert api.put(f"/optician-checks/{check_id}",json={"action":"record","measurements":{"frame_width":130}}).status_code == 422
    assert api.put(f"/optician-checks/{check_id}",json={
        "action":"record","attested":True,"measurements":{"frame_width":130}}).status_code == 204
    sign_in(api,first)
    assert api.put(path,json={"share_checks":True}).status_code == 204
    api.post("/account/logout")
    public=api.get(path).json()
    assert public["frame"] is None and public["history"] == []
    assert public["checks"][0]["measurements"] == {"frame_width":130}
    sign_in(api,first)
    response=api.post("/swaps",json={"request_id":first_request})
    assert response.status_code == 201,response.text
    swap=f'/swaps/{response.json()["id"]}'
    assert api.post("/swaps",json={"request_id":first_request}).status_code == 404
    sign_in(api,optician)
    assert api.get("/swaps").json() == []
    assert api.put(swap,json={"action":"accept"}).status_code == 404
    for member in (first,second,third):
        sign_in(api,member)
        assert api.put(swap,json={"action":"accept"}).status_code == 204
    for member in (first,second):
        sign_in(api,member)
        assert api.put(swap,json={"action":"confirm_handoff"}).status_code == 204
    sign_in(api,first)
    assert api.get(path).json()["owner"]
    sign_in(api,third)
    assert api.put(swap,json={"action":"confirm_handoff"}).status_code == 204
    detail=api.get(path).json()
    assert detail["owner"] and detail["history"][0]["kind"] == "transfer"
    assert not any(detail["sharing"].values())
    assert api.get("/swaps").json()[0]["state"] == "completed"
    sign_in(api,first)
    assert api.get(path).status_code == 404
    assert api.put(path,json={"share_frame":True}).status_code == 404

def test_swaps_withdraw_and_expire_without_consuming_listings(api):
    _, first = register(api,"First")
    listing = publish(api,"Round listing",500,False)
    request_id = create_request(api,shape="Square",offer_id=listing)
    register(api,"Second")
    other = publish(api,"Square listing",500,False,shape="Square")
    create_request(api,shape="Round",offer_id=other)
    sign_in(api,first)
    initial = api.post("/swaps",json={"request_id":request_id}).json()["id"]
    assert api.put(f"/swaps/{initial}",json={"action":"withdraw"}).status_code == 204
    next_swap = api.post("/swaps",json={"request_id":request_id}).json()["id"]
    with app.state.pool.connection() as conn:
        conn.execute("UPDATE frame_swaps SET expires_at=now()-interval '1 day' WHERE id=%s",(next_swap,))
    assert api.put(f"/swaps/{next_swap}",json={"action":"accept"}).status_code == 409
    assert api.get(f"/listings/{listing}").json()["active"]
    assert {item["state"] for item in api.get("/swaps").json()} == {"cancelled","expired"}
