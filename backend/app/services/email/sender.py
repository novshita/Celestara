"""Sending the app's few transactional emails (today: the password reset link).

If `SMTP_HOST` is set the message goes out over SMTP (`SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD`, `SMTP_FROM`; STARTTLS unless `SMTP_STARTTLS=false`). If it is not
set, as on a developer's machine, nothing is sent and the message is written to
the server log instead, so the link can be copied from there. That is the only
difference between the two, and it is what makes "forgot password" usable before
any mail provider exists.
"""

from __future__ import annotations

import logging
import os
import smtplib
import ssl
from email.message import EmailMessage

logger = logging.getLogger("celestara.email")


def send_email(to: str, subject: str, body: str) -> None:
    host = os.getenv("SMTP_HOST", "").strip()
    if not host:
        logger.warning("SMTP_HOST is not set: email to %s not sent. Subject: %s\n%s", to, subject, body)
        return

    message = EmailMessage()
    message["From"] = os.getenv("SMTP_FROM", "Celestara <no-reply@celestara.local>")
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)

    port = int(os.getenv("SMTP_PORT", "587"))
    with smtplib.SMTP(host, port, timeout=15) as smtp:
        if os.getenv("SMTP_STARTTLS", "true").strip().lower() not in {"0", "false", "no"}:
            smtp.starttls(context=ssl.create_default_context())
        user = os.getenv("SMTP_USER", "")
        if user:
            smtp.login(user, os.getenv("SMTP_PASSWORD", ""))
        smtp.send_message(message)
