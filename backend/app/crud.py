from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .auth import find_user, forbidden
from .models import Assignment, Review, Submission, SubmissionFile, User
from .schemas import AssignmentWrite, ReviewCreate, ReviewFeedback, ReviewRead, SubmissionRead, SubmissionWrite


# Обработка ошибок БД

class RelatedRecordsExist(Exception):
    pass


CONFLICTS = {
    "fk_submissions_assignment": "Сначала удалите сданные работы по заданию.",
    "fk_reviews_submission": "Сначала удалите рецензии к работе.",
    "ux_submissions_assignment_student": "Вы уже сдали работу по этому заданию.",
    "ux_reviews_submission_reviewer": "Эта работа уже назначена этому рецензенту.",
}


def _commit(session: Session) -> None:
    try:
        session.commit()
    except IntegrityError as error:
        session.rollback()
        message = CONFLICTS.get(error.orig.diag.constraint_name)
        if message is None:
            raise
        raise RelatedRecordsExist(message) from error


# Задания

def _available_assignments(user: User):
    if user.role == "teacher":
        return Assignment.teacher_id == user.id
    return and_(Assignment.teacher_id.is_not(None), Assignment.study_group == user.study_group)


def list_assignments(db: Session, user: User) -> list[Assignment]:
    return list(db.scalars(select(Assignment).where(_available_assignments(user)).order_by(Assignment.id)))


def group_students(db: Session, group: str) -> list[User]:
    return list(db.scalars(select(User).where(
        User.role == "student", User.study_group == group, User.active,
    ).order_by(User.username)))


def list_roster(db: Session, user: User):
    if user.role != "teacher":
        raise forbidden()
    groups = select(Assignment.study_group).where(Assignment.teacher_id == user.id)
    return db.execute(select(User.username, User.study_group).where(
        User.role == "student", User.study_group.in_(groups), User.active,
    ).order_by(User.username)).all()


def get_assignment(db: Session, user: User, assignment_id: int, *, lock: bool = False) -> Assignment:
    query = select(Assignment).where(Assignment.id == assignment_id, _available_assignments(user))
    assignment = db.scalar(query.with_for_update() if lock else query)
    if assignment is None:
        raise HTTPException(404, "Задание не найдено.")
    return assignment


def save_assignment(db: Session, user: User, data: AssignmentWrite, assignment_id: int | None = None) -> Assignment:
    if user.role != "teacher":
        raise forbidden()
    assignment = (Assignment(teacher_id=user.id) if assignment_id is None
                  else get_assignment(db, user, assignment_id, lock=True))
    if assignment_id is not None and assignment.study_group != data.study_group:
        raise HTTPException(409, "Группа опубликованного задания не меняется.")
    assignment.title = data.title
    assignment.description = data.description
    assignment.study_group = data.study_group
    assignment.submission_deadline = data.submission_deadline
    assignment.review_deadline = data.review_deadline
    db.add(assignment)
    _commit(db)
    return assignment


def delete_assignment(db: Session, user: User, assignment_id: int) -> None:
    if user.role != "teacher":
        raise forbidden()
    db.delete(get_assignment(db, user, assignment_id, lock=True))
    _commit(db)


# Сданные работы

def _visible_submissions(user: User):
    if user.role == "teacher":
        return Assignment.teacher_id == user.id
    return Submission.student_id == user.id


def submission_has_reviews():
    return select(Review.id).where(Review.submission_id == Submission.id).exists()


def _submission_has_file():
    return select(SubmissionFile.submission_id).where(SubmissionFile.submission_id == Submission.id).exists()


def _submission_response(submission: Submission, has_reviews: bool, has_file: bool,
                         deadline: datetime, author_name: str | None,
                         has_completed_reviews: bool = False) -> SubmissionRead:
    return SubmissionRead(
        id=submission.id, assignment_id=submission.assignment_id,
        file_name=submission.file_name, submitted_at=submission.submitted_at, has_reviews=has_reviews,
        has_file=has_file, is_late=submission.submitted_at > deadline, author_name=author_name,
        can_restore_file=not has_file and not has_completed_reviews,
    )


def _submissions_query(user: User):
    completed = select(Review.id).where(
        Review.submission_id == Submission.id, Review.reviewed_at.is_not(None),
    ).exists()
    return (
        select(Submission, submission_has_reviews(), _submission_has_file(),
               Assignment.submission_deadline, User.username, completed)
        .select_from(Submission)
        .join(Assignment, Assignment.id == Submission.assignment_id)
        .outerjoin(User, User.id == Submission.student_id)
        .where(_visible_submissions(user))
    )


