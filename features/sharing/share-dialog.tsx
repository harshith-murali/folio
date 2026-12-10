"use client";
import * as React from "react";
import { Check, Copy, Globe, Link2Off, Lock } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/ui/spinner";

type Share = { token: string; enabled: boolean; permission: "VIEW" | "EDIT" } | null;

export function ShareDialog({
  itemId,
  title,
  open,
  onOpenChange,
}: {
  itemId: string;
  title: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Share “${title}”`} description="Content is private until you turn on a public link." className="max-w-lg">
        {open ? <ShareBody itemId={itemId} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ShareBody({ itemId }: { itemId: string }) {
  const [share, setShare] = React.useState<Share | undefined>(undefined);
  const [busy, setBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    api<{ share: Share }>(`/api/items/${itemId}/share`)
      .then((r) => live && setShare(r.share))
      .catch((e) => toast.error(e.message));
    return () => {
      live = false;
    };
  }, [itemId]);

  const url = share?.token ? `${window.location.origin}/share/${share.token}` : "";
  const isPublic = !!share?.enabled;

  async function act(action: "enable" | "disable" | "revoke") {
    setBusy(true);
    try {
      const r = await api<{ share: Share }>(`/api/items/${itemId}/share`, { method: "POST", json: { action } });
      setShare(r.share);
      if (action === "revoke") toast.success("Link revoked", { description: "The old URL no longer works." });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <>
        {share === undefined ? (
          <div className="flex h-24 items-center justify-center text-muted-foreground">
            <Spinner />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-md border border-border p-3">
              <span className="mt-0.5 flex size-8 items-center justify-center rounded-md bg-muted">
                {isPublic ? <Globe className="size-4 text-accent" /> : <Lock className="size-4 text-muted-foreground" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium" data-testid="share-status">
                  {isPublic ? "Anyone with the link can view" : "Private — only you"}
                </div>
                <div className="text-[12px] text-muted-foreground">
                  {isPublic ? "Viewers can't edit. No sign-in required." : "Turn on to create a view-only public link."}
                </div>
              </div>
              <Switch
                checked={isPublic}
                disabled={busy}
                onCheckedChange={(v) => act(v ? "enable" : "disable")}
                aria-label="Public link"
                data-testid="share-toggle"
              />
            </div>

            {isPublic && url ? (
              <>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={url}
                    data-testid="share-url"
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-8 min-w-0 flex-1 rounded-md border border-input bg-surface-2 px-2.5 font-mono text-[12px] text-muted-foreground"
                  />
                  <Button onClick={copy} variant="primary" size="md">
                    {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
                <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                  <span>
                    Permission: <span className="font-medium text-foreground">Can view</span>
                    <span className="ml-1 opacity-70">(editing links coming with collaboration)</span>
                  </span>
                  <Button variant="subtle" size="sm" onClick={() => act("revoke")} disabled={busy} data-testid="share-revoke">
                    <Link2Off /> Revoke link
                  </Button>
                </div>
              </>
            ) : null}
            {!isPublic && share?.token ? (
              <p className="text-[12px] text-muted-foreground">
                The previous link is paused. Turning sharing back on reuses it — use “Revoke” after enabling to issue a fresh URL.
              </p>
            ) : null}
          </div>
        )}
    </>
  );
}
