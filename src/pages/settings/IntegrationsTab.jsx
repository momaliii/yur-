import { useState, useEffect } from 'react';
import { Bot, CheckCircle, XCircle, RefreshCw, Loader2, Copy, Check, AlertCircle } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import {
  getTelegramConnection,
  regenerateLinkCode,
  disconnectTelegramBot,
} from '../../services/telegram/telegramService';

export default function IntegrationsTab() {
  const [connection, setConnection] = useState(null);
  const [linkCode, setLinkCode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadConnection();
  }, []);

  const loadConnection = async () => {
    try {
      setLoading(true);
      setError(null);
      const conn = await getTelegramConnection();
      setConnection(conn);
    } catch (err) {
      console.error('Error loading connection:', err);
      setConnection(null);
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerateCode = async () => {
    try {
      setRegenerating(true);
      setError(null);
      const result = await regenerateLinkCode();
      setLinkCode(result.linkCode);
      await loadConnection();
    } catch (err) {
      setError(err.message || 'Failed to regenerate link code');
      console.error('Regenerate error:', err);
    } finally {
      setRegenerating(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('Are you sure you want to disconnect Telegram? This will unlink your chat.')) {
      return;
    }

    try {
      setDisconnecting(true);
      setError(null);
      await disconnectTelegramBot();
      setConnection(null);
      setLinkCode(null);
    } catch (err) {
      setError(err.message || 'Failed to disconnect bot');
      console.error('Disconnect error:', err);
    } finally {
      setDisconnecting(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="animate-spin text-indigo-400" size={24} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
            <Bot size={24} className="text-white" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-1">Telegram Bot Integration</h3>
            <p className="text-sm text-slate-400 mb-4">
              Connect your Telegram bot to quickly add income, expenses, and todos from Telegram
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-2">
                <AlertCircle size={16} />
                {error}
              </div>
            )}

            {!connection ? (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-white/5 border border-white/10">
                  <p className="text-sm text-slate-300 mb-1">Shared Telegram Bot</p>
                  <p className="text-xs text-slate-500">
                    No bot token needed. Generate a link code, then send <code className="bg-white/10 px-1 rounded">/link &lt;code&gt;</code> to the shared bot on Telegram.
                  </p>
                </div>

                <Button
                  variant="secondary"
                  onClick={handleRegenerateCode}
                  loading={regenerating}
                  icon={RefreshCw}
                >
                  Generate Link Code
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-white/5 border border-white/10">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      {connection.authState === 'connected' ? (
                        <CheckCircle className="text-green-400" size={20} />
                      ) : (
                        <XCircle className="text-red-400" size={20} />
                      )}
                      <span className="font-medium text-white">Telegram (Shared Bot)</span>
                    </div>
                    <Button
                      variant="secondary"
                      onClick={handleDisconnect}
                      disabled={disconnecting}
                      icon={disconnecting ? Loader2 : XCircle}
                    >
                      {disconnecting ? 'Disconnecting...' : 'Disconnect'}
                    </Button>
                  </div>

                  {connection.linkedChatId ? (
                    <div className="text-sm text-green-400 flex items-center gap-2">
                      <CheckCircle size={16} />
                      Chat linked and ready to use
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-sm text-amber-400 flex items-center gap-2">
                        <AlertCircle size={16} />
                        Chat not linked yet
                      </div>
                      {linkCode ? (
                        <div>
                          <p className="text-sm text-slate-300 mb-2">Link Code (expires in 24 hours)</p>
                          <div className="flex gap-2">
                            <div className="flex-1 p-3 rounded-lg bg-white/5 border border-white/10 font-mono text-lg font-bold text-center">
                              {linkCode}
                            </div>
                            <Button
                              variant="secondary"
                              onClick={() => copyToClipboard(linkCode)}
                              icon={copied ? Check : Copy}
                            >
                              {copied ? 'Copied!' : 'Copy'}
                            </Button>
                          </div>
                          <p className="text-xs text-slate-500 mt-2">
                            Send <code className="bg-white/10 px-1 rounded">/link {linkCode}</code> to the shared bot on Telegram
                          </p>
                        </div>
                      ) : (
                        <Button
                          variant="secondary"
                          onClick={handleRegenerateCode}
                          loading={regenerating}
                          icon={RefreshCw}
                        >
                          Generate Link Code
                        </Button>
                      )}
                    </div>
                  )}

                  {connection.lastMessageAt && (
                    <p className="text-xs text-slate-500 mt-2">
                      Last message: {new Date(connection.lastMessageAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      {connection && (
        <Card>
          <h4 className="text-sm font-semibold mb-3">Available Commands</h4>
          <div className="space-y-2 text-sm text-slate-400">
            <div>
              <code className="text-indigo-400">/income &lt;amount&gt; [currency] [notes]</code>
              <p className="text-xs text-slate-500 ml-4">Add income entry</p>
            </div>
            <div>
              <code className="text-indigo-400">/expense &lt;amount&gt; [currency] [category] [description]</code>
              <p className="text-xs text-slate-500 ml-4">Add expense entry</p>
            </div>
            <div>
              <code className="text-indigo-400">/todo &lt;title&gt;</code>
              <p className="text-xs text-slate-500 ml-4">Add a todo task</p>
            </div>
            <div>
              <code className="text-indigo-400">/report</code>
              <p className="text-xs text-slate-500 ml-4">View month-to-date summary</p>
            </div>
            <div>
              <code className="text-indigo-400">/help</code>
              <p className="text-xs text-slate-500 ml-4">Show all commands</p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
