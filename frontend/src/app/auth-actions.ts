"use server";

import { refresh } from "next/cache";

import {
  BackendError,
  loginUser,
  logoutSession,
  registerUser,
  requestPasswordReset,
  resetPassword,
} from "@/lib/backend";
import { MIN_PASSWORD_LENGTH } from "@/lib/account";
import { clearSession, getSessionToken, setSession } from "@/lib/session";

export type AuthFormState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors: Record<string, string> }
  | { status: "success" };

function credentials(formData: FormData): { email: string; password: string } {
  return {
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  };
}

function toErrorState(error: unknown, fallback: string): AuthFormState {
  if (error instanceof BackendError) {
    const fieldErrors = Object.fromEntries(
      error.fieldErrors.map((entry) => [entry.field, entry.message]),
    );
    return { status: "error", message: error.message, fieldErrors };
  }
  console.error(fallback, error);
  return { status: "error", message: fallback, fieldErrors: {} };
}

/**
 * Registers the account, then logs it in immediately. Two backend calls -
 * `/auth/register` deliberately returns no token (see its docstring: it
 * keeps that endpoint's only job "does this email exist now") - but there
 * is no reason to make a brand-new user submit a second form to use the
 * account they just created.
 */
export async function registerAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const { email, password } = credentials(formData);

  try {
    await registerUser(email, password);
    const { access_token } = await loginUser(email, password);
    await setSession(access_token, email);
  } catch (error) {
    return toErrorState(error, "Could not create the account. Please try again.");
  }

  // No refresh() here: the sign-in page plays the door opening first, then refreshes itself.
  return { status: "success" };
}

export async function loginAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const { email, password } = credentials(formData);

  try {
    const { access_token } = await loginUser(email, password);
    await setSession(access_token, email);
  } catch (error) {
    return toErrorState(error, "Could not log in. Please try again.");
  }

  // No refresh() here: the sign-in page plays the door opening first, then refreshes itself.
  return { status: "success" };
}

/**
 * Bound directly to a `<form action={logoutAction}>` with no fields, so it
 * still receives a `FormData` argument per React's Server Function
 * convention - just one with nothing in it.
 */
export async function logoutAction(_formData: FormData): Promise<void> {
  const token = await getSessionToken();

  if (token) {
    // Best-effort: if the token is already invalid or the backend is
    // briefly unreachable, the user still gets logged out locally - an
    // already-useless session failing to revoke cleanly is not worth
    // blocking on.
    try {
      await logoutSession(token);
    } catch (error) {
      console.error("logout revocation failed", error);
    }
  }

  await clearSession();
  refresh();
}

/** "Forgot password": asks for a reset link. Always reads as success once the request was made,
 * because the backend does not say whether the email has an account. */
export async function forgotPasswordAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Enter the email you signed up with.", fieldErrors: { email: "Enter the email you signed up with." } };
  }
  try {
    await requestPasswordReset(email);
  } catch (error) {
    return toErrorState(error, "Could not send the link. Please try again.");
  }
  return { status: "success" };
}

/** Chooses a new password from a reset link. The backend ends every session on success, so the
 * browser's own sign-in is cleared too and the person logs in again with the new password. */
export async function resetPasswordAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < MIN_PASSWORD_LENGTH) {
    const message = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    return { status: "error", message, fieldErrors: { password: message } };
  }
  if (password !== confirm) {
    return { status: "error", message: "The two passwords do not match.", fieldErrors: { confirm: "The two passwords do not match." } };
  }
  try {
    await resetPassword(token, password);
  } catch (error) {
    return toErrorState(error, "Could not change the password. Please try again.");
  }
  await clearSession();
  return { status: "success" };
}
