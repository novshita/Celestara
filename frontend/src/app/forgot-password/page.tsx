import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/account/ForgotPasswordForm";
import { TapestryArt } from "@/components/account/TapestryArt";
import { DesignShell } from "@/components/chart/DesignShell";

export const metadata: Metadata = { title: "Forgot password · Celestara" };

export default function ForgotPasswordPage() {
  return (
    <DesignShell current="profile">
      <main className="ac">
        <section className="ac-hero" aria-labelledby="fp-title">
          <div>
            <div className="ac-eyebrow cx-mono"><span>Your account</span></div>
            <h1 id="fp-title">Forgot your password?</h1>
            <p className="ac-lede">Enter your email and we will send a link to choose a new one.</p>
            <ForgotPasswordForm />
          </div>
          <TapestryArt open={false} />
        </section>
      </main>
    </DesignShell>
  );
}
