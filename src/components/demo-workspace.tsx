"use client";
import Link from "next/link";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Check,
  CheckCheck,
  ChevronLeft,
  Clock3,
  FilePlus2,
  FileSearch,
  Link2,
  LockKeyhole,
  Search,
  X,
} from "lucide-react";
import { Amount, Badge, ButtonLink, EmptyState, NumberTicker } from "./ui";
import { useToast } from "./tx";

type Role = "client" | "freelancer";
const PROJECTS = [
  {
    id: "a",
    title: "Aster brand identity",
    party: "Aster Studio",
    total: 4500,
    complete: 1,
    milestones: ["Discovery and direction", "Visual identity", "Guidelines and handoff"],
    inReview: true,
    date: "24 Nov 2026",
  },
  {
    id: "f",
    title: "Forma website redesign",
    party: "Forma Collective",
    total: 3200,
    complete: 0,
    milestones: ["Discovery", "Design exploration", "Build and refine", "Launch and handoff"],
    inReview: false,
    date: "28 Nov 2026",
  },
  {
    id: "s",
    title: "Solstice product experience",
    party: "Solstice Labs",
    total: 2400,
    complete: 1,
    milestones: ["Product strategy", "Product handoff"],
    inReview: false,
    date: "2 Dec 2026",
  },
];
const usd = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2 });
const per = (p: (typeof PROJECTS)[number]) => p.total / p.milestones.length;

function RoleSwitch({ role, setRole }: { role: Role; setRole: (r: Role) => void }) {
  return (
    <div className="segmented" role="group" aria-label="View as">
      {(["client", "freelancer"] as const).map((r) => (
        <button key={r} aria-pressed={role === r} onClick={() => setRole(r)}>
          {r === "client" ? "Client view" : "Freelancer view"}
        </button>
      ))}
    </div>
  );
}

