from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class IncidentMediaResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    incident_id: UUID
    kind: str
    original_name: str
    content_type: str
    size_bytes: int
    url: str
    created_at: datetime
