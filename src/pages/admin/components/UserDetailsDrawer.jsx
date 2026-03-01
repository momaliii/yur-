import { useCallback, useEffect, useState } from 'react';
import Drawer from '../../../components/ui/Drawer';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import { supabase } from '../../../services/supabase/client';
import { callAdminFunction } from '../../../services/admin/adminApi';
import { 
  Ban, 
  CheckCircle, 
  Key, 
  Trash2, 
  Eye,
  RefreshCw,
  AlertTriangle,
  Calendar,
  Mail,
  Shield,
} from 'lucide-react';

export default function UserDetailsDrawer({ 
  user, 
  isOpen, 
  onClose, 
  onUserAction,
  subscription,
}) {
  const [loading, setLoading] = useState(false);
  const [toolLocks, setToolLocks] = useState([]);
  const [recentAudit, setRecentAudit] = useState([]);
  const [userProfile, setUserProfile] = useState(null);

  const loadUserDetails = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      // Load tool locks
      const { data: locksData } = await supabase
        .from('tool_locks')
        .select('*')
        .eq('user_id', user.id)
        .gt('locked_until', new Date().toISOString())
        .order('created_at', { ascending: false });

      setToolLocks(locksData || []);

      // Load recent audit logs for this user
      const auditResult = await callAdminFunction('admin-audit', {
        query: {
          targetUserId: user.id,
          page: 1,
          perPage: 10,
        },
      });
      setRecentAudit(auditResult?.data || []);

      // Load user profile if exists
      const { data: profileData } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();
      setUserProfile(profileData);
    } catch (e) {
      console.error('Failed to load user details:', e);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (isOpen && user) {
      loadUserDetails();
    }
  }, [isOpen, user, loadUserDetails]);

  if (!user) return null;

  const riskFlags = [];
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  
  if (user.isDisabled) {
    riskFlags.push({ label: 'Disabled', color: 'red' });
  }
  if (user.last_sign_in_at) {
    const lastSignIn = new Date(user.last_sign_in_at);
    if (lastSignIn < thirtyDaysAgo) {
      riskFlags.push({ label: 'No sign-in 30d', color: 'amber' });
    }
  } else {
    riskFlags.push({ label: 'Never signed in', color: 'amber' });
  }
  if (user.created_at) {
    const created = new Date(user.created_at);
    const daysSinceCreated = (now - created) / (1000 * 60 * 60 * 24);
    if (daysSinceCreated < 7 && !user.last_sign_in_at) {
      riskFlags.push({ label: 'New, no sign-in', color: 'cyan' });
    }
  }
  if (toolLocks.length > 2) {
    riskFlags.push({ label: 'Many tool locks', color: 'red' });
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="User Details" size="lg">
      <div className="space-y-6">
        {/* User Info */}
        <Card>
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-white mb-1">{user.email}</h3>
              <p className="text-sm text-slate-400">User ID: {user.id}</p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              icon={RefreshCw}
              onClick={loadUserDetails}
              loading={loading}
            >
              Refresh
            </Button>
          </div>

          {/* Risk Flags */}
          {riskFlags.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-4">
              {riskFlags.map((flag, idx) => (
                <span
                  key={idx}
                  className={`px-2 py-1 rounded text-xs font-medium ${
                    flag.color === 'red' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
                    flag.color === 'amber' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' :
                    'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  }`}
                >
                  {flag.label}
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-400 mb-1">Status</p>
              <p className={`text-sm font-medium ${user.isDisabled ? 'text-red-400' : 'text-emerald-400'}`}>
                {user.isDisabled ? 'Disabled' : 'Active'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-1">Plan</p>
              <p className="text-sm font-medium text-white">
                {(subscription?.plan || 'free').toUpperCase()}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-1">Created</p>
              <p className="text-sm text-white">
                {user.created_at ? new Date(user.created_at).toLocaleString() : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-1">Last Sign In</p>
              <p className="text-sm text-white">
                {user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString() : 'Never'}
              </p>
            </div>
          </div>
        </Card>

        {/* Quick Actions */}
        <Card>
          <h4 className="text-sm font-semibold text-white mb-3">Quick Actions</h4>
          <div className="grid grid-cols-2 gap-2">
            {user.isDisabled ? (
              <Button
                size="sm"
                variant="outline"
                icon={CheckCircle}
                className="w-full justify-center"
                onClick={() => {
                  onUserAction('enable', user.id);
                  onClose();
                }}
              >
                Enable
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                icon={Ban}
                className="w-full justify-center border-red-500/30 text-red-300 hover:border-red-400"
                onClick={() => {
                  onUserAction('disable', user.id);
                  onClose();
                }}
              >
                Disable
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              icon={Eye}
              className="w-full justify-center"
              onClick={async () => {
                try {
                  const result = await callAdminFunction('admin-impersonate', {
                    method: 'POST',
                    body: { targetUserId: user.id },
                  });
                  if (result?.impersonationToken) {
                    sessionStorage.setItem(
                      'admin_impersonation_token',
                      JSON.stringify(result.impersonationToken),
                    );
                    window.location.hash = '#impersonate';
                    onClose();
                  }
                } catch (e) {
                  console.error('Failed to start impersonation:', e);
                }
              }}
            >
              View as User
            </Button>
            <Button
              size="sm"
              variant="outline"
              icon={Key}
              className="w-full justify-center"
              onClick={() => {
                onUserAction('reset_password', user.id, user.email);
              }}
            >
              Reset Password
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={Trash2}
              className="w-full justify-center"
              onClick={() => {
                onUserAction('delete', user.id, user.email);
                onClose();
              }}
            >
              Delete
            </Button>
          </div>
        </Card>

        {/* Tool Locks */}
        {toolLocks.length > 0 && (
          <Card>
            <h4 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
              <Key size={16} />
              Active Tool Locks ({toolLocks.length})
            </h4>
            <div className="space-y-2">
              {toolLocks.map((lock) => (
                <div
                  key={lock.id}
                  className="p-3 bg-white/5 rounded-lg border border-white/10"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-white">{lock.tool_key}</p>
                      <p className="text-xs text-slate-400">
                        Until: {new Date(lock.locked_until).toLocaleString()}
                      </p>
                      {lock.reason && (
                        <p className="text-xs text-slate-500 mt-1">{lock.reason}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Recent Activity */}
        {recentAudit.length > 0 && (
          <Card>
            <h4 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
              <Shield size={16} />
              Recent Admin Activity
            </h4>
            <div className="space-y-2">
              {recentAudit.map((log) => (
                <div
                  key={log.id}
                  className="p-3 bg-white/5 rounded-lg border border-white/10"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-white">{log.action}</p>
                      <p className="text-xs text-slate-400">
                        {log.scope} • {log.actorEmail || log.actor_user_id}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {log.ts ? new Date(log.ts).toLocaleString() : '—'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* User Profile */}
        {userProfile && (
          <Card>
            <h4 className="text-sm font-semibold text-white mb-3">Profile</h4>
            <div className="space-y-2 text-sm">
              {userProfile.primary_role && (
                <div>
                  <span className="text-slate-400">Role: </span>
                  <span className="text-white">{userProfile.primary_role}</span>
                </div>
              )}
              {userProfile.referral_source && (
                <div>
                  <span className="text-slate-400">Referral: </span>
                  <span className="text-white">{userProfile.referral_source}</span>
                </div>
              )}
              {userProfile.onboarding_completed_at && (
                <div>
                  <span className="text-slate-400">Onboarding: </span>
                  <span className="text-white">
                    Completed {new Date(userProfile.onboarding_completed_at).toLocaleDateString()}
                  </span>
                </div>
              )}
            </div>
          </Card>
        )}
      </div>
    </Drawer>
  );
}
