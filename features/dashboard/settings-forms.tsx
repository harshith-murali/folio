"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 border-b border-border py-8 first:pt-0 md:grid-cols-[240px_1fr]">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description ? <p className="mt-1 text-[13px] text-muted-foreground">{description}</p> : null}
      </div>
      <div className="max-w-md space-y-4">{children}</div>
    </section>
  );
}

export function SettingsForms({
  user,
  stats,
}: {
  user: { name: string; email: string };
  stats: { canvases: number; documents: number; files: number; storage: string };
}) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [name, setName] = React.useState(user.name);
  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [deletePw, setDeletePw] = React.useState("");
  const [confirmText, setConfirmText] = React.useState("");

  async function deleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setBusy("delete");
    const { error } = await authClient.deleteUser({ password: deletePw, callbackURL: "/" });
    setBusy(null);
    if (error) return toast.error(error.status === 400 || error.code === "INVALID_PASSWORD" ? "Password is incorrect" : (error.message ?? "Could not delete the account"));
    toast.success("Your account and all its content were deleted");
    router.replace("/");
    router.refresh();
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setBusy("name");
    const { error } = await authClient.updateUser({ name: name.trim() || user.name });
    setBusy(null);
    if (error) return toast.error(error.message ?? "Could not update");
    toast.success("Profile updated");
    router.refresh();
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < 8) return toast.error("Use at least 8 characters");
    setBusy("pw");
    const { error } = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
    setBusy(null);
    if (error) {
      return toast.error(
        error.code === "PASSWORD_COMPROMISED"
          ? (error.message ?? "That password appeared in a data breach")
          : error.status === 400 || error.code === "INVALID_PASSWORD"
            ? "Current password is incorrect"
            : (error.message ?? "Could not change password"),
      );
    }
    setCurrent("");
    setNext("");
    toast.success("Password changed", { description: "Other devices were signed out." });
  }

  return (
    <div>
      <Section title="Profile" description="How you appear on shared links.">
        <form onSubmit={saveName} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium">Name</span>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium">Email</span>
            <Input value={user.email} disabled />
          </label>
          <Button type="submit" variant="primary" disabled={busy === "name"}>
            Save
          </Button>
        </form>
      </Section>

      <Section title="Password" description="Changing your password signs out your other sessions.">
        <form onSubmit={changePassword} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium">Current password</span>
            <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium">New password</span>
            <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} />
          </label>
          <Button type="submit" disabled={busy === "pw"}>
            Change password
          </Button>
        </form>
      </Section>

      <Section title="Appearance">
        <div className="flex gap-2">
          {(["light", "dark", "system"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className={cn(
                "h-8 rounded-md border px-3 text-[13px] capitalize",
                theme === t ? "border-ring bg-accent-soft font-medium" : "border-border hover:bg-muted",
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Usage">
        <dl className="grid grid-cols-2 gap-3 text-[13px]">
          {[
            ["Canvases", stats.canvases],
            ["Documents", stats.documents],
            ["Uploaded images", stats.files],
            ["Storage used", stats.storage],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-md border border-border bg-surface p-3">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Danger zone" description="Permanently deletes your account, every canvas and document, uploaded images and share links. This can't be undone.">
        <form onSubmit={deleteAccount} className="space-y-4" data-testid="delete-account-form">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium">Password</span>
            <Input type="password" autoComplete="current-password" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} required />
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium">
              Type <span className="font-mono">delete my account</span> to confirm
            </span>
            <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
          </label>
          <Button type="submit" variant="danger" disabled={busy === "delete" || confirmText.trim().toLowerCase() !== "delete my account" || !deletePw}>
            Delete account
          </Button>
        </form>
      </Section>

      <Section title="Sessions">
        <Button
          variant="secondary"
          onClick={async () => {
            await authClient.revokeOtherSessions();
            toast.success("Signed out of all other devices");
          }}
        >
          Sign out other devices
        </Button>
      </Section>
    </div>
  );
}
