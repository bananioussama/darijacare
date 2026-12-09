// Garde côté interface : redirige vers la connexion administrateur. Les droits réels sont
// vérifiés par l'API à chaque requête ; cette garde ne fait qu'éviter des pages vides.
import { Navigate, useLocation } from "react-router";

import type { Role } from "../api/types";
import { useAuth } from "../lib/auth";

export default function RequireRole({
  roles,
  children,
}: {
  roles: Role[];
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user || !roles.includes(user.role)) {
    return <Navigate to="/admin/connexion" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}
