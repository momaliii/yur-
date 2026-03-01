import { AlertCircle, Bell, BellOff, Eye, EyeOff } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';

export default function PrivacyNotificationsTab({
  privacyMode,
  setPrivacyMode,
  notificationsEnabled,
  setNotificationsEnabled,
  notificationPermission,
  handleRequestNotificationPermission,
}) {
  return (
    <div className="space-y-6">
      {/* Privacy Mode */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
            {privacyMode ? <EyeOff size={24} className="text-white" /> : <Eye size={24} className="text-white" />}
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-1">Privacy Mode</h3>
            <p className="text-sm text-slate-400 mb-4">
              Hide or blur sensitive financial data when sharing your screen or in public
            </p>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-3 cursor-pointer">
                <div className="relative">
                  <input
                    type="checkbox"
                    checked={privacyMode}
                    onChange={(e) => setPrivacyMode(e.target.checked)}
                    className="sr-only"
                  />
                  <div
                    className={`w-14 h-7 rounded-full transition-colors duration-200 ${
                      privacyMode ? 'bg-indigo-500' : 'bg-slate-600'
                    }`}
                  >
                    <div
                      className={`w-6 h-6 bg-white rounded-full shadow-md transform transition-transform duration-200 ${
                        privacyMode ? 'translate-x-7' : 'translate-x-1'
                      } mt-0.5`}
                    />
                  </div>
                </div>
                <span className="text-sm font-medium text-slate-300">
                  {privacyMode ? 'Privacy Mode ON' : 'Privacy Mode OFF'}
                </span>
              </label>
            </div>
            {privacyMode && (
              <p className="text-xs text-amber-400 mt-3 flex items-center gap-1">
                <AlertCircle size={14} />
                All financial amounts and sensitive data are now hidden/blurred
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Notifications */}
      <Card>
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center">
            {notificationsEnabled ? <Bell size={24} className="text-white" /> : <BellOff size={24} className="text-white" />}
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-1">Notifications</h3>
            <p className="text-sm text-slate-400 mb-4">
              Get browser notifications for overdue debts, recurring expenses, and goal progress
            </p>
            <div className="space-y-3">
              {notificationPermission === 'default' && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                  <p className="text-sm text-amber-300 mb-2">
                    Browser notifications are not enabled. Click below to enable them.
                  </p>
                  <Button onClick={handleRequestNotificationPermission} variant="secondary" size="sm">
                    Enable Notifications
                  </Button>
                </div>
              )}
              {notificationPermission === 'denied' && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20">
                  <p className="text-sm text-red-300 mb-2">
                    Notifications are blocked. Please enable them in your browser settings.
                  </p>
                </div>
              )}
              {notificationPermission === 'granted' && (
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <div className="relative">
                      <input
                        type="checkbox"
                        checked={notificationsEnabled}
                        onChange={(e) => setNotificationsEnabled(e.target.checked)}
                        className="sr-only"
                      />
                      <div
                        className={`w-14 h-7 rounded-full transition-colors duration-200 ${
                          notificationsEnabled ? 'bg-indigo-500' : 'bg-slate-600'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 bg-white rounded-full shadow-md transform transition-transform duration-200 ${
                            notificationsEnabled ? 'translate-x-7' : 'translate-x-1'
                          } mt-0.5`}
                        />
                      </div>
                    </div>
                    <span className="text-sm font-medium text-slate-300">
                      {notificationsEnabled ? 'Notifications ON' : 'Notifications OFF'}
                    </span>
                  </label>
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

