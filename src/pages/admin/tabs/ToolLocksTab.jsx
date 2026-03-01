import { useCallback, useEffect, useState } from 'react';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import Input, { Select, Textarea } from '../../../components/ui/Input';
import { supabase } from '../../../services/supabase/client';
import { callAdminFunction } from '../../../services/admin/adminApi';

export default function ToolLocksTab({ onError }) {
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [toolLocks, setToolLocks] = useState([]);
  const [toolLockModal, setToolLockModal] = useState(null);

  const loadUsers = useCallback(async () => {
    try {
      const result = await callAdminFunction('admin-users', {
        query: {
          page: 1,
          perPage: 200,
        },
      });
      setUsers(result?.users || []);
    } catch (e) {
      onError?.(e?.message || String(e));
    }
  }, [onError]);

  const loadToolLocks = useCallback(async () => {
    setLoading(true);
    try {
      // Load tool locks using regular supabase client
      // RLS policy allows admins to read all locks
      const { data: locksData, error: locksError } = await supabase
        .from('tool_locks')
        .select('*')
        .gt('locked_until', new Date().toISOString())
        .order('created_at', { ascending: false });

      if (locksError) {
        throw locksError;
      }

      // Map user emails
      const userEmailsMap = users.reduce((acc, u) => {
        acc[u.id] = u.email;
        return acc;
      }, {});
      
      const locksWithEmails = (locksData || []).map((lock) => ({
        ...lock,
        user_email: userEmailsMap[lock.user_id] || lock.user_id,
      }));
      setToolLocks(locksWithEmails);
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [users, onError]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (users.length > 0) {
      loadToolLocks();
    }
  }, [users, loadToolLocks]);

  const handleCreateLock = async () => {
    if (!toolLockModal.userId || !toolLockModal.toolKey || !toolLockModal.lockedUntil) {
      onError?.('User, tool, and locked until date are required');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.from('tool_locks').insert({
        user_id: toolLockModal.userId,
        tool_key: toolLockModal.toolKey,
        locked_until: new Date(toolLockModal.lockedUntil).toISOString(),
        reason: toolLockModal.reason || null,
      });
      if (error) throw error;
      setToolLockModal(null);
      await loadToolLocks();
      alert('Tool lock created successfully!');
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveLock = async (lockId) => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('tool_locks')
        .delete()
        .eq('id', lockId);
      if (error) throw error;
      await loadToolLocks();
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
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
                        onClick={() => handleRemoveLock(lock.id)}
                        loading={loading}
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
              <Button variant="primary" loading={loading} onClick={handleCreateLock}>
                Create Lock
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
