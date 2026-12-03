import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Search,
  Building2,
  Bookmark,
  Compass,
  BarChart3,
  ShieldCheck,
  FileText,
  FileSpreadsheet,
  Workflow,
  Mail,
  MessageSquare,
  Trash2,
  LogOut,
  LogIn,
  Menu,
  X,
  User,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { RoyaltyWordmark } from "@/components/CrownMark";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const NAV_ITEMS = [
  { label: "Property Search", to: "/workspace/property-search", icon: Search },
  { label: "Prime Property Index", to: "/workspace/prime-index", icon: Building2 },
  { label: "Saved Properties", to: "/workspace/saved", icon: Bookmark },
  { label: "Acquisition Opportunities", to: "/workspace/opportunities", icon: Compass },
  { label: "Market Research/Comps", to: "/workspace/market-research", icon: BarChart3 },
  { label: "Due Diligence", to: "/workspace/due-diligence", icon: ShieldCheck },
  { label: "Documents", to: "/workspace/documents", icon: FileText },
  { label: "Reports", to: "/workspace/reports", icon: FileSpreadsheet },
  { label: "Records Autopilot", to: "/workspace/autopilot", icon: Mail },
  { label: "Workflows", to: "/workspace/workflows", icon: Workflow },
] as const;

export function WorkspaceShell({
  children,
  activeSessionId,
}: {
  children: ReactNode;
  activeSessionId?: string;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: sessions = [] } = useQuery({
    queryKey: ["chat_sessions", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_sessions")
        .select("id, title, updated_at")
        .order("updated_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });

  async function handleDeleteSession(id: string) {
    const { error } = await supabase.from("chat_sessions").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["chat_sessions"] });
    if (activeSessionId === id) {
      navigate({ to: "/" });
    }
  }

  async function handleSignOut() {
    await signOut();
    queryClient.clear();
    toast.success("Signed out");
    navigate({ to: "/" });
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center justify-between border-b border-sidebar-border px-3 py-3">
        <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center">
          <RoyaltyWordmark compact />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="rounded-md p-1 text-muted-foreground hover:bg-sidebar-accent md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-2">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex w-full items-center gap-2 rounded-lg border border-sidebar-border bg-sidebar-accent/70 px-3 py-2 text-xs font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
        >
          <Plus className="h-3.5 w-3.5 text-crown" />
          <span>New</span>
        </Link>
      </div>

      <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-2 pb-2">
        <div className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs transition-colors",
                  active
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="mt-4 border-t border-sidebar-border pt-3">
          <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Sessions
          </p>
          {!user ? (
            <p className="px-2.5 text-[11px] text-muted-foreground">
              Sign in to save AI Stacy sessions.
            </p>
          ) : sessions.length === 0 ? (
            <p className="px-2.5 text-[11px] text-muted-foreground">No saved sessions yet.</p>
          ) : (
            <div className="space-y-0.5">
              {sessions.map((s) => {
                const isCurrent = activeSessionId === s.id;
                return (
                  <div
                    key={s.id}
                    className={cn(
                      "group flex items-center justify-between rounded-md pr-1 text-xs",
                      isCurrent
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50",
                    )}
                  >
                    <Link
                      to="/sessions/$sessionId"
                      params={{ sessionId: s.id }}
                      onClick={() => setMobileOpen(false)}
                      className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5"
                    >
                      <MessageSquare className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <span className="truncate">{s.title}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteSession(s.id)}
                      aria-label={`Delete session ${s.title}`}
                      className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      <div className="border-t border-sidebar-border p-2.5">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <User className="h-3.5 w-3.5" />
              </div>
              <span className="truncate text-xs text-sidebar-foreground">{user.email}</span>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              className="rounded p-1 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <Link
            to="/auth"
            onClick={() => setMobileOpen(false)}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Owner Sign In</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-background text-foreground">
      <aside className="hidden w-[230px] shrink-0 border-r border-sidebar-border md:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="w-[230px] shrink-0 border-r border-sidebar-border shadow-2xl">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Close sidebar backdrop"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-background/70 backdrop-blur-xs"
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col cosmic-canvas">
        <header className="flex items-center justify-between border-b border-border/60 px-3 py-2.5 md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="rounded-md p-1.5 text-foreground hover:bg-accent"
          >
            <Menu className="h-5 w-5" />
          </button>
          <RoyaltyWordmark compact />
          <Link
            to="/auth"
            className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {user ? "Owner" : "Sign In"}
          </Link>
        </header>
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
