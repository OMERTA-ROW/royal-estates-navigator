import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileText, Sparkles, Upload } from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { draftLegalDocument, evaluateDocument } from "@/lib/stacy.functions";
import {
  DRAFT_TEMPLATES,
  LEGAL_DISCLAIMER,
  downloadBlob,
  formatTimestamp,
  type DraftTemplateId,
} from "@/lib/dekalb";
import { generateDraftDocxBlob, generateDraftPdfBlob } from "@/lib/draft-export";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export const Route = createFileRoute("/workspace/documents")({
  head: () => ({
    meta: [
      { title: "Documents & PDF Evaluation — Royalty Estates" },
      {
        name: "description",
        content: "Import DeKalb County PDFs and records for AI Stacy evaluation.",
      },
      { property: "og:title", content: "Documents & PDF Evaluation — Royalty Estates" },
      {
        property: "og:description",
        content: "Import DeKalb County PDFs and records for AI Stacy evaluation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DocumentsPage,
});

function DocumentsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [fileName, setFileName] = useState("");
  const [docType, setDocType] = useState("DeKalb Tax / Deed Record");
  const [sourceUrl, setSourceUrl] = useState("");
  const [rawText, setRawText] = useState("");
  const [evaluating, setEvaluating] = useState(false);

  const [templateId, setTemplateId] = useState<DraftTemplateId>("land_bank_application");
  const [selectedPropertyId, setSelectedPropertyId] = useState("");
  const [draftNotes, setDraftNotes] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [generatedDraft, setGeneratedDraft] = useState<{
    title: string;
    templateId: DraftTemplateId;
    body: string;
    generatedAt: string;
  } | null>(null);
  const runDraft = useServerFn(draftLegalDocument);

  const { data: properties = [] } = useQuery({
    queryKey: ["properties", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("properties")
        .select("id, parcel_id, address, city")
        .order("updated_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: docs = [] } = useQuery({
    queryKey: ["property_documents", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("property_documents")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setRawText(text.slice(0, 20000));
  }

  async function handleEvaluate(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      toast.error("Sign in as the owner to evaluate documents.");
      return;
    }
    setEvaluating(true);
    try {
      await evaluateDocument({
        data: {
          fileName,
          docType,
          rawText,
          ...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}),
        },
      });
      toast.success("Document evaluated and saved");
      setFileName("");
      setSourceUrl("");
      setRawText("");
      await queryClient.invalidateQueries({ queryKey: ["property_documents"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setEvaluating(false);
    }
  }

  async function handleGenerateDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      toast.error("Sign in as the owner to draft documents.");
      return;
    }
    setDrafting(true);
    try {
      const res = await runDraft({
        data: {
          templateId,
          ...(selectedPropertyId ? { propertyId: selectedPropertyId } : {}),
          ...(draftNotes.trim() ? { customNotes: draftNotes.trim() } : {}),
        },
      });
      setGeneratedDraft(res);
      toast.success("Watermarked draft generated for review.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate draft.");
    } finally {
      setDrafting(false);
    }
  }

  async function handleDownloadPdf() {
    if (!generatedDraft) return;
    const blob = await generateDraftPdfBlob({
      title: generatedDraft.title,
      body: generatedDraft.body,
    });
    downloadBlob(blob, `${generatedDraft.templateId}-DRAFT.pdf`);
  }

  async function handleDownloadDocx() {
    if (!generatedDraft) return;
    const blob = await generateDraftDocxBlob({
      title: generatedDraft.title,
      body: generatedDraft.body,
    });
    downloadBlob(blob, `${generatedDraft.templateId}-DRAFT.docx`);
  }

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="font-display text-xl font-semibold text-foreground">
            Documents &amp; Manual Import
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Upload or paste DeKalb County tax bills, qPublic exports, or GSCCCA deed/lien text for
            AI Stacy to evaluate.
          </p>
        </div>

        <section className="space-y-3 rounded-xl border border-crown/30 bg-card/80 p-4">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkles className="h-4 w-4 text-crown" />
              AI Stacy Document Drafting &amp; Filing Guidance (Watermarked Drafts)
            </h2>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Generate watermarked DRAFT paperwork with official DeKalb County &amp; GSCCCA filing
              steps. Nothing is submitted or e-filed automatically. {LEGAL_DISCLAIMER}
            </p>
          </div>
          <form onSubmit={handleGenerateDraft} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                aria-label="Document draft template"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value as DraftTemplateId)}
                className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
              >
                {DRAFT_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Select property"
                value={selectedPropertyId}
                onChange={(e) => setSelectedPropertyId(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
              >
                <option value="">No specific property (use placeholders)</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.address} ({p.parcel_id})
                  </option>
                ))}
              </select>
            </div>
            <Textarea
              rows={2}
              placeholder="Optional notes (e.g., entity/trust name, redemption date, or specific questions)..."
              value={draftNotes}
              onChange={(e) => setDraftNotes(e.target.value)}
            />
            <Button type="submit" disabled={drafting || !user}>
              {drafting ? "AI Stacy is drafting..." : "Generate Watermarked Draft"}
            </Button>
          </form>

          {generatedDraft && (
            <div className="space-y-3 rounded-lg border border-border bg-background/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="rounded bg-destructive/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-destructive">
                    WATERMARKED DRAFT — FOR REVIEW ONLY
                  </span>
                  <p className="mt-1 text-xs font-semibold text-foreground">
                    {generatedDraft.title}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDownloadPdf()}
                    className="h-7 gap-1 px-2.5 text-[11px]"
                  >
                    <Download className="h-3 w-3" /> PDF Draft
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDownloadDocx()}
                    className="h-7 gap-1 px-2.5 text-[11px]"
                  >
                    <Download className="h-3 w-3" /> DOCX Draft
                  </Button>
                </div>
              </div>
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded border border-border/60 bg-card/60 p-3 font-sans text-xs leading-relaxed text-foreground">
                {generatedDraft.body}
              </pre>
            </div>
          )}
        </section>

        <form
          onSubmit={handleEvaluate}
          className="space-y-3 rounded-xl border border-border bg-card/80 p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              placeholder="Document name (e.g. 15-178-02-014-tax-bill.pdf)"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              required
            />
            <Input
              placeholder="Document type"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
            />
          </div>
          <Input
            placeholder="Source URL (optional)"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
          />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-secondary px-3 py-1.5 text-xs text-secondary-foreground hover:bg-accent">
            <Upload className="h-3.5 w-3.5" />
            <span>Load from local file (.txt, .csv, .pdf text)</span>
            <input
              type="file"
              accept=".txt,.csv,.md,.pdf"
              className="hidden"
              onChange={(e) => void handleFileUpload(e.target.files?.[0])}
            />
          </label>
          <Textarea
            rows={5}
            placeholder="Paste county record or PDF text here..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            required
          />
          <Button type="submit" disabled={evaluating}>
            {evaluating ? "AI Stacy is evaluating..." : "Evaluate & Save Document"}
          </Button>
        </form>

        <div className="space-y-3">
          {docs.map((d) => (
            <div key={d.id} className="rounded-xl border border-border bg-card/75 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 font-semibold text-foreground">
                  <FileText className="h-4 w-4 text-crown" />
                  {d.file_name}
                </p>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {formatTimestamp(d.retrieved_at)}
                </span>
              </div>
              {d.extracted_parcel_id && (
                <p className="mt-1 font-mono text-[11px] text-crown">
                  Detected Parcel: {d.extracted_parcel_id}
                </p>
              )}
              <p className="mt-2 whitespace-pre-wrap leading-relaxed text-muted-foreground">
                {d.evaluation_summary}
              </p>
            </div>
          ))}
        </div>
      </div>
    </WorkspaceShell>
  );
}
