import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace-shell";
import { AccountPanel } from "@/components/account-panel";
import { currentUser } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Account" };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  // The proxy already redirects signed-out visitors; this is the server-side check.
  const user = await currentUser();
  if (!user) redirect("/auth/sign-in?redirectTo=/account");
  return (
    <WorkspaceShell>
      <AccountPanel user={{ name: user.name, email: user.email }} />
    </WorkspaceShell>
  );
}
