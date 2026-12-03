import { COUNTY_RULES_REGISTRY } from "@/lib/county-rules";
import { buildPostSaleRequestDraft } from "@/lib/county-post-sale";

export function CountyPostSalePreview() {
  const county = COUNTY_RULES_REGISTRY["dekalb_ga"];
  if (!county) throw new Error("DeKalb County configuration is missing.");
  const draft = buildPostSaleRequestDraft(county);

  return (
    <section className="rounded-xl border border-border bg-card/80 p-4">
      <h2 className="text-sm font-semibold text-foreground">County post-sale list request</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Preview only. Sending, approval, list evaluation, and scheduling are not configured.
      </p>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer font-medium text-crown">Review draft request</summary>
        <p className="mt-2 text-muted-foreground">
          Intended office: {county.taxOffice.name} ·{" "}
          <a href={county.taxOffice.url} target="_blank" rel="noreferrer" className="underline">
            Official contact information
          </a>
        </p>
        <p className="mt-2 font-semibold text-foreground">Subject: {draft.subject}</p>
        <p className="mt-2 whitespace-pre-line text-muted-foreground">{draft.body}</p>
      </details>
    </section>
  );
}
