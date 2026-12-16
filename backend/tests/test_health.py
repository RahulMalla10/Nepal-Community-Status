from uuid import UUID

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select

from app.main import app
from app.db.session import SessionLocal
from app.models.incident import Incident
from app.models.incident_media import IncidentMedia


client = TestClient(app)


@pytest.fixture(autouse=True)
def clear_client_cookies():
    client.cookies.clear()
    yield
    client.cookies.clear()


def test_health_endpoint() -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_ready_endpoint() -> None:
    response = client.get("/api/v1/ready")

    assert response.status_code == 200
    assert response.json() == {"status": "ready", "database": "available"}


def test_create_list_and_get_incident() -> None:
    payload = {
        "title": "Test water supply interruption",
        "description": "Fictional test incident used only for automated verification.",
        "category": "water",
        "district": "Test District",
        "municipality": "Test Municipality",
        "ward": 33,
        "locality": "Test Locality",
        "latitude": "27.717200",
        "longitude": "85.324000",
    }

    created = client.post("/api/v1/incidents", json=payload)
    assert created.status_code == 201
    created_data = created.json()
    incident_id = created_data["id"]
    assert created_data["moderation_status"] == "pending"
    pending_detail = client.get(f"/api/v1/incidents/{incident_id}")
    assert pending_detail.status_code == 200
    assert pending_detail.json()["moderation_status"] == "pending"

    try:
        with SessionLocal() as session:
            incident = session.get(Incident, UUID(incident_id))
            assert incident is not None
            incident.moderation_status = "verified"
            session.add(
                IncidentMedia(
                    incident_id=UUID(incident_id),
                    kind="photo",
                    original_name="test-preview.png",
                    stored_name="test-preview.png",
                    content_type="image/png",
                    size_bytes=128,
                )
            )
            session.commit()

        detail = client.get(f"/api/v1/incidents/{incident_id}")
        assert detail.status_code == 200
        assert detail.json()["title"] == payload["title"]
        assert detail.json()["confirmation_count"] == 0
        assert detail.json()["updates"] == []

        patched = client.patch(
            f"/api/v1/incidents/{incident_id}",
            json={"locality": "Updated Test Locality"},
        )
        assert patched.status_code == 401

        listing = client.get(
            "/api/v1/incidents",
            params={
                "district": "Test District",
                "category": "water",
                "lifecycle_status": "reported",
            },
        )
        assert listing.status_code == 200
        listing_data = listing.json()
        assert listing_data["total"] >= 1
        listed_incident = next(
            item for item in listing_data["items"] if item["id"] == incident_id
        )
        assert listed_incident["ward"] == 33
        assert listed_incident["media_preview"] == {
            "kind": "photo",
            "url": "/media/test-preview.png",
            "content_type": "image/png",
            "original_name": "test-preview.png",
        }
    finally:
        with SessionLocal() as session:
            incident = session.scalar(
                select(Incident).where(Incident.id == UUID(incident_id))
            )
            if incident is not None:
                session.delete(incident)
                session.commit()


def test_create_incident_rejects_invalid_ward() -> None:
    payload = {
        "title": "Test road blockage",
        "description": "Fictional test incident used for validation.",
        "category": "road",
        "district": "Test District",
        "municipality": "Test Municipality",
        "ward": 34,
        "locality": "Test Locality",
    }

    response = client.post("/api/v1/incidents", json=payload)

    assert response.status_code == 422


def test_incident_summary_returns_database_counts() -> None:
    response = client.get("/api/v1/incidents/summary")

    assert response.status_code == 200
    data = response.json()
    assert data["active_count"] >= 0
    assert data["resolved_count"] >= 0
    assert isinstance(data["recent_incidents"], list)


def test_incident_listing_supports_pagination_and_filters() -> None:
    response = client.get(
        "/api/v1/incidents",
        params={
            "district": "No Such District",
            "page": 1,
            "page_size": 12,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["items"] == []
    assert data["total"] == 0
    assert data["page"] == 1
    assert data["page_size"] == 12
