import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { useAuthStore } from '../../stores/useAuthStore';

export default function Login() {
  const navigate = useNavigate();
  const { signIn } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signIn({ email, password });
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err?.message || 'Failed to sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-bold gradient-text mb-2">Sign in</h1>
        <p className="text-sm text-slate-400 mb-6">Welcome back to YUR Finance</p>

        <form onSubmit={onSubmit} className="space-y-4">
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && <div className="text-sm text-red-400">{error}</div>}

          <Button type="submit" loading={loading} className="w-full">
            Sign in
          </Button>
        </form>

        <div className="mt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate('/demo', { replace: true })}
            className="w-full"
          >
            Try Demo
          </Button>
        </div>

        <div className="mt-4 text-sm text-slate-400 flex items-center justify-between">
          <Link className="hover:text-white" to="/reset-password">
            Forgot password?
          </Link>
          <Link className="hover:text-white" to="/signup">
            Create account
          </Link>
        </div>
      </Card>
    </div>
  );
}

