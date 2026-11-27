from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Cookie, Request, Response

from .. import auth
from ..auth import CurrentUser
from ..database import DatabaseSession, settings
from ..schemas import AccessToken, Credentials, Registration, UserRead

router = APIRouter(prefix="/auth", tags=["Аутентификация"])
RefreshCookie = Annotated[str | None, Cookie(alias=auth.REFRESH_COOKIE)]
COOKIE_PATH = "/api/auth"


def require_same_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if origin is not None and origin != f"{request.url.scheme}://{request.url.netloc}":
        raise auth.forbidden()


@router.post("/register", response_model=UserRead, status_code=201)
def register(data: Registration, db: DatabaseSession, request: Request):
    require_same_origin(request)
    return auth.register_user(db, data)


@router.post("/login", response_model=AccessToken)
def login(data: Credentials, db: DatabaseSession, request: Request, response: Response):
    require_same_origin(request)
    user = auth.authenticate(db, data)
    previous = auth.find_session(db, request.cookies.get(auth.REFRESH_COOKIE))
    if previous is not None:
        previous.revoked_at = datetime.now(UTC)
    session, refresh_token = auth.create_session(db, user)
    response.set_cookie(auth.REFRESH_COOKIE, refresh_token, path=COOKIE_PATH,
                        max_age=settings.refresh_token_days * 86400, httponly=True,
                        secure=settings.secure_cookie, samesite="strict")
    response.headers["Cache-Control"] = "no-store"
    return AccessToken(access_token=auth.access_token(session))


@router.post("/refresh", response_model=AccessToken)
def refresh(db: DatabaseSession, request: Request, response: Response, token: RefreshCookie = None):
    require_same_origin(request)
    session = auth.find_session(db, token)
    if session is None:
        raise auth.unauthenticated()
    response.headers["Cache-Control"] = "no-store"
    return AccessToken(access_token=auth.access_token(session))


@router.post("/logout", status_code=204)
def logout(db: DatabaseSession, request: Request, response: Response, token: RefreshCookie = None):
    require_same_origin(request)
    session = auth.find_session(db, token)
    if session is not None:
        session.revoked_at = datetime.now(UTC)
        db.commit()
    response.delete_cookie(auth.REFRESH_COOKIE, path=COOKIE_PATH, httponly=True,
                           secure=settings.secure_cookie, samesite="strict")


@router.get("/me", response_model=UserRead)
def me(user: CurrentUser):
    return user
