import { useCallback, useEffect, useState } from 'react';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import { callAdminFunction } from '../../../services/admin/adminApi';
import { RefreshCw } from 'lucide-react';

export default function HealthTab({ onError }) {
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState(null);
  const [usersCount, setUsersCount] = useState(0);

  const loadHealthData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsResult, usersResult] = await Promise.all([
        callAdminFunction('admin-stats'),
        callAdminFunction('admin-users', { query: { page: 1, perPage: 1 } }),
      ]);
      
      setStats(statsResult || null);
      setUsersCount(usersResult?.users?.length || 0);
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    loadHealthData();
  }, [loadHealthData]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">System Health</h2>
          <p className="text-sm text-slate-400">Overview of system statistics and table counts</p>
        </div>
        <Button onClick={loadHealthData} loading={loading} variant="secondary" icon={RefreshCw}>
          Refresh
        </Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <p className="text-slate-400 text-sm">Total Users</p>
          <p className="text-2xl font-bold text-white">{usersCount}</p>
        </Card>
        <Card>
          <p className="text-slate-400 text-sm">Total Records</p>
          <p className="text-2xl font-bold text-white">{stats?.totalRecords ?? '—'}</p>
        </Card>
        <Card>
          <p className="text-slate-400 text-sm">Active Tables</p>
          <p className="text-2xl font-bold text-white">{stats?.tables?.length ?? '—'}</p>
        </Card>
      </div>
      {stats?.tables?.length ? (
        <Card padding={false}>
          <div className="overflow-x-auto -mx-6 lg:mx-0">
            <table className="w-full min-w-[640px]">
              <thead className="bg-white/5">
                <tr>
                  <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Table</th>
                  <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Rows</th>
                  <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Distinct users</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {stats.tables.map((t) => (
                  <tr key={t.name} className="hover:bg-white/5 transition-colors">
                    <td className="p-3 md:p-4 text-sm text-white">{t.name}</td>
                    <td className="p-3 md:p-4 text-right text-sm text-slate-200">{t.rows}</td>
                    <td className="p-3 md:p-4 text-right text-sm text-slate-200">{t.users}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
