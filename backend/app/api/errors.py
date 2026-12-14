"""Typed API errors.

Engineering spec §29 requires errors to be distinguishable rather than a
generic 500, so the frontend can show a human-readable explanation and the AI
layer can tell "this could not be calculated" apart from "this is unknown".

Spec §22 also requires that internal detail never leak to the client. So each
handler decides deliberately whether its message is one we authored (safe to
show) or an internal string that must be replaced with a generic one and only
logged.
"""

from __future__ import annotations

import logging
import uuid
from enum import Enum

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.core.rate_limit import RateLimitedError
from app.domain.birth_data import InvalidBirthDataError
from app.services.ai.service import AIProviderError
from app.services.astrology.common.ephemeris import EphemerisError
from app.services.astrology.vedic.dasha import DashaUnavailableError
from app.services.auth.service import (
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    InvalidResetTokenError,
    InvalidSessionError,
)
from app.services.conversations.service import ConversationNotFoundError
from app.services.exploration.service import UnknownBodyError
from app.services.journal.service import JournalEntryNotFoundError
from app.services.memory.service import MemoryLimitError, MemoryNotFoundError
from app.services.profile.service import ProfileNotFoundError

logger = logging.getLogger("celestara.api")


class ErrorCode(str, Enum):
    """The error vocabulary from engineering spec §29."""

    INVALID_BIRTH_DATA = "INVALID_BIRTH_DATA"
    UNKNOWN_BIRTH_TIME = "UNKNOWN_BIRTH_TIME"
    CALCULATION_ERROR = "CALCULATION_ERROR"
    UNSUPPORTED_CONFIGURATION = "UNSUPPORTED_CONFIGURATION"
    INTERNAL_ERROR = "INTERNAL_ERROR"

    EMAIL_ALREADY_REGISTERED = "EMAIL_ALREADY_REGISTERED"
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    INVALID_RESET_TOKEN = "INVALID_RESET_TOKEN"
    AUTH_REQUIRED = "AUTH_REQUIRED"
    NOT_FOUND = "NOT_FOUND"
    AI_UNAVAILABLE = "AI_UNAVAILABLE"
    RATE_LIMITED = "RATE_LIMITED"
    LIMIT_REACHED = "LIMIT_REACHED"


class ErrorResponse(BaseModel):
    """Every failure returns this shape."""

    code: ErrorCode
    message: str
    """Safe to display to a user as-is."""

    field_errors: tuple[dict[str, str], ...] = ()
    """Per-field problems, when the failure was request validation."""

    request_id: str
    """Correlates this response with server logs (engineering spec §32)."""


def _request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "unknown")


