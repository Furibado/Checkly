from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .database import DatabaseSession, settings
from .models import AuthSession, User
from .schemas import MAX_ID, Credentials, Registration

REFRESH_COOKIE = "checkly_refresh"
ALGORITHM = "HS256"
ISSUER = "checkly"
password_hash = PasswordHash.recommended()
dummy_hash = password_hash.hash(token_urlsafe(32))
bearer = HTTPBearer(auto_error=False)


def unauthenticated() -> HTTPException:
    return HTTPException(401, "Войдите в Checkly.", headers={"WWW-Authenticate": "Bearer"})


def forbidden() -> HTTPException:
    return HTTPException(403, "У вас нет доступа к этой операции.")


def register_user(db: Session, data: Registration) -> User:
    user = User(username=data.username, password_hash=password_hash.hash(data.password),
                role=data.role, study_group=data.study_group)
    db.add(user)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        if error.orig.diag.constraint_name not in {"users_username_key", "ux_users_username_lower"}:
            raise
        raise HTTPException(409, "Этот логин уже занят.") from error
    return user


def find_user(db: Session, username: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.username) == username.lower()))


def authenticate(db: Session, data: Credentials) -> User:
    user = find_user(db, data.username)
    valid = password_hash.verify(data.password, user.password_hash if user else dummy_hash)
    if not valid or user is None or not user.active:
        raise HTTPException(401, "Неверный логин или пароль.")
    return user


def refresh_digest(token: str) -> str:
    return sha256(token.encode()).hexdigest()


def create_session(db: Session, user: User) -> tuple[AuthSession, str]:
    token = token_urlsafe(32)
    session = AuthSession(user_id=user.id, refresh_hash=refresh_digest(token),
                          expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_days))
    db.add(session)
    db.commit()
    return session, token


def find_session(db: Session, refresh_token: str | None) -> AuthSession | None:
    if not refresh_token:
        return None
    return db.scalar(select(AuthSession).join(User).where(
        AuthSession.refresh_hash == refresh_digest(refresh_token),
        AuthSession.revoked_at.is_(None),
        AuthSession.expires_at > datetime.now(UTC),
        User.active,
    ).with_for_update(of=AuthSession))


def access_token(session: AuthSession) -> str:
    now = datetime.now(UTC)
    return jwt.encode({
        "sub": str(session.user_id),
        "sid": session.id,
        "jti": token_urlsafe(16),
        "iat": now,
        "exp": min(now + timedelta(minutes=settings.access_token_minutes), session.expires_at),
        "iss": ISSUER,
    }, settings.jwt_secret.get_secret_value(), algorithm=ALGORITHM)


def get_current_user(
    db: DatabaseSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    if credentials is None:
        raise unauthenticated()
    try:
        claims = jwt.decode(credentials.credentials, settings.jwt_secret.get_secret_value(),
                            algorithms=[ALGORITHM], issuer=ISSUER,
                            options={"require": ["sub", "sid", "iat", "exp", "iss"]})
        user_id = int(claims["sub"])
        session_id = claims["sid"]
        if not 1 <= user_id <= MAX_ID or type(session_id) is not int or not 1 <= session_id <= MAX_ID:
            raise ValueError("Invalid session identifiers")
    except (jwt.InvalidTokenError, ValueError) as error:
        raise unauthenticated() from error

    user = db.scalar(select(User).join(AuthSession).where(
        AuthSession.id == session_id,
        AuthSession.revoked_at.is_(None),
        AuthSession.expires_at > datetime.now(UTC),
        User.id == user_id,
        User.active,
    ))
    if user is None:
        raise unauthenticated()
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
