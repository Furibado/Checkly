from typing import Annotated

from fastapi import APIRouter, Query

from .. import crud
from ..auth import CurrentUser
from ..database import DatabaseSession
from ..schemas import MAX_ID, RecordId, SubmissionRead, SubmissionWrite

router = APIRouter(prefix="/submissions", tags=["Сданные работы"])


@router.post("", response_model=SubmissionRead, status_code=201)
def create_submission(data: SubmissionWrite, db: DatabaseSession, user: CurrentUser):
    return crud.save_submission(db, user, data)


@router.get("", response_model=list[SubmissionRead])
def list_submissions(
    db: DatabaseSession, user: CurrentUser,
    assignment_id: Annotated[int | None, Query(gt=0, le=MAX_ID)] = None,
):
    return crud.list_submissions(db, user, assignment_id)


@router.get("/{submission_id}", response_model=SubmissionRead)
def get_submission(submission_id: RecordId, db: DatabaseSession, user: CurrentUser):
    return crud.get_submission(db, user, submission_id)


@router.put("/{submission_id}", response_model=SubmissionRead)
def update_submission(
    submission_id: RecordId, data: SubmissionWrite,
    db: DatabaseSession, user: CurrentUser,
):
    return crud.save_submission(db, user, data, submission_id)


@router.delete("/{submission_id}", status_code=204)
def delete_submission(submission_id: RecordId, db: DatabaseSession, user: CurrentUser) -> None:
    crud.delete_submission(db, user, submission_id)
