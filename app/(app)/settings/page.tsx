import { requirePageUser } from "@/lib/session";
import { db } from "@/lib/db";
import { PageShell } from "@/features/dashboard/page-shell";
import { SettingsForms } from "@/features/dashboard/settings-forms";
import { formatBytes } from "@/lib/utils";

export const metadata = { title: "Settings" };

export default async function Page() {
  const user = await requirePageUser();
  const [counts, storage] = await Promise.all([
    db.item.groupBy({ by: ["kind"], where: { ownerId: user.id, deletedAt: null }, _count: true }),
    db.attachment.aggregate({ where: { ownerId: user.id, status: "READY" }, _sum: { size: true }, _count: true }),
  ]);
  const c = Object.fromEntries(counts.map((r) => [r.kind, r._count]));
  return (
    <PageShell title="Profile & settings">
      <SettingsForms
        user={{ name: user.name, email: user.email }}
        stats={{ canvases: c.CANVAS ?? 0, documents: c.DOCUMENT ?? 0, files: storage._count, storage: formatBytes(storage._sum.size ?? 0) }}
      />
    </PageShell>
  );
}