def list_submissions(db: Session, user: User, assignment_id: int | None) -> list[SubmissionRead]:
    query = _submissions_query(user)
    if assignment_id is not None:
        query = query.where(Submission.assignment_id == assignment_id)
    return [_submission_response(*row) for row in db.execute(query.order_by(Submission.id))]


def get_submission(db: Session, user: User, submission_id: int, *, lock: bool = False) -> Submission:
    query = select(Submission).join(Assignment).where(
        Submission.id == submission_id, _visible_submissions(user),
    )
    submission = db.scalar(query.with_for_update(of=Submission) if lock else query)
    if submission is None:
        raise HTTPException(404, "Сданная работа не найдена.")
    return submission


def read_submission(db: Session, user: User, submission_id: int) -> SubmissionRead:
    query = _submissions_query(user).where(Submission.id == submission_id)
    row = db.execute(query).one_or_none()
    if row is None:
        raise HTTPException(404, "Сданная работа не найдена.")
    return _submission_response(*row)


def save_submission(db: Session, user: User, data: SubmissionWrite,
                    submission_id: int | None = None, *, content: bytes | None = None) -> SubmissionRead:
    if user.role != "student":
        raise forbidden()
    assignment = get_assignment(db, user, data.assignment_id)
    submission = (Submission(assignment_id=data.assignment_id, student_id=user.id)
                  if submission_id is None else get_submission(db, user, submission_id, lock=True))
    if submission.assignment_id != data.assignment_id:
        raise HTTPException(409, "Нельзя перенести работу в другое задание.")
    if submission_id is not None and db.scalar(
        select(submission_has_reviews()).where(Submission.id == submission_id)
    ):
        raise HTTPException(409, "Нельзя заменить файл, пока по работе есть назначенные рецензии.")
    attachment = db.get(SubmissionFile, submission_id) if submission_id is not None else None
    if attachment and content is None:
        raise HTTPException(409, "Для замены необходимо загрузить новый файл.")
    submission.file_name = data.file_name
    submission.submitted_at = datetime.now(UTC)
    db.add(submission)
    if content is not None:
        if attachment:
            attachment.content = content
        else:
            db.add(SubmissionFile(submission=submission, content=content))
    _commit(db)
    return _submission_response(submission, False, content is not None, assignment.submission_deadline, user.username)


def restore_submission_file(db: Session, user: User, submission_id: int,
                            data: SubmissionWrite, content: bytes) -> SubmissionRead:
    if user.role != "student":
        raise forbidden()
    submission = get_submission(db, user, submission_id, lock=True)
    if submission.assignment_id != data.assignment_id or submission.file_name != data.file_name:
        raise HTTPException(422, "Прикрепите исходный файл с тем же именем.")
    if db.get(SubmissionFile, submission_id) is not None:
        raise HTTPException(409, "Файл уже прикреплён.")
    reviews = db.scalars(select(Review.reviewed_at).where(Review.submission_id == submission_id)
                         .order_by(Review.id).with_for_update())
    if any(reviewed_at is not None for reviewed_at in reviews):
        raise HTTPException(409, "К этой работе уже отправлен отзыв. Восстановление файла недоступно.")
    db.add(SubmissionFile(submission=submission, content=content))
    _commit(db)
    return read_submission(db, user, submission_id)


def download_submission(db: Session, user: User, submission_id: int) -> tuple[str, bytes]:
    allowed = _visible_submissions(user)
    if user.role == "student":
        assigned = select(Review.id).where(Review.submission_id == Submission.id, Review.reviewer_id == user.id).exists()
        allowed = or_(allowed, assigned)
    row = db.execute(select(Submission.file_name, SubmissionFile.content).select_from(Submission)
                     .join(Assignment, Assignment.id == Submission.assignment_id)
                     .join(SubmissionFile, SubmissionFile.submission_id == Submission.id)
                     .where(Submission.id == submission_id, allowed)).one_or_none()
    if row is None:
        raise HTTPException(404, "Файл не найден или недоступен.")
    return row.file_name, row.content


def delete_submission(db: Session, user: User, submission_id: int) -> None:
    if user.role != "student":
        raise forbidden()
    db.delete(get_submission(db, user, submission_id, lock=True))
    _commit(db)


