import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../services/supabase/client';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';

export default function AuthCallback() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('processing');
  const [error, setError] = useState(null);

  useEffect(() => {
    const handleAuthCallback = async () => {
      try {
        // Extract hash fragments from URL (Supabase auth redirects use hash fragments)
        const hashParams = new URLSearchParams(window.location.hash.substring(1));
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        const type = hashParams.get('type'); // 'recovery', 'signup', etc.
        const errorParam = hashParams.get('error');
        const errorDescription = hashParams.get('error_description');

        if (errorParam) {
          setError(errorDescription || errorParam);
          setStatus('error');
          return;
        }

        if (accessToken && refreshToken) {
          // Exchange tokens for session
          const { data, error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (sessionError) {
            setError(sessionError.message);
            setStatus('error');
            return;
          }

          // If it's a recovery (password reset), redirect to update password page
          if (type === 'recovery') {
            navigate('/update-password', { replace: true });
            return;
          }

          // Otherwise, redirect to dashboard
          setStatus('success');
          setTimeout(() => {
            navigate('/app', { replace: true });
          }, 1000);
        } else {
          // No tokens in URL - might be a regular page load
          // Check if user is already authenticated
          const { data: { session } } = await supabase.auth.getSession();
          if (session) {
            navigate('/app', { replace: true });
          } else {
            navigate('/login', { replace: true });
          }
        }
      } catch (err) {
        console.error('Auth callback error:', err);
        setError(err?.message || 'Authentication failed');
        setStatus('error');
      }
    };

    handleAuthCallback();
  }, [navigate]);

  if (status === 'processing') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="w-full max-w-md text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-500 mx-auto mb-4"></div>
          <p className="text-slate-400">Completing authentication...</p>
        </Card>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <h1 className="text-2xl font-bold gradient-text mb-2">Authentication Error</h1>
          <p className="text-sm text-red-400 mb-6">{error}</p>
          <Button onClick={() => navigate('/login')} className="w-full">
            Go to Login
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-md text-center">
        <div className="text-emerald-500 text-4xl mb-4">✓</div>
        <h1 className="text-2xl font-bold gradient-text mb-2">Success!</h1>
        <p className="text-slate-400">Redirecting to dashboard...</p>
      </Card>
    </div>
  );
}
