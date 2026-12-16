from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


IncidentCategory = Literal[
    "electricity",
    "water",
    "road",
    "landslide",
    "internet",
    "construction",
    "other",
]
LifecycleStatus = Literal[
    "reported",
    "confirmed",
    "being_fixed",
    "resolved",
    "reopened",
    "rejected",
]
VerificationStatus = Literal[
    "community_reported",
    "community_confirmed",
    "officially_verified",
]


class IncidentCreate(BaseModel):
    title: str = Field(min_length=5, max_length=200)
    description: str = Field(min_length=20, max_length=5000)
    category: IncidentCategory
    district: str = Field(min_length=2, max_length=100)
    municipality: str = Field(min_length=2, max_length=100)
    ward: int = Field(ge=1, le=33)
    locality: str = Field(min_length=2, max_length=200)
    latitude: Decimal | None = Field(default=None, ge=-90, le=90)
    longitude: Decimal | None = Field(default=None, ge=-180, le=180)


class IncidentPatch(BaseModel):
    title: str | None = Field(default=None, min_length=5, max_length=200)
    description: str | None = Field(default=None, min_length=20, max_length=5000)
    category: IncidentCategory | None = None
    district: str | None = Field(default=None, min_length=2, max_length=100)
    municipality: str | None = Field(default=None, min_length=2, max_length=100)
    ward: int | None = Field(default=None, ge=1, le=33)
    locality: str | None = Field(default=None, min_length=2, max_length=200)
    latitude: Decimal | None = Field(default=None, ge=-90, le=90)
    longitude: Decimal | None = Field(default=None, ge=-180, le=180)


class IncidentMediaPreview(BaseModel):
    kind: str
    url: str
    content_type: str
    original_name: str


class IncidentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    description: str
    category: str
    district: str
    municipality: str
    ward: int
    locality: str
    latitude: Decimal | None
    longitude: Decimal | None
    lifecycle_status: str
    verification_status: str
    moderation_status: str
    created_at: datetime
    updated_at: datetime
    media_preview: IncidentMediaPreview | None = None


class PaginatedIncidents(BaseModel):
    items: list[IncidentResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class IncidentUpdateResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    previous_status: str
    new_status: str
    reason: str
    created_at: datetime


class IncidentDetailResponse(IncidentResponse):
    updates: list[IncidentUpdateResponse]
    confirmation_count: int
    media: list[dict[str, str | int]]


class IncidentSummary(BaseModel):
    active_count: int
    resolved_count: int
    recent_incidents: list[IncidentResponse]


class IncidentStatusUpdate(BaseModel):
    new_status: LifecycleStatus
    reason: str = Field(min_length=5, max_length=2000)


class ResolveRequest(BaseModel):
    reason: str = Field(min_length=5, max_length=2000)
