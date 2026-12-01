import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { StacyWorkspace } from "@/components/StacyWorkspace";

export const Route = createFileRoute("/sessions/$sessionId")({
  head: () => ({
    meta: [
      { title: "AI Stacy Session — Royalty Estates" },
      { name: "description", content: "Persistent AI Stacy real-estate research session." },
      { property: "og:title", content: "AI Stacy Session — Royalty Estates" },
      { property: "og:description", content: "Persistent AI Stacy real-estate research session." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SessionRoute,
});

function SessionRoute() {
  const { sessionId } = Route.useParams();
  return (
    <WorkspaceShell activeSessionId={sessionId}>
      <StacyWorkspace key={sessionId} sessionId={sessionId} />
    </WorkspaceShell>
  );
}