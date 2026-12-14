/**
 * Server-only HTTP client for the Celestara backend.
 *
 * Imported only from Server Functions (`app/actions.ts`), never from a
 * Client Component. Keeping the fetch server-side means the browser never
 * talks to FastAPI directly - no CORS configuration needed on the backend,
 * and `BACKEND_URL` (unlike `NEXT_PUBLIC_*` variables) is never bundled into
 * client JavaScript, so nothing here specifies the backend's location either.
 */

import "server-only";

import { headers as requestHeaders } from "next/headers";

import type {
  AiChatResponse,
  AiSystem,
  ApiErrorResponse,
  AuthTokenResponse,
  BirthData,
  BirthProfileResponse,
  ConversationDetail,
  ConversationSummary,
  CompareChartResponse,
  ExplanationDepth,
  ExploreSystem,
  JournalEntry,
  JournalEntryListResponse,
  MemoryItem,
  MemoryKind,
  PlanetExploration,
  PatternsResponse,
  PreferencesResponse,
  ReadingFocus,
  ReadingPeriod,
  ReadingResponse,
  TransitReportResponse,
  UserResponse,
  VedicChartResponse,
  VimshottariResponse,
  WesternChartResponse,
  TransitSnapshotResponse,
} from "./types";

const DEFAULT_BACKEND_URL = "http://127.0.0.1:8000";

function backendUrl(): string {
  return process.env.BACKEND_URL ?? DEFAULT_BACKEND_URL;
}

/** Raised for both validation failures (422) and calculation errors (4xx/5xx)
 * the backend reports - callers show `message` as-is, per `app/api/errors.py`'s
 * guarantee that it is always safe to display. */
export class BackendError extends Error {
  readonly code: string;
  readonly fieldErrors: ApiErrorResponse["field_errors"];

  constructor(body: ApiErrorResponse) {
    super(body.message);
    this.code = body.code;
    this.fieldErrors = body.field_errors;
  }
}