def _response(
    request: Request,
    status_code: int,
    code: ErrorCode,
    message: str,
    field_errors: tuple[dict[str, str], ...] = (),
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body = ErrorResponse(
        code=code,
        message=message,
        field_errors=field_errors,
        request_id=_request_id(request),
    )
    return JSONResponse(
        status_code=status_code,
        content=body.model_dump(mode="json"),
        headers=headers,
    )


def register_error_handlers(app: FastAPI) -> None:
    """Attach handlers that turn exceptions into typed responses."""

    @app.exception_handler(RequestValidationError)
    async def _validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        """Pydantic rejected the request body.

        Field paths and messages are echoed back because they describe the
        caller's own input, not our internals.
        """
        field_errors = tuple(
            {
                "field": ".".join(str(part) for part in error["loc"][1:]),
                "message": error["msg"],
            }
            for error in exc.errors()
        )
        return _response(
            request,
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            ErrorCode.INVALID_BIRTH_DATA,
            "The birth data could not be accepted. See field_errors.",
            field_errors,
        )

    @app.exception_handler(InvalidBirthDataError)
    async def _invalid_birth_data(
        request: Request, exc: InvalidBirthDataError
    ) -> JSONResponse:
        """Data was well-formed but not resolvable, e.g. an unknown timezone.

        These messages are authored in the domain layer specifically to be
        shown to a user, so they pass through.
        """
        return _response(
            request,
            status.HTTP_400_BAD_REQUEST,
            ErrorCode.INVALID_BIRTH_DATA,
            str(exc),
        )

    @app.exception_handler(DashaUnavailableError)
    async def _dasha_unavailable(
        request: Request, exc: DashaUnavailableError
    ) -> JSONResponse:
        """The birth data is valid, but this output needs a birth time.

        Distinct from INVALID_BIRTH_DATA: nothing is wrong with the request.
        An unknown birth time is a supported state, it simply cannot seed a
        Dasha timeline. The message explains why rather than just refusing, so
        the UI can tell the user what would be needed.
        """
        return _response(
            request,
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            ErrorCode.UNKNOWN_BIRTH_TIME,
            str(exc),
        )

    @app.exception_handler(EphemerisError)
    async def _ephemeris_error(
        request: Request, exc: EphemerisError
    ) -> JSONResponse:
        """The calculation engine could not satisfy the request.

        The message is deliberately *not* forwarded: engine errors can contain
        filesystem paths and configuration detail. It is logged with the
        request id instead, so support can correlate without the client ever
        seeing infrastructure internals.
        """
        logger.error(
            "ephemeris failure [request_id=%s]: %s", _request_id(request), exc
        )
        return _response(
            request,
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            ErrorCode.CALCULATION_ERROR,
            "The chart could not be calculated. This has been logged; please "
            "try again or contact support with the request id.",
        )

    @app.exception_handler(EmailAlreadyRegisteredError)
    async def _email_already_registered(
        request: Request, exc: EmailAlreadyRegisteredError
    ) -> JSONResponse:
        return _response(
            request,
            status.HTTP_409_CONFLICT,
            ErrorCode.EMAIL_ALREADY_REGISTERED,
            "An account with this email already exists.",
        )

    @app.exception_handler(InvalidCredentialsError)
    async def _invalid_credentials(
        request: Request, exc: InvalidCredentialsError
    ) -> JSONResponse:
        return _response(
            request,
            status.HTTP_401_UNAUTHORIZED,
            ErrorCode.INVALID_CREDENTIALS,
            "Email or password is incorrect.",
        )

    @app.exception_handler(InvalidResetTokenError)
    async def _invalid_reset_token(
        request: Request, exc: InvalidResetTokenError
    ) -> JSONResponse:
        return _response(
            request,
            status.HTTP_400_BAD_REQUEST,
            ErrorCode.INVALID_RESET_TOKEN,
            "This reset link is invalid or has expired. Ask for a new one.",
        )

    @app.exception_handler(InvalidSessionError)
    async def _invalid_session(
        request: Request, exc: InvalidSessionError
    ) -> JSONResponse:
        return _response(
            request,
            status.HTTP_401_UNAUTHORIZED,
            ErrorCode.AUTH_REQUIRED,
            "Authentication is required, or the session has expired.",
        )

    @app.exception_handler(ProfileNotFoundError)
    async def _profile_not_found(
        request: Request, exc: ProfileNotFoundError
    ) -> JSONResponse:
        return _response(
            request,
            status.HTTP_404_NOT_FOUND,
            ErrorCode.NOT_FOUND,
            "No birth profile has been saved yet.",
        )

    @app.exception_handler(JournalEntryNotFoundError)
    async def _journal_entry_not_found(
        request: Request, exc: JournalEntryNotFoundError
    ) -> JSONResponse:
        return _response(
            request,
            status.HTTP_404_NOT_FOUND,
            ErrorCode.NOT_FOUND,
            "No journal entry with this id was found.",
        )

    @app.exception_handler(UnknownBodyError)
    async def _unknown_body(request: Request, exc: UnknownBodyError) -> JSONResponse:
        return _response(
            request,
            status.HTTP_404_NOT_FOUND,
            ErrorCode.NOT_FOUND,
            "This chart has no planet by that name.",
        )

    @app.exception_handler(MemoryNotFoundError)
    async def _memory_not_found(
        request: Request, exc: MemoryNotFoundError
    ) -> JSONResponse:
        return _response(
            request,
            status.HTTP_404_NOT_FOUND,
            ErrorCode.NOT_FOUND,
            "No memory with this id was found.",
        )

    @app.exception_handler(ConversationNotFoundError)
    async def _conversation_not_found(
        request: Request, exc: ConversationNotFoundError
    ) -> JSONResponse:
        return _response(
            request,
            status.HTTP_404_NOT_FOUND,
            ErrorCode.NOT_FOUND,
            "No conversation with this id was found.",
        )

    @app.exception_handler(MemoryLimitError)
    async def _memory_limit(request: Request, exc: MemoryLimitError) -> JSONResponse:
        return _response(
            request,
            status.HTTP_409_CONFLICT,
            ErrorCode.LIMIT_REACHED,
            "You can keep up to 50 memories. Delete one to add another.",
        )

    @app.exception_handler(RateLimitedError)
    async def _rate_limited(
        request: Request, exc: RateLimitedError
    ) -> JSONResponse:
        """The caller has spent its AI allowance for now.

        The wait is part of the message (safe to show, and it is the one
        thing a person can act on) and also sent as `Retry-After`, which is
        what a well-behaved client keys off.
        """
        seconds = exc.retry_after_seconds
        return _response(
            request,
            status.HTTP_429_TOO_MANY_REQUESTS,
            ErrorCode.RATE_LIMITED,
            f"Too many requests. Please wait {seconds} second"
            f"{'' if seconds == 1 else 's'} and try again.",
            headers={"Retry-After": str(seconds)},
        )

    @app.exception_handler(AIProviderError)
    async def _ai_unavailable(
        request: Request, exc: AIProviderError
    ) -> JSONResponse:
        """The AI provider itself failed - rate limited, unreachable, or
        erroring. Never forwarded: could contain provider-internal detail
        (engineering spec §33), logged instead for someone to investigate.
        """
        logger.error("AI provider failure [request_id=%s]: %s", _request_id(request), exc)
        return _response(
            request,
            status.HTTP_503_SERVICE_UNAVAILABLE,
            ErrorCode.AI_UNAVAILABLE,
            "The AI guide isn't answering right now. Please try again shortly.",
        )

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        """Last resort: never let a stack trace reach the client."""
        logger.exception(
            "unhandled failure [request_id=%s]", _request_id(request)
        )
        return _response(
            request,
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            ErrorCode.INTERNAL_ERROR,
            "Something went wrong. This has been logged.",
        )


def new_request_id() -> str:
    return uuid.uuid4().hex


_EXAMPLE_REQUEST_ID = "7f3c1e9a4b2d4f8e9a1c2b3d4e5f6a7b"


def _example(
    code: ErrorCode,
    message: str,
    field_errors: tuple[dict[str, str], ...] = (),
) -> dict[str, object]:
    return {
        "code": code.value,
        "message": message,
        "field_errors": list(field_errors),
        "request_id": _EXAMPLE_REQUEST_ID,
    }


def error_response(
    description: str,
    code: ErrorCode,
    message: str,
    field_errors: tuple[dict[str, str], ...] = (),
) -> dict[str, object]:
    """Build an OpenAPI response entry with a realistic example.

    Without an explicit example, Swagger UI renders `ErrorResponse` by taking
    the *first* member of the `ErrorCode` enum for every status, so a 500 gets
    documented as INVALID_BIRTH_DATA. Supplying the example per status makes
    the docs page match what the endpoint actually returns.
    """
    return {
        "model": ErrorResponse,
        "description": description,
        "content": {
            "application/json": {"example": _example(code, message, field_errors)}
        },
    }


#: Error responses shared by any endpoint that accepts birth data.
BIRTH_DATA_ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    400: error_response(
        "Birth data was well-formed but could not be resolved",
        ErrorCode.INVALID_BIRTH_DATA,
        "unknown timezone 'Mars/Olympus_Mons'",
    ),
    422: error_response(
        "Birth data was rejected by validation",
        ErrorCode.INVALID_BIRTH_DATA,
        "The birth data could not be accepted. See field_errors.",
        (
            {
                "field": "birth.latitude",
                "message": "Input should be less than or equal to 90",
            },
        ),
    ),
    500: error_response(
        "The chart could not be calculated",
        ErrorCode.CALCULATION_ERROR,
        "The chart could not be calculated. This has been logged; please try "
        "again or contact support with the request id.",
    ),
}

