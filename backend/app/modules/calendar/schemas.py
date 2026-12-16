"""Validated calendar requests and responses."""

from datetime import date
from typing import Self

from pydantic import Field, field_validator, model_validator

from app.modules.calendar.constants import MAX_EVENT_DAYS
from app.platform.responses import ApiModel


class EventDetails(ApiModel):
    title: str = Field(min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=2000)
    start_date: date
    end_date: date
    non_working: bool = False

    @field_validator("title", "description", mode="before")
    @classmethod
    def trim(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def valid_dates(self) -> Self:
        if not 0 <= (self.end_date - self.start_date).days < MAX_EVENT_DAYS:
            raise ValueError("An event must span between 1 and 366 calendar days.")
        return self


class EventCreate(EventDetails):
    annual: bool = False


class EventUpdate(EventCreate):
    version: int = Field(ge=1)


class OccurrenceUpdate(EventDetails):
    version: int = Field(ge=1)


class EventOut(EventCreate):
    id: int
    version: int


class SeriesPage(ApiModel):
    items: list[EventOut]
    page: int
    total_pages: int


class OccurrenceOut(EventDetails):
    id: int
    occurrence_date: date
    annual: bool
    exception: bool
    version: int


class ExceptionOut(ApiModel):
    occurrence_date: date
    cancelled: bool
    start_date: date | None
    end_date: date | None


class WeekUpdate(ApiModel):
    working_days: list[int] = Field(max_length=7)
    version: int = Field(ge=1)

    @field_validator("working_days")
    @classmethod
    def valid_days(cls, value: list[int]) -> list[int]:
        if len(set(value)) != len(value) or any(day < 0 or day > 6 for day in value):
            raise ValueError("Working days must be unique numbers from 0 (Monday) to 6 (Sunday).")
        return sorted(value)


class WeekOut(ApiModel):
    working_days: list[int]
    version: int


class CalendarOut(ApiModel):
    items: list[OccurrenceOut]
    week: WeekOut
