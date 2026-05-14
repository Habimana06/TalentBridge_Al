import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function hasValidToken(session) {
  if (!session || typeof session !== "object") return false;
  return Boolean(session.token || session.accessToken || session.jwt);
}

export default function ProtectedRoute({ children, roles }) {
  const { session } = useAuth();
  const location = useLocation();
  if (!session || !hasValidToken(session)) {
    const from = encodeURIComponent(`${location.pathname}${location.search || ""}`);
    return <Navigate to={`/login?from=${from}`} replace />;
  }
  if (roles && !roles.includes(session.user.role)) return <Navigate to="/" replace />;
  return children;
}
