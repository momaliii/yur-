import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/useAuthStore';

export default function AdminRoute({ children }) {
  const { session, isAdmin, isAdminLoading, isAuthLoading } = useAuthStore();
  
  if (isAuthLoading || isAdminLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-500 mx-auto"></div>
          <p className="text-slate-400 mt-4">Verifying admin access...</p>
        </div>
      </div>
    );
  }
  
  if (!session) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/app" replace />;
  
  return children;
}

