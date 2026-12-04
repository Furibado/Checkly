from sqlalchemy import text
from sqlalchemy.orm import Session

from .auth import find_user, password_hash
from .database import SessionFactory
from .models import User

GROUP = "БПИ-2402"
DEMO_PASSWORD = "12345678"

def demo_user(db: Session, username: str, role: str = "student") -> None:
    group = GROUP if role == "student" else None
    user = find_user(db, username)
    if user is None:
        user = User(username=username, role=role, study_group=group,
                    password_hash=password_hash.hash(DEMO_PASSWORD))
        db.add(user)
    elif user.role != role or user.study_group != group or not password_hash.verify(DEMO_PASSWORD, user.password_hash):
        raise SystemExit(f"Аккаунт {username} уже существует с другими настройками.")
    else:
        user.username = username
        user.active = True


def legacy_demo_student(db: Session, username: str) -> User | None:
    user = find_user(db, username)
    if user and user.role == "student" and user.study_group == GROUP:
        if password_hash.verify(DEMO_PASSWORD, user.password_hash):
            return user
    return None


def main() -> None:
    with SessionFactory.begin() as db:
        db.execute(text("SELECT pg_advisory_xact_lock(1404002)"))
        demo_user(db, "Teacher", "teacher")
        demo_user(db, "Ivan")
        demo_user(db, "Elena")
        ilya = legacy_demo_student(db, "Ilya")
        if ilya and find_user(db, "Oleg") is None:
            ilya.username = "Oleg"
            db.flush()
        elif ilya:
            ilya.active = False
        demo_user(db, "Oleg")
        maria = legacy_demo_student(db, "Maria")
        if maria:
            maria.active = False


if __name__ == "__main__":
    main()
