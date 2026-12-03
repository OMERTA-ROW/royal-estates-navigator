import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Inbox,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  approveAndSendRecordsRequest,
  cancelRecordsRequest,
  checkInboxNow,
  draftCountyRecordsRequests,
  getAutopilotDashboard,
  recheckWatchlistNow,
  resolveReviewItem,
  updateCountySchedule,
} from "@/lib/autopilot.functions";
import { formatCurrency, formatTimestamp } from "@/lib/dekalb";
import type { AutopilotCadence } from "@/lib/autopilot";
import { toast } from "sonner";

export const Route = createFileRoute("/workspace/autopilot")({
  head: () => ({
    meta: [
      { title: "County Records Autopilot — Royalty Estates" },
      {
        name: "description",
        content:
          "Draft and approve Georgia Open Records requests, auto-ingest county replies, track Coming Up watchlist parcels, and review activity.",
      },
      { property: "og:title", content: "County Records Autopilot — Royalty Estates" },
      {
        property: "og:description",
        content:
          "Draft and approve Georgia Open Records requests, auto-ingest county replies, track Coming Up watchlist parcels, and review activity.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AutopilotPage,
});

type TabKey = "outbox" | "review" | "watchlist" | "schedule";

function AutopilotPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>("outbox");
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchDashboard = useServerFn(getAutopilotDashboard);
  const runDraft = useServerFn(draftCountyRecordsRequests);
  const runApprove = useServerFn(approveAndSendRecordsRequest);
  const runCancel = useServerFn(cancelRecordsRequest);
  const runCheckInbox = useServerFn(checkInboxNow);
  const runRecheckWatchlist = useServerFn(recheckWatchlistNow);
  const runUpdateSchedule = useServerFn(updateCountySchedule);
  const runResolveReview = useServerFn(resolveReviewItem);

  const { data, isLoading } = useQuery({
    queryKey: ["autopilot-dashboard", user?.id],
    enabled: !!user?.id,
    queryFn: () => fetchDashboard(),
  });

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["autopilot-dashboard"] });
    await queryClient.invalidateQueries({ queryKey: ["properties"] });
  };

  const handleDraftDeKalb = async () => {
    setBusyId("draft");
    try {
      const res = await runDraft({ data: { countyKey: "dekalb_ga" } });
      toast.success(
        res.draftedCount > 0
          ? `Drafted ${res.draftedCount} request(s) into Outbox — needs approval.`
          : "All DeKalb offices already have a pending draft in the Outbox.",
      );
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to draft requests.");
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (requestId: string) => {
    setBusyId(requestId);
    try {
      const res = await runApprove({ data: { requestId } });
      toast.success(`Sent! Reply due ${res.replyDueAt.slice(0, 10)} (3 business days).`);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send email.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (requestId: string) => {
    setBusyId(requestId);
    try {
      await runCancel({ data: { requestId } });
      toast.success("Draft cancelled.");
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel draft.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCheckInbox = async () => {
    setBusyId("inbox");
    try {
      const res = await runCheckInbox();
      if (!res.connected) {
        toast.error(res.message ?? "Connect Gmail first.");
      } else {
        toast.success(
          `Checked ${res.messagesChecked} email(s): ${res.primeAddedOrUpdated} Prime, ${res.watchlistAdded} Watchlist, ${res.queuedForReview} Needs Review.`,
        );
      }
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Inbox check failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRecheckWatchlist = async () => {
    setBusyId("watchlist");
    try {
      const res = await runRecheckWatchlist();
      toast.success(
        res.promotedCount > 0
          ? `Promoted ${res.promotedCount} parcel(s) into Prime Estates!`
          : `Checked ${res.checkedCount} watchlist parcel(s) — none ready for promotion yet.`,
      );
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Watchlist check failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCadenceChange = async (
    countyKey: string,
    cadence: AutopilotCadence,
    enabled: boolean,
  ) => {
    setBusyId(countyKey);
    try {
      await runUpdateSchedule({ data: { countyKey, cadence, enabled } });
      toast.success("County schedule updated.");
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update schedule.");
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveReview = async (id: string, status: "resolved" | "dismissed") => {
    setBusyId(id);
    try {
      await runResolveReview({ data: { id, status } });
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update review item.");
    } finally {
      setBusyId(null);
    }
  };

  const outbox = (data?.requests ?? []).filter((r) => r.status === "pending_approval");
  const tracked = (data?.requests ?? []).filter(
    (r) => r.status !== "pending_approval" && r.status !== "cancelled",
  );
  const reviewQueue = data?.reviewQueue ?? [];
  const watchlist = data?.watchlist ?? [];
  const schedules = data?.schedules ?? [];
  const activityLog = data?.activityLog ?? [];
  const gmail = data?.gmailStatus;

  return (
    <WorkspaceShell>
      <div className="mx-auto w-full max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-semibold text-foreground">
              County Records Autopilot
            </h1>
            <p className="text-xs text-muted-foreground">
              Georgia Open Records requests (approval required), reply auto-ingest, and Coming Up
              watchlist.
            </p>
          </div>
          {user && (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleDraftDeKalb}
                disabled={busyId !== null}
              >
                <Mail className="mr-1.5 h-3.5 w-3.5" />
                Draft DeKalb Requests
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleCheckInbox}
                disabled={busyId !== null}
              >
                <Inbox className="mr-1.5 h-3.5 w-3.5" />
                Check Inbox
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleRecheckWatchlist}
                disabled={busyId !== null}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Re-check Watchlist
              </Button>
            </div>
          )}
        </div>

        {!user ? (
          <div className="rounded-xl border border-border bg-card/80 p-6 text-center text-xs text-muted-foreground">
            <p>Sign in as the owner to manage County Records Autopilot.</p>
            <Link to="/auth" className="mt-3 inline-block font-medium text-crown underline">
              Owner Sign In
            </Link>
          </div>
        ) : (
          <>
            {/* Gmail Mailbox Connection Card */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/80 p-4 text-xs">
              <div className="flex items-start gap-2.5">
                {gmail?.connected ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-crown" />
                )}
                <div>
                  <p className="font-semibold text-foreground">
                    Stacy Mailbox:{" "}
                    {gmail?.connectedMailbox ??
                      gmail?.expectedMailbox ??
                      "royalestates28th@gmail.com"}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    {gmail?.connected
                      ? "Connected via Gmail OAuth. Nothing sends until you click Approve."
                      : "Not connected yet. Sign in to royalestates28th@gmail.com via Lovable's Gmail connector (no password stored)."}
                  </p>
                </div>
              </div>
              {!gmail?.connected && gmail?.connectUrl && (
                <a
                  href={gmail.connectUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90"
                >
                  Connect Gmail
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {/* Simple Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
              {(
                [
                  { id: "outbox", label: `Outbox & Requests (${outbox.length} pending)` },
                  { id: "review", label: `Needs Review (${reviewQueue.length})` },
                  {
                    id: "watchlist",
                    label: `Coming Up Watchlist (${watchlist.filter((w) => w.status === "watching").length})`,
                  },
                  { id: "schedule", label: `Schedule & Activity (${activityLog.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === t.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {isLoading ? (
              <p className="text-xs text-muted-foreground">Loading autopilot workspace…</p>
            ) : tab === "outbox" ? (
              <div className="space-y-5">
                <section className="space-y-2.5">
                  <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-crown">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Outbox — needs approval ({outbox.length})
                  </h2>
                  {outbox.length === 0 ? (
                    <p className="rounded-xl border border-border bg-card/60 p-4 text-xs text-muted-foreground">
                      No pending drafts. Click "Draft DeKalb Requests" to prepare Georgia Open
                      Records requests for your approval.
                    </p>
                  ) : (
                    outbox.map((req) => (
                      <div
                        key={req.id}
                        className="space-y-2 rounded-xl border border-crown/40 bg-card/80 p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-foreground">{req.office_name}</p>
                            <p className="text-muted-foreground">To: {req.recipient_email}</p>
                            <p className="mt-0.5 text-foreground/90">{req.subject}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => handleApprove(req.id)}
                              disabled={busyId !== null || !gmail?.connected}
                            >
                              <Send className="mr-1.5 h-3.5 w-3.5" />
                              Approve & Send
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleCancel(req.id)}
                              disabled={busyId !== null}
                            >
                              <XCircle className="mr-1 h-3.5 w-3.5" />
                              Cancel
                            </Button>
                          </div>
                        </div>
                        <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg bg-background/60 p-2.5 font-sans text-[11px] text-muted-foreground">
                          {req.body}
                        </pre>
                      </div>
                    ))
                  )}
                </section>

                <section className="space-y-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Sent & Tracked Requests ({tracked.length})
                  </h2>
                  {tracked.length === 0 ? (
                    <p className="rounded-xl border border-border bg-card/60 p-4 text-xs text-muted-foreground">
                      No requests sent yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {tracked.map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card/70 p-3.5 text-xs"
                        >
                          <div>
                            <p className="font-medium text-foreground">{req.office_name}</p>
                            <p className="text-muted-foreground">
                              Sent: {req.sent_at ? formatTimestamp(req.sent_at) : "—"} · Reply due
                              (GA 3 business days):{" "}
                              {req.reply_due_at ? req.reply_due_at.slice(0, 10) : "—"}
                            </p>
                          </div>
                          <span className="rounded-full border border-border bg-background/70 px-2.5 py-0.5 text-[11px] font-medium capitalize text-foreground">
                            {req.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            ) : tab === "review" ? (
              <div className="space-y-2.5">
                {reviewQueue.length === 0 ? (
                  <p className="rounded-xl border border-border bg-card/60 p-4 text-xs text-muted-foreground">
                    No unreadable or uncertain county reply items waiting for review.
                  </p>
                ) : (
                  reviewQueue.map((item) => (
                    <div
                      key={item.id}
                      className="space-y-2 rounded-xl border border-border bg-card/80 p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-foreground">
                            {item.subject || item.attachment_name || "County Reply Item"}
                          </p>
                          <p className="text-crown">{item.reason}</p>
                          {item.sender_email && (
                            <p className="text-muted-foreground">From: {item.sender_email}</p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleResolveReview(item.id, "resolved")}
                            disabled={busyId !== null}
                          >
                            Mark Resolved
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleResolveReview(item.id, "dismissed")}
                            disabled={busyId !== null}
                          >
                            Dismiss
                          </Button>
                        </div>
                      </div>
                      {item.raw_snippet && (
                        <p className="rounded bg-background/60 p-2 font-mono text-[11px] text-muted-foreground">
                          {item.raw_snippet}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : tab === "watchlist" ? (
              <div className="space-y-2.5">
                <p className="text-xs text-muted-foreground">
                  Delinquent parcels headed to auction and parcels with 12–24 month redemption
                  windows. These stay separate from Prime Estates until promoted.
                </p>
                {watchlist.length === 0 ? (
                  <p className="rounded-xl border border-border bg-card/60 p-4 text-xs text-muted-foreground">
                    No Coming Up watchlist parcels yet. Click "Re-check Watchlist" or "Refresh
                    county data" to scan.
                  </p>
                ) : (
                  watchlist.map((w) => (
                    <div
                      key={w.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card/75 p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-foreground">
                          {w.address} <span className="text-muted-foreground">({w.parcel_id})</span>
                        </p>
                        <p className="text-muted-foreground">
                          {w.watch_reason === "scheduled_auction"
                            ? "Headed to auction"
                            : "Redemption 12–24 months"}
                          {w.redemption_deadline
                            ? ` · Redemption ends ${w.redemption_deadline}`
                            : ""}
                          {w.back_taxes !== null
                            ? ` · Back taxes ${formatCurrency(w.back_taxes)}`
                            : ""}
                        </p>
                        {w.notes && <p className="mt-0.5 text-emerald-400">{w.notes}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] capitalize">
                          {w.status}
                        </span>
                        {w.promoted_property_id && (
                          <Link
                            to="/workspace/properties/$propertyId"
                            params={{ propertyId: w.promoted_property_id }}
                            className="text-crown underline"
                          >
                            View in Prime
                          </Link>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="space-y-5">
                <section className="space-y-2.5">
                  <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Per-County Request Schedule
                  </h2>
                  {schedules.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/80 p-4 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{s.county_label}</p>
                        <p className="text-muted-foreground">
                          Next scheduled draft:{" "}
                          {s.next_request_due_at ? s.next_request_due_at.slice(0, 10) : "—"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Schedule cadence for ${s.county_label}`}
                          value={s.cadence}
                          disabled={busyId !== null}
                          onChange={(e) =>
                            handleCadenceChange(
                              s.county_key,
                              e.target.value as AutopilotCadence,
                              s.enabled,
                            )
                          }
                          className="rounded-md border border-border bg-background px-2.5 py-1 text-xs text-foreground"
                        >
                          <option value="quarterly">Every quarter (3 months)</option>
                          <option value="semiannual">Every 6 months</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </section>

                <section className="space-y-2.5">
                  <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    Activity Log
                  </h2>
                  {activityLog.length === 0 ? (
                    <p className="rounded-xl border border-border bg-card/60 p-4 text-xs text-muted-foreground">
                      No autopilot activity recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {activityLog.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-border/70 bg-card/60 px-3.5 py-2.5 text-xs"
                        >
                          <p className="text-foreground">{entry.summary}</p>
                          <span className="text-[11px] text-muted-foreground">
                            {formatTimestamp(entry.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
