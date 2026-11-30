import { DesignShell } from "@/components/chart/DesignShell";
import { ReadingGuide } from "@/components/ask/ReadingGuide";
import { HomeHub } from "@/components/home/HomeHub";
import { PatternsNote } from "@/components/PatternsNote";
import { getDashboard, stripFrom, type ProfileStrip } from "@/lib/dashboard";
import { birthDefaults, getSavedBirth } from "@/lib/profile";
import { loadSky } from "@/lib/sky";
import type { ReadingFocus, ReadingKind } from "@/lib/types";

const MAX_PREFILL = 300;

const KINDS: readonly ReadingKind[] = ["daily", "weekly", "monthly", "birth_chart"];
const FOCI: readonly ReadingFocus[] = ["career", "love", "relationships", "growth"];
const DEPTHS = ["beginner", "technical"] as const;

type Search = { [key: string]: string | string[] | undefined };

const one = (value: string | string[] | undefined): string => (typeof value === "string" ? value : "");

/**
 * The app's home: the hub (the sky now and three ways in) and, below it, the reading and Guide
 * section the hub's doors lead to. Signed in, it is `/`; for anyone, it is `/guide`.
 *
 * The doors only choose: `?period=`, `?focus=`, `?depth=` and `?q=` pre-fill the forms below,
 * and nothing is sent until the visitor presses a form's own button. Each is checked against
 * the values the forms actually offer, so a mangled address simply pre-fills nothing.
 */
export async function AppHome({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const question = one(params.q).slice(0, MAX_PREFILL);
  const period = KINDS.find((k) => k === one(params.period));
  const focus = FOCI.find((f) => f === one(params.focus));
  const depth = DEPTHS.find((d) => d === one(params.depth));

  const saved = await getSavedBirth();
  const defaults = birthDefaults(saved);

  const [sky, dashboard] = await Promise.all([
    loadSky(),
    saved.status === "saved" ? getDashboard(saved.birth) : Promise.resolve(null),
  ]);
  const strip: ProfileStrip =
    saved.status === "saved"
      ? { status: "saved", dashboard: dashboard ? stripFrom(dashboard) : null }
      : { status: saved.status };

  const signedIn = saved.status === "saved" || saved.status === "none" || saved.status === "unavailable";

  return (
    <DesignShell current="home">
      <HomeHub sky={sky} homePath={signedIn ? "/" : "/guide"} strip={strip} />

      <ReadingGuide
        key={`${period}-${focus}-${depth}-${question}`}
        defaults={defaults}
        saved={saved.status}
        initialMode={question ? "guide" : "reading"}
        initialKind={period}
        initialFocus={focus ?? (period ? "" : undefined)}
        initialDepth={depth}
        initialQuestion={question}
      >
        <PatternsNote />
      </ReadingGuide>
    </DesignShell>
  );
}
