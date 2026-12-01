import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { StacyWorkspace } from "@/components/StacyWorkspace";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Royalty Estates — AI Stacy Workspace" },
      {
        name: "description",
        content: "Private DeKalb County, GA fixed-price residential acquisition workspace with AI Stacy.",
      },
      { property: "og:title", content: "Royalty Estates — AI Stacy Workspace" },
      {
        property: "og:description",
        content: "Private DeKalb County, GA fixed-price residential acquisition workspace with AI Stacy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <WorkspaceShell>
      <StacyWorkspace />
    </WorkspaceShell>
  );
}