#: Error responses for endpoints that additionally require a birth time.
DASHA_ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    **BIRTH_DATA_ERROR_RESPONSES,
    422: error_response(
        "Birth data was rejected, or is valid but lacks a birth time",
        ErrorCode.UNKNOWN_BIRTH_TIME,
        "The Vimshottari timeline is seeded from the Moon's nakshatra, which "
        "cannot be determined without a birth time.",
    ),
}

#: Every authenticated endpoint can fail this way if the bearer token is
#: missing, unknown, or expired.
AUTH_REQUIRED_RESPONSES: dict[int | str, dict[str, object]] = {
    401: error_response(
        "Authentication is required, or the session has expired",
        ErrorCode.AUTH_REQUIRED,
        "Authentication is required, or the session has expired.",
    ),
}

REGISTER_ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    409: error_response(
        "The email is already registered",
        ErrorCode.EMAIL_ALREADY_REGISTERED,
        "An account with this email already exists.",
    ),
}

LOGIN_ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    401: error_response(
        "Email or password did not match",
        ErrorCode.INVALID_CREDENTIALS,
        "Email or password is incorrect.",
    ),
}

RESET_PASSWORD_ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    400: error_response(
        "The reset link is invalid, used or expired",
        ErrorCode.INVALID_RESET_TOKEN,
        "This reset link is invalid or has expired. Ask for a new one.",
    ),
}

