import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";
import { ThemeProvider } from "./lib/theme";
import { AppShell } from "./components/AppShell";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { ReconciliationPage } from "./pages/ReconciliationPage";
import { ARPage } from "./pages/ARPage";
import { ReportsPage } from "./pages/ReportsPage";
import { WorkflowsPage } from "./pages/WorkflowsPage";
import { RuleBuilderPage } from "./pages/RuleBuilderPage";
import { CopilotPage } from "./pages/CopilotPage";
import { IngestionPage } from "./pages/IngestionPage";

function Protected({ children }: { children: ReactNode }) {
  const { token, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-full items-center justify-center text-sm text-zinc-500">Loading…</div>
    );
  }
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <Protected>
            <AppShell />
          </Protected>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/reconciliation" element={<ReconciliationPage />} />
        <Route path="/ar" element={<ARPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/workflows" element={<WorkflowsPage />} />
        <Route path="/workflows/builder" element={<RuleBuilderPage />} />
        <Route path="/ingestion" element={<IngestionPage />} />
        <Route path="/copilot" element={<CopilotPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
