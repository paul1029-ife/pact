import { WorkspaceShell } from "@/components/workspace-shell";
import { DemoAgreement } from "@/components/demo-workspace";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const { project } = await searchParams;
  return (
    <WorkspaceShell demo>
      <DemoAgreement initialProject={project} />
    </WorkspaceShell>
  );
}
