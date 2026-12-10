"use client";

import Link from "next/link";
import { useActionState, useId } from "react";

import { resetPasswordAction, type AuthFormState } from "@/app/auth-actions";
import { MIN_PASSWORD_LENGTH } from "@/lib/account";

const IDLE: AuthFormState = { status: "idle" };

/** Chooses a new password from the token in the emailed link. */
export function ResetPasswordForm({ token }: { token: string }) {
  const ids = useId();
  const [state, dispatch, pending] = useActionState(resetPasswordAction, IDLE);
  const fields = state.status === "error" ? state.fieldErrors : {};
  const generalError = state.status === "error" && Object.keys(fields).length === 0 ? state.message : "";

  if (state.status === "success") {
    return (
      <div className="ac-card" role="status">
        <p className="ac-lede" style={{ marginTop: 0 }}>Your password is changed. Log in with the new one.</p>
        <Link className="ac-go" href="/profile" style={{ marginTop: 14, textDecoration: "none" }}>Log in</Link>
      </div>
    );
  }

  return (
    <form className="ac-card" action={dispatch} noValidate aria-label="Choose a new password">
      <input type="hidden" name="token" value={token} />
      <div className="ac-fld" style={{ marginTop: 0 }}>
        <label htmlFor={`${ids}-pw`}>New password</label>
        <div className="ac-inp">
          <input
            id={`${ids}-pw`}
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
            aria-invalid={Boolean(fields["password"])}
            aria-describedby={`${ids}-pw-err`}
          />
        </div>
        <p className="ac-err" id={`${ids}-pw-err`} role="alert">{fields["password"] ?? ""}</p>
      </div>
      <div className="ac-fld" style={{ marginTop: 2 }}>
        <label htmlFor={`${ids}-cf`}>Repeat it</label>
        <div className="ac-inp">
          <input
            id={`${ids}-cf`}
            name="confirm"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(fields["confirm"])}
            aria-describedby={`${ids}-cf-err`}
          />
        </div>
        <p className="ac-err" id={`${ids}-cf-err`} role="alert">{fields["confirm"] ?? ""}</p>
      </div>
      <button className="ac-go" type="submit" disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : "Change password"}
      </button>
      {generalError && (
        <p className="ac-err" role="alert" style={{ marginTop: 12 }}>
          {generalError} <Link href="/forgot-password">Ask for a new link</Link>
        </p>
      )}
    </form>
  );
}
