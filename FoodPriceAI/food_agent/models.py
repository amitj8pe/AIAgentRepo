from typing import Literal
from datetime import datetime
from pydantic import BaseModel, Field, HttpUrl, model_validator, ConfigDict

class Coordinates(BaseModel):
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)

class SearchRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    query: str = Field(min_length=2, max_length=300)
    location: str | None = Field(default=None, max_length=200)
    coordinates: Coordinates | None = None
    radius_miles: float = Field(default=5, gt=0, le=5)
    portion: str | None = Field(default=None, max_length=60)
    max_price_cents: int | None = Field(default=None, gt=0, le=100000)
    @model_validator(mode='after')
    def check_location(self):
        if bool(self.location) == bool(self.coordinates):
            raise ValueError('Provide exactly one location or coordinate pair')
        return self

class Intent(BaseModel):
    item: str = Field(min_length=2, max_length=120)
    portion: str | None = Field(default=None, max_length=60)
    budget_cents: int | None = Field(default=None, gt=0, le=100000)

class Restaurant(BaseModel):
    id: str
    name: str
    address: str
    coordinates: Coordinates
    website: HttpUrl | None = None
    maps_url: HttpUrl | None = None
    attribution: str | None = None

class MenuQuote(BaseModel):
    restaurant_id: str
    item: str
    portion: str = 'unknown'
    price_cents: int = Field(gt=0, le=100000)
    currency: Literal['USD'] = 'USD'
    evidence: Literal['demo', 'web_reported', 'merchant_feed']
    source_url: HttpUrl | None = None
    order_url: HttpUrl | None = None
    checked_at: datetime
    @model_validator(mode='after')
    def check_evidence(self):
        if self.evidence != 'demo' and not self.source_url:
            raise ValueError('Non-demo quote requires a source URL')
        return self

class Option(BaseModel):
    restaurant: Restaurant
    distance_miles: float
    quote: MenuQuote

class ComparisonGroup(BaseModel):
    portion: str
    options: list[Option]

class Unpriced(BaseModel):
    restaurant: Restaurant
    distance_miles: float
    reason: str

class SearchResult(BaseModel):
    mode: Literal['demo', 'live']
    intent: Intent
    radius_miles: float
    candidates_found: int
    candidates_checked: int
    groups: list[ComparisonGroup]
    unknown_portion: list[Option]
    unpriced: list[Unpriced]
    warnings: list[str]
