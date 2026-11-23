import { WorkspaceShell } from "@/components/workspace-shell";
import { DemoWorkspace } from "@/components/demo-workspace";
export default function Page() {
  return (
    <WorkspaceShell demo>
      <DemoWorkspace />
    </WorkspaceShell>
  );
}
