import { WorkspaceShell } from "@/components/workspace-shell";
import { AgreementDetail } from "@/components/agreement-detail";
export default async function Page({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address } = await params;
  return (
    <WorkspaceShell>
      <AgreementDetail address={address} />
    </WorkspaceShell>
  );
}
