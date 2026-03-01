import { useCallback, useEffect, useMemo, useState } from 'react';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import Input, { Select } from '../../../components/ui/Input';
import { supabase } from '../../../services/supabase/client';
import { callAdminFunction, getAdminToken } from '../../../services/admin/adminApi';
import { useDebounce } from '../../../utils/useDebounce';
import BulkActionBar from '../components/BulkActionBar';
import UserDetailsDrawer from '../components/UserDetailsDrawer';
import RowActionsMenu from '../components/RowActionsMenu';
import { 
  Search,
  ChevronLeft,
  ChevronRight,
  Filter,
  X,
  Calendar,
  AlertTriangle,
  Download,
  Bookmark,
  BookmarkCheck,
} from 'lucide-react';

export default function UsersTab({ onError }) {
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [searchEmail, setSearchEmail] = useState('');
  const debouncedSearchEmail = useDebounce(searchEmail, 500);
  const [page, setPage] = useState(1);
  const [perPage] = useState(50);
  const [totalUsers, setTotalUsers] = useState(0);
  const [subscriptionsByUserId, setSubscriptionsByUserId] = useState({});
  const [confirmModal, setConfirmModal] = useState(null);
  const [resetPasswordModal, setResetPasswordModal] = useState(null);
  
  // Selection state
  const [selectedUserIds, setSelectedUserIds] = useState(new Set());
  const [selectAll, setSelectAll] = useState(false);
  
  // Filter state
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState({
    status: 'all', // 'all', 'active', 'disabled'
    plan: 'all', // 'all', 'free', 'pro'
    createdFrom: '',
    createdTo: '',
    lastSignInFrom: '',
    lastSignInTo: '',
  });
  
  // Saved segments
  const [savedSegments, setSavedSegments] = useState([]);
  const [segmentModal, setSegmentModal] = useState(null);
  
  // Drawer state
  const [selectedUser, setSelectedUser] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  
  // Bulk action state
  const [bulkLoading, setBulkLoading] = useState(false);

  const usersCount = useMemo(() => totalUsers || (users || []).length, [totalUsers, users]);
  const totalPages = useMemo(() => Math.ceil(totalUsers / perPage), [totalUsers, perPage]);

  // Compute risk flags for users
  const usersWithFlags = useMemo(() => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    
    return users.map((u) => {
      const flags = [];
      if (u.isDisabled) flags.push({ label: 'Disabled', color: 'red' });
      if (u.last_sign_in_at) {
        const lastSignIn = new Date(u.last_sign_in_at);
        if (lastSignIn < thirtyDaysAgo) {
          flags.push({ label: 'No sign-in 30d', color: 'amber' });
        }
      } else {
        flags.push({ label: 'Never signed in', color: 'amber' });
      }
      if (u.created_at) {
        const created = new Date(u.created_at);
        const daysSinceCreated = (now - created) / (1000 * 60 * 60 * 24);
        if (daysSinceCreated < 7 && !u.last_sign_in_at) {
          flags.push({ label: 'New, no sign-in', color: 'cyan' });
        }
      }
      return { ...u, riskFlags: flags };
    });
  }, [users]);

  // Apply filters to displayed users
  const filteredUsers = useMemo(() => {
    let result = usersWithFlags;
    
    if (filters.status !== 'all') {
      result = result.filter(u => 
        filters.status === 'active' ? !u.isDisabled : u.isDisabled
      );
    }
    
    if (filters.plan !== 'all') {
      result = result.filter(u => {
        const plan = subscriptionsByUserId[u.id]?.plan || 'free';
        return plan === filters.plan;
      });
    }
    
    if (filters.createdFrom) {
      const from = new Date(filters.createdFrom);
      result = result.filter(u => {
        if (!u.created_at) return false;
        return new Date(u.created_at) >= from;
      });
    }
    
    if (filters.createdTo) {
      const to = new Date(filters.createdTo);
      to.setHours(23, 59, 59, 999);
      result = result.filter(u => {
        if (!u.created_at) return false;
        return new Date(u.created_at) <= to;
      });
    }
    
    if (filters.lastSignInFrom) {
      const from = new Date(filters.lastSignInFrom);
      result = result.filter(u => {
        if (!u.last_sign_in_at) return false;
        return new Date(u.last_sign_in_at) >= from;
      });
    }
    
    if (filters.lastSignInTo) {
      const to = new Date(filters.lastSignInTo);
      to.setHours(23, 59, 59, 999);
      result = result.filter(u => {
        if (!u.last_sign_in_at) return false;
        return new Date(u.last_sign_in_at) <= to;
      });
    }
    
    return result;
  }, [usersWithFlags, filters, subscriptionsByUserId]);

  const selectedUsers = useMemo(() => {
    return filteredUsers.filter(u => selectedUserIds.has(u.id));
  }, [filteredUsers, selectedUserIds]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const result = await callAdminFunction('admin-users', {
        query: {
          email: debouncedSearchEmail || undefined,
          page,
          perPage,
        },
      });
      
      const usersList = result?.users || [];
      setUsers(usersList);
      setTotalUsers(result?.total || usersList.length);

      // Load subscription plans for listed users
      const ids = usersList.map((u) => u.id).filter(Boolean);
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
    } catch (e) {
      if (e?.name === 'AbortError' || e?.message === 'Request cancelled') return;
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearchEmail, page, perPage, onError]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  // Load saved segments
  useEffect(() => {
    const loadSegments = async () => {
      try {
        const { data, error } = await supabase
          .from('admin_saved_segments')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error && data) {
          setSavedSegments(data);
        }
      } catch (e) {
        // Segments table might not exist yet, ignore
      }
    };
    loadSegments();
  }, []);

  useEffect(() => {
    if (page !== 1) setPage(1);
  }, [debouncedSearchEmail, page]);

  // Clear selection when page changes
  useEffect(() => {
    setSelectedUserIds(new Set());
    setSelectAll(false);
  }, [page]);

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedUserIds(new Set());
      setSelectAll(false);
    } else {
      const allIds = new Set(filteredUsers.map(u => u.id));
      setSelectedUserIds(allIds);
      setSelectAll(true);
    }
  };

  const handleSelectUser = (userId) => {
    const newSelected = new Set(selectedUserIds);
    if (newSelected.has(userId)) {
      newSelected.delete(userId);
    } else {
      newSelected.add(userId);
    }
    setSelectedUserIds(newSelected);
    setSelectAll(newSelected.size === filteredUsers.length && filteredUsers.length > 0);
  };

  const handleBulkAction = async (action, userIds, extraData = {}) => {
    setBulkLoading(true);
    try {
      if (action === 'enable' || action === 'disable' || action === 'delete') {
        await callAdminFunction('admin-user-bulk-action', {
          method: 'POST',
          body: {
            action,
            targetUserIds: userIds,
          },
        });
      } else if (action === 'set_plan') {
        await callAdminFunction('admin-subscriptions-bulk', {
          method: 'POST',
          body: {
            plan: extraData.plan,
            targetUserIds: userIds,
          },
        });
      } else if (action === 'send_notification') {
        await callAdminFunction('admin-send-notification', {
          method: 'POST',
          body: {
            userEmails: users.filter(u => userIds.includes(u.id)).map(u => u.email),
            title: extraData.title,
            body: extraData.body,
            kind: extraData.kind || 'info',
            sendEmail: extraData.sendEmail || false,
          },
        });
      } else if (action === 'tool_locks') {
        await callAdminFunction('admin-tool-locks-bulk', {
          method: 'POST',
          body: {
            mode: extraData.mode,
            targetUserIds: userIds,
            tool_key: extraData.toolKey,
            locked_until: extraData.mode === 'create' ? new Date(extraData.lockedUntil).toISOString() : undefined,
            reason: extraData.reason || undefined,
          },
        });
      } else if (action === 'export') {
        // Export returns CSV directly, need to fetch as text
        const token = await getAdminToken();
        const csvResponse = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-users-export`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ targetUserIds: userIds }),
        });
        if (!csvResponse.ok) {
          const error = await csvResponse.json();
          throw new Error(error.error || 'Export failed');
        }
        const csv = await csvResponse.text();
        downloadCSV(csv, `users_export_${new Date().toISOString().split('T')[0]}.csv`);
        setSelectedUserIds(new Set());
        return;
      }
      
      await loadUsers();
      setSelectedUserIds(new Set());
      setSelectAll(false);
      // Show success message
      alert(`Successfully processed ${userIds.length} user(s)`);
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setBulkLoading(false);
    }
  };


  const downloadCSV = (csv, filename) => {
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUserAction = async (action, userId, email = null) => {
    if (action === 'delete' || action === 'reset_password') {
      setConfirmModal({
        action,
        userId,
        email,
        onConfirm: async () => {
          try {
            const result = await callAdminFunction('admin-user-action', {
              method: 'POST',
              body: {
                action,
                targetUserId: userId,
                email,
              },
            });
            if (result?.resetLink) {
              setResetPasswordModal({ email, resetLink: result.resetLink });
            }
            await loadUsers();
            setConfirmModal(null);
          } catch (e) {
            onError?.(e?.message || String(e));
          }
        },
      });
      return;
    }

    try {
      await callAdminFunction('admin-user-action', {
        method: 'POST',
        body: {
          action,
          targetUserId: userId,
        },
      });
      await loadUsers();
    } catch (e) {
      onError?.(e?.message || String(e));
    }
  };

  const setUserPlan = async (userId, plan) => {
    setLoading(true);
    try {
      const payload = {
        user_id: userId,
        plan,
        status: 'active',
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('user_subscriptions').upsert(payload, { onConflict: 'user_id' });
      if (error) throw error;
      await loadUsers();
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleStartImpersonation = async (userId) => {
    try {
      const result = await callAdminFunction('admin-impersonate', {
        method: 'POST',
        body: {
          targetUserId: userId,
        },
      });
      if (result?.impersonationToken) {
        sessionStorage.setItem('admin_impersonation_token', JSON.stringify(result.impersonationToken));
        window.location.hash = '#impersonate';
      }
    } catch (e) {
      onError?.(e?.message || String(e));
    }
  };

  const clearFilters = () => {
    setFilters({
      status: 'all',
      plan: 'all',
      createdFrom: '',
      createdTo: '',
      lastSignInFrom: '',
      lastSignInTo: '',
    });
  };

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filters.status !== 'all') count++;
    if (filters.plan !== 'all') count++;
    if (filters.createdFrom) count++;
    if (filters.createdTo) count++;
    if (filters.lastSignInFrom) count++;
    if (filters.lastSignInTo) count++;
    return count;
  }, [filters]);

  return (
    <div className="space-y-4">
      <Card>
        {/* Search and Filters Bar */}
        <div className="flex items-center gap-4 mb-4 flex-wrap">
          <Input
            type="text"
            placeholder="Search by email..."
            value={searchEmail}
            onChange={(e) => setSearchEmail(e.target.value)}
            icon={Search}
            className="flex-1 min-w-[200px]"
          />
          {savedSegments.length > 0 && (
            <Select
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  const segment = savedSegments.find(s => s.id === e.target.value);
                  if (segment) {
                    setFilters(segment.filters);
                  }
                }
              }}
              className="min-w-[180px]"
            >
              <option value="">Saved Segments</option>
              {savedSegments.map((seg) => (
                <option key={seg.id} value={seg.id}>
                  {seg.name}
                </option>
              ))}
            </Select>
          )}
          <Button
            variant={filtersOpen ? 'primary' : 'secondary'}
            onClick={() => setFiltersOpen(!filtersOpen)}
            icon={Filter}
          >
            Filters {activeFiltersCount > 0 && `(${activeFiltersCount})`}
          </Button>
          {activeFiltersCount > 0 && (
            <Button
              variant="ghost"
              onClick={() => setSegmentModal({ name: '', filters })}
              icon={Bookmark}
            >
              Save Segment
            </Button>
          )}
          <Button onClick={loadUsers} loading={loading} variant="secondary">
            Refresh
          </Button>
        </div>

        {/* Advanced Filters */}
        {filtersOpen && (
          <Card className="mb-4 border border-indigo-500/30">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Advanced Filters</h3>
              {activeFiltersCount > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={clearFilters}
                  icon={X}
                >
                  Clear All
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Select
                label="Status"
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </Select>
              <Select
                label="Plan"
                value={filters.plan}
                onChange={(e) => setFilters({ ...filters, plan: e.target.value })}
              >
                <option value="all">All Plans</option>
                <option value="free">Free</option>
                <option value="pro">Pro</option>
              </Select>
              <Input
                label="Created From"
                type="date"
                value={filters.createdFrom}
                onChange={(e) => setFilters({ ...filters, createdFrom: e.target.value })}
              />
              <Input
                label="Created To"
                type="date"
                value={filters.createdTo}
                onChange={(e) => setFilters({ ...filters, createdTo: e.target.value })}
              />
              <Input
                label="Last Sign In From"
                type="date"
                value={filters.lastSignInFrom}
                onChange={(e) => setFilters({ ...filters, lastSignInFrom: e.target.value })}
              />
              <Input
                label="Last Sign In To"
                type="date"
                value={filters.lastSignInTo}
                onChange={(e) => setFilters({ ...filters, lastSignInTo: e.target.value })}
              />
            </div>
          </Card>
        )}

        {/* Stats */}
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
            <p className="text-slate-400 text-sm">Selected</p>
            <p className="text-2xl font-bold text-indigo-400">{selectedUserIds.size}</p>
          </Card>
        </div>

        {/* Users Table */}
        <div className="overflow-x-auto -mx-6 lg:mx-0">
          <table className="w-full min-w-[960px]">
            <thead className="bg-white/5">
              <tr>
                <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400 w-12">
                  <input
                    type="checkbox"
                    checked={selectAll && filteredUsers.length > 0}
                    onChange={handleSelectAll}
                    className="rounded border-white/20"
                  />
                </th>
                <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Email</th>
                <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Plan</th>
                <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Status</th>
                <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Risk Flags</th>
                <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Created</th>
                <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Last sign in</th>
                <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredUsers.map((u) => (
                <tr 
                  key={u.id} 
                  className={`hover:bg-white/5 transition-colors cursor-pointer ${selectedUserIds.has(u.id) ? 'bg-indigo-500/10' : ''}`}
                  onClick={() => {
                    setSelectedUser(u);
                    setDrawerOpen(true);
                  }}
                >
                  <td className="p-3 md:p-4" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedUserIds.has(u.id)}
                      onChange={() => handleSelectUser(u.id)}
                      className="rounded border-white/20"
                    />
                  </td>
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
                  <td className="p-3 md:p-4">
                    <div className="flex flex-wrap gap-1">
                      {u.riskFlags?.slice(0, 2).map((flag, idx) => (
                        <span
                          key={idx}
                          className={`px-1.5 py-0.5 rounded text-xs ${
                            flag.color === 'red' ? 'bg-red-500/20 text-red-300' :
                            flag.color === 'amber' ? 'bg-amber-500/20 text-amber-300' :
                            'bg-cyan-500/20 text-cyan-300'
                          }`}
                        >
                          {flag.label}
                        </span>
                      ))}
                      {u.riskFlags?.length > 2 && (
                        <span className="text-xs text-slate-500">+{u.riskFlags.length - 2}</span>
                      )}
                    </div>
                  </td>
                  <td className="p-3 md:p-4 text-sm text-slate-200">
                    {u.created_at ? new Date(u.created_at).toLocaleString() : '—'}
                  </td>
                  <td className="p-3 md:p-4 text-sm text-slate-200">
                    {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleString() : 'Never'}
                  </td>
                  <td className="p-3 md:p-4 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end">
                      <RowActionsMenu
                        user={u}
                        isDisabled={!!u.isDisabled}
                        onSetPlan={(plan) => setUserPlan(u.id, plan)}
                        onViewAsUser={() => handleStartImpersonation(u.id)}
                        onEnable={() => handleUserAction('enable', u.id)}
                        onDisable={() => handleUserAction('disable', u.id)}
                        onResetPassword={() => handleUserAction('reset_password', u.id, u.email)}
                        onDelete={() => handleUserAction('delete', u.id, u.email)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/10">
            <div className="text-sm text-slate-400">
              Page {page} of {totalPages} ({totalUsers} total users)
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1 || loading}
                icon={ChevronLeft}
              >
                Previous
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                icon={ChevronRight}
                iconPosition="right"
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedUserIds.size}
        selectedUsers={selectedUsers}
        onBulkAction={handleBulkAction}
        loading={bulkLoading}
      />

      {/* User Details Drawer */}
      <UserDetailsDrawer
        user={selectedUser}
        isOpen={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedUser(null);
        }}
        onUserAction={handleUserAction}
        subscription={selectedUser ? subscriptionsByUserId[selectedUser.id] : null}
      />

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
              : 'Confirm Action'
          }
        >
          <div className="space-y-4">
            {confirmModal.action === 'delete' && (
              <>
                <p className="text-slate-300">
                  Are you sure you want to delete user <strong>{confirmModal.email}</strong>?
                </p>
                <p className="text-sm text-red-400">
                  This will permanently delete the user (auth + any cascade-linked data). Type the email to confirm:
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
          </div>
        </Modal>
      )}

      {/* Save Segment Modal */}
      {segmentModal && (
        <Modal
          isOpen={!!segmentModal}
          onClose={() => setSegmentModal(null)}
          title="Save Segment"
        >
          <div className="space-y-4">
            <Input
              label="Segment Name"
              value={segmentModal.name}
              onChange={(e) => setSegmentModal({ ...segmentModal, name: e.target.value })}
              placeholder="e.g., Pro Active Users"
              required
            />
            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setSegmentModal(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                onClick={async () => {
                  try {
                    const { error } = await supabase
                      .from('admin_saved_segments')
                      .insert({
                        name: segmentModal.name,
                        filters: segmentModal.filters,
                      });
                    if (error) throw error;
                    // Reload segments
                    const { data } = await supabase
                      .from('admin_saved_segments')
                      .select('*')
                      .order('created_at', { ascending: false });
                    if (data) setSavedSegments(data);
                    setSegmentModal(null);
                  } catch (e) {
                    onError?.(e?.message || String(e));
                  }
                }}
                disabled={!segmentModal.name}
              >
                Save
              </Button>
            </div>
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
    </div>
  );
}
