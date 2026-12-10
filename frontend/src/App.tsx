// Pages de la plateforme (cahier des charges, Tableau 29). Les pages de l'administrateur
// sont chargées à la demande : le chat client n'embarque ni Recharts ni la console.
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router";

import Layout from "./components/Layout";
import RequireRole from "./components/RequireRole";
import { useOwner } from "./lib/owner";
import ChatPage from "./pages/ChatPage";
import ClientLoginPage from "./pages/ClientLoginPage";
import HistoryPage from "./pages/HistoryPage";
import LoginPage from "./pages/LoginPage";
import NotFoundPage from "./pages/NotFoundPage";
import RegisterPage from "./pages/RegisterPage";

const AdminPage = lazy(() => import("./pages/AdminPage"));
const ConsolePage = lazy(() => import("./pages/ConsolePage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));

export default function App() {
  // Une conversation par compte : la page est remontée quand le compte change.
  const owner = useOwner()?.key ?? "anonyme";
  return (
    <Suspense fallback={<p className="p-6 text-texte-2">Chargement…</p>}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<ChatPage key={owner} />} />
          <Route path="historique" element={<HistoryPage key={owner} />} />
          <Route path="connexion" element={<ClientLoginPage />} />
          <Route path="inscription" element={<RegisterPage />} />
          <Route path="admin/connexion" element={<LoginPage />} />
          <Route
            path="suivi"
            element={
              <RequireRole roles={["admin"]}>
                <ConsolePage key="admin" mode="admin" />
              </RequireRole>
            }
          />
          <Route
            path="conseiller"
            element={
              <RequireRole roles={["conseiller"]}>
                <ConsolePage key="conseiller" mode="conseiller" />
              </RequireRole>
            }
          />
          <Route path="console" element={<Navigate to="/suivi" replace />} />
          <Route
            path="tableau-de-bord"
            element={
              <RequireRole roles={["admin"]}>
                <DashboardPage />
              </RequireRole>
            }
          />
          <Route
            path="administration"
            element={
              <RequireRole roles={["admin"]}>
                <AdminPage />
              </RequireRole>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
