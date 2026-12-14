"""Registration, login and logout."""

from __future__ import annotations

import logging
import os
from urllib.parse import quote

from fastapi import APIRouter, BackgroundTasks, Request, status

from app.api.deps import CurrentToken, DbSession
from app.api.errors import (
    AUTH_REQUIRED_RESPONSES,
    LOGIN_ERROR_RESPONSES,
    REGISTER_ERROR_RESPONSES,
    RESET_PASSWORD_ERROR_RESPONSES,
)
from app.api.schemas import (
    AuthTokenResponse,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserResponse,
)
from app.core.rate_limit import RateLimitedError, _client_key, ai_rate_limiter
from app.services.auth.service import (
    RESET_TOKEN_TTL_MINUTES,
    authenticate_user,
    create_session,
    finish_password_reset,
    register_user,
    revoke_session,
    start_password_reset,
)
from app.services.email.sender import send_email

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an account",
    responses=REGISTER_ERROR_RESPONSES,
)
def register(request: RegisterRequest, db: DbSession) -> UserResponse:
    """Create an account. Does not log the user in - call `/auth/login` next.

    Kept as two steps rather than returning a token here too: it keeps this
    endpoint's only job "does this email exist now", which is what a
    duplicate-email 409 needs to be checking.
    """
    user = register_user(db, request.email, request.password)
    return UserResponse.model_validate(user)


@router.post(
    "/login",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Exchange credentials for a session token",
    responses=LOGIN_ERROR_RESPONSES,
)
def login(request: LoginRequest, db: DbSession) -> AuthTokenResponse:
    """Return a bearer token. Send it back as `Authorization: Bearer <token>`
    on every authenticated request."""
    user = authenticate_user(db, request.email, request.password)
    token = create_session(db, user)
    return AuthTokenResponse(access_token=token)


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke the current session",
    responses=AUTH_REQUIRED_RESPONSES,
)
def logout(token: CurrentToken, db: DbSession) -> None:
    """Delete the session so the token can never be used again.

    Not idempotent-safe in the usual REST sense on purpose: an already-
    invalid token still requires a valid `Authorization` header to reach
    this handler at all, so there is no unauthenticated variant to worry
    about accepting twice.
    """
    revoke_session(db, token)


#: How many reset emails one caller may ask for, and over how long.
_RESET_REQUESTS_PER_HOUR = 5


def _reset_link(token: str) -> str:
    base = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")
    return f"{base}/reset-password?token={quote(token)}"


def _send_reset_email(email: str, token: str) -> None:
    try:
        send_email(
            email,
            "Reset your Celestara password",
            "Someone asked to reset the password for this Celestara account.\n\n"
            f"Choose a new password here (the link works once, for {RESET_TOKEN_TTL_MINUTES} minutes):\n"
            f"{_reset_link(token)}\n\n"
            "If you did not ask for this, you can ignore this email: your password has not changed.\n",
        )
    except Exception:  # a mail outage must not show up as an error to the caller
        logging.getLogger("celestara.email").exception("could not send the reset email")


@router.post(
    "/forgot-password",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Email a password reset link",
)
def forgot_password(
    request: ForgotPasswordRequest,
    http_request: Request,
    background: BackgroundTasks,
    db: DbSession,
) -> dict[str, str]:
    """Always answers the same way, whether or not the email has an account, so it
    cannot be used to find out who is registered. If it does, a one-time link is
    emailed (or, with no mail server set up, written to the server log)."""
    retry_after = ai_rate_limiter.check(
        f"reset:{_client_key(http_request)}", _RESET_REQUESTS_PER_HOUR, 3600
    )
    if retry_after is not None:
        raise RateLimitedError(max(1, int(retry_after)))

    started = start_password_reset(db, request.email)
    if started is not None:
        background.add_task(_send_reset_email, request.email, started[1])
    return {"message": "If that email has an account, a reset link is on its way."}


@router.post(
    "/reset-password",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Choose a new password with a reset token",
    responses=RESET_PASSWORD_ERROR_RESPONSES,
)
def reset_password(request: ResetPasswordRequest, db: DbSession) -> None:
    """Set a new password and end every session of that account. The token works once."""
    finish_password_reset(db, request.token, request.password)