#: An authenticated request for a resource that does not exist, or exists
#: but is owned by someone else - the two are indistinguishable by design.
NOT_FOUND_RESPONSES: dict[int | str, dict[str, object]] = {
    **AUTH_REQUIRED_RESPONSES,
    404: error_response(
        "No matching resource was found",
        ErrorCode.NOT_FOUND,
        "No journal entry with this id was found.",
    ),
}

EXPLORE_ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    **BIRTH_DATA_ERROR_RESPONSES,
    404: error_response(
        "The chart has no planet by that name",
        ErrorCode.NOT_FOUND,
        "This chart has no planet by that name.",
    ),
}

MEMORY_ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    **AUTH_REQUIRED_RESPONSES,
    404: error_response(
        "No matching memory was found",
        ErrorCode.NOT_FOUND,
        "No memory with this id was found.",
    ),
    409: error_response(
        "The user already keeps the maximum number of memories",
        ErrorCode.LIMIT_REACHED,
        "You can keep up to 50 memories. Delete one to add another.",
    ),
}

CONVERSATION_ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    **AUTH_REQUIRED_RESPONSES,
    404: error_response(
        "No matching conversation was found",
        ErrorCode.NOT_FOUND,
        "No conversation with this id was found.",
    ),
}

AI_CHAT_ERROR_RESPONSES: dict[int | str, dict[str, object]] = {
    **BIRTH_DATA_ERROR_RESPONSES,
    429: error_response(
        "This client has used its AI allowance for the current minute",
        ErrorCode.RATE_LIMITED,
        "Too many requests. Please wait 12 seconds and try again.",
    ),
    503: error_response(
        "The AI provider could not be reached",
        ErrorCode.AI_UNAVAILABLE,
        "The AI guide isn't answering right now. Please try again shortly.",
    ),
}
