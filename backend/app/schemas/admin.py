from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.incident import IncidentDetailResponse, IncidentResponse


ModerationStatus = Literal["pending", "verified", "resolved"]
AdminIncidentStatus = Literal["all", "pending", "verified", "resolved"]


class AdminIncidentResponse(IncidentResponse):
    reporter_type: Literal["anonymous", "registered"]
    reporter_reference: str
    moderation_status: ModerationStatus


class AdminIncidentDetailResponse(IncidentDetailResponse):
    reporter_type: Literal["anonymous", "registered"]
    reporter_reference: str
    moderation_status: ModerationStatus
    verified_by_id: UUID | None
    verified_at: datetime | None
    resolved_by_id: UUID | None
    resolved_at: datetime | None


class AdminPaginatedIncidents(BaseModel):
    items: list[AdminIncidentResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminIncidentStatusUpdate(BaseModel):
    new_status: ModerationStatus
    note: str | None = Field(default=None, max_length=2000)


class AdminDashboardStats(BaseModel):
    total_reports: int
    pending_incidents: int
    verified_incidents: int
    resolved_incidents: int
    reports_submitted_today: int


class AdminAuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    admin_user_id: UUID | None
    incident_id: UUID
    action: str
    previous_status: str
    new_status: str
    note: str | None
    created_at: datetime


class AdminAuditLogPage(BaseModel):
    items: list[AdminAuditLogResponse]
    total: int
    page: int
    page_size: int


class AdminIncidentFilters(BaseModel):
    status: AdminIncidentStatus = "pending"
    date_from: date | None = None
    date_to: date | None = None
