import { useCallback, useEffect, useState, useMemo } from 'react';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import { callAdminFunction } from '../../../services/admin/adminApi';
import { RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';

export default function AuditTab({ onError }) {
  const [loading, setLoading] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [perPage] = useState(50);
  const [totalLogs, setTotalLogs] = useState(0);

  const totalPages = useMemo(() => Math.ceil(totalLogs / perPage), [totalLogs, perPage]);

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);
    try {
      const result = await callAdminFunction('admin-audit', {
        query: {
          page,
          perPage,
        },
      });
      setAuditLogs(result?.data || []);
      setTotalLogs(result?.pagination?.total || result?.data?.length || 0);
    } catch (e) {
      onError?.(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [page, perPage, onError]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  return (
    <Card>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-xl font-semibold text-white">Audit & Activity</h2>
          <p className="text-sm text-slate-400">View all admin actions and system events</p>
        </div>
        <Button onClick={loadAuditLogs} loading={loading} variant="secondary" icon={RefreshCw}>
          Refresh
        </Button>
      </div>
      <div className="overflow-x-auto -mx-6 lg:mx-0">
        <table className="w-full min-w-[960px]">
          <thead className="bg-white/5">
            <tr>
              <th className="text-left p-3 text-sm font-medium text-slate-400">Time</th>
              <th className="text-left p-3 text-sm font-medium text-slate-400">Actor</th>
              <th className="text-left p-3 text-sm font-medium text-slate-400">Target</th>
              <th className="text-left p-3 text-sm font-medium text-slate-400">Scope</th>
              <th className="text-left p-3 text-sm font-medium text-slate-400">Action</th>
              <th className="text-left p-3 text-sm font-medium text-slate-400">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {auditLogs.map((log) => (
              <tr key={log.id} className="hover:bg-white/5">
                <td className="p-3 text-sm text-slate-200">
                  {log.ts ? new Date(log.ts).toLocaleString() : '—'}
                </td>
                <td className="p-3 text-sm text-white">{log.actorEmail || log.actor_user_id}</td>
                <td className="p-3 text-sm text-white">{log.targetEmail || log.target_user_id || '—'}</td>
                <td className="p-3 text-sm text-slate-200">{log.scope}</td>
                <td className="p-3 text-sm text-slate-200">{log.action}</td>
                <td className="p-3 text-sm text-slate-400">
                  <pre className="text-xs bg-slate-900/50 p-2 rounded overflow-x-auto max-w-xs">
                    {JSON.stringify(log.details, null, 2)}
                  </pre>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-white/10">
          <div className="text-sm text-slate-400">
            Page {page} of {totalPages} ({totalLogs} total logs)
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1 || loading}
              icon={ChevronLeft}
            >
              Previous
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              icon={ChevronRight}
              iconPosition="right"
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
