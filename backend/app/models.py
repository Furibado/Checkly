from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, LargeBinary, String, Text, func, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Assignment(Base):
    __tablename__ = "assignments"
    __table_args__ = (
        CheckConstraint(
            "review_deadline >= submission_deadline",
            name="ck_assignments_deadline_order",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    teacher_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    study_group: Mapped[str | None] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text)
    submission_deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    review_deadline: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Submission(Base):
    __tablename__ = "submissions"

    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int] = mapped_column(
        ForeignKey("assignments.id", name="fk_submissions_assignment", ondelete="RESTRICT"),
        index=True,
    )
    student_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    file_name: Mapped[str] = mapped_column(String(255))
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(),
    )


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (
        CheckConstraint("completeness_score BETWEEN 0 AND 5", name="ck_reviews_completeness"),
        CheckConstraint("correctness_score BETWEEN 0 AND 5", name="ck_reviews_correctness"),
        CheckConstraint("usability_score BETWEEN 0 AND 5", name="ck_reviews_usability"),
        CheckConstraint(
            "(reviewed_at IS NULL AND strengths IS NULL AND remarks IS NULL "
            "AND recommendations IS NULL AND completeness_score IS NULL "
            "AND correctness_score IS NULL AND usability_score IS NULL) OR "
            "(reviewed_at IS NOT NULL AND strengths IS NOT NULL AND remarks IS NOT NULL "
            "AND recommendations IS NOT NULL AND completeness_score IS NOT NULL "
            "AND correctness_score IS NOT NULL AND usability_score IS NOT NULL)",
            name="ck_reviews_feedback_state",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    submission_id: Mapped[int] = mapped_column(
        ForeignKey("submissions.id", name="fk_reviews_submission", ondelete="RESTRICT"),
        index=True,
    )
    reviewer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    reviewer_code: Mapped[str] = mapped_column(String(50))
    strengths: Mapped[str | None] = mapped_column(Text)
    remarks: Mapped[str | None] = mapped_column(Text)
    recommendations: Mapped[str | None] = mapped_column(Text)
    completeness_score: Mapped[int | None]
    correctness_score: Mapped[int | None]
    usability_score: Mapped[int | None]
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    @property
    def completed(self) -> bool:
        return self.reviewed_at is not None

    @property
    def total_score(self) -> int | None:
        if not self.completed:
            return None
        return sum(score for score in (
            self.completeness_score, self.correctness_score, self.usability_score,
        ) if score is not None)


class SubmissionFile(Base):
    __tablename__ = "submission_files"

    submission_id: Mapped[int] = mapped_column(ForeignKey("submissions.id", ondelete="CASCADE"), primary_key=True)
    content: Mapped[bytes] = mapped_column(LargeBinary)
    submission: Mapped[Submission] = relationship()


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "(role = 'teacher' AND study_group IS NULL) OR "
            "(role = 'student' AND study_group IS NOT NULL AND "
            "study_group IN ('БПИ-2401', 'БПИ-2402'))",
            name="ck_users_role_group",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(40), unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(10))
    study_group: Mapped[str | None] = mapped_column(String(20))
    active: Mapped[bool] = mapped_column(server_default=true())


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    refresh_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
