import { NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Scale,
  Wallet,
  FileBarChart,
  GitBranch,
  HardDrive,
  Sparkles,
  LogOut,
  Moon,
  Sun,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { cn } from "../lib/cn";

const nav = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { to: "/reconciliation", label: "Reconciliation", icon: Scale },
  { to: "/ar", label: "Accounts Receivable", icon: Wallet },
  { to: "/reports", label: "Reports", icon: FileBarChart },
  { to: "/workflows", label: "Workflows", icon: GitBranch },
  { to: "/ingestion", label: "Data sources", icon: HardDrive },
  { to: "/copilot", label: "AI Copilot", icon: Sparkles },
];

export function AppShell() {
  const { user, logout, canWrite } = useAuth();
  const { resolved, toggle } = useTheme();

  return (
    <div className="flex min-h-full bg-[var(--color-surface)]">
      <aside className="flex w-56 shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-4">
        <div className="mb-6 px-2">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--color-accent)]">
            Autonomous Finance
          </div>
          <div className="mt-1 font-semibold text-zinc-900 dark:text-zinc-100">Operations</div>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white"
                    : "text-zinc-600 hover:bg-white/60 dark:text-zinc-400 dark:hover:bg-zinc-800/60"
                )
              }
            >
              <Icon className="size-4 shrink-0 opacity-80" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-2 border-t border-[var(--color-border)] pt-3">
          <button
            type="button"
            onClick={toggle}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-zinc-600 hover:bg-white/60 dark:text-zinc-400 dark:hover:bg-zinc-800/60"
          >
            {resolved === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            {resolved === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <div className="rounded-lg bg-white/50 px-2 py-2 text-xs dark:bg-zinc-800/50">
            <div className="font-medium text-zinc-900 dark:text-zinc-100">{user?.name}</div>
            <div className="text-zinc-500">{user?.role}</div>
            {!canWrite && <div className="mt-1 text-amber-600 dark:text-amber-400">View only</div>}
          </div>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-zinc-600 hover:bg-red-50 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
          >
            <LogOut className="size-4" />
            Sign out
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-auto p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
