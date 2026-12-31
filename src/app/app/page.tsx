import { redirect } from "next/navigation";
import { currentActor } from "@/lib/auth";
import { workspace, adminWorkspace } from "@/lib/workspace";
import { WorkspaceApp } from "@/components/workspace-app";
import { AdminApp } from "@/components/admin-app";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Painel comercial",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const a = await currentActor();
  if (!a) redirect("/entrar");
  if (a.role === "ADMIN")
    return (
      <AdminApp
        actor={a}
        initial={JSON.parse(JSON.stringify(await adminWorkspace(a)))}
      />
    );
  return (
    <WorkspaceApp
      actor={a}
      initial={JSON.parse(JSON.stringify(await workspace(a)))}
    />
  );
}