async function request(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<Response> {
  const { token, headers, ...rest } = init;

  const response = await fetch(`${backendUrl()}${path}`, {
    ...rest,
    headers: {
      ...(rest.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    // Chart calculation is deterministic per input (engineering spec §10),
    // but "no store" keeps this route trivially correct while the caching
    // story for authenticated, per-user data is worked out; correctness
    // over speed matches the project's own stated priority order.
    cache: "no-store",
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as ApiErrorResponse | null;
    // Not our error shape (a proxy page, an older backend's {"detail": ...}): a plain Error,
    // which callers already treat as "something went wrong", not a crash in their catch.
    if (typeof errorBody?.code !== "string") throw new Error(`Backend answered ${response.status}`);
    throw new BackendError(errorBody);
  }

  return response;
}

async function post<T>(
  path: string,
  body: unknown,
  token?: string,
  headers?: Record<string, string>,
): Promise<T> {
  const response = await request(path, {
    method: "POST",
    body: JSON.stringify(body),
    token,
    headers,
  });
  return response.json() as Promise<T>;
}

async function put<T>(path: string, body: unknown, token?: string): Promise<T> {
  const response = await request(path, {
    method: "PUT",
    body: JSON.stringify(body),
    token,
  });
  return response.json() as Promise<T>;
}

/** The sky right now, in the sidereal zodiac, with the ayanamsa that turns it
 * into the tropical one. Public and personal-data-free. */
export async function getCurrentSky(): Promise<TransitSnapshotResponse> {
  const response = await request("/api/v1/transits", { method: "GET" });
  return (await response.json()) as TransitSnapshotResponse;
}

export async function calculateVedicChart(
  birth: BirthData,
): Promise<VedicChartResponse> {
  return post<VedicChartResponse>("/api/v1/charts/vedic", { birth });
}

export async function calculateWesternChart(
  birth: BirthData,
): Promise<WesternChartResponse> {
  return post<WesternChartResponse>("/api/v1/charts/western", { birth });
}

export async function calculateComparison(
  birth: BirthData,
): Promise<CompareChartResponse> {
  return post<CompareChartResponse>("/api/v1/charts/compare", { birth });
}

export async function calculateVimshottariDasha(
  birth: BirthData,
): Promise<VimshottariResponse> {
  return post<VimshottariResponse>("/api/v1/dashas/vimshottari", { birth });
}

export async function calculateTransitReport(
  birth: BirthData,
): Promise<TransitReportResponse> {
  return post<TransitReportResponse>("/api/v1/transits/vedic", { birth });
}

export async function registerUser(
  email: string,
  password: string,
): Promise<UserResponse> {
  return post<UserResponse>("/api/v1/auth/register", { email, password });
}

export async function loginUser(
  email: string,
  password: string,
): Promise<AuthTokenResponse> {
  return post<AuthTokenResponse>("/api/v1/auth/login", { email, password });
}

/** Asks for a password reset link. The backend answers the same whether or not the email has an
 * account, so neither does this. */
export async function requestPasswordReset(email: string): Promise<void> {
  await request("/api/v1/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
}

/** Sets a new password from a reset link's token (a 204 with no body). Throws a `BackendError`
 * with code `INVALID_RESET_TOKEN` when the link is unknown, used or expired. */
export async function resetPassword(token: string, password: string): Promise<void> {
  await request("/api/v1/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) });
}

/** No request body and a 204 response - doesn't go through `post()`, which
 * always sends a JSON body and expects one back. */
export async function logoutSession(token: string): Promise<void> {
  await request("/api/v1/auth/logout", { method: "POST", token });
}

/** `null` means "nothing saved yet" (the backend's 404), not an error -
 * product spec §8's "absence is a valid state, not a failure" applies here
 * just as it does to an unknown birth time. */
export async function getProfile(
  token: string,
): Promise<BirthProfileResponse | null> {
  try {
    const response = await request("/api/v1/profile", { method: "GET", token });
    return (await response.json()) as BirthProfileResponse;
  } catch (error) {
    if (error instanceof BackendError && error.code === "NOT_FOUND") {
      return null;
    }
    throw error;
  }
}

export async function saveProfile(
  token: string,
  birth: BirthData,
): Promise<BirthProfileResponse> {
  const response = await request("/api/v1/profile", {
    method: "PUT",
    body: JSON.stringify({ birth }),
    token,
  });
  return response.json() as Promise<BirthProfileResponse>;
}

export async function listJournalEntries(token: string): Promise<JournalEntry[]> {
  const response = await request("/api/v1/journal", { method: "GET", token });
  const body = (await response.json()) as JournalEntryListResponse;
  return body.entries;
}

export async function createJournalEntry(
  token: string,
  title: string,
  body: string,
): Promise<JournalEntry> {
  return post<JournalEntry>("/api/v1/journal", { title, body }, token);
}

export async function updateJournalEntry(
  token: string,
  id: number,
  title: string,
  body: string,
): Promise<JournalEntry> {
  return put<JournalEntry>(`/api/v1/journal/${id}`, { title, body }, token);
}

/** 204 response, no body - doesn't go through `post()`/`put()`, which both
 * expect a JSON body back. */
export async function deleteJournalEntry(
  token: string,
  id: number,
): Promise<void> {
  await request(`/api/v1/journal/${id}`, { method: "DELETE", token });
}

/**
 * Tells the backend which end user an AI request is for, so its per-client
 * rate limit counts people separately. Without this, every user of this
 * site reaches the backend from this server's one address and shares a
 * single allowance.
 *
 * Opt-in (`FORWARD_CLIENT_IP=true`), and only correct behind exactly one
 * trusted proxy that appends the real client address to `X-Forwarded-For`:
 * the header is passed through untouched, and the backend (with
 * `RATE_LIMIT_TRUST_FORWARDED_FOR=true`) reads its last entry. With no
 * proxy in front, a caller could send any value, so it stays off.
 */
async function clientForwardingHeaders(): Promise<Record<string, string>> {
  if (process.env.FORWARD_CLIENT_IP?.toLowerCase() !== "true") {
    return {};
  }
  const forwarded = (await requestHeaders()).get("x-forwarded-for");
  return forwarded ? { "X-Forwarded-For": forwarded } : {};
}

/** The AI endpoints work without an account. With a token the backend also
 * uses the user's saved preferences and memories and saves the conversation. */
export interface AiCallOptions {
  depth?: ExplanationDepth;
  token?: string;
}

/** No auth required - product spec §28: the AI Guide, like chart
 * calculation, is explorable without an account. */
export async function askAiGuide(
  birth: BirthData,
  system: AiSystem,
  question: string,
  options: AiCallOptions & { conversationId?: number } = {},
): Promise<AiChatResponse> {
  return post<AiChatResponse>(
    "/api/v1/ai/chat",
    {
      birth,
      system,
      question,
      ...(options.depth ? { depth: options.depth } : {}),
      ...(options.conversationId
        ? { conversation_id: options.conversationId }
        : {}),
    },
    options.token,
    await clientForwardingHeaders(),
  );
}

/** No auth required, same as `askAiGuide` - and always grounded in today's
 * transits, recalculated on every call (product spec §13: never a static
 * template). Weekly and monthly also look ahead for the changes that fall in
 * the period. `focus` narrows any of them to a life area. */
export async function getReading(
  birth: BirthData,
  period: ReadingPeriod,
  focus?: ReadingFocus,
  options: AiCallOptions = {},
): Promise<ReadingResponse> {
  return post<ReadingResponse>(
    `/api/v1/readings/${period}`,
    {
      birth,
      ...(focus ? { topic: focus } : {}),
      ...(options.depth ? { depth: options.depth } : {}),
    },
    options.token,
    await clientForwardingHeaders(),
  );
}

/** The birth-chart reading: natal chart only, no transits. */
export async function getBirthChartReading(
  birth: BirthData,
  options: AiCallOptions = {},
): Promise<ReadingResponse> {
  return post<ReadingResponse>(
    "/api/v1/readings/topic/birth_chart",
    { birth, ...(options.depth ? { depth: options.depth } : {}) },
    options.token,
    await clientForwardingHeaders(),
  );
}

// --- Account data ---------------------------------------------------------------

export async function getPreferences(token: string): Promise<PreferencesResponse> {
  const response = await request("/api/v1/preferences", { method: "GET", token });
  return (await response.json()) as PreferencesResponse;
}

export async function getPatterns(token: string): Promise<PatternsResponse> {
  const response = await request("/api/v1/patterns", { method: "GET", token });
  return (await response.json()) as PatternsResponse;
}

export async function savePreferences(
  token: string,
  preferences: PreferencesResponse,
): Promise<PreferencesResponse> {
  return put<PreferencesResponse>("/api/v1/preferences", preferences, token);
}

export async function listMemories(token: string): Promise<MemoryItem[]> {
  const response = await request("/api/v1/memory", { method: "GET", token });
  return ((await response.json()) as { memories: MemoryItem[] }).memories;
}

export async function addMemory(
  token: string,
  kind: MemoryKind,
  content: string,
): Promise<MemoryItem> {
  return post<MemoryItem>("/api/v1/memory", { kind, content }, token);
}

export async function deleteMemory(token: string, id: number): Promise<void> {
  await request(`/api/v1/memory/${id}`, { method: "DELETE", token });
}

export async function deleteAllMemories(token: string): Promise<void> {
  await request("/api/v1/memory", { method: "DELETE", token });
}

export async function listConversations(
  token: string,
): Promise<ConversationSummary[]> {
  const response = await request("/api/v1/conversations", { method: "GET", token });
  return ((await response.json()) as { conversations: ConversationSummary[] })
    .conversations;
}

/** `null` for a conversation that does not exist or is not this user's. */
export async function getConversation(
  token: string,
  id: number,
): Promise<ConversationDetail | null> {
  try {
    const response = await request(`/api/v1/conversations/${id}`, {
      method: "GET",
      token,
    });
    return (await response.json()) as ConversationDetail;
  } catch (error) {
    if (error instanceof BackendError && error.code === "NOT_FOUND") {
      return null;
    }
    throw error;
  }
}

export async function deleteConversation(token: string, id: number): Promise<void> {
  await request(`/api/v1/conversations/${id}`, { method: "DELETE", token });
}

export async function deleteAllConversations(token: string): Promise<void> {
  await request("/api/v1/conversations", { method: "DELETE", token });
}

/** Permanently deletes the account and everything saved under it. */
export async function deleteAccountData(token: string): Promise<void> {
  await request("/api/v1/account/data", { method: "DELETE", token });
}

export async function explorePlanet(
  birth: BirthData,
  system: ExploreSystem,
  body: string,
): Promise<PlanetExploration> {
  return post<PlanetExploration>("/api/v1/explore/planet", { birth, system, body });
}
