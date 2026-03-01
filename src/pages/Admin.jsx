import { useCallback, useEffect, useMemo, useState } from 'react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import Input, { Select, Textarea } from '../components/ui/Input';
import { supabase } from '../services/supabase/client';
import { 
  Users, 
  Eye, 
  Database, 
  Activity, 
  Heart, 
  BadgeDollarSign,
  Search,
  Ban,
  CheckCircle,
  Key,
  Trash2,
  Edit2,
  X,
  AlertTriangle,
  RefreshCw,
  BarChart3,
} from 'lucide-react';
import { assertNonNegativeAmount, assertNotFutureDate } from '../utils/validation';

async function callEdgeFunction(name, token, body = null) {
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`;
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { error: text || 'Unknown error' };
  }

  if (!res.ok) {
    // Handle 401 Unauthorized - token might be expired
    if (res.status === 401) {
      const message = json?.error || json?.message || 'Invalid JWT';
      throw new Error(message);
    }
    const message = json?.error || json?.message || `Edge Function error (${res.status})`;
    throw new Error(message);
  }
  return json;
}

const TABS = [
  { id: 'users', label: 'Users', icon: Users },
  { id: 'impersonate', label: 'Support Mode', icon: Eye },
  { id: 'insights', label: 'User Insights', icon: BarChart3 },
  { id: 'data', label: 'Data Explorer', icon: Database },
  { id: 'pricing', label: 'Pricing Plans', icon: BadgeDollarSign },
  { id: 'notifications', label: 'Notifications', icon: AlertTriangle },
  { id: 'tool-locks', label: 'Tool Locks', icon: Key },
  { id: 'audit', label: 'Audit & Activity', icon: Activity },
  { id: 'health', label: 'System Health', icon: Heart },
];

export default function Admin() {
  const [activeTab, setActiveTab] = useState('users');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [searchEmail, setSearchEmail] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [impersonationToken, setImpersonationToken] = useState(null);
  const [userData, setUserData] = useState([]);
  const [selectedTable, setSelectedTable] = useState('clients');
  const [auditLogs, setAuditLogs] = useState([]);
  const [pricingPlans, setPricingPlans] = useState([]);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planDraft, setPlanDraft] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [resetPasswordModal, setResetPasswordModal] = useState(null);
  const [subscriptionsByUserId, setSubscriptionsByUserId] = useState({});
  const [insights, setInsights] = useState(null);
  const [notificationModal, setNotificationModal] = useState(null);
  const [toolLockModal, setToolLockModal] = useState(null);
  const [toolLocks, setToolLocks] = useState([]);

  const usersCount = useMemo(() => (users || []).length, [users]);
  const filteredUsers = useMemo(() => {
    if (!searchEmail) return users;
    const searchLower = searchEmail.toLowerCase();
    return users.filter((u) => u.email?.toLowerCase().includes(searchLower));
  }, [users, searchEmail]);

  const getToken = useCallback(async () => {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData?.session) throw new Error('Not signed in');
    
    // Check if token is expired or about to expire (within 60 seconds)
    const expiresAt = sessionData.session.expires_at;
    const now = Math.floor(Date.now() / 1000);
    const expiresIn = expiresAt ? expiresAt - now : 0;
    
    // If token is expired or expires within 60 seconds, refresh it
    if (expiresIn < 60) {
      const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError) throw refreshError;
      if (!refreshData?.session) throw new Error('Failed to refresh session');
      return refreshData.session.access_token;
    }
    
    return sessionData.session.access_token;
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let token;
      try {
        token = await getToken();
      } catch (tokenError) {
        // If token retrieval fails, try to refresh the session
        const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
        if (refreshError || !refreshData?.session) {
          throw new Error('Session expired. Please sign in again.');
        }
        token = refreshData.session.access_token;
      }
      
      if (activeTab === 'pricing') {
        const { data, error } = await supabase
          .from('landing_pricing_plans')
          .select('*')
          .order('sort_order', { ascending: true });
        if (error) throw error;
        setPricingPlans(Array.isArray(data) ? data : []);
      }

      if (activeTab === 'users' || activeTab === 'health') {
        const statsData = await callEdgeFunction('admin-stats', token);
        setStats(statsData || null);

        const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-users`);
        if (searchEmail) url.searchParams.set('email', searchEmail);
        url.searchParams.set('page', '1');
        url.searchParams.set('perPage', '200');
        
        const usersRes = await fetch(url.toString(), {
          headers: {
            Authorization: `Bearer ${token}`,
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
        });
        const usersText = await usersRes.text();
        const usersData = usersText ? JSON.parse(usersText) : { users: [] };
        setUsers(usersData?.users || []);

        // Load subscription plans for listed users (admin-only via RLS)
        const ids = (usersData?.users || []).map((u) => u.id).filter(Boolean);
        if (ids.length) {
          const { data: subsData } = await supabase
            .from('user_subscriptions')
            .select('user_id,plan,status')
            .in('user_id', ids);
          const map = {};
          (subsData || []).forEach((row) => {
            map[row.user_id] = row;
          });
          setSubscriptionsByUserId(map);
        } else {
          setSubscriptionsByUserId({});
        }
      }

      if (activeTab === 'audit') {
        const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-audit`);
        url.searchParams.set('page', '1');
        url.searchParams.set('perPage', '100');
        const auditRes = await fetch(url.toString(), {
          headers: {
            Authorization: `Bearer ${token}`,
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
        });
        const auditText = await auditRes.text();
        const auditData = auditText ? JSON.parse(auditText) : { data: [] };
        setAuditLogs(auditData?.data || []);
      }

      if (activeTab === 'insights') {
        // Load user profiles for insights
        const { data: profilesData, error: profilesError } = await supabase
          .from('user_profiles')
          .select('primary_role, referral_source, onboarding_completed_at');
        
        if (profilesError) {
          console.error('Error loading insights:', profilesError);
          setInsights(null);
        } else {
          // Calculate counts
          const roleCounts = {};
          const referralCounts = {};
          let completedOnboarding = 0;
          let totalProfiles = profilesData?.length || 0;

          (profilesData || []).forEach((profile) => {
            // Count roles
            const role = profile.primary_role || 'not_set';
            roleCounts[role] = (roleCounts[role] || 0) + 1;

            // Count referral sources
            const referral = profile.referral_source || 'not_set';
            referralCounts[referral] = (referralCounts[referral] || 0) + 1;

            // Count completed onboarding
            if (profile.onboarding_completed_at) {
              completedOnboarding++;
            }
          });

          setInsights({
            roleCounts,
            referralCounts,
            completedOnboarding,
            totalProfiles,
          });
        }
      }

      if (activeTab === 'tool-locks') {
        // Load users first if not already loaded
        if (users.length === 0) {
          const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-users`);
          url.searchParams.set('page', '1');
          url.searchParams.set('perPage', '200');
          
          const usersRes = await fetch(url.toString(), {
            headers: {
              Authorization: `Bearer ${token}`,
              apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
            },
          });
          const usersText = await usersRes.text();
          const usersData = usersText ? JSON.parse(usersText) : { users: [] };
          setUsers(usersData?.users || []);
        }

        // Load tool locks using regular supabase client
        // RLS policy allows admins to read all locks
        const { data: locksData, error: locksError } = await supabase
          .from('tool_locks')
          .select('*')
          .gt('locked_until', new Date().toISOString())
          .order('created_at', { ascending: false });

        if (locksError) {
          console.error('Error loading tool locks:', locksError);
          setToolLocks([]);
        } else {
          // Map user emails
          const currentUsers = users.length > 0 ? users : [];
          const userEmailsMap = currentUsers.reduce((acc, u) => {
            acc[u.id] = u.email;
            return acc;
          }, {});
          
          const locksWithEmails = (locksData || []).map((lock) => ({
            ...lock,
            user_email: userEmailsMap[lock.user_id] || lock.user_id,
          }));
          setToolLocks(locksWithEmails);
        }
      }
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [activeTab, searchEmail, getToken]);

  const openPlanEditor = (plan) => {
    setPlanDraft({
      id: plan?.id || null,
      name: plan?.name || '',
      price: plan?.price || '',
      period: plan?.period || '',
      description: plan?.description || '',
      cta: plan?.cta || '',
      featuresText: Array.isArray(plan?.features) ? plan.features.join('\n') : '',
      hidden: !!plan?.hidden,
      popular: !!plan?.popular,
      sort_order: typeof plan?.sort_order === 'number' ? plan.sort_order : 0,
    });
    setPlanModalOpen(true);
  };

  const savePlan = async () => {
    if (!planDraft) return;
    setLoading(true);
    setError(null);
    try {
      const payload = {
        ...(planDraft.id ? { id: planDraft.id } : {}),
        name: String(planDraft.name || '').trim() || 'Plan',
        price: String(planDraft.price || '').trim() || '$0',
        period: String(planDraft.period || '').trim() || null,
        description: String(planDraft.description || '').trim() || null,
        cta: String(planDraft.cta || '').trim() || null,
        features: String(planDraft.featuresText || '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        hidden: !!planDraft.hidden,
        popular: !!planDraft.popular,
        sort_order: Number.isFinite(Number(planDraft.sort_order)) ? Number(planDraft.sort_order) : 0,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from('landing_pricing_plans')
        .upsert(payload, { onConflict: 'id' })
        .select()
        .maybeSingle();
      if (error) throw error;

      // Ensure only one popular
      if (payload.popular && data?.id) {
        await supabase
          .from('landing_pricing_plans')
          .update({ popular: false, updated_at: new Date().toISOString() })
          .neq('id', data.id);
      }

      setPlanModalOpen(false);
      setPlanDraft(null);
      await refresh();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const deletePlan = async (id) => {
    setLoading(true);
    setError(null);
    try {
      const { error } = await supabase.from('landing_pricing_plans').delete().eq('id', id);
      if (error) throw error;
      await refresh();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const seedDefaultPricingPlans = async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = [
        {
          name: 'Free',
          price: '$0',
          period: 'forever',
          description: 'Start tracking today',
          cta: 'Start Free',
          features: ['Unlimited transactions', 'Clients + receivables', 'Core dashboards', 'PDF exports (basic)', 'Mobile & web'],
          popular: false,
          hidden: false,
          sort_order: 0,
          updated_at: new Date().toISOString(),
        },
        {
          name: 'Pro',
          price: '$29',
          period: 'month',
          description: 'For operators who want speed + insight',
          cta: 'Start Pro Trial',
          features: ['Everything in Free', 'Advanced analytics', 'Smart insights', 'Custom report templates', 'Priority support', 'Export to PDF/Excel'],
          popular: true,
          hidden: false,
          sort_order: 1,
          updated_at: new Date().toISOString(),
        },
        {
          name: 'Enterprise',
          price: 'Custom',
          period: '',
          description: 'For teams, agencies, and advanced workflows',
          cta: 'Talk to Sales',
          features: ['Everything in Pro', 'Team collaboration', 'Advanced permissions', 'API access', 'Dedicated support', 'Custom integrations'],
          popular: false,
          hidden: false,
          sort_order: 2,
          updated_at: new Date().toISOString(),
        },
      ];

      const { error } = await supabase.from('landing_pricing_plans').insert(rows);
      if (error) throw error;

      await refresh();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const toggleHiddenPlan = async (plan) => {
    setLoading(true);
    setError(null);
    try {
      const { error } = await supabase
        .from('landing_pricing_plans')
        .update({ hidden: !plan.hidden, updated_at: new Date().toISOString() })
        .eq('id', plan.id);
      if (error) throw error;
      await refresh();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const setPopular = async (plan) => {
    setLoading(true);
    setError(null);
    try {
      const { error } = await supabase
        .from('landing_pricing_plans')
        .update({ popular: true, updated_at: new Date().toISOString() })
        .eq('id', plan.id);
      if (error) throw error;
      await supabase
        .from('landing_pricing_plans')
        .update({ popular: false, updated_at: new Date().toISOString() })
        .neq('id', plan.id);
      await refresh();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleUserAction = async (action, userId, email = null) => {
    if (action === 'delete' || action === 'reset_password') {
      setConfirmModal({
        action,
        userId,
        email,
        onConfirm: async () => {
          try {
            const token = await getToken();
            const result = await callEdgeFunction('admin-user-action', token, {
              action,
              targetUserId: userId,
              email,
            });
            if (result?.resetLink) {
              setResetPasswordModal({ email, resetLink: result.resetLink });
            }
            await refresh();
            setConfirmModal(null);
          } catch (e) {
            setError(e?.message || String(e));
          }
        },
      });
      return;
    }

    try {
      const token = await getToken();
      await callEdgeFunction('admin-user-action', token, {
        action,
        targetUserId: userId,
      });
      await refresh();
    } catch (e) {
      setError(e?.message || String(e));
    }
  };

  const setUserPlan = async (userId, plan) => {
    setLoading(true);
    setError(null);
    try {
      const payload = {
        user_id: userId,
        plan,
        status: 'active',
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('user_subscriptions').upsert(payload, { onConflict: 'user_id' });
      if (error) throw error;
      await refresh();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleStartImpersonation = async (userId) => {
    try {
      const token = await getToken();
      const result = await callEdgeFunction('admin-impersonate', token, {
        targetUserId: userId,
      });
      setImpersonationToken(result?.impersonationToken);
      setSelectedUser(users.find((u) => u.id === userId));
    } catch (e) {
      setError(e?.message || String(e));
    }
  };

  const handleLoadUserData = async () => {
    if (!selectedUser && !impersonationToken) return;
    try {
      const token = await getToken();
      const targetUserId = impersonationToken?.targetUserId || selectedUser?.id;
      const result = await callEdgeFunction('admin-user-data', token, {
        action: 'read',
        table: selectedTable,
        targetUserId,
        page: 1,
        perPage: 100,
      });
      setUserData(result?.data || []);
    } catch (e) {
      setError(e?.message || String(e));
    }
  };

  const handleUpdateData = async (recordId, updates) => {
    try {
      const token = await getToken();
      const targetUserId = impersonationToken?.targetUserId || selectedUser?.id;
      await callEdgeFunction('admin-user-data', token, {
        action: 'update',
        table: selectedTable,
        targetUserId,
        recordId,
        updates,
      });
      await handleLoadUserData();
      setEditModal(null);
    } catch (e) {
      setError(e?.message || String(e));
    }
  };

  const handleDeleteData = async (recordId) => {
    setConfirmModal({
      action: 'delete_data',
      recordId,
      onConfirm: async () => {
        try {
          const token = await getToken();
          const targetUserId = impersonationToken?.targetUserId || selectedUser?.id;
          await callEdgeFunction('admin-user-data', token, {
            action: 'delete',
            table: selectedTable,
            targetUserId,
            recordId,
          });
          await handleLoadUserData();
          setConfirmModal(null);
        } catch (e) {
          setError(e?.message || String(e));
        }
      },
    });
  };

  useEffect(() => {
    if (impersonationToken && selectedTable) {
      handleLoadUserData();
    }
  }, [selectedTable, impersonationToken]);

  const TABLES = [
    { value: 'clients', label: 'Clients' },
    { value: 'income', label: 'Income' },
    { value: 'expenses', label: 'Expenses' },
    { value: 'debts', label: 'Debts' },
    { value: 'goals', label: 'Goals' },
    { value: 'invoices', label: 'Invoices' },
    { value: 'expectedIncome', label: 'Expected Income' },
    { value: 'openingBalances', label: 'Opening Balances' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Admin Panel</h1>
          <p className="text-slate-400 mt-1">Full-control admin console</p>
        </div>
        <Button onClick={refresh} loading={loading} variant="secondary" icon={RefreshCw}>
          Refresh
        </Button>
      </div>

      {error && (
        <Card className="border border-red-500/30">
          <div className="text-sm text-red-300">{error}</div>
        </Card>
      )}

      {impersonationToken && (
        <Card className="border border-amber-500/30 bg-amber-500/10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle className="text-amber-400" size={20} />
              <div>
                <p className="text-sm font-medium text-amber-300">
                  Impersonating: {impersonationToken.targetEmail}
                </p>
                <p className="text-xs text-amber-400/70">
                  Expires: {new Date(impersonationToken.expiresAt).toLocaleString()}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setImpersonationToken(null);
                setSelectedUser(null);
                setUserData([]);
              }}
            >
              Exit
            </Button>
          </div>
        </Card>
      )}

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                activeTab === tab.id
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                  : 'bg-white/5 text-slate-400 hover:bg-white/10 border border-transparent'
              }`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Users Tab */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-4 mb-4">
              <Input
                type="text"
                placeholder="Search by email..."
                value={searchEmail}
                onChange={(e) => setSearchEmail(e.target.value)}
                icon={Search}
                className="flex-1"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <Card>
                <p className="text-slate-400 text-sm">Total Users</p>
                <p className="text-2xl font-bold text-white">{usersCount}</p>
              </Card>
              <Card>
                <p className="text-slate-400 text-sm">Filtered</p>
                <p className="text-2xl font-bold text-white">{filteredUsers.length}</p>
              </Card>
              <Card>
                <p className="text-slate-400 text-sm">Disabled</p>
                <p className="text-2xl font-bold text-white">
                  {users.filter((u) => u.isDisabled).length}
                </p>
              </Card>
            </div>
            <div className="overflow-x-auto -mx-6 lg:mx-0">
              <table className="w-full min-w-[960px]">
                <thead className="bg-white/5">
                  <tr>
                    <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Email</th>
                    <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Plan</th>
                    <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Status</th>
                    <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Created</th>
                    <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Last sign in</th>
                    <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-white/5 transition-colors">
                      <td className="p-3 md:p-4 text-sm text-white">{u.email || '—'}</td>
                      <td className="p-3 md:p-4 text-sm text-slate-200">
                        {(subscriptionsByUserId[u.id]?.plan || 'free').toUpperCase()}
                      </td>
                      <td className="p-3 md:p-4 text-sm">
                        {u.isDisabled ? (
                          <span className="text-red-400">Disabled</span>
                        ) : (
                          <span className="text-emerald-400">Active</span>
                        )}
                      </td>
                      <td className="p-3 md:p-4 text-sm text-slate-200">
                        {u.created_at ? new Date(u.created_at).toLocaleString() : '—'}
                      </td>
                      <td className="p-3 md:p-4 text-sm text-slate-200">
                        {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleString() : '—'}
                      </td>
                      <td className="p-3 md:p-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setUserPlan(u.id, 'free')}
                          >
                            Set Free
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setUserPlan(u.id, 'pro')}
                          >
                            Set Pro
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Eye}
                            onClick={() => handleStartImpersonation(u.id)}
                          >
                            View
                          </Button>
                          {u.isDisabled ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={CheckCircle}
                              onClick={() => handleUserAction('enable', u.id)}
                            >
                              Enable
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={Ban}
                              onClick={() => handleUserAction('disable', u.id)}
                            >
                              Disable
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Key}
                            onClick={() => handleUserAction('reset_password', u.id, u.email)}
                          >
                            Reset
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            icon={Trash2}
                            onClick={() => handleUserAction('delete', u.id, u.email)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Impersonation Tab */}
      {activeTab === 'impersonate' && (
        <Card>
          {!impersonationToken ? (
            <div className="space-y-4">
              <p className="text-slate-400">Select a user to view their data in support mode.</p>
              <Input
                type="text"
                placeholder="Search user by email..."
                value={searchEmail}
                onChange={(e) => setSearchEmail(e.target.value)}
                icon={Search}
              />
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between p-3 bg-white/5 rounded-lg hover:bg-white/10"
                  >
                    <div>
                      <p className="text-white">{u.email}</p>
                      <p className="text-xs text-slate-400">
                        Created: {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      icon={Eye}
                      onClick={() => handleStartImpersonation(u.id)}
                    >
                      View as User
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-lg font-semibold text-white">
                    Viewing: {impersonationToken.targetEmail}
                  </p>
                  <p className="text-sm text-slate-400">
                    You can browse and edit this user's data below.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setImpersonationToken(null);
                    setSelectedUser(null);
                    setUserData([]);
                  }}
                >
                  Exit Support Mode
                </Button>
              </div>
              <div className="flex items-center gap-4">
                <Select
                  value={selectedTable}
                  onChange={(e) => setSelectedTable(e.target.value)}
                  className="flex-1"
                >
                  {TABLES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
                <Button onClick={handleLoadUserData} icon={RefreshCw}>
                  Refresh
                </Button>
              </div>
              <div className="overflow-x-auto -mx-6 lg:mx-0">
                <table className="w-full min-w-[640px]">
                  <thead className="bg-white/5">
                    <tr>
                      <th className="text-left p-3 text-sm font-medium text-slate-400">ID</th>
                      <th className="text-left p-3 text-sm font-medium text-slate-400">Data</th>
                      <th className="text-right p-3 text-sm font-medium text-slate-400">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {userData.map((row) => (
                      <tr key={row.id} className="hover:bg-white/5">
                        <td className="p-3 text-sm text-slate-200">{row.id}</td>
                        <td className="p-3 text-sm text-white">
                          <pre className="text-xs bg-slate-900/50 p-2 rounded overflow-x-auto max-w-md">
                            {JSON.stringify(row, null, 2)}
                          </pre>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={Edit2}
                              onClick={() => setEditModal({ record: row })}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              icon={Trash2}
                              onClick={() => handleDeleteData(row.id)}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* User Insights Tab */}
      {activeTab === 'insights' && (
        <div className="space-y-4">
          <Card>
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white mb-2">User Segmentation Insights</h2>
                <p className="text-slate-400 text-sm">
                  Analytics on user roles, referral sources, and onboarding completion.
                </p>
              </div>

              {loading ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-indigo-500 mx-auto"></div>
                  <p className="text-slate-400 mt-2">Loading insights...</p>
                </div>
              ) : insights ? (
                <>
                  {/* Summary Stats */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="glass border border-white/10 rounded-xl p-4">
                      <div className="text-sm text-slate-400">Total Profiles</div>
                      <div className="text-2xl font-bold text-white mt-1">{insights.totalProfiles}</div>
                    </div>
                    <div className="glass border border-white/10 rounded-xl p-4">
                      <div className="text-sm text-slate-400">Completed Onboarding</div>
                      <div className="text-2xl font-bold text-emerald-400 mt-1">
                        {insights.completedOnboarding}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {insights.totalProfiles > 0
                          ? Math.round((insights.completedOnboarding / insights.totalProfiles) * 100)
                          : 0}%
                      </div>
                    </div>
                    <div className="glass border border-white/10 rounded-xl p-4">
                      <div className="text-sm text-slate-400">Pending Onboarding</div>
                      <div className="text-2xl font-bold text-amber-400 mt-1">
                        {insights.totalProfiles - insights.completedOnboarding}
                      </div>
                    </div>
                  </div>

                  {/* Role Distribution */}
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-4">Primary Role Distribution</h3>
                    <div className="space-y-2">
                      {Object.entries(insights.roleCounts)
                        .sort(([, a], [, b]) => b - a)
                        .map(([role, count]) => {
                          const percentage = insights.totalProfiles > 0
                            ? Math.round((count / insights.totalProfiles) * 100)
                            : 0;
                          const roleLabel = role === 'not_set' ? 'Not Set' : role.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                          return (
                            <div key={role} className="flex items-center gap-4">
                              <div className="flex-1">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-sm text-slate-300">{roleLabel}</span>
                                  <span className="text-sm font-semibold text-white">{count}</span>
                                </div>
                                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-indigo-500 to-cyan-500"
                                    style={{ width: `${percentage}%` }}
                                  />
                                </div>
                              </div>
                              <div className="text-sm text-slate-400 w-12 text-right">{percentage}%</div>
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* Referral Source Distribution */}
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-4">Referral Source Distribution</h3>
                    <div className="space-y-2">
                      {Object.entries(insights.referralCounts)
                        .sort(([, a], [, b]) => b - a)
                        .map(([source, count]) => {
                          const percentage = insights.totalProfiles > 0
                            ? Math.round((count / insights.totalProfiles) * 100)
                            : 0;
                          const sourceLabel = source === 'not_set' ? 'Not Set' : source.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                          return (
                            <div key={source} className="flex items-center gap-4">
                              <div className="flex-1">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-sm text-slate-300">{sourceLabel}</span>
                                  <span className="text-sm font-semibold text-white">{count}</span>
                                </div>
                                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500"
                                    style={{ width: `${percentage}%` }}
                                  />
                                </div>
                              </div>
                              <div className="text-sm text-slate-400 w-12 text-right">{percentage}%</div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-8 text-slate-400">
                  No insights data available. Users need to complete onboarding first.
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Data Explorer Tab */}
      {activeTab === 'data' && (
        <Card>
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <Select
                label="Select User"
                value={selectedUser?.id || ''}
                onChange={(e) => {
                  const user = users.find((u) => u.id === e.target.value);
                  setSelectedUser(user);
                }}
                className="flex-1"
              >
                <option value="">— Select User —</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.email}
                  </option>
                ))}
              </Select>
              <Select
                label="Table"
                value={selectedTable}
                onChange={(e) => setSelectedTable(e.target.value)}
              >
                {TABLES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
              <Button
                onClick={handleLoadUserData}
                disabled={!selectedUser}
                icon={RefreshCw}
              >
                Load
              </Button>
            </div>
            {userData.length > 0 && (
              <div className="overflow-x-auto -mx-6 lg:mx-0">
                <table className="w-full min-w-[640px]">
                  <thead className="bg-white/5">
                    <tr>
                      <th className="text-left p-3 text-sm font-medium text-slate-400">ID</th>
                      <th className="text-left p-3 text-sm font-medium text-slate-400">Data</th>
                      <th className="text-right p-3 text-sm font-medium text-slate-400">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {userData.map((row) => (
                      <tr key={row.id} className="hover:bg-white/5">
                        <td className="p-3 text-sm text-slate-200">{row.id}</td>
                        <td className="p-3 text-sm text-white">
                          <pre className="text-xs bg-slate-900/50 p-2 rounded overflow-x-auto max-w-md">
                            {JSON.stringify(row, null, 2)}
                          </pre>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={Edit2}
                              onClick={() => setEditModal({ record: row })}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              icon={Trash2}
                              onClick={() => handleDeleteData(row.id)}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Pricing Plans Tab */}
      {activeTab === 'pricing' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-white">Landing Pricing Plans</h2>
              <p className="text-sm text-slate-400">
                These plans appear on the public landing page. You can hide, reorder, or mark one as “Popular”.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => openPlanEditor(null)}>
                Add plan
              </Button>
              <Button variant="outline" onClick={refresh}>
                Reload
              </Button>
            </div>
          </div>

          <Card>
            {pricingPlans.length === 0 ? (
              <div className="space-y-3">
                <div className="text-slate-400 text-sm">
                  No plans found in `landing_pricing_plans`. The landing page is currently showing the built-in fallback.
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={seedDefaultPricingPlans} loading={loading}>
                    Create default plans
                  </Button>
                  <Button variant="outline" onClick={() => openPlanEditor(null)}>
                    Add plan manually
                  </Button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto -mx-6 lg:mx-0">
                <table className="w-full min-w-[960px]">
                  <thead className="bg-white/5">
                    <tr>
                      <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Name</th>
                      <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Price</th>
                      <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Status</th>
                      <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Sort</th>
                      <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {pricingPlans.map((p) => (
                      <tr key={p.id} className="hover:bg-white/5 transition-colors">
                        <td className="p-3 md:p-4 text-sm text-white font-medium">{p.name}</td>
                        <td className="p-3 md:p-4 text-sm text-slate-200">
                          {p.price}{p.period ? ` / ${p.period}` : ''}
                        </td>
                        <td className="p-3 md:p-4 text-sm">
                          <div className="flex items-center gap-2">
                            {p.popular ? <span className="text-indigo-300">Popular</span> : <span className="text-slate-400">—</span>}
                            {p.hidden ? <span className="text-amber-300">Hidden</span> : <span className="text-emerald-300">Visible</span>}
                          </div>
                        </td>
                        <td className="p-3 md:p-4 text-sm text-slate-200">{p.sort_order ?? 0}</td>
                        <td className="p-3 md:p-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button size="sm" variant="ghost" onClick={() => openPlanEditor(p)}>
                              Edit
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => toggleHiddenPlan(p)}>
                              {p.hidden ? 'Show' : 'Hide'}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setPopular(p)}>
                              Set popular
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() =>
                                setConfirmModal({
                                  action: 'delete_pricing_plan',
                                  planId: p.id,
                                  planName: p.name,
                                  onConfirm: async () => {
                                    await deletePlan(p.id);
                                    setConfirmModal(null);
                                  },
                                })
                              }
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Modal
            isOpen={planModalOpen}
            onClose={() => {
              setPlanModalOpen(false);
              setPlanDraft(null);
            }}
            title={planDraft?.id ? 'Edit Pricing Plan' : 'Add Pricing Plan'}
            size="lg"
          >
            {planDraft ? (
              <div className="space-y-4">
                <Input
                  label="Name"
                  value={planDraft.name}
                  onChange={(e) => setPlanDraft((d) => ({ ...d, name: e.target.value }))}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Price"
                    value={planDraft.price}
                    onChange={(e) => setPlanDraft((d) => ({ ...d, price: e.target.value }))}
                    placeholder="$29"
                  />
                  <Input
                    label="Period"
                    value={planDraft.period}
                    onChange={(e) => setPlanDraft((d) => ({ ...d, period: e.target.value }))}
                    placeholder="month / year / forever"
                  />
                </div>
                <Input
                  label="CTA"
                  value={planDraft.cta}
                  onChange={(e) => setPlanDraft((d) => ({ ...d, cta: e.target.value }))}
                  placeholder="Start free"
                />
                <Input
                  label="Sort order"
                  type="number"
                  value={planDraft.sort_order}
                  onChange={(e) => setPlanDraft((d) => ({ ...d, sort_order: e.target.value }))}
                />
                <Input
                  label="Description"
                  value={planDraft.description}
                  onChange={(e) => setPlanDraft((d) => ({ ...d, description: e.target.value }))}
                />
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-300">Features (one per line)</label>
                  <textarea
                    className="w-full min-h-[140px]"
                    value={planDraft.featuresText}
                    onChange={(e) => setPlanDraft((d) => ({ ...d, featuresText: e.target.value }))}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm text-slate-300">
                    <input
                      type="checkbox"
                      checked={!!planDraft.hidden}
                      onChange={(e) => setPlanDraft((d) => ({ ...d, hidden: e.target.checked }))}
                    />
                    Hidden
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-300">
                    <input
                      type="checkbox"
                      checked={!!planDraft.popular}
                      onChange={(e) => setPlanDraft((d) => ({ ...d, popular: e.target.checked }))}
                    />
                    Popular
                  </label>
                </div>

                <div className="flex gap-3 justify-end">
                  <Button variant="secondary" onClick={() => setPlanModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={savePlan} loading={loading}>
                    Save
                  </Button>
                </div>
              </div>
            ) : null}
          </Modal>
        </div>
      )}

      {/* Audit Tab */}
      {activeTab === 'audit' && (
        <Card>
          <div className="overflow-x-auto -mx-6 lg:mx-0">
            <table className="w-full min-w-[960px]">
              <thead className="bg-white/5">
                <tr>
                  <th className="text-left p-3 text-sm font-medium text-slate-400">Time</th>
                  <th className="text-left p-3 text-sm font-medium text-slate-400">Actor</th>
                  <th className="text-left p-3 text-sm font-medium text-slate-400">Target</th>
                  <th className="text-left p-3 text-sm font-medium text-slate-400">Scope</th>
                  <th className="text-left p-3 text-sm font-medium text-slate-400">Action</th>
                  <th className="text-left p-3 text-sm font-medium text-slate-400">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/5">
                    <td className="p-3 text-sm text-slate-200">
                      {log.ts ? new Date(log.ts).toLocaleString() : '—'}
                    </td>
                    <td className="p-3 text-sm text-white">{log.actorEmail || log.actor_user_id}</td>
                    <td className="p-3 text-sm text-white">{log.targetEmail || log.target_user_id || '—'}</td>
                    <td className="p-3 text-sm text-slate-200">{log.scope}</td>
                    <td className="p-3 text-sm text-slate-200">{log.action}</td>
                    <td className="p-3 text-sm text-slate-400">
                      <pre className="text-xs bg-slate-900/50 p-2 rounded overflow-x-auto max-w-xs">
                        {JSON.stringify(log.details, null, 2)}
                      </pre>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* System Health Tab */}
      {activeTab === 'health' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <p className="text-slate-400 text-sm">Total Users</p>
              <p className="text-2xl font-bold text-white">{usersCount}</p>
            </Card>
            <Card>
              <p className="text-slate-400 text-sm">Total Records</p>
              <p className="text-2xl font-bold text-white">{stats?.totalRecords ?? '—'}</p>
            </Card>
            <Card>
              <p className="text-slate-400 text-sm">Active Tables</p>
              <p className="text-2xl font-bold text-white">{stats?.tables?.length ?? '—'}</p>
            </Card>
          </div>
          {stats?.tables?.length ? (
            <Card padding={false}>
              <div className="overflow-x-auto -mx-6 lg:mx-0">
                <table className="w-full min-w-[640px]">
                  <thead className="bg-white/5">
                    <tr>
                      <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Table</th>
                      <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Rows</th>
                      <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Distinct users</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {stats.tables.map((t) => (
                      <tr key={t.name} className="hover:bg-white/5 transition-colors">
                        <td className="p-3 md:p-4 text-sm text-white">{t.name}</td>
                        <td className="p-3 md:p-4 text-right text-sm text-slate-200">{t.rows}</td>
                        <td className="p-3 md:p-4 text-right text-sm text-slate-200">{t.users}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
        </div>
      )}

      {/* Notifications Tab */}
      {activeTab === 'notifications' && (
        <Card>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">Send Notifications</h2>
                <p className="text-sm text-slate-400">Send in-app notifications and emails to users</p>
              </div>
              <Button onClick={() => setNotificationModal({})}>
                Send Notification
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Tool Locks Tab */}
      {activeTab === 'tool-locks' && (
        <Card>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">Tool Locks</h2>
                <p className="text-sm text-slate-400">Temporarily disable features for specific users</p>
              </div>
              <Button onClick={() => setToolLockModal({})}>
                Create Lock
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="text-left p-3 text-sm font-semibold text-slate-400">User</th>
                    <th className="text-left p-3 text-sm font-semibold text-slate-400">Tool</th>
                    <th className="text-left p-3 text-sm font-semibold text-slate-400">Locked Until</th>
                    <th className="text-left p-3 text-sm font-semibold text-slate-400">Reason</th>
                    <th className="text-right p-3 text-sm font-semibold text-slate-400">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {toolLocks.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500">
                        No tool locks found
                      </td>
                    </tr>
                  ) : (
                    toolLocks.map((lock) => (
                      <tr key={lock.id} className="border-b border-white/5">
                        <td className="p-3 text-sm text-white">{lock.user_email || lock.user_id}</td>
                        <td className="p-3 text-sm text-slate-300">{lock.tool_key}</td>
                        <td className="p-3 text-sm text-slate-300">
                          {new Date(lock.locked_until).toLocaleString()}
                        </td>
                        <td className="p-3 text-sm text-slate-400">{lock.reason || '—'}</td>
                        <td className="p-3 text-right">
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={async () => {
                              try {
                                const { error } = await supabase
                                  .from('tool_locks')
                                  .delete()
                                  .eq('id', lock.id);
                                if (error) throw error;
                                await refresh();
                              } catch (e) {
                                setError(e?.message || String(e));
                              }
                            }}
                          >
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
      )}

      {/* Confirmation Modal */}
      {confirmModal && (
        <Modal
          isOpen={!!confirmModal}
          onClose={() => setConfirmModal(null)}
          title={
            confirmModal.action === 'delete'
              ? 'Delete User'
              : confirmModal.action === 'reset_password'
              ? 'Reset Password'
              : 'Delete Record'
          }
        >
          <div className="space-y-4">
            {confirmModal.action === 'delete' && (
              <>
                <p className="text-slate-300">
                  Are you sure you want to delete user <strong>{confirmModal.email}</strong>?
                </p>
                <p className="text-sm text-red-400">
                  This will soft-delete (ban) the user. Type the email to confirm:
                </p>
                <Input
                  type="text"
                  placeholder={confirmModal.email}
                  onChange={(e) => {
                    setConfirmModal({
                      ...confirmModal,
                      confirmText: e.target.value,
                    });
                  }}
                />
                <div className="flex gap-3 justify-end">
                  <Button variant="secondary" onClick={() => setConfirmModal(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="danger"
                    disabled={confirmModal.confirmText !== confirmModal.email}
                    onClick={confirmModal.onConfirm}
                  >
                    Delete User
                  </Button>
                </div>
              </>
            )}
            {confirmModal.action === 'reset_password' && (
              <>
                <p className="text-slate-300">
                  Generate a password reset link for <strong>{confirmModal.email}</strong>?
                </p>
                <div className="flex gap-3 justify-end">
                  <Button variant="secondary" onClick={() => setConfirmModal(null)}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={confirmModal.onConfirm}>
                    Generate Link
                  </Button>
                </div>
              </>
            )}
            {confirmModal.action === 'delete_data' && (
              <>
                <p className="text-slate-300">
                  Are you sure you want to delete this record? This action cannot be undone.
                </p>
                <div className="flex gap-3 justify-end">
                  <Button variant="secondary" onClick={() => setConfirmModal(null)}>
                    Cancel
                  </Button>
                  <Button variant="danger" onClick={confirmModal.onConfirm}>
                    Delete
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}

      {/* Reset Password Modal */}
      {resetPasswordModal && (
        <Modal
          isOpen={!!resetPasswordModal}
          onClose={() => setResetPasswordModal(null)}
          title="Password Reset Link"
        >
          <div className="space-y-4">
            <p className="text-slate-300">
              Reset link for <strong>{resetPasswordModal.email}</strong>:
            </p>
            <Input
              type="text"
              readOnly
              value={resetPasswordModal.resetLink}
              className="font-mono text-xs"
            />
            <Button
              variant="primary"
              onClick={() => {
                navigator.clipboard.writeText(resetPasswordModal.resetLink);
                setResetPasswordModal(null);
              }}
            >
              Copy Link
            </Button>
          </div>
        </Modal>
      )}

      {/* Edit Modal */}
      {editModal && (
        <Modal
          isOpen={!!editModal}
          onClose={() => setEditModal(null)}
          title="Edit Record"
          size="lg"
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-400">
              Editing record ID: {editModal.record?.id}
            </p>
            <div className="space-y-3">
              {Object.entries(editModal.record || {}).map(([key, value]) => {
                if (key === 'id' || key === 'user_id' || key === 'createdAt' || key === 'updatedAt') {
                  return null;
                }
                return (
                  <Input
                    key={key}
                    label={key}
                    type={typeof value === 'number' ? 'number' : 'text'}
                    defaultValue={String(value || '')}
                    onChange={(e) => {
                      setEditModal({
                        ...editModal,
                        updates: {
                          ...editModal.updates,
                          [key]: typeof value === 'number' ? parseFloat(e.target.value) : e.target.value,
                        },
                      });
                    }}
                  />
                );
              })}
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setEditModal(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  if (editModal.updates) {
                    try {
                      // Validate if applicable
                      if (editModal.updates.amount !== undefined) {
                        assertNonNegativeAmount(editModal.updates.amount, 'amount');
                      }
                      if (editModal.updates.receivedDate || editModal.updates.date) {
                        assertNotFutureDate(editModal.updates.receivedDate || editModal.updates.date);
                      }
                      handleUpdateData(editModal.record.id, editModal.updates);
                    } catch (e) {
                      setError(e.message);
                    }
                  }
                }}
              >
                Save Changes
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Notification Modal */}
      {notificationModal && (
        <Modal
          isOpen={!!notificationModal}
          onClose={() => setNotificationModal(null)}
          title="Send Notification"
          size="lg"
        >
          <div className="space-y-4">
            <Select
              label="Recipients"
              value={notificationModal.recipientType || 'users'}
              onChange={(e) => setNotificationModal({ ...notificationModal, recipientType: e.target.value })}
            >
              <option value="users">Specific Users</option>
              <option value="plan">By Plan</option>
            </Select>

            {notificationModal.recipientType === 'users' && (
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  User Emails (one per line)
                </label>
                <textarea
                  className="w-full min-h-[100px] p-3 rounded-lg bg-white/5 border border-white/10 text-white"
                  placeholder="user1@example.com&#10;user2@example.com"
                  onChange={(e) => {
                    const emails = e.target.value.split('\n').filter(Boolean);
                    setNotificationModal({ ...notificationModal, userEmails: emails });
                  }}
                />
              </div>
            )}

            {notificationModal.recipientType === 'plan' && (
              <Select
                label="Plan"
                value={notificationModal.planFilter || 'pro'}
                onChange={(e) => setNotificationModal({ ...notificationModal, planFilter: e.target.value })}
              >
                <option value="free">Free</option>
                <option value="pro">Pro</option>
              </Select>
            )}

            <Input
              label="Title"
              value={notificationModal.title || ''}
              onChange={(e) => setNotificationModal({ ...notificationModal, title: e.target.value })}
              required
            />

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Message
              </label>
              <textarea
                className="w-full min-h-[150px] p-3 rounded-lg bg-white/5 border border-white/10 text-white"
                value={notificationModal.body || ''}
                onChange={(e) => setNotificationModal({ ...notificationModal, body: e.target.value })}
                required
              />
            </div>

            <Select
              label="Kind"
              value={notificationModal.kind || 'info'}
              onChange={(e) => setNotificationModal({ ...notificationModal, kind: e.target.value })}
            >
              <option value="info">Info</option>
              <option value="success">Success</option>
              <option value="warning">Warning</option>
              <option value="error">Error</option>
              <option value="admin">Admin</option>
            </Select>

            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={notificationModal.sendEmail || false}
                onChange={(e) => setNotificationModal({ ...notificationModal, sendEmail: e.target.checked })}
              />
              Also send email
            </label>

            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setNotificationModal(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={loading}
                onClick={async () => {
                  try {
                    setLoading(true);
                    setError(null);
                    let token;
                    try {
                      token = await getToken();
                    } catch (tokenError) {
                      // If token retrieval fails, try to refresh the session
                      const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();
                      if (refreshError || !refreshData?.session) {
                        throw new Error('Session expired. Please sign in again.');
                      }
                      token = refreshData.session.access_token;
                    }
                    
                    await callEdgeFunction('admin-send-notification', token, {
                      userEmails: notificationModal.userEmails,
                      planFilter: notificationModal.planFilter,
                      title: notificationModal.title,
                      body: notificationModal.body,
                      kind: notificationModal.kind,
                      sendEmail: notificationModal.sendEmail,
                    });
                    setNotificationModal(null);
                    setLoading(false);
                    alert('Notification sent successfully!');
                  } catch (e) {
                    setError(e?.message || String(e));
                    setLoading(false);
                  }
                }}
              >
                Send
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Tool Lock Modal */}
      {toolLockModal && (
        <Modal
          isOpen={!!toolLockModal}
          onClose={() => setToolLockModal(null)}
          title="Create Tool Lock"
        >
          <div className="space-y-4">
            <Select
              label="User"
              value={toolLockModal.userId || ''}
              onChange={(e) => {
                const user = users.find((u) => u.id === e.target.value);
                setToolLockModal({ ...toolLockModal, userId: e.target.value, userEmail: user?.email });
              }}
              required
            >
              <option value="">Select user</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.email}
                </option>
              ))}
            </Select>

            <Select
              label="Tool"
              value={toolLockModal.toolKey || ''}
              onChange={(e) => setToolLockModal({ ...toolLockModal, toolKey: e.target.value })}
              required
            >
              <option value="">Select tool</option>
              <option value="invoices">Invoices</option>
              <option value="reports">Reports</option>
              <option value="facebook_sync">Facebook Sync</option>
              <option value="client_reports">Client Reports</option>
            </Select>

            <Input
              label="Locked Until"
              type="datetime-local"
              value={toolLockModal.lockedUntil || ''}
              onChange={(e) => setToolLockModal({ ...toolLockModal, lockedUntil: e.target.value })}
              required
            />

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Reason (optional)
              </label>
              <textarea
                className="w-full min-h-[80px] p-3 rounded-lg bg-white/5 border border-white/10 text-white"
                value={toolLockModal.reason || ''}
                onChange={(e) => setToolLockModal({ ...toolLockModal, reason: e.target.value })}
              />
            </div>

            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setToolLockModal(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={loading}
                onClick={async () => {
                  try {
                    const { error } = await supabase.from('tool_locks').insert({
                      user_id: toolLockModal.userId,
                      tool_key: toolLockModal.toolKey,
                      locked_until: new Date(toolLockModal.lockedUntil).toISOString(),
                      reason: toolLockModal.reason || null,
                    });
                    if (error) throw error;
                    setToolLockModal(null);
                    await refresh();
                    alert('Tool lock created successfully!');
                  } catch (e) {
                    setError(e?.message || String(e));
                  }
                }}
              >
                Create Lock
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
