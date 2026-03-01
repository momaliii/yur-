import { useCallback, useEffect, useState } from 'react';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import Input, { Select } from '../../../components/ui/Input';
import { callAdminFunction } from '../../../services/admin/adminApi';
import { assertNonNegativeAmount, assertNotFutureDate } from '../../../utils/validation';
import { RefreshCw, Edit2, Trash2 } from 'lucide-react';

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

export default function DataExplorerTab({ onError }) {
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedTable, setSelectedTable] = useState('clients');
  const [userData, setUserData] = useState([]);
  const [editModal, setEditModal] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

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

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleLoadUserData = useCallback(async () => {
    if (!selectedUser) return;
    setLoading(true);
    try {
      const result = await callAdminFunction('admin-user-data', {
        method: 'POST',
        body: {
          action: 'read',
          table: selectedTable,
          targetUserId: selectedUser.id,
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
  }, [selectedUser, selectedTable, onError]);

  const handleUpdateData = async (recordId, updates) => {
    try {
      await callAdminFunction('admin-user-data', {
        method: 'POST',
        body: {
          action: 'update',
          table: selectedTable,
          targetUserId: selectedUser.id,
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
            body: {
              action: 'delete',
              table: selectedTable,
              targetUserId: selectedUser.id,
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

  return (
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
            loading={loading}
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
