"use client";

import Link from "next/link";
import { useActionState, useId } from "react";

import { forgotPasswordAction, type AuthFormState } from "@/app/auth-actions";

const IDLE: AuthFormState = { status: "idle" };

/** Asks for the email and requests a reset link. After it is sent the form is replaced by a plain
 * message that reads the same whether or not the email has an account. */
export function ForgotPasswordForm() {
  const ids = useId();
  const [state, dispatch, pending] = useActionState(forgotPasswordAction, IDLE);
  const emailError = state.status === "error" ? (state.fieldErrors["email"] ?? "") : "";

  if (state.status === "success") {
    return (
      <div className="ac-card" role="status">
        <p className="ac-lede" style={{ marginTop: 0 }}>
          If that email has an account, a reset link is on its way. It works once and expires in an hour.
        </p>
        <p className="ac-fine">
          Nothing arrived? Check spam, or <Link href="/forgot-password">try again</Link>. <Link href="/profile">Back to log in</Link>
        </p>
      </div>
    );
  }

  return (
    <form className="ac-card" action={dispatch} noValidate aria-label="Reset your password">
      <div className="ac-fld" style={{ marginTop: 0 }}>
        <label htmlFor={`${ids}-email`}>Email</label>
        <div className="ac-inp">
          <input
            id={`${ids}-email`}
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(emailError)}
            aria-describedby={`${ids}-email-err`}
          />
        </div>
        <p className="ac-err" id={`${ids}-email-err`} role="alert">{emailError}</p>
      </div>
      <button className="ac-go" type="submit" disabled={pending} aria-busy={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </button>
      {state.status === "error" && !emailError && (
        <p className="ac-err" role="alert" style={{ marginTop: 12 }}>{state.message}</p>
      )}
      <p className="ac-fine"><Link href="/profile">Back to log in</Link></p>
    </form>
  );
}
