import { useState } from 'react';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import Input, { Select } from '../../../components/ui/Input';
import { 
  Users, 
  Ban, 
  CheckCircle, 
  Trash2, 
  BadgeDollarSign,
  Bell,
  Key,
  Download,
  AlertTriangle,
} from 'lucide-react';

export default function BulkActionBar({ 
  selectedCount, 
  selectedUsers,
  onBulkAction,
  loading = false,
}) {
  const [actionModal, setActionModal] = useState(null);

  const handleBulkAction = (action, requiresConfirm = false, extraData = {}) => {
    if (requiresConfirm) {
      setActionModal({ action, extraData });
    } else {
      onBulkAction(action, selectedUsers.map(u => u.id), extraData);
    }
  };

  const confirmBulkAction = () => {
    if (actionModal) {
      onBulkAction(actionModal.action, selectedUsers.map(u => u.id), actionModal.extraData);
      setActionModal(null);
    }
  };

  if (selectedCount === 0) return null;

  return (
    <>
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50">
        <Card className="border border-indigo-500/30 bg-indigo-500/10 shadow-xl">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Users size={20} className="text-indigo-300" />
              <span className="text-sm font-medium text-white">
                {selectedCount} user{selectedCount !== 1 ? 's' : ''} selected
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                size="sm"
                variant="ghost"
                icon={CheckCircle}
                onClick={() => handleBulkAction('enable', false)}
                disabled={loading}
              >
                Enable
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={Ban}
                onClick={() => handleBulkAction('disable', false)}
                disabled={loading}
              >
                Disable
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={BadgeDollarSign}
                onClick={() => setActionModal({ action: 'set_plan', extraData: {} })}
                disabled={loading}
              >
                Set Plan
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={Bell}
                onClick={() => setActionModal({ action: 'send_notification', extraData: {} })}
                disabled={loading}
              >
                Notify
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={Key}
                onClick={() => setActionModal({ action: 'tool_locks', extraData: {} })}
                disabled={loading}
              >
                Tool Locks
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={Download}
                onClick={() => handleBulkAction('export', false)}
                disabled={loading}
              >
                Export
              </Button>
              <Button
                size="sm"
                variant="danger"
                icon={Trash2}
                onClick={() => setActionModal({ action: 'delete', extraData: {} })}
                disabled={loading}
              >
                Delete
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {/* Bulk Action Modals */}
      {actionModal && (
        <Modal
          isOpen={!!actionModal}
          onClose={() => setActionModal(null)}
          title={`Bulk ${actionModal.action.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}`}
          size="lg"
        >
          <div className="space-y-4">
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 flex items-start gap-2">
              <AlertTriangle className="text-amber-400 mt-0.5" size={20} />
              <div className="flex-1">
                <p className="text-sm font-medium text-amber-300">Affecting {selectedCount} users</p>
                <p className="text-xs text-amber-400/70 mt-1">
                  This action will be applied to all selected users. Some operations cannot be undone.
                </p>
              </div>
            </div>

            {actionModal.action === 'set_plan' && (
              <>
                <Select
                  label="Plan"
                  value={actionModal.extraData.plan || 'free'}
                  onChange={(e) => setActionModal({
                    ...actionModal,
                    extraData: { ...actionModal.extraData, plan: e.target.value },
                  })}
                >
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                </Select>
                <div className="flex gap-3 justify-end">
                  <Button variant="secondary" onClick={() => setActionModal(null)}>
                    Cancel
                  </Button>
                  <Button variant="primary" onClick={confirmBulkAction} loading={loading}>
                    Set Plan for {selectedCount} Users
                  </Button>
                </div>
              </>
            )}

            {actionModal.action === 'send_notification' && (
              <>
                <Input
                  label="Title"
                  value={actionModal.extraData.title || ''}
                  onChange={(e) => setActionModal({
                    ...actionModal,
                    extraData: { ...actionModal.extraData, title: e.target.value },
                  })}
                  required
                />
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Message
                  </label>
                  <textarea
                    className="w-full min-h-[100px] p-3 rounded-lg bg-white/5 border border-white/10 text-white"
                    value={actionModal.extraData.body || ''}
                    onChange={(e) => setActionModal({
                      ...actionModal,
                      extraData: { ...actionModal.extraData, body: e.target.value },
                    })}
                    required
                  />
                </div>
                <Select
                  label="Kind"
                  value={actionModal.extraData.kind || 'info'}
                  onChange={(e) => setActionModal({
                    ...actionModal,
                    extraData: { ...actionModal.extraData, kind: e.target.value },
                  })}
                >
                  <option value="info">Info</option>
                  <option value="success">Success</option>
                  <option value="warning">Warning</option>
                  <option value="error">Error</option>
                </Select>
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={actionModal.extraData.sendEmail || false}
                    onChange={(e) => setActionModal({
                      ...actionModal,
                      extraData: { ...actionModal.extraData, sendEmail: e.target.checked },
                    })}
                  />
                  Also send email
                </label>
                <div className="flex gap-3 justify-end">
                  <Button variant="secondary" onClick={() => setActionModal(null)}>
                    Cancel
                  </Button>
                  <Button 
                    variant="primary" 
                    onClick={confirmBulkAction} 
                    loading={loading}
                    disabled={!actionModal.extraData.title || !actionModal.extraData.body}
                  >
                    Send to {selectedCount} Users
                  </Button>
                </div>
              </>
            )}

            {actionModal.action === 'tool_locks' && (
              <>
                <Select
                  label="Mode"
                  value={actionModal.extraData.mode || 'create'}
                  onChange={(e) => setActionModal({
                    ...actionModal,
                    extraData: { ...actionModal.extraData, mode: e.target.value },
                  })}
                >
                  <option value="create">Create Lock</option>
                  <option value="remove">Remove Lock</option>
                </Select>
                {actionModal.extraData.mode === 'create' && (
                  <>
                    <Select
                      label="Tool"
                      value={actionModal.extraData.toolKey || ''}
                      onChange={(e) => setActionModal({
                        ...actionModal,
                        extraData: { ...actionModal.extraData, toolKey: e.target.value },
                      })}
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
                      value={actionModal.extraData.lockedUntil || ''}
                      onChange={(e) => setActionModal({
                        ...actionModal,
                        extraData: { ...actionModal.extraData, lockedUntil: e.target.value },
                      })}
                      required
                    />
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Reason (optional)
                      </label>
                      <textarea
                        className="w-full min-h-[80px] p-3 rounded-lg bg-white/5 border border-white/10 text-white"
                        value={actionModal.extraData.reason || ''}
                        onChange={(e) => setActionModal({
                          ...actionModal,
                          extraData: { ...actionModal.extraData, reason: e.target.value },
                        })}
                      />
                    </div>
                  </>
                )}
                {actionModal.extraData.mode === 'remove' && (
                  <Select
                    label="Tool"
                    value={actionModal.extraData.toolKey || ''}
                    onChange={(e) => setActionModal({
                      ...actionModal,
                      extraData: { ...actionModal.extraData, toolKey: e.target.value },
                    })}
                    required
                  >
                    <option value="">Select tool</option>
                    <option value="invoices">Invoices</option>
                    <option value="reports">Reports</option>
                    <option value="facebook_sync">Facebook Sync</option>
                    <option value="client_reports">Client Reports</option>
                  </Select>
                )}
                <div className="flex gap-3 justify-end">
                  <Button variant="secondary" onClick={() => setActionModal(null)}>
                    Cancel
                  </Button>
                  <Button 
                    variant="primary" 
                    onClick={confirmBulkAction} 
                    loading={loading}
                    disabled={
                      actionModal.extraData.mode === 'create' 
                        ? !actionModal.extraData.toolKey || !actionModal.extraData.lockedUntil
                        : !actionModal.extraData.toolKey
                    }
                  >
                    {actionModal.extraData.mode === 'create' ? 'Create' : 'Remove'} for {selectedCount} Users
                  </Button>
                </div>
              </>
            )}

            {actionModal.action === 'delete' && (
              <>
                <p className="text-slate-300">
                  Are you sure you want to permanently delete <strong>{selectedCount} users</strong>?
                </p>
                <p className="text-sm text-red-400">
                  This action cannot be undone. Type <strong>DELETE</strong> to confirm:
                </p>
                <Input
                  type="text"
                  placeholder="DELETE"
                  value={actionModal.extraData.confirmText || ''}
                  onChange={(e) => setActionModal({
                    ...actionModal,
                    extraData: { ...actionModal.extraData, confirmText: e.target.value },
                  })}
                />
                <div className="max-h-48 overflow-y-auto border border-white/10 rounded-lg p-2">
                  <p className="text-xs text-slate-400 mb-2">Selected users:</p>
                  <div className="space-y-1">
                    {selectedUsers.slice(0, 10).map((u) => (
                      <p key={u.id} className="text-xs text-slate-300">{u.email}</p>
                    ))}
                    {selectedUsers.length > 10 && (
                      <p className="text-xs text-slate-500">...and {selectedUsers.length - 10} more</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-3 justify-end">
                  <Button variant="secondary" onClick={() => setActionModal(null)}>
                    Cancel
                  </Button>
                  <Button
                    variant="danger"
                    onClick={confirmBulkAction}
                    disabled={actionModal.extraData.confirmText !== 'DELETE'}
                    loading={loading}
                  >
                    Delete {selectedCount} Users
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
