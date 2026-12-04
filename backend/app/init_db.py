from sqlalchemy import text

from . import models
from .database import Base, engine


def main() -> None:
    # Existing Lab 2 rows keep their data and remain unassigned until explicitly linked.
    with engine.begin() as connection:
        connection.execute(text("SELECT pg_advisory_xact_lock(1404001)"))
        models.User.__table__.create(connection, checkfirst=True)
        Base.metadata.create_all(connection)
        connection.execute(text("""
            ALTER TABLE assignments
                ADD COLUMN IF NOT EXISTS teacher_id integer REFERENCES users(id),
                ADD COLUMN IF NOT EXISTS study_group varchar(20);
            ALTER TABLE submissions
                ADD COLUMN IF NOT EXISTS student_id integer REFERENCES users(id);
            ALTER TABLE reviews
                ADD COLUMN IF NOT EXISTS reviewer_id integer REFERENCES users(id);
            ALTER TABLE users
                ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
            CREATE UNIQUE INDEX IF NOT EXISTS ux_users_username_lower
                ON users (lower(username));
            CREATE UNIQUE INDEX IF NOT EXISTS ux_submissions_assignment_student
                ON submissions (assignment_id, student_id);
            CREATE UNIQUE INDEX IF NOT EXISTS ux_reviews_submission_reviewer
                ON reviews (submission_id, reviewer_id);
        """))


if __name__ == "__main__":
    main()
