import { requirePageUser } from "@/lib/session";
import { listFolders } from "@/services/folders";
import { Sidebar } from "@/features/dashboard/sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const folders = await listFolders(user.id);
  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar user={{ name: user.name, email: user.email }} folders={folders} />
      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
