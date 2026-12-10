"""Registration, login and logout."""

from __future__ import annotations

REGISTER_URL = "/api/v1/auth/register"
LOGIN_URL = "/api/v1/auth/login"
LOGOUT_URL = "/api/v1/auth/logout"

CREDENTIALS = {"email": "astronaut@example.com", "password": "correct horse battery"}


def _register(client, credentials: dict = None) -> dict:
    response = client.post(REGISTER_URL, json=credentials or CREDENTIALS)
    assert response.status_code == 201, response.text
    return response.json()


def _login(client, credentials: dict = None) -> str:
    response = client.post(LOGIN_URL, json=credentials or CREDENTIALS)
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


# --- Registration -----------------------------------------------------------


def test_registering_creates_an_account(client):
    user = _register(client)

    assert user["email"] == CREDENTIALS["email"]
    assert "id" in user
    assert "password" not in user
    assert "password_hash" not in user


def test_duplicate_email_is_rejected(client):
    _register(client)
    response = client.post(REGISTER_URL, json=CREDENTIALS)

    assert response.status_code == 409
    assert response.json()["code"] == "EMAIL_ALREADY_REGISTERED"


def test_short_password_is_rejected(client):
    response = client.post(
        REGISTER_URL, json={"email": "a@example.com", "password": "short"}
    )

    assert response.status_code == 422


def test_invalid_email_is_rejected(client):
    response = client.post(
        REGISTER_URL, json={"email": "not-an-email", "password": "long enough pw"}
    )

    assert response.status_code == 422


# --- Login --------------------------------------------------------------


def test_login_returns_a_bearer_token(client):
    _register(client)
    response = client.post(LOGIN_URL, json=CREDENTIALS)

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert len(body["access_token"]) > 20


def test_wrong_password_is_rejected(client):
    _register(client)
    response = client.post(
        LOGIN_URL, json={**CREDENTIALS, "password": "wrong password entirely"}
    )

    assert response.status_code == 401
    assert response.json()["code"] == "INVALID_CREDENTIALS"


def test_unknown_email_gives_the_same_error_as_wrong_password(client):
    """Guards against using this endpoint to discover registered emails."""
    response = client.post(
        LOGIN_URL, json={"email": "nobody@example.com", "password": "whatever12345"}
    )

    assert response.status_code == 401
    assert response.json()["code"] == "INVALID_CREDENTIALS"


# --- Logout ---------------------------------------------------------------


def test_logout_revokes_the_token(client):
    _register(client)
    token = _login(client)
    headers = {"Authorization": f"Bearer {token}"}

    assert client.post(LOGOUT_URL, headers=headers).status_code == 204

    # The same token no longer authenticates anything.
    response = client.get("/api/v1/profile", headers=headers)
    assert response.status_code == 401
    assert response.json()["code"] == "AUTH_REQUIRED"


def test_missing_token_is_rejected(client):
    response = client.post(LOGOUT_URL)

    assert response.status_code == 401
    assert response.json()["code"] == "AUTH_REQUIRED"


def test_endpoints_are_documented(client):
    schema = client.get("/openapi.json").json()

    assert REGISTER_URL in schema["paths"]
    assert LOGIN_URL in schema["paths"]
    assert LOGOUT_URL in schema["paths"]


# --- Forgot password --------------------------------------------------------

FORGOT_URL = "/api/v1/auth/forgot-password"
RESET_URL = "/api/v1/auth/reset-password"


def _reset_token(client, monkeypatch) -> str:
    """Ask for a reset link and capture the token from the email that would be sent."""
    sent: list[str] = []
    monkeypatch.setattr(
        "app.api.routes.auth.send_email", lambda to, subject, body: sent.append(body)
    )
    response = client.post(FORGOT_URL, json={"email": CREDENTIALS["email"]})
    assert response.status_code == 202, response.text
    assert len(sent) == 1
    return sent[0].split("token=")[1].split()[0]


def test_forgot_password_answers_the_same_for_unknown_emails(client, monkeypatch):
    sent: list[str] = []
    monkeypatch.setattr(
        "app.api.routes.auth.send_email", lambda to, subject, body: sent.append(body)
    )
    _register(client)

    known = client.post(FORGOT_URL, json={"email": CREDENTIALS["email"]})
    unknown = client.post(FORGOT_URL, json={"email": "nobody@example.com"})

    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json()
    assert len(sent) == 1  # only the real account got an email


def test_reset_link_sets_a_new_password_and_ends_old_sessions(client, monkeypatch):
    _register(client)
    old_session = _login(client)
    token = _reset_token(client, monkeypatch)

    response = client.post(RESET_URL, json={"token": token, "password": "a brand new password"})
    assert response.status_code == 204

    # the old password no longer works, the new one does
    assert client.post(LOGIN_URL, json=CREDENTIALS).status_code == 401
    new = {**CREDENTIALS, "password": "a brand new password"}
    assert client.post(LOGIN_URL, json=new).status_code == 200
    # a session from before the reset is ended
    me = client.get("/api/v1/profile", headers={"Authorization": f"Bearer {old_session}"})
    assert me.status_code == 401


def test_reset_link_works_only_once(client, monkeypatch):
    _register(client)
    token = _reset_token(client, monkeypatch)
    body = {"token": token, "password": "a brand new password"}

    assert client.post(RESET_URL, json=body).status_code == 204
    again = client.post(RESET_URL, json=body)
    assert again.status_code == 400
    assert again.json()["code"] == "INVALID_RESET_TOKEN"


def test_a_newer_link_replaces_the_older_one(client, monkeypatch):
    _register(client)
    first = _reset_token(client, monkeypatch)
    second = _reset_token(client, monkeypatch)

    body = {"password": "a brand new password"}
    assert client.post(RESET_URL, json={"token": first, **body}).status_code == 400
    assert client.post(RESET_URL, json={"token": second, **body}).status_code == 204


def test_an_expired_link_is_rejected(client, monkeypatch):
    _register(client)
    token = _reset_token(client, monkeypatch)
    from datetime import timedelta

    from app.core import timeutil
    from app.services.auth import service

    real_now = timeutil.utc_now()
    monkeypatch.setattr(service, "utc_now", lambda: real_now + timedelta(hours=2))

    response = client.post(RESET_URL, json={"token": token, "password": "a brand new password"})
    assert response.status_code == 400


def test_a_made_up_token_and_a_short_new_password_are_rejected(client):
    _register(client)
    bad = client.post(RESET_URL, json={"token": "x" * 40, "password": "a brand new password"})
    assert bad.status_code == 400

    short = client.post(RESET_URL, json={"token": "x" * 40, "password": "short"})
    assert short.status_code == 422


def test_asking_for_too_many_reset_links_is_limited(client, monkeypatch):
    monkeypatch.setattr("app.api.routes.auth.send_email", lambda to, subject, body: None)
    codes = [client.post(FORGOT_URL, json={"email": "a@example.com"}).status_code for _ in range(7)]
    assert codes[:5] == [202] * 5
    assert codes[5] == 429
