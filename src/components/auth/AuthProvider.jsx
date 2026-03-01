import { useEffect } from 'react';
import { supabase } from '../../services/supabase/client';
import { useAuthStore } from '../../stores/useAuthStore';

export default function AuthProvider({ children }) {
  const { initAuth, setSession } = useAuthStore();

  useEffect(() => {
    initAuth();
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => {
      sub?.subscription?.unsubscribe?.();
    };
  }, [initAuth, setSession]);

  return children;
}

