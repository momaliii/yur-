import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Facebook, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import Card from '../../components/ui/Card';
import { completeFacebookAuth } from '../../services/facebook/facebookService';

export default function FacebookCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const errorParam = searchParams.get('error');

    if (errorParam) {
      setStatus('error');
      setError(errorParam === 'access_denied' 
        ? 'You denied access to your Facebook account.' 
        : 'Authentication failed.');
      return;
    }

    if (!code) {
      setStatus('error');
      setError('No authorization code received.');
      return;
    }

    // Complete OAuth flow
    completeFacebookAuth(code, state)
      .then((result) => {
        setStatus('success');
        // Redirect back to the page they came from
        const returnPath = localStorage.getItem('facebook_oauth_return') || '/app/reports';
        localStorage.removeItem('facebook_oauth_return');
        setTimeout(() => {
          navigate(returnPath);
        }, 2000);
      })
      .catch((err) => {
        setStatus('error');
        setError(err.message || 'Failed to complete authentication.');
      });
  }, [searchParams, navigate]);

  return (
    <div className="flex items-center justify-center min-h-screen p-4">
      <Card className="max-w-md w-full">
        <div className="text-center py-8">
          {status === 'loading' && (
            <>
              <Loader2 className="animate-spin text-indigo-400 mx-auto mb-4" size={48} />
              <h2 className="text-xl font-semibold text-white mb-2">Connecting Facebook...</h2>
              <p className="text-slate-400">Please wait while we complete the connection.</p>
            </>
          )}

          {status === 'success' && (
            <>
              <CheckCircle className="text-green-400 mx-auto mb-4" size={48} />
              <h2 className="text-xl font-semibold text-white mb-2">Successfully Connected!</h2>
              <p className="text-slate-400">Your Facebook account has been connected.</p>
              <p className="text-sm text-slate-500 mt-2">Redirecting...</p>
            </>
          )}

          {status === 'error' && (
            <>
              <XCircle className="text-red-400 mx-auto mb-4" size={48} />
              <h2 className="text-xl font-semibold text-white mb-2">Connection Failed</h2>
              <p className="text-slate-400 mb-4">{error}</p>
              <button
                onClick={() => navigate('/app/reports')}
                className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white"
              >
                Go to Reports
              </button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
