import { useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { useAuthStore } from '../../stores/useAuthStore';

export default function ResetPassword() {
  const { resetPassword } = useAuthStore();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      await resetPassword({ email });
      setMessage('If an account exists, a password reset email has been sent.');
    } catch (err) {
      setError(err?.message || 'Failed to request reset');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-bold gradient-text mb-2">Reset password</h1>
        <p className="text-sm text-slate-400 mb-6">We’ll email you a reset link</p>

        <form onSubmit={onSubmit} className="space-y-4">
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          {error && <div className="text-sm text-red-400">{error}</div>}
          {message && <div className="text-sm text-emerald-400">{message}</div>}

          <Button type="submit" loading={loading} className="w-full">
            Send reset link
          </Button>
        </form>

        <div className="mt-4 text-sm text-slate-400">
          <Link className="hover:text-white" to="/login">
            Back to sign in
          </Link>
        </div>
      </Card>
    </div>
  );
}

