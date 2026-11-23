import { Compass } from "lucide-react";
import { ButtonLink, EmptyState, Logo } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main-content" className="container standalone">
      <Logo />
      <div className="card">
        <EmptyState
          heading="h1"
          icon={<Compass size={22} />}
          title="Page not found"
          actions={<ButtonLink href="/dashboard">Go to your agreements</ButtonLink>}
        >
          <p>The link may be incomplete or the page may have moved.</p>
        </EmptyState>
      </div>
    </main>
  );
}