export function DemoWorkspace() {
  const [role, setRole] = useState<Role>("client");
  const [filter, setFilter] = useState<"all" | "review">("all");
  const [query, setQuery] = useState("");
  const held = PROJECTS.reduce((n, p) => n + p.total - p.complete * per(p), 0);
  const released = PROJECTS.reduce((n, p) => n + p.complete * per(p), 0);
  const visible = PROJECTS.filter(
    (p) =>
      (filter === "all" || p.inReview) &&
      p.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Agreements</h1>
          <p>Three sample projects, shown as a {role} would see them.</p>
        </div>
        <div className="cluster">
          <RoleSwitch role={role} setRole={setRole} />
          <ButtonLink href="/agreements/new">
            <FilePlus2 size={16} />
            New agreement
          </ButtonLink>
        </div>
      </div>

      <div className="balance-grid">
        <div className="balance-card is-featured">
          <span className="balance-label">
            <LockKeyhole size={15} /> Held in escrow
          </span>
          <Amount className="balance-value" value={usd(held)} unit="USDC" />
          <span className="balance-note">Across 3 agreements</span>
        </div>
        <div className="balance-card">
          <span className="balance-label">
            <CheckCheck size={15} /> {role === "client" ? "Released" : "Received"}
          </span>
          <Amount className="balance-value" value={usd(released)} unit="USDC" />
          <span className="balance-note">
            {role === "client" ? "Approved by you" : "Paid to you"}
          </span>
        </div>
        <div className="balance-card">
          <span className="balance-label">
            <Clock3 size={15} /> {role === "client" ? "Waiting on you" : "Waiting on client"}
          </span>
          <Amount className="balance-value" value="1" unit="milestone" />
          <span className="balance-note">1,500.00 USDC ready to release</span>
        </div>
      </div>

      <section className="card card-flush" aria-labelledby="demo-list">
        <div className="spread card-bar">
          <h2 id="demo-list" className="card-title">
            Your positions
          </h2>
          <div className="cluster">
            <div className="segmented" role="group" aria-label="Filter">
              <button aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
                All
              </button>
              <button aria-pressed={filter === "review"} onClick={() => setFilter("review")}>
                In review
              </button>
            </div>
            <label className="search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">Search sample agreements</span>
              <input
                className="input"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>
        </div>
        <hr className="divider divider-flush" />
        {visible.length === 0 ? (
          <EmptyState icon={<Search size={22} />} title="Nothing matches">
            <p>Try a different search or show all agreements.</p>
          </EmptyState>
        ) : (
          <div className="position-list">
            {visible.map((p) => (
              <Link className="position" key={p.id} href={`/demo/agreement?project=${p.id}`}>
                <div className="stack-sm">
                  <span className="position-title">{p.title}</span>
                  <span className="position-meta">
                    With {role === "client" ? "Jamie Lee" : p.party}, {p.complete} of{" "}
                    {p.milestones.length} paid
                  </span>
                </div>
                <div className="position-amount">
                  <Amount value={usd(p.total - p.complete * per(p))} unit="USDC" />
                  <div className="tiny subtle">in escrow</div>
                </div>
                <Badge tone={p.inReview ? "warning" : "accent"}>
                  {p.inReview ? "Ready for review" : "In progress"}
                </Badge>
                <div className="meter-segments" aria-hidden="true">
                  {p.milestones.map((_, i) => (
                    <i
                      key={i}
                      className={
                        i < p.complete ? "is-done" : i === p.complete && p.inReview ? "is-review" : ""
                      }
                    />
                  ))}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export function DemoAgreement({ initialProject = "a" }: { initialProject?: string }) {
  const toast = useToast();
  const [projectId, setProjectId] = useState(
    PROJECTS.some((p) => p.id === initialProject) ? initialProject : "a",
  );
  const [role, setRole] = useState<Role>("client");
  const [released, setReleased] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const p = PROJECTS.find((x) => x.id === projectId)!;
  const paid = p.complete + (released ? 1 : 0);
  const held = p.total - paid * per(p);
  const inReview = p.inReview || submitted;

  const choose = (id: string) => {
    setProjectId(id);
    setReleased(false);
    setSubmitted(false);
  };

  return (
    <>
      <Link href="/demo" className="back-link">
        <ChevronLeft size={15} /> All agreements
      </Link>
      <div className="page-head">
        <div>
          <Badge tone={paid === p.milestones.length ? "success" : inReview && !released ? "warning" : "accent"}>
            {paid === p.milestones.length ? "Completed" : inReview && !released ? "Ready for review" : "In progress"}
          </Badge>
          <h1>{p.title}</h1>
          <p>Sample agreement. Nothing here touches a wallet.</p>
        </div>
        <div className="cluster">
          <RoleSwitch role={role} setRole={setRole} />
          <label>
            <span className="sr-only">Sample project</span>
            <select className="select" value={projectId} onChange={(e) => choose(e.target.value)}>
              {PROJECTS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="balance-grid">
        <div className="balance-card is-featured">
          <span className="balance-label">
            <LockKeyhole size={15} /> Held in escrow
          </span>
          <Amount className="balance-value" value={<NumberTicker value={usd(held)} />} unit="USDC" />
          <div className="meter" aria-hidden="true">
            <span
              className="meter-fill"
              style={{ "--progress": `${(paid / p.milestones.length) * 100}%` } as React.CSSProperties}
            />
          </div>
          <span className="balance-note">
            {paid} of {p.milestones.length} milestones paid
          </span>
        </div>
        <div className="balance-card">
          <span className="balance-label">Total agreed</span>
          <Amount className="balance-value" value={usd(p.total)} unit="USDC" />
        </div>
        <div className="balance-card">
          <span className="balance-label">Released</span>
          <Amount className="balance-value" value={<NumberTicker value={usd(paid * per(p))} />} unit="USDC" />
        </div>
      </div>

      <div className="split">
        <section className="card" aria-labelledby="demo-milestones">
          <div className="card-header">
            <h2 id="demo-milestones" className="card-title">
              Milestones
            </h2>
            <span className="muted small">
              {paid} of {p.milestones.length} paid
            </span>
          </div>
          <ol className="timeline">
            {p.milestones.map((name, i) => {
              const done = i < paid;
              const current = i === p.complete && !released;
              const review = current && inReview;
              return (
                <li key={name} className={`timeline-item ${done ? "is-done" : review ? "is-review" : ""}`}>
                  <span className="node" aria-hidden="true">
                    {done ? <Check size={14} /> : i + 1}
                  </span>
                  <div className="timeline-body">
                    <div className="timeline-head">
                      <h3>{name}</h3>
                      <Amount value={usd(per(p))} unit="USDC" />
                    </div>
                    <div className="cluster">
                      <Badge tone={done ? "success" : review ? "warning" : "neutral"}>
                        {done ? "Paid" : review ? "Awaiting approval" : current ? "In progress" : "Upcoming"}
                      </Badge>
                    </div>
                    {current && review && (
                      <div className="deliverable">
                        <p>Jamie: the identity system, logo files and usage notes are ready.</p>
                        <span className="tiny subtle inline-icon">
                          <Link2 size={12} aria-hidden="true" /> Sample link, no file attached
                        </span>
                        {role === "client" && (
                          <div className="timeline-actions">
                            <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
                              Review and release
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                    {current && !review && role === "freelancer" && (
                      <form
                        className="stack-sm"
                        noValidate
                        onSubmit={(e) => {
                          e.preventDefault();
                          try {
                            if (new URL(url).protocol !== "https:") throw new Error();
                            setSubmitted(true);
                            setError("");
                            toast.push({ tone: "info", title: "Sample work submitted", description: "No transaction was sent." });
                          } catch {
                            setError("Enter a valid https:// link.");
                          }
                        }}
                      >
                        <label className="field">
                          <span className="field-label">Deliverable link</span>
                          <input
                            className="input"
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            placeholder="https://figma.com/your-work"
                            aria-invalid={!!error}
                            aria-describedby={error ? "demo-url-error" : undefined}
                          />
                        </label>
                        {error && (
                          <p id="demo-url-error" role="alert" className="tiny text-danger">
                            {error}
                          </p>
                        )}
                        <div className="timeline-actions">
                          <button className="btn btn-secondary btn-sm" type="submit">
                            Submit sample work
                          </button>
                        </div>
                      </form>
                    )}
                    {current && !review && role === "client" && (
                      <p>Waiting for the freelancer. Switch to freelancer view to submit.</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <aside className="split-aside">
          <section className="card">
            <h2 className="card-title">Parties</h2>
            <div className="party">
              <span className="avatar is-accent">AS</span>
              <div>
                <small>Client</small>
                {p.party}
              </div>
            </div>
            <div className="party">
              <span className="avatar is-teal">JL</span>
              <div>
                <small>Freelancer</small>
                Jamie Lee
              </div>
            </div>
          </section>
          <div className="callout">
            <FileSearch size={18} />
            <div>
              <strong>In a real agreement</strong>
              Releasing sends a wallet transaction. Once Solana confirms it, the
              payment can’t be reversed.
            </div>
          </div>
        </aside>
      </div>

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="dialog">
            <Dialog.Title className="dialog-title">Release this payment</Dialog.Title>
            <Dialog.Description className="dialog-description">
              Sample only: no wallet prompt and no transaction. In the live app
              this pays the freelancer and can’t be undone.
            </Dialog.Description>
            <div className="dialog-amount">
              <Amount value={usd(per(p))} unit="USDC" />
            </div>
            <div className="dialog-actions">
              <Dialog.Close className="btn btn-ghost">Cancel</Dialog.Close>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setReleased(true);
                  setOpen(false);
                  toast.push({
                    tone: "success",
                    title: "Sample payment released",
                    description: "No real funds moved.",
                  });
                }}
              >
                Approve and release
              </button>
            </div>
            <Dialog.Close className="icon-btn dialog-close" aria-label="Close">
              <X size={18} />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
