import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";

export const Route = createFileRoute("/workspace/workflows")({
  head: () => ({
    meta: [
      { title: "Workflows — Royalty Estates" },
      { name: "description", content: "Manual-only DeKalb County residential acquisition workflow guardrails." },
      { property: "og:title", content: "Workflows — Royalty Estates" },
      { property: "og:description", content: "Manual-only DeKalb County residential acquisition workflow guardrails." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WorkflowsPage,
});

const STAGES = [
  { step: "1. Parcel Intake & Deduplication", detail: "Confirm DeKalb County residential house (no vacant land) and normalize parcel ID." },
  { step: "2. Public-Record Verification", detail: "Pull DeKalb Tax Commissioner balance, qPublic card, and GSCCCA deed/lien history." },
  { step: "3. Title & Redemption Classification", detail: "Separate Clear Title, Deed, Lien/FiFa, and 12-month Redemption window." },
  { step: "4. Fixed-Price Cost Model", detail: "Calculate all-in acquisition basis (purchase + rehab + back taxes + closing)." },
  { step: "5. Manual Owner Execution", detail: "Owner handles all offers, attorney title exams, filings, and closing directly." },
];

function WorkflowsPage() {
  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <h1 className="font-display text-xl font-semibold text-foreground">Acquisition Workflows</h1>
        <div className="rounded-xl border border-crown/40 bg-card/80 p-4 text-xs">
          <p className="flex items-center gap-2 font-semibold text-crown">
            <ShieldCheck className="h-4 w-4" />
            Human-in-the-Loop Guardrail Active
          </p>
          <p className="mt-1 text-muted-foreground">
            Royalty Estates performs zero automated purchases, zero legal filings, and zero external seller/county outreach.
          </p>
        </div>
        <div className="space-y-2.5">
          {STAGES.map((s) => (
            <div key={s.step} className="rounded-xl border border-border bg-card/75 p-4">
              <p className="text-xs font-semibold text-foreground">{s.step}</p>
              <p className="mt-1 text-xs text-muted-foreground">{s.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </WorkspaceShell>
  );
}