# Рецензии

def _review_query(user: User):
    query = select(Review, Submission, Assignment, _submission_has_file()).select_from(Review).join(
        Submission, Review.submission_id == Submission.id,
    ).join(Assignment, Submission.assignment_id == Assignment.id)
    if user.role == "teacher":
        return query.where(Assignment.teacher_id == user.id)
    return query.where(or_(
        Review.reviewer_id == user.id,
        and_(Submission.student_id == user.id, Review.reviewed_at.is_not(None)),
    ))


def review_response(db: Session, user: User, review: Review, submission: Submission,
                    assignment: Assignment, has_file: bool) -> ReviewRead:
    author_name = reviewer_name = None
    if user.role == "teacher":
        author = db.get(User, submission.student_id) if submission.student_id is not None else None
        reviewer = db.get(User, review.reviewer_id) if review.reviewer_id is not None else None
        author_name = author.username if author else None
        reviewer_name = reviewer.username if reviewer else None
    return ReviewRead(
        id=review.id, submission_id=submission.id, assignment_id=assignment.id,
        file_name=submission.file_name, completed=review.completed, reviewed_at=review.reviewed_at,
        has_file=has_file, is_late=submission.submitted_at > assignment.submission_deadline,
        total_score=review.total_score, assigned_to_me=review.reviewer_id == user.id,
        received_by_me=submission.student_id == user.id, author_name=author_name,
        reviewer_name=reviewer_name, strengths=review.strengths, remarks=review.remarks,
        recommendations=review.recommendations, completeness_score=review.completeness_score,
        correctness_score=review.correctness_score, usability_score=review.usability_score,
    )


def list_reviews(db: Session, user: User, submission_id: int | None) -> list[ReviewRead]:
    query = _review_query(user)
    if submission_id is not None:
        query = query.where(Review.submission_id == submission_id)
    return [review_response(db, user, *row) for row in db.execute(query.order_by(Review.id))]


def _review_row(db: Session, user: User, review_id: int, *, lock: bool = False):
    query = _review_query(user).where(Review.id == review_id)
    row = db.execute(query.with_for_update(of=Review) if lock else query).one_or_none()
    if row is None:
        raise HTTPException(404, "Рецензия не найдена.")
    return row


def get_review(db: Session, user: User, review_id: int) -> ReviewRead:
    return review_response(db, user, *_review_row(db, user, review_id))


def create_review(db: Session, user: User, data: ReviewCreate) -> ReviewRead:
    if user.role != "teacher":
        raise forbidden()
    submission = get_submission(db, user, data.submission_id, lock=True)
    assignment = db.get(Assignment, submission.assignment_id)
    reviewer = find_user(db, data.reviewer_username)
    if reviewer is None or not reviewer.active or reviewer.role != "student" or reviewer.study_group != assignment.study_group:
        raise HTTPException(422, "Выберите студента из группы задания.")
    if reviewer.id == submission.student_id:
        raise HTTPException(422, "Нельзя назначить студенту проверку собственной работы.")
    review = Review(submission_id=submission.id, reviewer_id=reviewer.id,
                    reviewer_code=f"student-{reviewer.id}")
    db.add(review)
    _commit(db)
    return get_review(db, user, review.id)


def update_review(db: Session, user: User, review_id: int, data: ReviewFeedback) -> ReviewRead:
    if user.role != "student":
        raise forbidden()
    review, submission, assignment, has_file = _review_row(db, user, review_id, lock=True)
    if review.reviewer_id != user.id:
        raise forbidden()
    if review.completed:
        raise HTTPException(409, "Эта рецензия уже отправлена.")
    review.strengths = data.strengths
    review.remarks = data.remarks
    review.recommendations = data.recommendations
    review.completeness_score = data.completeness_score
    review.correctness_score = data.correctness_score
    review.usability_score = data.usability_score
    review.reviewed_at = datetime.now(UTC)
    _commit(db)
    return review_response(db, user, review, submission, assignment, has_file)


def delete_review(db: Session, user: User, review_id: int) -> None:
    if user.role != "teacher":
        raise forbidden()
    _, submission, _, _ = _review_row(db, user, review_id)
    get_submission(db, user, submission.id, lock=True)
    review, _, _, _ = _review_row(db, user, review_id, lock=True)
    if review.completed:
        raise HTTPException(409, "Нельзя снять назначение после отправки рецензии.")
    db.delete(review)
    _commit(db)
