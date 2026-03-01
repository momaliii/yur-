import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Download, RefreshCcw, Trash2 } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';

const BACKUP_TABLES = [
  'lists',
  'clients',
  'income',
  'expenses',
  'debts',
  'goals',
  'invoices',
  'todos',
  'savings',
  'savingsTransactions',
  'expectedIncome',
  'openingBalances',
];

export default function DataTab() {
  const fileInputRef = useRef(null);
  const [saveStatus, setSaveStatus] = useState(null); // export | import_replace | import_merge | null

  const [selectedFileName, setSelectedFileName] = useState('');
  const [importPayload, setImportPayload] = useState(null);
  const [preview, setPreview] = useState(null);
  const [warnings, setWarnings] = useState([]);

  const [auditItems, setAuditItems] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const canImport = useMemo(() => !!importPayload && !!preview, [importPayload, preview]);

  const loadAudit = async () => {
    setAuditLoading(true);
    try {
      const { auditLogDB } = await import('../../services/db/database');
      const items = await auditLogDB.getRecent(50);
      setAuditItems(items || []);
    } catch (e) {
      console.error('Failed to load audit log:', e);
      setAuditItems([]);
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    loadAudit();
  }, []);

  const downloadJson = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportData = async () => {
    try {
      setSaveStatus('export');
      const { backupDB } = await import('../../services/db/database');
      const data = await backupDB.exportAll();
      const iso = (data?.meta?.exportedAt || data?.exportedAt || new Date().toISOString()).split('T')[0];
      const suffix = data?.meta?.backupId ? `-${data.meta.backupId.slice(0, 8)}` : '';
      downloadJson(data, `yur-finance-backup-${iso}${suffix}.json`);
    } catch (error) {
      console.error('Export failed:', error);
      alert(`Failed to export data: ${error.message || 'Unknown error'}`);
    } finally {
      setSaveStatus(null);
    }
  };

  const handleImportClick = () => {
    if (fileInputRef.current) fileInputRef.current.click();
  };

  const computePreview = async (data) => {
    const nextWarnings = [];
    const importedCounts = {};
    BACKUP_TABLES.forEach((t) => {
      importedCounts[t] = Array.isArray(data?.[t]) ? data[t].length : 0;
      if (data?.[t] === undefined) nextWarnings.push(`Missing table in backup: ${t}`);
    });

    try {
      const { db } = await import('../../services/db/database');
      const currentCounts = {};
      for (const t of BACKUP_TABLES) {
        // Map table name to dexie table
        currentCounts[t] = await db[t].count();
      }

      const schemaVersion = data?.meta?.schemaVersion;
      if (schemaVersion && schemaVersion !== db.verno) {
        nextWarnings.push(`Backup schema version (${schemaVersion}) differs from current (${db.verno}).`);
      }

      return { currentCounts, importedCounts };
    } catch (e) {
      console.error('Failed to compute preview counts:', e);
      nextWarnings.push('Could not compute current table counts.');
      return { currentCounts: null, importedCounts };
    } finally {
      setWarnings(nextWarnings);
    }
  };

  const handleFileSelected = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setImportPayload(null);
    setPreview(null);
    setWarnings([]);

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object') throw new Error('Invalid backup file format');
      setImportPayload(data);

      const computed = await computePreview(data);
      setPreview(computed);
    } catch (error) {
      console.error('Failed to read backup:', error);
      alert(`Failed to read backup file: ${error.message || 'Please check the file format.'}`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSelectedFileName('');
      setImportPayload(null);
      setPreview(null);
    }
  };

  const confirmImport = (mode) => {
    const msg =
      mode === 'replace'
        ? 'This will REPLACE all existing data (clear then import). Continue?'
        : 'This will MERGE backup data into your current data (update/add). Continue?';
    return window.confirm(msg);
  };

  const handleImport = async (mode) => {
    if (!canImport) return;
    if (!confirmImport(mode)) return;

    try {
      setSaveStatus(mode === 'replace' ? 'import_replace' : 'import_merge');
      const { backupDB } = await import('../../services/db/database');
      await backupDB.importAll(importPayload, { mode });
      setTimeout(() => {
        window.location.reload();
      }, 800);
    } catch (error) {
      console.error('Import failed:', error);
      alert(`Failed to import data: ${error.message || 'Please check the file format.'}`);
      setSaveStatus(null);
    }
  };

  const handleExportAudit = async () => {
    try {
      const { auditLogDB } = await import('../../services/db/database');
      const data = await auditLogDB.exportAll();
      const iso = new Date().toISOString().split('T')[0];
      downloadJson(data, `yur-finance-auditlog-${iso}.json`);
    } catch (e) {
      console.error('Failed to export audit log:', e);
      alert(`Failed to export audit log: ${e.message || 'Unknown error'}`);
    }
  };

  const handleClearAudit = async () => {
    const confirmed = window.confirm('Clear audit log? This cannot be undone.');
    if (!confirmed) return;
    try {
      const { auditLogDB } = await import('../../services/db/database');
      await auditLogDB.clear();
      await loadAudit();
    } catch (e) {
      console.error('Failed to clear audit log:', e);
      alert(`Failed to clear audit log: ${e.message || 'Unknown error'}`);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <h3 className="text-lg font-semibold mb-4">Data Backup & Restore</h3>
        <p className="text-sm text-slate-400 mb-4">
          Export your data for backup or import from a previous backup
        </p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={handleExportData}>
            Export Data
          </Button>
          <Button onClick={handleImportClick} variant="secondary">
            {saveStatus === 'import_replace' || saveStatus === 'import_merge' ? (
              <>
                <Check size={18} />
                Importing...
              </>
            ) : (
              'Import Data'
            )}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFileSelected}
            className="hidden"
          />
        </div>
        <div className="mt-4 space-y-2">
          <p className="text-xs text-slate-400">
            Selected file: <span className="text-slate-200">{selectedFileName || 'None'}</span>
          </p>

          {warnings.length > 0 && (
            <div className="text-xs text-amber-300 space-y-1">
              <div className="flex items-center gap-1">
                <AlertCircle size={14} />
                Warnings
              </div>
              <ul className="list-disc pl-5">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {preview && (
          <div className="mt-4 border-t border-white/10 pt-4 space-y-3">
            <p className="text-sm font-medium">Import preview (summary)</p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-slate-500">
                  <tr>
                    <th className="text-left py-2">Table</th>
                    <th className="text-right py-2">Current</th>
                    <th className="text-right py-2">In backup</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {BACKUP_TABLES.map((t) => (
                    <tr key={t}>
                      <td className="py-2 text-slate-300">{t}</td>
                      <td className="py-2 text-right text-slate-300">
                        {preview.currentCounts ? preview.currentCounts[t] : '—'}
                      </td>
                      <td className="py-2 text-right text-slate-200">{preview.importedCounts[t]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Button
                variant="secondary"
                onClick={() => handleImport('merge')}
                disabled={!canImport || saveStatus === 'import_replace' || saveStatus === 'import_merge'}
              >
                Import (Merge)
              </Button>
              <Button
                onClick={() => handleImport('replace')}
                disabled={!canImport || saveStatus === 'import_replace' || saveStatus === 'import_merge'}
              >
                Import (Replace)
              </Button>
            </div>
            <p className="text-xs text-slate-500">
              Merge keeps your existing data and upserts backup rows. Replace clears all data first.
            </p>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-semibold">Recent activity</h3>
            <p className="text-sm text-slate-400">Audit log of changes in the app</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={loadAudit} icon={RefreshCcw}>
              Refresh
            </Button>
            <Button variant="secondary" onClick={handleExportAudit} icon={Download}>
              Export
            </Button>
            <Button variant="secondary" onClick={handleClearAudit} icon={Trash2}>
              Clear
            </Button>
          </div>
        </div>

        {auditLoading ? (
          <div className="text-sm text-slate-500">Loading…</div>
        ) : auditItems.length === 0 ? (
          <div className="text-sm text-slate-500">No activity yet.</div>
        ) : (
          <div className="space-y-2">
            {auditItems.map((a) => (
              <div
                key={a.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 p-3 rounded-xl bg-white/5 border border-white/10"
              >
                <div className="min-w-0">
                  <div className="text-sm text-slate-200 font-medium truncate">
                    {a.action} • {a.table}{a.recordId !== null && a.recordId !== undefined ? ` #${a.recordId}` : ''}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {a.summary || a.source || ''}
                  </div>
                </div>
                <div className="text-xs text-slate-500 flex-shrink-0">
                  {a.ts ? new Date(a.ts).toLocaleString() : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

