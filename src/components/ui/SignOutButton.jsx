import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';

export default function SignOutButton({ showLabel = false, className = '' }) {
  const navigate = useNavigate();
  const { signOut } = useAuthStore();
  const [isSigningOut, setIsSigningOut] = useState(false);

  return (
    <button
      type="button"
      disabled={isSigningOut}
      onClick={async () => {
        if (isSigningOut) return;
        setIsSigningOut(true);
        try {
          await signOut();
        } finally {
          navigate('/login');
          setIsSigningOut(false);
        }
      }}
      className={[
        'group inline-flex items-center gap-2 px-3 py-2 rounded-lg transition-colors',
        'text-slate-300 hover:text-white hover:bg-white/10',
        'disabled:opacity-60 disabled:cursor-not-allowed',
        className,
      ].join(' ')}
      title="Sign out"
      aria-label="Sign out"
    >
      <LogOut size={18} className="flex-shrink-0" />
      {showLabel && <span className="text-sm font-medium">Sign out</span>}
    </button>
  );
}

