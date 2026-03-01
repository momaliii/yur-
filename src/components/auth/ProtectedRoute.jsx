import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/useAuthStore';

export default function ProtectedRoute({ children }) {
  const { session, isAuthLoading } = useAuthStore();
  if (isAuthLoading) return null;
  if (!session) return <Navigate to="/login" replace />;
  return children;
}

