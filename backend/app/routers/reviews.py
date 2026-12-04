from typing import Annotated

from fastapi import APIRouter, Query

from .. import crud, distribution
from ..auth import CurrentUser
from ..database import DatabaseSession
from ..schemas import MAX_ID, DistributionPreview, RecordId, ReviewRead, ReviewCreate, ReviewDistribution, ReviewFeedback

router = APIRouter(prefix="/reviews", tags=["Рецензии"])


@router.post("", response_model=ReviewRead, status_code=201)
def create_review(data: ReviewCreate, db: DatabaseSession, user: CurrentUser):
    return crud.create_review(db, user, data)


@router.get("", response_model=list[ReviewRead])
def list_reviews(
    db: DatabaseSession, user: CurrentUser,
    submission_id: Annotated[int | None, Query(gt=0, le=MAX_ID)] = None,
):
    return crud.list_reviews(db, user, submission_id)


@router.post("/distribution/preview", response_model=list[ReviewCreate])
def preview_distribution(data: DistributionPreview, db: DatabaseSession, user: CurrentUser):
    return distribution.preview(db, user, data)


@router.post("/distribution", response_model=list[ReviewRead], status_code=201)
def confirm_distribution(data: ReviewDistribution, db: DatabaseSession, user: CurrentUser):
    return distribution.confirm(db, user, data)


@router.get("/{review_id}", response_model=ReviewRead)
def get_review(review_id: RecordId, db: DatabaseSession, user: CurrentUser):
    return crud.get_review(db, user, review_id)


@router.put("/{review_id}", response_model=ReviewRead)
def update_review(
    review_id: RecordId, data: ReviewFeedback,
    db: DatabaseSession, user: CurrentUser,
):
    return crud.update_review(db, user, review_id, data)


@router.delete("/{review_id}", status_code=204)
def delete_review(review_id: RecordId, db: DatabaseSession, user: CurrentUser) -> None:
    crud.delete_review(db, user, review_id)
