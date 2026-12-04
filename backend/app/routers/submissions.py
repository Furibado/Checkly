from io import BytesIO
from typing import Annotated
from urllib.parse import quote
from zipfile import is_zipfile

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response

from .. import crud
from ..auth import CurrentUser, forbidden
from ..database import DatabaseSession
from ..schemas import MAX_ID, RecordId, SubmissionRead, SubmissionWrite

router = APIRouter(prefix="/submissions", tags=["Сданные работы"])
MAX_FILE_BYTES = 25 * 1024 * 1024
UploadMetadata = Annotated[SubmissionWrite, Query()]


async def read_upload(request: Request, user: CurrentUser, data: UploadMetadata) -> bytes:
    if user.role != "student":
        raise forbidden()
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_FILE_BYTES:
            raise HTTPException(413, "Файл должен быть не больше 25 МБ.")
        content.extend(chunk)
    if data.file_name.lower().endswith(".pdf"):
        valid = content.startswith(b"%PDF-")
    else:
        valid = is_zipfile(BytesIO(content))
    if not valid:
        raise HTTPException(422, "Выбранный файл не является PDF или ZIP.")
    return bytes(content)


UploadContent = Annotated[bytes, Depends(read_upload)]


@router.post("/upload", response_model=SubmissionRead, status_code=201)
def upload_submission(data: UploadMetadata, content: UploadContent, db: DatabaseSession, user: CurrentUser):
    return crud.save_submission(db, user, data, content=content)


@router.put("/{submission_id}/file", response_model=SubmissionRead)
def replace_file(submission_id: RecordId, data: UploadMetadata, content: UploadContent,
                 db: DatabaseSession, user: CurrentUser):
    return crud.save_submission(db, user, data, submission_id, content=content)


@router.put("/{submission_id}/file/restore", response_model=SubmissionRead)
def restore_file(submission_id: RecordId, data: UploadMetadata, content: UploadContent,
                 db: DatabaseSession, user: CurrentUser):
    return crud.restore_submission_file(db, user, submission_id, data, content)


@router.get("/{submission_id}/file")
def download_file(submission_id: RecordId, db: DatabaseSession, user: CurrentUser):
    name, content = crud.download_submission(db, user, submission_id)
    media_type = "application/pdf" if name.lower().endswith(".pdf") else "application/zip"
    return Response(content, media_type=media_type, headers={
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(name, safe='')}",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
    })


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
    return crud.read_submission(db, user, submission_id)


@router.put("/{submission_id}", response_model=SubmissionRead)
def update_submission(
    submission_id: RecordId, data: SubmissionWrite,
    db: DatabaseSession, user: CurrentUser,
):
    return crud.save_submission(db, user, data, submission_id)


@router.delete("/{submission_id}", status_code=204)
def delete_submission(submission_id: RecordId, db: DatabaseSession, user: CurrentUser) -> None:
    crud.delete_submission(db, user, submission_id)
