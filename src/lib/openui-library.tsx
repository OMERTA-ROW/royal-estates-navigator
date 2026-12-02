import { createLibrary, createParser, defineComponent } from "@openuidev/react-lang";
import { z } from "zod";

const STATUS_TONE_CLASSES: Record<string, string> = {
  ready: "border-crown/40 bg-crown/10 text-crown",
  pending: "border-border bg-secondary text-secondary-foreground",
  warning: "border-crown/30 bg-secondary text-foreground",
  blocked: "border-destructive/40 bg-destructive/10 text-destructive",
  info: "border-border bg-muted text-muted-foreground",
};

export const StatusCard = defineComponent({
  name: "StatusCard",
  props: z.object({
    title: z.string(),
    value: z.string(),
    status: z.enum(["ready", "pending", "warning", "blocked", "info"]).optional(),
    detail: z.string().optional(),
  }),
  description:
    "Informational status card showing a metric, readiness state, or verification status.",
  component: ({ props }) => {
    const tone = STATUS_TONE_CLASSES[props.status ?? "info"] ?? STATUS_TONE_CLASSES["info"];
    return (
      <article
        aria-label={props.title}
        className="rounded-lg border border-border bg-card/85 p-3.5 text-card-foreground"
      >
        <div className="flex items-start justify-between gap-2">
          <h4 className="text-xs font-medium text-muted-foreground">{props.title}</h4>
          {props.status && (
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${tone}`}
            >
              {props.status}
            </span>
          )}
        </div>
        <p className="mt-1.5 text-base font-semibold text-foreground">{props.value}</p>
        {props.detail && (
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{props.detail}</p>
        )}
      </article>
    );
  },
});

export const InfoListItem = defineComponent({
  name: "InfoListItem",
  props: z.object({
    label: z.string(),
    value: z.string().optional(),
    note: z.string().optional(),
  }),
  description: "Single informational row inside an InfoList.",
  component: ({ props }) => (
    <li className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-medium text-foreground">{props.label}</span>
        {props.value && <span className="text-xs text-crown">{props.value}</span>}
      </div>
      {props.note && <p className="text-xs leading-relaxed text-muted-foreground">{props.note}</p>}
    </li>
  ),
});

export const InfoList = defineComponent({
  name: "InfoList",
  props: z.object({
    heading: z.string().optional(),
    items: z.array(InfoListItem.ref),
  }),
  description:
    "Accessible list of informational items such as checklist steps, office contacts, or blockers.",
  component: ({ props, renderNode }) => (
    <div className="rounded-lg border border-border bg-card/75 p-3.5">
      {props.heading && (
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {props.heading}
        </h4>
      )}
      <ul className="divide-y divide-border/60">{renderNode(props.items)}</ul>
    </div>
  ),
});

export const SummarySection = defineComponent({
  name: "SummarySection",
  props: z.object({
    heading: z.string(),
    body: z.string(),
    callout: z.string().optional(),
  }),
  description:
    "Informational narrative summary section with an optional compliance or blocker callout.",
  component: ({ props }) => (
    <section className="rounded-lg border border-border bg-card/75 p-3.5">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">
        {props.heading}
      </h4>
      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
        {props.body}
      </p>
      {props.callout && (
        <p className="mt-2 rounded-md border border-crown/30 bg-secondary/70 px-2.5 py-1.5 text-xs text-muted-foreground">
          {props.callout}
        </p>
      )}
    </section>
  ),
});

export const SummaryPanel = defineComponent({
  name: "SummaryPanel",
  props: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    children: z.array(z.union([StatusCard.ref, InfoList.ref, SummarySection.ref])),
  }),
  description: "Root informational container grouping status cards, lists, and summary sections.",
  component: ({ props, renderNode }) => (
    <section
      aria-label={props.title}
      className="w-full space-y-3 rounded-xl border border-border bg-card/60 p-4"
    >
      <header className="space-y-0.5">
        <h3 className="text-sm font-semibold text-foreground">{props.title}</h3>
        {props.subtitle && <p className="text-xs text-muted-foreground">{props.subtitle}</p>}
      </header>
      <div className="space-y-3">{renderNode(props.children)}</div>
    </section>
  ),
});

export const stacyOpenUILibrary = createLibrary({
  root: "SummaryPanel",
  components: [SummaryPanel, StatusCard, InfoList, InfoListItem, SummarySection],
});

let cachedParser: ReturnType<typeof createParser> | null = null;

function getOpenUIParser() {
  if (!cachedParser) {
    cachedParser = createParser(stacyOpenUILibrary.toJSONSchema(), "SummaryPanel");
  }
  return cachedParser;
}

export function extractOpenUICandidate(content: string): string | null {
  const trimmed = content.trim();
  if (!trimmed) return null;

  const fenced = trimmed.match(/^```(?:openui|openui-lang)\s*\n([\s\S]*?)\n```$/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  if (/^root\s*=\s*SummaryPanel\s*\(/m.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function validateOpenUIResponse(content: string): {
  isOpenUI: boolean;
  code: string | null;
} {
  const candidate = extractOpenUICandidate(content);
  if (!candidate) return { isOpenUI: false, code: null };

  try {
    const result = getOpenUIParser().parse(candidate);
    const hasErrors =
      !result.root ||
      result.meta.incomplete ||
      result.meta.errors.length > 0 ||
      result.meta.unresolved.length > 0;

    if (hasErrors) {
      return { isOpenUI: false, code: null };
    }
    return { isOpenUI: true, code: candidate };
  } catch {
    return { isOpenUI: false, code: null };
  }
}

export function getStacyOpenUIPrompt(): string {
  return stacyOpenUILibrary.prompt({
    additionalRules: [
      "Output ONLY valid OpenUI Lang starting with `root = SummaryPanel(...)` using only SummaryPanel, StatusCard, InfoList, InfoListItem, and SummarySection.",
      "Never include HTML, scripts, clickable actions, forms, or invented real-estate data.",
    ],
  });
}
