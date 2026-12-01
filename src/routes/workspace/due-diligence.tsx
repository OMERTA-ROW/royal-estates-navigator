import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { TITLE_INSTRUMENTS } from "@/lib/dekalb";

export const Route = createFileRoute("/workspace/due-diligence")({
  head: () => ({
    meta: [
      { title: "Due Diligence & Title Instruments — Royalty Estates" },
      { name: "description", content: "Deed, lien, redemption, and clear title verification framework for DeKalb County, GA." },
      { property: "og:title", content: "Due Diligence & Title Instruments — Royalty Estates" },
      { property: "og:description", content: "Deed, lien, redemption, and clear title verification framework for DeKalb County, GA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DueDiligencePage,
});

function DueDiligencePage() {
  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="font-display text-xl font-semibold text-foreground">Due Diligence &amp; Title Instruments</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Royalty Estates strictly separates title instruments before any fixed-price residential purchase.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {TITLE_INSTRUMENTS.map((t) => (
            <div key={t.value} className="rounded-xl border border-border bg-card/80 p-4">
              <h2 className="text-sm font-semibold text-crown">{t.label}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{t.summary}</p>
            </div>
          ))}
        </div>
      </div>
    </WorkspaceShell>
  );
}