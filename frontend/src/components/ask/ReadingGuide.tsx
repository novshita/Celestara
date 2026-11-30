"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";

import { askAiGuideAction, type AiChatFormState } from "@/app/ai-actions";
import { requestReadingAction, type ReadingFormState } from "@/app/reading-actions";
import { AiThinking } from "@/components/AiThinking";
import { AnswerFactorsPanel } from "@/components/AnswerFactorsPanel";
import type { SavedStatus } from "@/components/chart/ChartWorkspace";
import { SERVER_FIELD, chartErrors, type ChartErrors, type ChartField, type TimeConfidenceChoice } from "@/lib/chartValidation";
import { drawNebula } from "@/lib/nebula";
import {
  EYE_EMBLEM,
  GUIDE_STAR,
  INK_DIVIDER,
  SUN_EMBLEM,
  constellationsMarkup,
  cornerCurlMarkup,
  heroArtMarkup,
} from "@/lib/readingArt";
import type { BirthData, ReadingFocus, ReadingKind } from "@/lib/types";

import "./ask.css";

type Mode = "reading" | "guide";
type DepthChoice = "" | "beginner" | "technical";

const IDLE_READING: ReadingFormState = { status: "idle" };
const IDLE_GUIDE: AiChatFormState = { status: "idle" };

const HERO = heroArtMarkup();
const CONSTELLATIONS = constellationsMarkup();
const CURL = cornerCurlMarkup();

const PERIODS: { value: ReadingKind; label: string; help: string }[] = [
  { value: "daily", label: "Today", help: "Reads today’s transits against your natal chart." },
  { value: "weekly", label: "This week", help: "Looks ahead at the changes that actually fall in this week." },
  { value: "monthly", label: "This month", help: "Looks ahead at the changes that actually fall in this month." },
  { value: "birth_chart", label: "Birth chart", help: "Uses your natal chart alone, with no transits." },
];

const FOCI: { value: "" | ReadingFocus; label: string }[] = [
  { value: "", label: "General" },
  { value: "career", label: "Career" },
  { value: "love", label: "Love" },
  { value: "relationships", label: "Relationships" },
  { value: "growth", label: "Growth" },
];

const SYSTEMS = [
  { value: "vedic", label: "Vedic (Rashi / D1)" },
  { value: "western", label: "Western (Tropical)" },
  { value: "compare", label: "Compare both" },
] as const;

const SUGGESTIONS = [
  "What does my Moon’s nakshatra suggest about my temperament?",
  "What is Saturn doing in my chart right now?",
  "How do my Vedic and Western charts differ?",
];

const CONFIDENCE: { value: TimeConfidenceChoice; label: string }[] = [
  { value: "EXACT", label: "Exact - I know the time" },
  { value: "ESTIMATED", label: "Approximate - within an hour or so" },
  { value: "UNKNOWN", label: "Unknown - I do not know the time" },
];

const KIND_LABEL: Record<ReadingKind, string> = { daily: "Today", weekly: "This week", monthly: "This month", birth_chart: "Birth chart" };

const formatMoment = (iso: string): string =>
  new Date(iso).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

interface Fields {
  date: string;
  time: string;
  confidence: TimeConfidenceChoice;
  latitude: string;
  longitude: string;
  timezone: string;
}

const fieldsFrom = (b?: BirthData): Fields => ({
  date: b?.birth_date ?? "",
  time: b?.birth_time?.slice(0, 5) ?? "",
  confidence: b?.time_confidence ?? "EXACT",
  latitude: b ? String(b.latitude) : "",
  longitude: b ? String(b.longitude) : "",
  timezone: b?.timezone_name ?? "",
});

const BIRTH_INPUT: Record<ChartField, string> = { date: "birth_date", time: "birth_time", latitude: "latitude", longitude: "longitude" };
const FIELD_ORDER: ChartField[] = ["date", "time", "latitude", "longitude"];

/**
 * The "Your reading and the Guide" section of Home (design/Celestara Reading and Guide.html): one
 * choice between a Reading and the AI Guide, one shared set of birth details, one calm form. The
 * two ways to ask live in one `<form>` and only the chosen one's fields are sent (the other
 * panel is a disabled fieldset), so the birth details are typed once and used by both. Nothing is
 * sent until the visitor presses the button, and what they typed stays in the form afterwards.
 */
