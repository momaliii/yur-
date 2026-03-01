import { useState, useEffect } from 'react';
import { Facebook, CheckCircle, XCircle, RefreshCw, Loader2 } from 'lucide-react';
import Button from '../ui/Button';
import Card from '../ui/Card';
import { 
  getFacebookConnections, 
  disconnectFacebook, 
  getFacebookAuthUrl 
} from '../../services/facebook/facebookService';

export default function FacebookConnection({ clientId, onConnectionChange }) {
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(null);

  useEffect(() => {
    loadConnections();
  }, [clientId]);

  const loadConnections = async () => {
    try {
      setLoading(true);
      const conns = await getFacebookConnections(clientId);
      setConnections(conns);
    } catch (error) {
      console.error('Error loading connections:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = () => {
    const authUrl = getFacebookAuthUrl();
    // Store current URL to redirect back after OAuth
    localStorage.setItem('facebook_oauth_return', window.location.pathname);
    window.location.href = authUrl;
  };

  const handleDisconnect = async (connectionId) => {
    if (!confirm('Are you sure you want to disconnect this Facebook account?')) {
      return;
    }

    try {
      setDisconnecting(connectionId);
      await disconnectFacebook(connectionId);
      await loadConnections();
      if (onConnectionChange) onConnectionChange();
    } catch (error) {
      console.error('Error disconnecting:', error);
      alert('Failed to disconnect: ' + error.message);
    } finally {
      setDisconnecting(null);
    }
  };

  if (loading) {
    return (
      <Card>
        <div className="flex items-center justify-center py-8">
          <Loader2 className="animate-spin text-indigo-400" size={24} />
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Facebook className="text-blue-500" size={24} />
          <h3 className="text-lg font-semibold text-white">Facebook (Meta) Integration</h3>
        </div>
        <Button onClick={handleConnect} icon={Facebook}>
          Connect Facebook
        </Button>
      </div>

      {connections.length === 0 ? (
        <div className="text-center py-8 text-slate-400">
          <p>No Facebook accounts connected.</p>
          <p className="text-sm mt-2">Connect your Facebook account to automatically sync ad data.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {connections.map((conn) => (
            <div
              key={conn.id}
              className="flex items-center justify-between p-4 rounded-lg border border-white/10 bg-white/5"
            >
              <div className="flex items-center gap-3">
                {conn.authState === 'connected' ? (
                  <CheckCircle className="text-green-400" size={20} />
                ) : (
                  <XCircle className="text-red-400" size={20} />
                )}
                <div>
                  <p className="text-white font-medium">{conn.accountName || 'Facebook Account'}</p>
                  <p className="text-sm text-slate-400">Account ID: {conn.accountId}</p>
                  {conn.lastSyncAt && (
                    <p className="text-xs text-slate-500">
                      Last synced: {new Date(conn.lastSyncAt).toLocaleString()}
                    </p>
                  )}
                  {conn.lastSyncError && (
                    <p className="text-xs text-red-400">Error: {conn.lastSyncError.substring(0, 100)}</p>
                  )}
                </div>
              </div>
              <Button
                variant="secondary"
                onClick={() => handleDisconnect(conn.id)}
                disabled={disconnecting === conn.id}
                icon={disconnecting === conn.id ? Loader2 : RefreshCw}
              >
                {disconnecting === conn.id ? 'Disconnecting...' : 'Disconnect'}
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
