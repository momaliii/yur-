import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { supabase } from '../../services/supabase/client';
import { useAuthStore } from '../../stores/useAuthStore';

export default function Demo() {
  const navigate = useNavigate();
  const { signIn } = useAuthStore();
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const didStartRef = useRef(false);

  useEffect(() => {
    // React StrictMode in dev can run effects twice; guard to avoid creating 2 demo accounts.
    if (didStartRef.current) return;
    didStartRef.current = true;

    const createDemo = async () => {
      setStatus('creating');
      setError(null);

      try {
        const t0 = Date.now();
        // #region agent log
        fetch('http://127.0.0.1:7243/ingest/d9299726-8b9a-48a4-857c-1a92db840895',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Demo.jsx:entry',message:'Demo creation started',data:{hasSupabase:!!supabase,supabaseUrl:import.meta.env.VITE_SUPABASE_URL,hasAnonKey:!!import.meta.env.VITE_SUPABASE_ANON_KEY,anonKeyPrefix:import.meta.env.VITE_SUPABASE_ANON_KEY?.slice(0,20)},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'A,B,D'})}).catch(()=>{});
        // #endregion

        // Verify Supabase client is configured
        if (!supabase) {
          throw new Error('Supabase client not initialized. Please check your environment variables.');
        }

        // #region agent log
        fetch('http://127.0.0.1:7243/ingest/d9299726-8b9a-48a4-857c-1a92db840895',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Demo.jsx:before-invoke',message:'About to invoke demo-create',data:{supabaseFunctionsUrl:supabase?.functions?.url},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'C,E'})}).catch(()=>{});
        // #endregion

        // Call the demo-create edge function
        // The Supabase client automatically adds the anon key header
        const { data, error: invokeError } = await supabase.functions.invoke('demo-create', {
          body: {},
        });

        // #region agent log
        fetch('http://127.0.0.1:7243/ingest/d9299726-8b9a-48a4-857c-1a92db840895',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Demo.jsx:after-invoke',message:'Invoke completed',data:{invokeMs:Date.now()-t0,hasData:!!data,hasError:!!invokeError,errorMsg:invokeError?.message,errorStatus:invokeError?.context?.status,dataKeys:data?Object.keys(data):null},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'A,B,C,D,E'})}).catch(()=>{});
        // #endregion

        if (invokeError) {
          // Extract more detailed error information
          const errorMessage = invokeError.message || 'Failed to create demo account';
          const status = invokeError?.context?.status;
          const errorBody = invokeError?.context?.body;
          const detailedError = errorBody?.error || errorBody?.message || errorMessage;
          
          console.error('Demo creation error details:', {
            message: errorMessage,
            status,
            body: errorBody,
            fullError: invokeError,
          });
          
          // Provide user-friendly error messages
          if (status === 401) {
            throw new Error(
              'Authentication failed. The demo function may not be deployed or configured correctly. ' +
              'Please ensure: 1) The function is deployed to Supabase, 2) Environment variables (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are set in Supabase Dashboard.'
            );
          } else if (status === 404) {
            throw new Error('Demo function not found. Please deploy the function using: supabase functions deploy demo-create');
          } else if (status === 500) {
            throw new Error(detailedError || 'Server error while creating demo account. Please try again.');
          }
          
          throw new Error(detailedError || `Failed to create demo account${status ? ` (${status})` : ''}`);
        }

        if (!data?.success || !data?.email || !data?.password) {
          throw new Error('Invalid response from demo creation service');
        }

        // Sign in with the demo credentials
        setStatus('signing_in');
        const tSignIn = Date.now();
        await signIn({ email: data.email, password: data.password });
        // #region agent log
        fetch('http://127.0.0.1:7243/ingest/d9299726-8b9a-48a4-857c-1a92db840895',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Demo.jsx:after-signin',message:'Signed in',data:{signInMs:Date.now()-tSignIn,totalMs:Date.now()-t0},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'PERF'})}).catch(()=>{});
        // #endregion

        // Navigate to app
        navigate('/app', { replace: true });
      } catch (err) {
        // #region agent log
        fetch('http://127.0.0.1:7243/ingest/d9299726-8b9a-48a4-857c-1a92db840895',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Demo.jsx:catch',message:'Caught error',data:{errMessage:err?.message,errName:err?.name,errStack:err?.stack?.slice(0,200)},timestamp:Date.now(),sessionId:'debug-session',hypothesisId:'ALL'})}).catch(()=>{});
        // #endregion
        console.error('Demo creation error:', err);
        setError(err?.message || 'Failed to create demo account. Please try again.');
        setStatus('error');
      }
    };

    createDemo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-bold gradient-text mb-2">Demo Account</h1>
        <p className="text-sm text-slate-400 mb-6">Creating your demo experience...</p>

        {status === 'creating' && (
          <div className="space-y-4">
            <div className="flex items-center justify-center">
              <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
            </div>
            <p className="text-center text-slate-400">Setting up your demo account with sample data...</p>
          </div>
        )}

        {status === 'signing_in' && (
          <div className="space-y-4">
            <div className="flex items-center justify-center">
              <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
            </div>
            <p className="text-center text-slate-400">Signing you in...</p>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4">
            <div className="text-sm text-red-400 text-center">{error}</div>
            <Button
              onClick={() => {
                didStartRef.current = false;
                setStatus('idle');
                setError(null);
              }}
              className="w-full"
            >
              Try Again
            </Button>
            <Button
              onClick={() => navigate('/login', { replace: true })}
              variant="secondary"
              className="w-full"
            >
              Back to Login
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
