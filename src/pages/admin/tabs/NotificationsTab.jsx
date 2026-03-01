import { useEffect, useState } from 'react';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import Input, { Select, Textarea } from '../../../components/ui/Input';
import { callAdminFunction } from '../../../services/admin/adminApi';

export default function NotificationsTab({ onError }) {
  const [loading, setLoading] = useState(false);
  const [notificationModal, setNotificationModal] = useState(null);
  const [telegramModal, setTelegramModal] = useState(null);
  const [telegramConfigModal, setTelegramConfigModal] = useState(null);
  const [telegramConfig, setTelegramConfig] = useState(null);
  const [webhookStatus, setWebhookStatus] = useState(null);

  const loadTelegramConfig = async () => {
    try {
      const data = await callAdminFunction('admin-telegram-config', { method: 'GET' });
      setTelegramConfig(data);
    } catch (e) {
      // ignore in UI; admins can still open modal and set token
      console.error(e);
    }
  };

  useEffect(() => {
    loadTelegramConfig();
  }, []);

  const handleSendNotification = async () => {
    if (!notificationModal.title || !notificationModal.body) {
      onError?.('Title and message are required');
      return;
    }

    setLoading(true);
    try {
      await callAdminFunction('admin-send-notification', {
        method: 'POST',
        body: {
          userEmails: notificationModal.userEmails,
          planFilter: notificationModal.planFilter,
          title: notificationModal.title,
          body: notificationModal.body,
          kind: notificationModal.kind || 'info',
          sendEmail: notificationModal.sendEmail || false,
        },
      });
      setNotificationModal(null);
      // Show success message (could use a toast system here)
      alert('Notification sent successfully!');
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleSendTelegramBroadcast = async () => {
    if (!telegramModal?.message) {
      onError?.('Message is required');
      return;
    }

    setLoading(true);
    try {
      const res = await callAdminFunction('admin-telegram-broadcast', {
        method: 'POST',
        body: {
          userEmails: telegramModal.userEmails,
          planFilter: telegramModal.planFilter,
          message: telegramModal.message,
        },
      });

      setTelegramModal(null);
      alert(`Telegram broadcast sent.\nTargets: ${res.targets}\nSent: ${res.sent}\nFailed: ${res.failed}`);
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTelegramConfig = async () => {
    if (!telegramConfigModal?.botToken) {
      onError?.('Bot token is required');
      return;
    }
    setLoading(true);
    try {
      await callAdminFunction('admin-telegram-config', {
        method: 'POST',
        body: {
          botToken: telegramConfigModal.botToken,
          webhookSecret: telegramConfigModal.webhookSecret || '',
        },
      });
      setTelegramConfigModal(null);
      await loadTelegramConfig();
      alert('Telegram shared bot settings saved.');
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckWebhook = async () => {
    setLoading(true);
    try {
      const res = await callAdminFunction('admin-telegram-webhook', { method: 'GET' });
      setWebhookStatus(res);
      alert(
        `Webhook URL:\\n${res?.current?.url || '—'}\\n\\nExpected:\\n${res?.expectedWebhookUrl || '—'}\\n\\nMatches: ${res?.matches ? 'YES' : 'NO'}`
      );
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleSetWebhook = async () => {
    setLoading(true);
    try {
      const res = await callAdminFunction('admin-telegram-webhook', { method: 'POST' });
      setWebhookStatus(res);
      alert(res?.matches ? 'Webhook set successfully ✅' : 'Webhook set, but URL mismatch ❌');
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
            <h2 className="text-xl font-semibold text-white">Send Notifications</h2>
            <p className="text-sm text-slate-400">Send in-app notifications and emails to users</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() =>
                setTelegramConfigModal({
                  botToken: '',
                  webhookSecret: '',
                })
              }
            >
              Telegram Bot Settings
            </Button>
            <Button variant="secondary" onClick={() => setTelegramModal({ recipientType: 'all' })}>
              Telegram Broadcast
            </Button>
            <Button onClick={() => setNotificationModal({})}>Send Notification</Button>
          </div>
        </div>

        {telegramConfig?.configured?.botToken && (
          <p className="text-xs text-slate-500">
            Telegram bot configured: @{telegramConfig?.bot?.username || 'unknown'} (updated{' '}
            {telegramConfig?.updatedAt?.botToken ? new Date(telegramConfig.updatedAt.botToken).toLocaleString() : '—'})
          </p>
        )}
      </div>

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
              <Button variant="primary" loading={loading} onClick={handleSendNotification}>
                Send
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {telegramModal && (
        <Modal
          isOpen={!!telegramModal}
          onClose={() => setTelegramModal(null)}
          title="Telegram Broadcast"
          size="lg"
        >
          <div className="space-y-4">
            <Select
              label="Recipients"
              value={telegramModal.recipientType || 'all'}
              onChange={(e) => setTelegramModal({ ...telegramModal, recipientType: e.target.value })}
            >
              <option value="all">All linked Telegram users</option>
              <option value="users">Specific Users (by email)</option>
              <option value="plan">By Plan</option>
            </Select>

            {telegramModal.recipientType === 'users' && (
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  User Emails (one per line)
                </label>
                <textarea
                  className="w-full min-h-[100px] p-3 rounded-lg bg-white/5 border border-white/10 text-white"
                  placeholder="user1@example.com&#10;user2@example.com"
                  onChange={(e) => {
                    const emails = e.target.value
                      .split('\n')
                      .map((x) => x.trim())
                      .filter(Boolean);
                    setTelegramModal({ ...telegramModal, userEmails: emails });
                  }}
                />
              </div>
            )}

            {telegramModal.recipientType === 'plan' && (
              <Select
                label="Plan"
                value={telegramModal.planFilter || 'pro'}
                onChange={(e) => setTelegramModal({ ...telegramModal, planFilter: e.target.value })}
              >
                <option value="free">Free</option>
                <option value="pro">Pro</option>
              </Select>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Message (sent to Telegram)
              </label>
              <textarea
                className="w-full min-h-[150px] p-3 rounded-lg bg-white/5 border border-white/10 text-white"
                value={telegramModal.message || ''}
                onChange={(e) => setTelegramModal({ ...telegramModal, message: e.target.value })}
                placeholder="Type broadcast message…"
                required
              />
              <p className="text-xs text-slate-500 mt-2">
                Only users who connected Telegram and linked a chat will receive this.
              </p>
            </div>

            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setTelegramModal(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={loading} onClick={handleSendTelegramBroadcast}>
                Send to Telegram
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {telegramConfigModal && (
        <Modal
          isOpen={!!telegramConfigModal}
          onClose={() => setTelegramConfigModal(null)}
          title="Telegram Shared Bot Settings"
          size="lg"
        >
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-white/5 border border-white/10 text-slate-300 text-sm">
              This stores the shared bot token encrypted in the database and is used by:
              <ul className="list-disc ml-5 mt-2 text-slate-400">
                <li>Shared webhook</li>
                <li>Admin broadcast</li>
              </ul>
            </div>

            <Input
              label="Bot Token"
              type="password"
              value={telegramConfigModal.botToken || ''}
              onChange={(e) => setTelegramConfigModal({ ...telegramConfigModal, botToken: e.target.value })}
              placeholder="123456789:ABCdef..."
              required
            />

            <Input
              label="Webhook Secret (recommended)"
              type="password"
              value={telegramConfigModal.webhookSecret || ''}
              onChange={(e) => setTelegramConfigModal({ ...telegramConfigModal, webhookSecret: e.target.value })}
              placeholder="random-secret"
            />

            <div className="flex flex-wrap gap-2 justify-between items-center">
              <div className="flex gap-2">
                <Button variant="secondary" loading={loading} onClick={handleCheckWebhook}>
                  Check Webhook
                </Button>
                <Button variant="secondary" loading={loading} onClick={handleSetWebhook}>
                  Set Webhook Now
                </Button>
              </div>
              {webhookStatus?.matches != null && (
                <span className="text-xs text-slate-400">
                  Webhook: {webhookStatus.matches ? 'OK' : 'Mismatch'}
                </span>
              )}
            </div>

            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setTelegramConfigModal(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={loading} onClick={handleSaveTelegramConfig}>
                Save
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
