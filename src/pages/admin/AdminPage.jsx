import { useState } from 'react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { 
  Users, 
  Eye, 
  Database, 
  Activity, 
  Heart, 
  BadgeDollarSign,
  AlertTriangle,
  RefreshCw,
  BarChart3,
  Key,
  X,
} from 'lucide-react';
import UsersTab from './tabs/UsersTab';
import ImpersonationTab from './tabs/ImpersonationTab';
import InsightsTab from './tabs/InsightsTab';
import DataExplorerTab from './tabs/DataExplorerTab';
import PricingPlansTab from './tabs/PricingPlansTab';
import NotificationsTab from './tabs/NotificationsTab';
import ToolLocksTab from './tabs/ToolLocksTab';
import AuditTab from './tabs/AuditTab';
import HealthTab from './tabs/HealthTab';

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

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('users');
  const [error, setError] = useState(null);

  const renderTab = () => {
    switch (activeTab) {
      case 'users':
        return <UsersTab onError={setError} />;
      case 'impersonate':
        return <ImpersonationTab onError={setError} />;
      case 'insights':
        return <InsightsTab onError={setError} />;
      case 'data':
        return <DataExplorerTab onError={setError} />;
      case 'pricing':
        return <PricingPlansTab onError={setError} />;
      case 'notifications':
        return <NotificationsTab onError={setError} />;
      case 'tool-locks':
        return <ToolLocksTab onError={setError} />;
      case 'audit':
        return <AuditTab onError={setError} />;
      case 'health':
        return <HealthTab onError={setError} />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Admin Panel</h1>
          <p className="text-slate-400 mt-1">Full-control admin console</p>
        </div>
      </div>

      {error && (
        <Card className="border border-red-500/30">
          <div className="flex items-center justify-between">
            <div className="text-sm text-red-300">{error}</div>
            <button
              onClick={() => setError(null)}
              className="text-red-400 hover:text-red-300"
            >
              <X size={16} />
            </button>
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
              onClick={() => {
                setActiveTab(tab.id);
                setError(null);
              }}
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

      {/* Tab Content */}
      {renderTab()}
    </div>
  );
}
