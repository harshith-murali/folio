import { Users } from "lucide-react";
import { requirePageUser } from "@/lib/session";
import { EmptyState } from "@/features/dashboard/item-browser";
import { PageShell } from "@/features/dashboard/page-shell";

export const metadata = { title: "Shared with me" };

export default async function Page() {
  await requirePageUser();
  return (
    <PageShell title="Shared with me">
      <EmptyState
        icon={<Users className="size-4" />}
        title="Nothing shared with you yet"
        body="When collaboration arrives, canvases and documents other people invite you to will appear here. Public links you open don't need an account."
      />
    </PageShell>
  );
}
