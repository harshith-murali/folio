"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { AuthHeading, Field, FormError, FormNotice } from "@/features/auth/auth-form";

function safeNext(next?: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/home";
}

export function SignInForm({ next, reset, error: initialError }: { next?: string; reset?: boolean; error?: string }) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(
    initialError === "INVALID_TOKEN" || initialError === "invalid_token" ? "That verification link is invalid or has expired. Sign in to get a new one." : null,
  );
  const [unverified, setUnverified] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setUnverified(false);
    const { error } = await authClient.signIn.email({ email, password, callbackURL: safeNext(next) });
    setPending(false);
    if (error) {
      if (error.code === "EMAIL_NOT_VERIFIED" || error.status === 403) {
        setUnverified(true);
        return;
      }
      setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : "Incorrect email or password.");
      return;
    }
    router.replace(safeNext(next));
    router.refresh();
  }

  return (
    <>
      <AuthHeading title="Sign in" subtitle="Welcome back to your workspace." />
      <form onSubmit={onSubmit} className="space-y-4">
        {reset ? <FormNotice>Your password was updated. Sign in with the new one.</FormNotice> : null}
        {unverified ? (
          <FormNotice>
            Your email isn&apos;t verified yet. We just sent a fresh link to <strong className="text-foreground">{email}</strong>.
          </FormNotice>
        ) : null}
        <FormError message={error} />
        <Field label="Email">
          <Input type="email" name="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </Field>
        <Field
          label="Password"
          hint={
            <Link href="/forgot-password" className="text-[12px] text-muted-foreground hover:text-foreground">
              Forgot password?
            </Link>
          }
        >
          <Input type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending}>
          {pending ? <Spinner /> : null} Sign in
        </Button>
      </form>
      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        New here?{" "}
        <Link href="/sign-up" className="font-medium text-foreground hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
