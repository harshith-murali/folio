"use client";
import * as React from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { AuthHeading } from "@/features/auth/auth-form";

export function VerifyEmail({ email }: { email: string }) {
  const [sending, setSending] = React.useState(false);
  async function resend() {
    if (!email) return;
    setSending(true);
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/home" });
    setSending(false);
    if (error) toast.error(error.status === 429 ? "Please wait a minute before trying again." : "Could not send the email.");
    else toast.success("Verification email sent");
  }
  return (
    <>
      <div className="mb-5 flex size-10 items-center justify-center rounded-md border border-border bg-surface">
        <MailCheck className="size-5 text-muted-foreground" />
      </div>
      <AuthHeading
        title="Check your inbox"
        subtitle={
          <>
            We sent a verification link to {email ? <strong className="text-foreground">{email}</strong> : "your email"}. Open it to
            activate your account — the link expires in an hour.
          </>
        }
      />
      <div className="flex gap-2">
        <Button onClick={resend} disabled={sending || !email}>
          Resend email
        </Button>
        <Button variant="ghost" asChild>
          <Link href="/sign-in">Back to sign in</Link>
        </Button>
      </div>
    </>
  );
}
