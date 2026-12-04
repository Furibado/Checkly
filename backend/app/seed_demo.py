from datetime import datetime, timedelta

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from .auth import find_user, password_hash
from .database import SessionFactory
from .models import Assignment, Review, Submission, User

GROUP = "БПИ-2402"
DEMO_PASSWORD = "12345678"

ASSIGNMENTS = (
    (
        "Разработка страницы интернет-магазина",
        "Создайте страницу каталога с карточками товаров.",
        "2026-11-10T23:59:00+03:00",
        "2026-11-13T23:59:00+03:00",
    ),
    (
        "Форма обратной связи",
        "Подготовьте форму с полями имени, почты и сообщения.",
        "2026-11-15T23:59:00+03:00",
        "2026-11-18T23:59:00+03:00",
    ),
    (
        "Адаптивная страница профиля",
        "Создайте страницу профиля для компьютера и телефона.",
        "2026-11-20T23:59:00+03:00",
        "2026-11-24T23:59:00+03:00",
    ),
)


def demo_user(db: Session, username: str, role: str = "student") -> User:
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
    return user


def demo_assignment(db: Session, teacher: User, fixture: tuple[str, str, str, str]) -> Assignment:
    title, description, submission_deadline, review_deadline = fixture
    assignment = db.scalar(select(Assignment).where(
        Assignment.teacher_id == teacher.id,
        Assignment.study_group == GROUP,
        Assignment.title == title,
    ).order_by(Assignment.id).limit(1))
    if assignment is None:
        assignment = Assignment(
            teacher_id=teacher.id, study_group=GROUP, title=title, description=description,
            submission_deadline=datetime.fromisoformat(submission_deadline),
            review_deadline=datetime.fromisoformat(review_deadline),
        )
        db.add(assignment)
    elif assignment.description != description:
        raise SystemExit(f"У задания «{title}» уже есть другое описание.")
    return assignment


def demo_submission(db: Session, assignment: Assignment, author: User, file_name: str) -> Submission:
    submission = db.scalar(select(Submission).where(
        Submission.assignment_id == assignment.id,
        Submission.student_id == author.id,
    ))
    if submission is None:
        submission = Submission(assignment_id=assignment.id, student_id=author.id, file_name=file_name, submitted_at=assignment.submission_deadline - timedelta(days=1))
        db.add(submission)
    return submission


def legacy_demo_student(db: Session, username: str) -> User | None:
    user = find_user(db, username)
    if user and user.role == "student" and user.study_group == GROUP:
        if password_hash.verify(DEMO_PASSWORD, user.password_hash):
            return user
    return None


def demo_review(
    db: Session, submission: Submission, reviewer: User,
    feedback: tuple[str, str, str, tuple[int, int, int], str] | None = None,
) -> None:
    review = db.scalar(select(Review).where(
        Review.submission_id == submission.id,
        Review.reviewer_id == reviewer.id,
    ))
    if review is not None:
        return

    review = Review(submission_id=submission.id, reviewer_id=reviewer.id,
                    reviewer_code=f"student-{reviewer.id}")
    if feedback is not None:
        strengths, remarks, recommendations, scores, reviewed_at = feedback
        review.strengths = strengths
        review.remarks = remarks
        review.recommendations = recommendations
        review.completeness_score, review.correctness_score, review.usability_score = scores
        review.reviewed_at = datetime.fromisoformat(reviewed_at)
    db.add(review)


def main() -> None:
    with SessionFactory.begin() as db:
        db.execute(text("SELECT pg_advisory_xact_lock(1404002)"))
        teacher = demo_user(db, "Teacher", "teacher")
        ivan = demo_user(db, "Ivan")
        elena = demo_user(db, "Elena")
        ilya = legacy_demo_student(db, "Ilya")
        if ilya and find_user(db, "Oleg") is None:
            ilya.username = "Oleg"
            db.flush()
        elif ilya:
            ilya.active = False
        oleg = demo_user(db, "Oleg")
        maria = legacy_demo_student(db, "Maria")
        if maria:
            maria.active = False
        db.flush()

        shop, form, profile = (demo_assignment(db, teacher, fixture) for fixture in ASSIGNMENTS)
        db.flush()

        shop_peer = demo_submission(db, shop, elena, "submission-104.zip")
        form_peer = demo_submission(db, form, oleg, "submission-108.zip")
        form_ivan = demo_submission(db, form, ivan, "assignment-2.zip")
        demo_submission(db, profile, ivan, "assignment-3.pdf")
        db.flush()

        demo_review(db, shop_peer, ivan)
        demo_review(db, form_peer, ivan, (
            "Поля формы подписаны, интерфейс понятный.",
            "Сообщения об ошибках недостаточно заметны.",
            "Добавить более явное выделение ошибок.",
            (5, 4, 3), "2026-11-16T18:30:00+03:00",
        ))
        old_review = db.scalar(select(Review.id).where(
            Review.submission_id == form_ivan.id, Review.reviewer_id == maria.id,
        )) if maria else None
        if old_review is None:
            demo_review(db, form_ivan, oleg, (
                "Все обязательные поля присутствуют.",
                "На узком экране не хватает отступов.",
                "Проверить форму на мобильном устройстве.",
                (5, 4, 4), "2026-11-16T19:00:00+03:00",
            ))
        demo_review(db, form_ivan, elena, (
            "Форма выглядит аккуратно и понятно.",
            "Подсказки к полям можно сделать подробнее.",
            "Добавить примеры заполнения.",
            (5, 4, 5), "2026-11-17T18:00:00+03:00",
        ))


if __name__ == "__main__":
    main()
