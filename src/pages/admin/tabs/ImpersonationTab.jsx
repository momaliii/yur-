import { useCallback, useEffect, useMemo, useState } from 'react';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import Input, { Select } from '../../../components/ui/Input';
import { callAdminFunction } from '../../../services/admin/adminApi';
import { assertNonNegativeAmount, assertNotFutureDate } from '../../../utils/validation';
import { Search, Eye, RefreshCw, Edit2, Trash2, AlertTriangle } from 'lucide-react';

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

export default function ImpersonationTab({ onError }) {
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [searchEmail, setSearchEmail] = useState('');
  const [impersonationToken, setImpersonationToken] = useState(null);
  const [userData, setUserData] = useState([]);
  const [selectedTable, setSelectedTable] = useState('clients');
  const [editModal, setEditModal] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  // Load impersonation token from sessionStorage if available
  useEffect(() => {
    const stored = sessionStorage.getItem('admin_impersonation_token');
    if (stored) {
      try {
        setImpersonationToken(JSON.parse(stored));
      } catch (e) {
        sessionStorage.removeItem('admin_impersonation_token');
      }
    }
  }, []);

  const filteredUsers = useMemo(() => {
    if (!searchEmail) return users;
    const searchLower = searchEmail.toLowerCase();
    return users.filter((u) => u.email?.toLowerCase().includes(searchLower));
  }, [users, searchEmail]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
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
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    if (!impersonationToken) {
      loadUsers();
    }
  }, [impersonationToken, loadUsers]);

  const handleStartImpersonation = async (userId) => {
    try {
      const result = await callAdminFunction('admin-impersonate', {
        method: 'POST',
        body: {
          targetUserId: userId,
        },
      });
      if (result?.impersonationToken) {
        setImpersonationToken(result.impersonationToken);
        sessionStorage.setItem('admin_impersonation_token', JSON.stringify(result.impersonationToken));
      }
    } catch (e) {
      onError?.(e?.message || String(e));
    }
  };

  const handleLoadUserData = useCallback(async () => {
    if (!impersonationToken) return;
    setLoading(true);
    try {
      const result = await callAdminFunction('admin-user-data', {
        method: 'POST',
        headers: {
          'X-Impersonation-Session': impersonationToken.sessionId,
        },
        body: {
          action: 'read',
          table: selectedTable,
          targetUserId: impersonationToken.targetUserId,
          page: 1,
          perPage: 100,
        },
      });
      setUserData(result?.data || []);
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [impersonationToken, selectedTable, onError]);

  useEffect(() => {
    if (impersonationToken && selectedTable) {
      handleLoadUserData();
    }
  }, [selectedTable, impersonationToken, handleLoadUserData]);

  const handleUpdateData = async (recordId, updates) => {
    try {
      await callAdminFunction('admin-user-data', {
        method: 'POST',
        headers: {
          'X-Impersonation-Session': impersonationToken.sessionId,
        },
        body: {
          action: 'update',
          table: selectedTable,
          targetUserId: impersonationToken.targetUserId,
          recordId,
          updates,
        },
      });
      await handleLoadUserData();
      setEditModal(null);
    } catch (e) {
      onError?.(e?.message || String(e));
    }
  };

  const handleDeleteData = async (recordId) => {
    setConfirmModal({
      action: 'delete_data',
      recordId,
      onConfirm: async () => {
        try {
          await callAdminFunction('admin-user-data', {
            method: 'POST',
            headers: {
              'X-Impersonation-Session': impersonationToken.sessionId,
            },
            body: {
              action: 'delete',
              table: selectedTable,
              targetUserId: impersonationToken.targetUserId,
              recordId,
            },
          });
          await handleLoadUserData();
          setConfirmModal(null);
        } catch (e) {
          onError?.(e?.message || String(e));
        }
      },
    });
  };

  const exitImpersonation = () => {
    setImpersonationToken(null);
    setUserData([]);
    sessionStorage.removeItem('admin_impersonation_token');
  };

  return (
    <Card>
      {!impersonationToken ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-amber-400">
            <AlertTriangle size={20} />
            <p className="text-sm">Select a user to view their data in support mode.</p>
          </div>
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
              <Button variant="ghost" size="sm" onClick={exitImpersonation}>
                Exit Support Mode
              </Button>
            </div>
          </Card>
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
            <Button onClick={handleLoadUserData} icon={RefreshCw} loading={loading}>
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
                      onError?.(e.message);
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

      {/* Delete Confirmation Modal */}
      {confirmModal && (
        <Modal
          isOpen={!!confirmModal}
          onClose={() => setConfirmModal(null)}
          title="Delete Record"
        >
          <div className="space-y-4">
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
          </div>
        </Modal>
      )}
    </Card>
  );
}