export function ReadingGuide({
  defaults,
  saved,
  initialMode = "reading",
  initialKind,
  initialFocus,
  initialDepth,
  initialQuestion = "",
  children,
}: {
  defaults?: BirthData;
  saved: SavedStatus;
  initialMode?: Mode;
  /** Chosen on Home's "Read the sky" door; the visitor can still change them. */
  initialKind?: ReadingKind;
  initialFocus?: "" | ReadingFocus;
  initialDepth?: DepthChoice;
  initialQuestion?: string;
  /** A quiet note shown above the two ways to ask (the recurring themes), or nothing. */
  children?: React.ReactNode;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [fields, setFields] = useState<Fields>(() => fieldsFrom(defaults));
  const [filled, setFilled] = useState<"saved" | "cleared" | null>(defaults ? "saved" : null);
  const [local, setLocal] = useState<ChartErrors>({});
  const [kind, setKind] = useState<ReadingKind>(initialKind ?? "daily");
  const [question, setQuestion] = useState(initialQuestion);
  const [questionError, setQuestionError] = useState("");
  const neb = useRef<HTMLCanvasElement>(null);
  const questionBox = useRef<HTMLTextAreaElement>(null);
  const tabs = { reading: useRef<HTMLButtonElement>(null), guide: useRef<HTMLButtonElement>(null) };

  const [reading, runReading, readingPending] = useActionState(requestReadingAction, IDLE_READING);
  const [guide, runGuide, guidePending] = useActionState(askAiGuideAction, IDLE_GUIDE);
  const pending = mode === "reading" ? readingPending : guidePending;

  // The answered question is emptied; a failed one stays, so it can be sent again
  const [seenGuide, setSeenGuide] = useState(guide);
  if (guide !== seenGuide) {
    setSeenGuide(guide);
    if (guide.status === "success") setQuestion("");
  }
  // A saved answer names the conversation the next question continues; "Start a new one" just
  // stops sending that id, and the state dismissed is remembered so the next answer starts afresh
  const [dismissed, setDismissed] = useState<typeof guide | null>(null);
  const conversationId = guide.status === "success" && guide !== dismissed ? guide.conversationId : null;

  // The nebula behind the heading is drawn once, after the first paint
  useEffect(() => {
    const canvas = neb.current;
    if (!canvas) return;
    const timer = window.setTimeout(() => drawNebula(canvas), 40);
    return () => window.clearTimeout(timer);
  }, []);

  // `#ask` and `#reading` (the Home doors, the header's AI Guide link) open the matching panel
  useEffect(() => {
    const open = () => {
      const target = window.location.hash === "#ask" ? "guide" : window.location.hash === "#reading" ? "reading" : null;
      if (!target) return;
      setMode(target);
      requestAnimationFrame(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView());
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  const serverErrors: ChartErrors = {};
  const active = mode === "reading" ? reading : guide;
  if (active.status === "error") {
    for (const [key, message] of Object.entries(active.fieldErrors)) {
      const field = SERVER_FIELD[key];
      if (field) serverErrors[field] = message;
    }
  }
  const error = (field: ChartField) => local[field] || serverErrors[field] || "";
  const questionProblem = questionError || (active.status === "error" && mode === "guide" ? (active.fieldErrors["question"] ?? "") : "");

  function set<K extends keyof Fields>(key: K, value: Fields[K], field?: ChartField) {
    setFields((current) => ({ ...current, [key]: value }));
    if (field) setLocal((current) => ({ ...current, [field]: undefined }));
  }

  function choose(next: Mode, focus = false) {
    setMode(next);
    if (focus) tabs[next].current?.focus();
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const found = chartErrors(fields);
    setLocal(found);
    const missing = mode === "guide" && question.trim() === "";
    setQuestionError(missing ? "Type a question first, or choose a suggestion." : "");
    if (missing) return questionBox.current?.focus();
    const bad = FIELD_ORDER.find((field) => found[field]);
    if (bad) return (form.elements.namedItem(BIRTH_INPUT[bad]) as HTMLElement | null)?.focus();
    const formData = new FormData(form, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => (mode === "reading" ? runReading : runGuide)(formData));
  }

  const period = PERIODS.find((p) => p.value === kind)!;
  const failure = active.status === "error" ? active.message : "";

  return (
    <section className="rg" aria-labelledby="rg-title">
      <div className="rg-neb" aria-hidden="true"><canvas ref={neb} width={600} height={300} /></div>

      <div className="rg-head">
        <div className="rg-heroart" aria-hidden="true" dangerouslySetInnerHTML={{ __html: HERO }} />
        <svg className="rg-cons" viewBox="0 0 1240 560" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: CONSTELLATIONS }} />
        <h2 className="rg-title" id="rg-title">Your reading and the Guide</h2>
        <p className="rg-lede">
          Choose above, or fill these in here. Your birth details are filled in from your saved profile if you have one.
          Nothing is sent until you press the button on a form.
        </p>
      </div>

      <div className="rg-phases" aria-hidden="true">
        <i /><Spark /><span className="rg-ph" /><span className="rg-ph rg-l" /><span className="rg-ph rg-b" /><span className="rg-ph rg-r" /><span className="rg-ph" /><Spark /><i />
      </div>

      <div className="rg-note-slot">{children}</div>

      <div className="rg-modes" role="tablist" aria-label="Reading or Guide">
        {(["reading", "guide"] as const).map((m) => (
          <button
            key={m}
            ref={tabs[m]}
            type="button"
            className="rg-mode"
            role="tab"
            id={`rg-tab-${m}`}
            aria-selected={mode === m}
            aria-controls={m === "reading" ? "reading" : "ask"}
            tabIndex={mode === m ? 0 : -1}
            onClick={() => choose(m)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                e.preventDefault();
                choose(m === "reading" ? "guide" : "reading", true);
              }
            }}
          >
            <span className="rg-arch"><span dangerouslySetInnerHTML={{ __html: m === "reading" ? SUN_EMBLEM : EYE_EMBLEM }} /></span>
            <span>
              <b>{m === "reading" ? "Reading" : "Ask the AI Guide"}</b>
              <span>{m === "reading" ? "Your chart and today’s transits, in words." : "Ask a question about your calculated chart."}</span>
            </span>
          </button>
        ))}
      </div>

      <form className="rg-rgrid" onSubmit={onSubmit} noValidate>
        <div>
          <div className="rg-panel" id="reading" role="tabpanel" aria-label="Reading" hidden={mode !== "reading"}>
            <fieldset disabled={mode !== "reading"} className="rg-bare">
              <div className="rg-bgem" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SUN_EMBLEM }} />
              <h3>Reading</h3>
              <p className="rg-sub">
                Grounded in your calculated chart and the current transits: recalculated every time, never a static template.
                Offered for reflection, not prediction.
              </p>
              <fieldset className="rg-grp">
                <legend className="rg-lab">Period</legend>
                <div className="rg-pills">
                  {PERIODS.map((p) => (
                    <label key={p.value}>
                      <input type="radio" name="kind" value={p.value} checked={kind === p.value} onChange={() => setKind(p.value)} />
                      {p.label}
                    </label>
                  ))}
                </div>
                <p className="rg-help" aria-live="polite">{period.help}</p>
              </fieldset>
              <div className="rg-grp rg-two">
                <div className="rg-inp">
                  <label className="rg-lab" htmlFor="rg-focus">Focus</label>
                  <select id="rg-focus" name="focus" defaultValue={initialFocus ?? ""} disabled={kind === "birth_chart"}>
                    {FOCI.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
                <DepthSelect id="rg-depth-r" initial={initialDepth} />
              </div>
              <div className="rg-foot">
                <button className="rg-go" type="submit" disabled={pending} aria-busy={pending}>
                  {readingPending ? "Reading the sky…" : "Get my reading"}
                </button>
                <span className="rg-note">Uses the birth details on the right.</span>
              </div>
              {readingPending && <div className="rg-thinking"><AiThinking label="Reading the sky against your chart…" /></div>}
              {mode === "reading" && failure && <p className="rg-fail" role="alert">{failure}</p>}
              {reading.status === "success" && (
                <div className="rg-result reveal">
                  <p>{reading.reading}</p>
                  {reading.sessionExpired && (
                    <p className="rg-warn">
                      Your session has expired, so you were logged out and this reading does not use your saved preferences. Log in again to get them back.
                    </p>
                  )}
                  <AnswerFactorsPanel factors={reading.factors} depth={reading.depth} />
                  {reading.safetyFlags.length > 0 && (
                    <p className="rg-meta">The original reading could not be shown safely, so this standard response is shown instead.</p>
                  )}
                  <span className="rg-meta">
                    {KIND_LABEL[reading.kind]}
                    {reading.focus ? ` · ${reading.focus}` : ""} ·{" "}
                    {reading.generatedFor ? `as of ${formatMoment(reading.generatedFor)} UTC` : "from your natal chart"} · {reading.model}
                  </span>
                </div>
              )}
            </fieldset>
          </div>

          <div className="rg-panel rg-guide" id="ask" role="tabpanel" aria-label="Ask the AI Guide" hidden={mode !== "guide"}>
            <fieldset disabled={mode !== "guide"} className="rg-bare">
              {["a", "b", "c", "d"].map((k) => (
                <div key={k} className={`rg-crn rg-${k}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: CURL }} />
              ))}
              <div className="rg-bgem" aria-hidden="true" dangerouslySetInnerHTML={{ __html: GUIDE_STAR }} />
              <h3>Ask the AI Guide</h3>
              <p className="rg-sub">
                The calculated chart is given to the AI as it is. It interprets; it never recalculates. Offered for reflection, not as
                scientifically validated prediction, and not a substitute for medical, legal or financial advice.
              </p>
              <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: INK_DIVIDER }} />
              <fieldset className="rg-grp">
                <legend className="rg-lab">Zodiac</legend>
                <div className="rg-pills">
                  {SYSTEMS.map((s) => (
                    <label key={s.value}>
                      <input type="radio" name="system" value={s.value} defaultChecked={s.value === "vedic"} />
                      {s.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="rg-grp rg-two"><DepthSelect id="rg-depth-g" initial={initialDepth} /></div>
              {conversationId !== null && (
                <>
                  <input type="hidden" name="conversation_id" value={conversationId} />
                  <p className="rg-cont">
                    Continuing your saved conversation: the Guide remembers what you have asked so far.
                    <button type="button" className="rg-ghost" onClick={() => setDismissed(guide)}>Start a new one</button>
                  </p>
                </>
              )}
              <div className="rg-grp rg-inp">
                <label className="rg-lab" htmlFor="rg-question">Your question</label>
                <textarea
                  id="rg-question"
                  ref={questionBox}
                  name="question"
                  maxLength={2000}
                  value={question}
                  placeholder="What does my Moon’s nakshatra suggest about my temperament?"
                  aria-invalid={Boolean(questionProblem)}
                  aria-describedby="rg-question-err"
                  onChange={(e) => {
                    setQuestion(e.target.value);
                    if (e.target.value.trim()) setQuestionError("");
                  }}
                />
                <p className="rg-err" id="rg-question-err" role="alert">{questionProblem}</p>
              </div>
              <div className="rg-chips" role="group" aria-label="Suggested questions">
                {SUGGESTIONS.map((text) => (
                  <button
                    key={text}
                    type="button"
                    className="rg-ghost"
                    onClick={() => {
                      setQuestion(text);
                      setQuestionError("");
                      questionBox.current?.focus();
                    }}
                  >
                    {text}
                  </button>
                ))}
              </div>
              <div className="rg-foot">
                <button className="rg-go" type="submit" disabled={pending} aria-busy={pending}>
                  {guidePending ? "Asking…" : "Ask"}
                </button>
                <span className="rg-note">Choosing a suggestion only fills the box.</span>
              </div>
              {guidePending && <div className="rg-thinking"><AiThinking label="Connecting your chart to your question…" /></div>}
              {mode === "guide" && failure && <p className="rg-fail" role="alert">{failure}</p>}
              {guide.status === "success" && <GuideAnswer state={guide} />}
            </fieldset>
          </div>
        </div>

        <aside className="rg-birth" aria-labelledby="rg-birth-title">
          <h3 id="rg-birth-title">Birth details</h3>
          <p className="rg-sub">Used by both. Filled in from your saved profile if you have one.</p>
          <div className="rg-fill">
            {filled === "saved" && <span className="rg-on" role="status">Filled from your saved profile</span>}
            {filled === "saved" && (
              <button
                type="button"
                className="rg-link"
                onClick={() => {
                  setFields(fieldsFrom(undefined));
                  setLocal({});
                  setFilled("cleared");
                }}
              >
                Clear
              </button>
            )}
            {filled === "cleared" && defaults && (
              <button
                type="button"
                className="rg-ghost"
                onClick={() => {
                  setFields(fieldsFrom(defaults));
                  setLocal({});
                  setFilled("saved");
                }}
              >
                Use saved profile
              </button>
            )}
          </div>
          {saved === "none" && (
            <p className="rg-save"><Link href="/profile">Save a birth profile</Link> and these fields will fill themselves in.</p>
          )}
          <div className="rg-grp rg-two">
            <Birth id="rg-bd" label="Birth date" error={error("date")}>
              <input id="rg-bd" name="birth_date" type="date" value={fields.date} aria-invalid={Boolean(error("date"))} aria-describedby="rg-bd-err" onChange={(e) => set("date", e.target.value, "date")} />
            </Birth>
            <Birth id="rg-bt" label="Birth time" error={error("time")}>
              <input id="rg-bt" name="birth_time" type="time" value={fields.time} aria-invalid={Boolean(error("time"))} aria-describedby="rg-bt-err" onChange={(e) => set("time", e.target.value, "time")} />
            </Birth>
          </div>
          <div className="rg-inp" style={{ marginTop: -2 }}>
            <label className="rg-lab" htmlFor="rg-bc">Time confidence</label>
            <select id="rg-bc" name="time_confidence" value={fields.confidence} onChange={(e) => set("confidence", e.target.value as TimeConfidenceChoice, "time")}>
              {CONFIDENCE.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
          <div className="rg-grp rg-inp" style={{ marginTop: 20 }}>
            <label className="rg-lab" htmlFor="rg-tz">Timezone</label>
            <input id="rg-tz" name="timezone_name" type="text" placeholder="e.g. Asia/Kolkata" autoComplete="off" value={fields.timezone} onChange={(e) => set("timezone", e.target.value)} />
            <p className="rg-hint" style={{ marginTop: 6 }}>Leave blank to detect from coordinates.</p>
          </div>
          <div className="rg-grp rg-two" style={{ marginTop: 18 }}>
            <Birth id="rg-la" label="Latitude" error={error("latitude")}>
              <input id="rg-la" name="latitude" type="text" inputMode="decimal" placeholder="18.9756" value={fields.latitude} aria-invalid={Boolean(error("latitude"))} aria-describedby="rg-la-err" onChange={(e) => set("latitude", e.target.value, "latitude")} />
            </Birth>
            <Birth id="rg-lo" label="Longitude" error={error("longitude")}>
              <input id="rg-lo" name="longitude" type="text" inputMode="decimal" placeholder="72.8258" value={fields.longitude} aria-invalid={Boolean(error("longitude"))} aria-describedby="rg-lo-err" onChange={(e) => set("longitude", e.target.value, "longitude")} />
            </Birth>
          </div>
          <ol className="rg-how">
            <li><b>01</b><span>The system calculates.</span></li>
            <li><b>02</b><span>The AI interprets.</span></li>
            <li><b>03</b><span>You decide.</span></li>
          </ol>
        </aside>
      </form>
    </section>
  );
}

function Spark() {
  return (
    <svg className="rg-sp" viewBox="0 0 12 12" focusable="false">
      <path d="M6 0l1.2 4.8L12 6 7.2 7.2 6 12 4.8 7.2 0 6l4.8-1.2z" fill="currentColor" />
    </svg>
  );
}

/** One of the birth fields: its label above, its message below. */
function Birth({ id, label, error, children }: { id: string; label: string; error: string; children: React.ReactNode }) {
  return (
    <div className="rg-inp">
      <label className="rg-lab" htmlFor={id}>{label}</label>
      {children}
      <p className="rg-err" id={`${id}-err`} role="alert">{error}</p>
    </div>
  );
}

/** "My default" sends nothing, so a signed-in visitor's saved depth applies and everyone else gets beginner. */
function DepthSelect({ id, initial = "" }: { id: string; initial?: DepthChoice }) {
  return (
    <div className="rg-inp">
      <label className="rg-lab" htmlFor={id}>Explanation</label>
      <select id={id} name="depth" defaultValue={initial}>
        <option value="">My default</option>
        <option value="beginner">Beginner</option>
        <option value="technical">Technical</option>
      </select>
    </div>
  );
}

function GuideAnswer({ state }: { state: Extract<AiChatFormState, { status: "success" }> }) {
  const crisis = state.safetyFlags.includes("crisis");
  const replaced = state.safetyFlags.some((flag) => flag !== "crisis");
  return (
    <div role="status" className={`rg-result reveal${crisis ? " rg-calm" : ""}`}>
      <p>{state.answer}</p>
      {state.notice && <p className="rg-notice">{state.notice}</p>}
      {replaced && <p className="rg-meta">The original answer could not be shown safely, so this standard response is shown instead.</p>}
      {state.sessionExpired && (
        <p className="rg-warn">Your session has expired, so you were logged out and this answer was not saved. Log in again to keep your conversations.</p>
      )}
      <AnswerFactorsPanel factors={state.factors} depth={state.depth} />
      <span className="rg-meta">{state.model === null ? "Standard response, not generated by the AI" : `${state.systemUsed} · ${state.model}`}</span>
    </div>
  );
}
