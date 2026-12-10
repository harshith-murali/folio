import { notFound } from "next/navigation";
import { devMailboxEnabled, readDevMailbox } from "@/lib/email";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dev mailbox", robots: { index: false } };

/** Local-only inbox for verification and reset emails when no email provider is configured. */
export default async function DevMailbox() {
  if (!devMailboxEnabled()) notFound();
  const mail = await readDevMailbox();
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-lg font-semibold">Dev mailbox</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Emails are captured here because no provider (RESEND_API_KEY) is configured. Disabled in production.
      </p>
      <ul className="mt-6 space-y-3">
        {mail.length === 0 ? <li className="text-sm text-muted-foreground">No messages yet.</li> : null}
        {mail.map((m, i) => (
          <li key={i} className="rounded-md border border-border bg-surface p-4" data-testid="mail">
            <div className="text-[12px] text-muted-foreground">
              {new Date(m.at).toLocaleString()} · to <span data-testid="mail-to">{m.to}</span>
            </div>
            <div className="mt-1 text-sm font-medium">{m.subject}</div>
            {m.link ? (
              <a className="mt-2 block break-all text-[13px] text-accent underline" href={m.link} data-testid="mail-link">
                {m.link}
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
