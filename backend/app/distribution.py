from collections import Counter, defaultdict
from dataclasses import dataclass
from random import shuffle

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import crud
from .auth import forbidden
from .models import Assignment, Review, Submission, SubmissionFile, User
from .schemas import DistributionPreview, ReviewCreate, ReviewDistribution, ReviewRead


@dataclass
class Distribution:
    assignment: Assignment
    submissions: dict[int, Submission]
    students: dict[str, User]
    assigned: dict[int, set[int]]
    load: Counter[int]


def _distribution(db: Session, teacher: User, data: DistributionPreview, *, lock: bool = False) -> Distribution:
    if teacher.role != "teacher":
        raise forbidden()
    assignment = crud.get_assignment(db, teacher, data.assignment_id, lock=lock)
    query = select(Submission).where(
        Submission.assignment_id == assignment.id, Submission.id.in_(data.submission_ids),
    ).order_by(Submission.id)
    if lock:
        query = query.with_for_update()
    submissions = {item.id: item for item in db.scalars(query)}
    if submissions.keys() != set(data.submission_ids):
        raise HTTPException(404, "Некоторые выбранные работы недоступны в этом задании.")
    students = {user.username.lower(): user for user in crud.group_students(db, assignment.study_group)}
    assigned: dict[int, set[int]] = defaultdict(set)
    load: Counter[int] = Counter()
    for submission_id, reviewer_id in db.execute(
        select(Review.submission_id, Review.reviewer_id).join(Submission)
        .where(Submission.assignment_id == assignment.id, Review.reviewer_id.is_not(None)),
    ):
        assigned[submission_id].add(reviewer_id)
        load[reviewer_id] += 1
    return Distribution(assignment, submissions, students, assigned, load)


def preview(db: Session, teacher: User, data: DistributionPreview) -> list[ReviewCreate]:
    context = _distribution(db, teacher, data)
    submissions = list(context.submissions.values())
    shuffle(submissions)
    result: list[ReviewCreate] = []
    for submission in submissions:
        current = context.assigned[submission.id]
        needed = max(0, data.reviewers_per_work - len(current))
        candidates = [student for student in context.students.values()
                      if student.id != submission.student_id and student.id not in current]
        if needed > len(candidates):
            raise HTTPException(
                409, f"Для работы №{submission.id} не хватает рецензентов из этой группы. Уменьшите число рецензентов.",
            )
        shuffle(candidates)
        candidates.sort(key=lambda student: context.load[student.id])
        for student in candidates[:needed]:
            context.load[student.id] += 1
            result.append(ReviewCreate(submission_id=submission.id, reviewer_username=student.username))
    return sorted(result, key=lambda row: row.submission_id)


def confirm(db: Session, teacher: User, data: ReviewDistribution) -> list[ReviewRead]:
    context = _distribution(db, teacher, data, lock=True)
    additions: Counter[int] = Counter()
    reviews: list[Review] = []
    for item in data.assignments:
        submission = context.submissions.get(item.submission_id)
        student = context.students.get(item.reviewer_username.lower())
        if submission is None or student is None or student.id == submission.student_id:
            raise HTTPException(422, "Выберите другого студента из группы задания.")
        current = context.assigned[submission.id]
        if student.id in current:
            raise HTTPException(409, "Распределение изменилось. Обновите предварительный просмотр.")
        current.add(student.id)
        additions[submission.id] += 1
        reviews.append(Review(submission_id=submission.id, reviewer_id=student.id,
                              reviewer_code=f"student-{student.id}"))
    for submission_id in context.submissions:
        previous = len(context.assigned[submission_id]) - additions[submission_id]
        if additions[submission_id] != max(0, data.reviewers_per_work - previous):
            raise HTTPException(409, "Число назначений изменилось. Обновите предварительный просмотр.")
    db.add_all(reviews)
    db.flush()
    attachments = set(db.scalars(select(SubmissionFile.submission_id)
                                 .where(SubmissionFile.submission_id.in_(context.submissions))))
    result = [crud.review_response(db, teacher, review, context.submissions[review.submission_id],
                                   context.assignment, review.submission_id in attachments)
              for review in reviews]
    db.commit()
    return result
