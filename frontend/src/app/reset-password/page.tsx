import type { Metadata } from "next";
import Link from "next/link";

import { ResetPasswordForm } from "@/components/account/ResetPasswordForm";
import { TapestryArt } from "@/components/account/TapestryArt";
import { DesignShell } from "@/components/chart/DesignShell";

export const metadata: Metadata = { title: "Choose a new password · Celestara" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const raw = (await searchParams).token;
  const token = typeof raw === "string" ? raw : "";

  return (
    <DesignShell current="profile">
      <main className="ac">
        <section className="ac-hero" aria-labelledby="rp-title">
          <div>
            <div className="ac-eyebrow cx-mono"><span>Your account</span></div>
            <h1 id="rp-title">Choose a new password</h1>
            {token ? (
              <>
                <p className="ac-lede">Pick something you will remember. You will be logged out everywhere else.</p>
                <ResetPasswordForm token={token} />
              </>
            ) : (
              <p className="ac-lede">
                This link is missing its code. <Link href="/forgot-password">Ask for a new reset link</Link>.
              </p>
            )}
          </div>
          <TapestryArt open={false} />
        </section>
      </main>
    </DesignShell>
  );
}
