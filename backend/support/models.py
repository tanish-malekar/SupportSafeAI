from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LegalQuestion(Model):
    question: str = Field(min_length=1, max_length=4000)
    jurisdiction: str = Field(min_length=2, max_length=80, pattern=r"^[A-Za-z0-9 _-]+$")
    consent: Literal[True]


class LegalAnswer(Model):
    answer: str = Field(min_length=1, max_length=6000)
    citation_ids: list[str] = Field(max_length=11)


class Turn(Model):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=2000)


class SupportQuestion(Model):
    message: str = Field(min_length=1, max_length=2000)
    history: list[Turn] = Field(default_factory=list, max_length=12)
    consent: Literal[True]


class SupportAnswer(Model):
    text: str = Field(min_length=1, max_length=1800)
    expression: Literal["calm", "supportive", "concerned"]
