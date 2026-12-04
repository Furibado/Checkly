from fastapi import APIRouter

from .. import crud
from ..auth import CurrentUser
from ..database import DatabaseSession
from ..schemas import AssignmentRead, AssignmentWrite, RecordId, StudentRosterEntry

router = APIRouter(prefix="/assignments", tags=["Задания"])


@router.post("", response_model=AssignmentRead, status_code=201)
def create_assignment(data: AssignmentWrite, db: DatabaseSession, user: CurrentUser):
    return crud.save_assignment(db, user, data)


@router.get("", response_model=list[AssignmentRead])
def list_assignments(db: DatabaseSession, user: CurrentUser):
    return crud.list_assignments(db, user)


@router.get("/roster", response_model=list[StudentRosterEntry])
def list_roster(db: DatabaseSession, user: CurrentUser):
    return crud.list_roster(db, user)


@router.get("/{assignment_id}", response_model=AssignmentRead)
def get_assignment(assignment_id: RecordId, db: DatabaseSession, user: CurrentUser):
    return crud.get_assignment(db, user, assignment_id)


@router.put("/{assignment_id}", response_model=AssignmentRead)
def update_assignment(assignment_id: RecordId, data: AssignmentWrite, db: DatabaseSession, user: CurrentUser):
    return crud.save_assignment(db, user, data, assignment_id)


@router.delete("/{assignment_id}", status_code=204)
def delete_assignment(assignment_id: RecordId, db: DatabaseSession, user: CurrentUser) -> None:
    crud.delete_assignment(db, user, assignment_id)
