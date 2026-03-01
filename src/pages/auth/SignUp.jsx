import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { useAuthStore } from '../../stores/useAuthStore';
import { isValidPhoneE164, normalizePhoneE164 } from '../../utils/validation';

export default function SignUp() {
  const navigate = useNavigate();
  const { signUp } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      if (!phone || phone.trim() === '') {
        setError('Phone number is required');
        setLoading(false);
        return;
      }
      if (!isValidPhoneE164(phone)) {
        setError('Enter a valid phone number with country code (example: +201012345678).');
        setLoading(false);
        return;
      }
      const normalizedPhone = normalizePhoneE164(phone);
      await signUp({ email, password, phone: normalizedPhone });
      setMessage('Account created. Check your email for confirmation if enabled.');
      setTimeout(() => navigate('/login', { replace: true }), 800);
    } catch (err) {
      setError(err?.message || 'Failed to sign up');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <h1 className="text-2xl font-bold gradient-text mb-2">Create account</h1>
        <p className="text-sm text-slate-400 mb-6">Start using YUR Finance online</p>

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
          <Input
            label="Phone Number"
            type="tel"
            value={phone}
            onChange={(e) => {
              const digits = String(e.target.value || '').replace(/\D/g, '');
              setPhone(digits ? `+${digits}` : '');
            }}
            placeholder="+1234567890"
            required
          />

          {error && <div className="text-sm text-red-400">{error}</div>}
          {message && <div className="text-sm text-emerald-400">{message}</div>}

          <Button type="submit" loading={loading} className="w-full">
            Create account
          </Button>
        </form>

        <div className="mt-4 text-sm text-slate-400">
          Already have an account?{' '}
          <Link className="hover:text-white" to="/login">
            Sign in
          </Link>
        </div>
      </Card>
    </div>
  );
}

