import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

export default function RequireAuth() {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p className="list-state" role="status">Cargando sesión…</p>;
  if (!session) return <Navigate to="/login" replace state={{ from: { pathname: location.pathname, search: location.search } }} />;
  return <Outlet />;
}
