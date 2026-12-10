"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { AuthHeading, Field, FormError } from "@/features/auth/auth-form";

export function ResetPasswordForm({ token, invalid }: { token?: string; invalid: boolean }) {
  const router = useRouter();
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (invalid) {
    return (
      <>
        <AuthHeading title="Link expired" subtitle="This reset link is invalid or has already been used." />
        <Button variant="primary" asChild>
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("The passwords don't match.");
    setPending(true);
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword: password, token: token! });
    setPending(false);
    if (error) return setError(error.message || "This link is invalid or expired.");
    router.replace("/sign-in?reset=1");
  }

  return (
    <>
      <AuthHeading title="Choose a new password" subtitle="You'll be signed out of other devices." />
      <form onSubmit={onSubmit} className="space-y-4">
        <FormError message={error} />
        <Field label="New password">
          <Input type="password" name="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        </Field>
        <Field label="Confirm password">
          <Input type="password" name="confirm" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
          {pending ? <Spinner /> : null} Update password
        </Button>
      </form>
    </>
  );
}
