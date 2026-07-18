import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class RuleModelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    is_active: bool
    created_at: datetime
