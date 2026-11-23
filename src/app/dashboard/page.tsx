import { WorkspaceShell } from "@/components/workspace-shell";
import { LiveWorkspace } from "@/components/live-workspace";
export default function Page() {
  return (
    <WorkspaceShell>
      <LiveWorkspace />
    </WorkspaceShell>
  );
}
