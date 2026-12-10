"use client";
import * as React from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { AuthHeading, Field, FormError, FormNotice } from "@/features/auth/auth-form";

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setPending(false);
    if (error && error.status === 429) return setError("Too many requests. Wait a minute and try again.");
    // Same message whether or not the account exists, to avoid leaking which emails are registered.
    setSent(true);
  }

  return (
    <>
      <AuthHeading title="Reset your password" subtitle="Enter your account email and we'll send you a reset link." />
      {sent ? (
        <FormNotice>
          If an account exists for <strong className="text-foreground">{email}</strong>, a reset link is on its way.
        </FormNotice>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <FormError message={error} />
          <Field label="Email">
            <Input type="email" name="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
            {pending ? <Spinner /> : null} Send reset link
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        <Link href="/sign-in" className="font-medium text-foreground hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
