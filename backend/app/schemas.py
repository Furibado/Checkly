from datetime import UTC, datetime
from typing import Annotated, Literal, Self

from pydantic import (
    AwareDatetime, BaseModel, ConfigDict, Field, PlainSerializer, StringConstraints, model_validator,
)


MAX_ID = 2_147_483_647
RecordId = Annotated[int, Field(gt=0, le=MAX_ID)]
TEXT_PATTERN = r"^[^\x00]+$"
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200, pattern=TEXT_PATTERN)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=5000, pattern=TEXT_PATTERN)]
FileName = Annotated[str, StringConstraints(strip_whitespace=True, max_length=255, pattern=TEXT_PATTERN)]
Username = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_.-]+$")]
Role = Literal["student", "teacher"]
StudyGroup = Literal["БПИ-2401", "БПИ-2402"]
Score = Annotated[int, Field(strict=True, ge=0, le=5)]


def to_utc(value: datetime) -> datetime:
    return value.astimezone(UTC)


Timestamp = Annotated[AwareDatetime, PlainSerializer(to_utc, when_used="json")]


class AssignmentWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: ShortText
    study_group: StudyGroup
    description: LongText
    submission_deadline: Timestamp
    review_deadline: Timestamp

    @model_validator(mode="after")
    def validate_deadlines(self) -> Self:
        if self.review_deadline < self.submission_deadline:
            raise ValueError("Срок проверки должен быть не раньше срока сдачи.")
        return self


class AssignmentRead(AssignmentWrite):
    model_config = ConfigDict(from_attributes=True)

    id: RecordId


class SubmissionWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assignment_id: RecordId
    file_name: FileName

    @model_validator(mode="after")
    def validate_file_name(self) -> Self:
        if not self.file_name.lower().endswith((".zip", ".pdf")) or any(
            char in self.file_name for char in "/\\"
        ):
            raise ValueError("Укажите имя файла ZIP или PDF.")
        return self


class SubmissionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: RecordId
    assignment_id: RecordId
    file_name: FileName
    submitted_at: Timestamp
    has_reviews: bool
    has_file: bool
    can_restore_file: bool
    is_late: bool
    author_name: str | None


class ReviewCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    submission_id: RecordId
    reviewer_username: Username


class DistributionPreview(BaseModel):
    assignment_id: RecordId
    submission_ids: Annotated[list[RecordId], Field(min_length=1, max_length=500)]
    reviewers_per_work: Annotated[int, Field(ge=1, le=100)]


class ReviewDistribution(DistributionPreview):
    assignments: Annotated[list[ReviewCreate], Field(max_length=50_000)]


class StudentRosterEntry(BaseModel):
    username: Username
    study_group: StudyGroup


class ReviewFeedback(BaseModel):
    model_config = ConfigDict(extra="forbid")

    strengths: LongText
    remarks: LongText
    recommendations: LongText
    completeness_score: Score
    correctness_score: Score
    usability_score: Score


class ReviewRead(BaseModel):
    id: RecordId
    submission_id: RecordId
    assignment_id: RecordId
    file_name: FileName
    has_file: bool
    is_late: bool
    completed: bool
    reviewed_at: Timestamp | None
    total_score: Annotated[int, Field(ge=0, le=15)] | None
    assigned_to_me: bool
    received_by_me: bool
    author_name: str | None
    reviewer_name: str | None
    strengths: LongText | None
    remarks: LongText | None
    recommendations: LongText | None
    completeness_score: Score | None
    correctness_score: Score | None
    usability_score: Score | None


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: Username
    password: Annotated[str, StringConstraints(min_length=1, max_length=128)]


class Registration(Credentials):
    password: Annotated[str, StringConstraints(min_length=8, max_length=128)]
    role: Role
    study_group: StudyGroup | None = None

    @model_validator(mode="after")
    def validate_role_group(self) -> Self:
        if (self.role == "student") != (self.study_group is not None):
            raise ValueError("Группа обязательна для студента.")
        return self


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    username: str
    role: Role
    study_group: StudyGroup | None


class AccessToken(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
