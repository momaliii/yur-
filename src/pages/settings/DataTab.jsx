import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, CloudUpload, Download, RefreshCcw, Trash2 } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { supabase } from '../../services/supabase/client';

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
  const [cloudRestoreStatus, setCloudRestoreStatus] = useState(null); // cloud_replace | cloud_merge | done | null
  const [cloudRestoreError, setCloudRestoreError] = useState(null);

  const [auditItems, setAuditItems] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const [migrateStatus, setMigrateStatus] = useState(null); // idle | running | done
  const [migrateError, setMigrateError] = useState(null);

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

  const chunk = (arr, size) => {
    const out = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  };

  const stripId = (row) => {
    if (!row || typeof row !== 'object') return row;
    // Do not send local numeric ids to cloud to avoid cross-user collisions.
    // We'll remap ids while migrating.
    // eslint-disable-next-line no-unused-vars
    const { id, user_id, ...rest } = row;
    return rest;
  };

  const normKey = (value) => String(value || '').trim().toLowerCase();

  const clientDedupeKey = (c) => {
    // Best-effort stable key to avoid duplicates on repeated imports.
    // We keep it simple: name is what users recognize in UI.
    // (If name is empty, we fallback to email/phone; if all empty -> no dedupe.)
    const name = normKey(c?.name);
    if (name) return `name:${name}`;
    const email = normKey(c?.email);
    if (email) return `email:${email}`;
    const phone = normKey(c?.phone);
    if (phone) return `phone:${phone}`;
    return '';
  };

  const restoreBackupToCloud = async (mode) => {
    if (!canImport) return;
    setCloudRestoreError(null);
    const confirmed = window.confirm(
      mode === 'replace'
        ? 'Restore this backup to CLOUD (Supabase) and REPLACE your existing cloud data? This cannot be undone.'
        : 'Restore this backup to CLOUD (Supabase) and MERGE it into your existing cloud data?'
    );
    if (!confirmed) return;

    setCloudRestoreStatus(mode === 'replace' ? 'cloud_replace' : 'cloud_merge');

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData?.session?.user?.id) throw new Error('You must be signed in to restore to cloud.');

      const { normalizeBackupForImport } = await import('../../services/db/database');
      const normalized = normalizeBackupForImport(importPayload);

      const {
        deleteAllRows,
        clientsDB,
        incomeDB,
        expensesDB,
        debtsDB,
        goalsDB,
        invoicesDB,
        todosDB,
        listsDB,
        savingsDB,
        savingsTransactionsDB,
        expectedIncomeDB,
        openingBalancesDB,
      } = await import('../../services/db/cloudDatabase');

      // Replace: clear cloud data first (RLS scoped to current user)
      if (mode === 'replace') {
        const clearOrder = [
          'savingsTransactions',
          'todos',
          'invoices',
          'expectedIncome',
          'income',
          'expenses',
          'debts',
          'goals',
          'savings',
          'openingBalances',
          'lists',
          'clients',
        ];
        for (const t of clearOrder) {
          await deleteAllRows(t);
        }
      }

      const listIdMap = new Map();
      const clientIdMap = new Map();
      const savingsIdMap = new Map();
      const incomeIdMap = new Map();
      const expectedIdMap = new Map();

      // For MERGE: build a map of existing clients to avoid duplicates
      let existingClientsByKey = new Map();
      if (mode === 'merge') {
        const existingClients = await clientsDB.getAll();
        existingClientsByKey = new Map(
          (existingClients || [])
            .map((c) => ({ c, k: clientDedupeKey(c) }))
            .filter(({ k }) => !!k)
            .map(({ c, k }) => [k, c])
        );
      }

      // Lists
      for (const row of Array.isArray(normalized.lists) ? normalized.lists : []) {
        const id = await listsDB.add(stripId(row));
        if (row?.id !== undefined && row?.id !== null) listIdMap.set(row.id, id);
      }

      // Clients
      for (const row of Array.isArray(normalized.clients) ? normalized.clients : []) {
        const key = clientDedupeKey(row);
        const existing = mode === 'merge' && key ? existingClientsByKey.get(key) : null;
        if (existing?.id) {
          // Update existing client (best-effort), and map old id -> existing id
          try {
            await clientsDB.update(existing.id, stripId(row));
          } catch {
            // ignore update failures; we still use existing id to keep links stable
          }
          if (row?.id !== undefined && row?.id !== null) clientIdMap.set(row.id, existing.id);
          continue;
        }

        const id = await clientsDB.add(stripId(row));
        if (key) existingClientsByKey.set(key, { id });
        if (row?.id !== undefined && row?.id !== null) clientIdMap.set(row.id, id);
      }

      // Opening balances (upsert one per currency)
      for (const b of Array.isArray(normalized.openingBalances) ? normalized.openingBalances : []) {
        if (!b?.currency) continue;
        await openingBalancesDB.setByCurrency(b.currency, { amount: b.amount || 0, asOfDate: b.asOfDate || null });
      }

      // Savings
      for (const row of Array.isArray(normalized.savings) ? normalized.savings : []) {
        const id = await savingsDB.add(stripId(row));
        if (row?.id !== undefined && row?.id !== null) savingsIdMap.set(row.id, id);
      }

      // Income (insert first, then patch expectedIncomeId)
      for (const row of Array.isArray(normalized.income) ? normalized.income : []) {
        const payload = {
          ...stripId(row),
          clientId: row.clientId ? clientIdMap.get(row.clientId) : null,
          expectedIncomeId: null,
        };
        const id = await incomeDB.add(payload);
        if (row?.id !== undefined && row?.id !== null) incomeIdMap.set(row.id, id);
      }

      // Expected income (insert first, then patch linkedIncomeId)
      for (const row of Array.isArray(normalized.expectedIncome) ? normalized.expectedIncome : []) {
        const payload = {
          ...stripId(row),
          clientId: row.clientId ? clientIdMap.get(row.clientId) : null,
          linkedIncomeId: null,
        };
        const id = await expectedIncomeDB.add(payload);
        if (row?.id !== undefined && row?.id !== null) expectedIdMap.set(row.id, id);
      }

      // Patch links between income <-> expectedIncome
      for (const row of Array.isArray(normalized.income) ? normalized.income : []) {
        if (!row?.expectedIncomeId) continue;
        const newIncomeId = incomeIdMap.get(row.id);
        const newExpectedId = expectedIdMap.get(row.expectedIncomeId);
        if (!newIncomeId || !newExpectedId) continue;
        await incomeDB.update(newIncomeId, { expectedIncomeId: newExpectedId });
      }

      for (const row of Array.isArray(normalized.expectedIncome) ? normalized.expectedIncome : []) {
        if (!row) continue;
        const newExpectedId = expectedIdMap.get(row.id);
        if (!newExpectedId) continue;
        const newLinkedIncomeId = row.linkedIncomeId ? incomeIdMap.get(row.linkedIncomeId) : null;
        await expectedIncomeDB.update(newExpectedId, { linkedIncomeId: newLinkedIncomeId });
      }

      // Expenses
      for (const part of chunk(Array.isArray(normalized.expenses) ? normalized.expenses : [], 200)) {
        for (const e of part) {
          await expensesDB.add({
            ...stripId(e),
            clientId: e.clientId ? clientIdMap.get(e.clientId) : null,
          });
        }
      }

      // Debts
      for (const part of chunk(Array.isArray(normalized.debts) ? normalized.debts : [], 200)) {
        for (const d of part) {
          await debtsDB.add(stripId(d));
        }
      }

      // Goals (best-effort: if periodValue type mismatches, retry without it)
      for (const g of Array.isArray(normalized.goals) ? normalized.goals : []) {
        const base = stripId(g);
        try {
          await goalsDB.add(base);
        } catch (err) {
          const code = String(err?.code || '');
          const msg = String(err?.message || '');
          const looksLikeTypeMismatch =
            code === '22P02' || code === '42804' || msg.includes('invalid input syntax') || msg.includes('datatype mismatch');
          if (!looksLikeTypeMismatch) throw err;
          const { periodValue: _pv, ...rest } = base || {};
          await goalsDB.add(rest);
        }
      }

      // Invoices
      for (const part of chunk(Array.isArray(normalized.invoices) ? normalized.invoices : [], 100)) {
        for (const inv of part) {
          await invoicesDB.add({
            ...stripId(inv),
            clientId: inv.clientId ? clientIdMap.get(inv.clientId) : null,
          });
        }
      }

      // Todos
      for (const part of chunk(Array.isArray(normalized.todos) ? normalized.todos : [], 200)) {
        for (const t of part) {
          await todosDB.add({
            ...stripId(t),
            listId: t.listId ? listIdMap.get(t.listId) : null,
          });
        }
      }

      // Savings transactions
      for (const part of chunk(Array.isArray(normalized.savingsTransactions) ? normalized.savingsTransactions : [], 200)) {
        for (const tx of part) {
          await savingsTransactionsDB.add({
            ...stripId(tx),
            savingsId: tx.savingsId ? savingsIdMap.get(tx.savingsId) : null,
          });
        }
      }

      setCloudRestoreStatus('done');
      setTimeout(() => window.location.reload(), 800);
    } catch (e) {
      console.error('Cloud restore failed:', e);
      setCloudRestoreError(e?.message || String(e));
      setCloudRestoreStatus(null);
    }
  };

  const migrateLocalToCloud = async () => {
    setMigrateError(null);
    const confirmed = window.confirm(
      'Migrate your LOCAL (browser) data to the CLOUD (Supabase) for your current account?'
    );
    if (!confirmed) return;

    setMigrateStatus('running');
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData?.session?.user?.id) throw new Error('You must be signed in to migrate.');
      const userId = sessionData.session.user.id;

      // 1) Read local Dexie data
      const { backupDB: localBackupDB, db: localDb } = await import('../../services/db/database');
      const local = await localBackupDB.exportAll();

      const localLists = Array.isArray(local.lists) ? local.lists : [];
      const localClients = Array.isArray(local.clients) ? local.clients : [];
      const localSavings = Array.isArray(local.savings) ? local.savings : [];
      const localIncome = Array.isArray(local.income) ? local.income : [];
      const localExpected = Array.isArray(local.expectedIncome) ? local.expectedIncome : [];
      const localExpenses = Array.isArray(local.expenses) ? local.expenses : [];
      const localDebts = Array.isArray(local.debts) ? local.debts : [];
      const localGoals = Array.isArray(local.goals) ? local.goals : [];
      const localInvoices = Array.isArray(local.invoices) ? local.invoices : [];
      const localTodos = Array.isArray(local.todos) ? local.todos : [];
      const localSavingTx = Array.isArray(local.savingsTransactions) ? local.savingsTransactions : [];
      const localOpening = Array.isArray(local.openingBalances) ? local.openingBalances : [];

      // 2) Insert in dependency order + build id maps
      const listIdMap = new Map();
      const clientIdMap = new Map();
      const savingsIdMap = new Map();
      const incomeIdMap = new Map();
      const expectedIdMap = new Map();

      // Lists
      for (const row of localLists) {
        const payload = { ...stripId(row), user_id: userId };
        const { data, error } = await supabase.from('lists').insert(payload).select('*').single();
        if (error) throw error;
        listIdMap.set(row.id, data.id);
      }

      // Clients
      for (const row of localClients) {
        const payload = { ...stripId(row), user_id: userId };
        const { data, error } = await supabase.from('clients').insert(payload).select('*').single();
        if (error) throw error;
        clientIdMap.set(row.id, data.id);
      }

      // Opening balances (one per currency)
      if (localOpening.length > 0) {
        // Only send columns that exist in Supabase schema (avoid backup-only fields like notes/periodType/period).
        const rows = localOpening
          .filter((b) => b?.currency)
          .map((b) => ({
            user_id: userId,
            currency: b.currency,
            amount: b.amount ?? 0,
            asOfDate: b.asOfDate ?? null,
            notes: b.notes ?? null,
            createdAt: b.createdAt ?? null,
            updatedAt: b.updatedAt ?? null,
          }));
        const { error } = await supabase.from('openingBalances').upsert(rows, { onConflict: 'user_id,currency' });
        if (error) throw error;
      }

      // Savings
      for (const row of localSavings) {
        const payload = { ...stripId(row), user_id: userId };
        const { data, error } = await supabase.from('savings').insert(payload).select('*').single();
        if (error) throw error;
        savingsIdMap.set(row.id, data.id);
      }

      // Income (without expectedIncomeId until we remap)
      for (const row of localIncome) {
        const payload = {
          ...stripId(row),
          user_id: userId,
          clientId: row.clientId ? clientIdMap.get(row.clientId) : null,
          expectedIncomeId: null,
        };
        const { data, error } = await supabase.from('income').insert(payload).select('*').single();
        if (error) throw error;
        incomeIdMap.set(row.id, data.id);
      }

      // Expected income (without linkedIncomeId until we remap)
      for (const row of localExpected) {
        const payload = {
          ...stripId(row),
          user_id: userId,
          clientId: row.clientId ? clientIdMap.get(row.clientId) : null,
          linkedIncomeId: null,
        };
        const { data, error } = await supabase.from('expectedIncome').insert(payload).select('*').single();
        if (error) throw error;
        expectedIdMap.set(row.id, data.id);
      }

      // Now patch links between income <-> expectedIncome
      for (const row of localIncome) {
        if (!row.expectedIncomeId) continue;
        const newIncomeId = incomeIdMap.get(row.id);
        const newExpectedId = expectedIdMap.get(row.expectedIncomeId);
        if (!newIncomeId || !newExpectedId) continue;
        const { error } = await supabase.from('income').update({ expectedIncomeId: newExpectedId }).eq('id', newIncomeId);
        if (error) throw error;
      }

      for (const row of localExpected) {
        const newExpectedId = expectedIdMap.get(row.id);
        const newLinkedIncomeId = row.linkedIncomeId ? incomeIdMap.get(row.linkedIncomeId) : null;
        if (!newExpectedId) continue;
        const patch = {
          linkedIncomeId: newLinkedIncomeId,
        };
        const { error } = await supabase.from('expectedIncome').update(patch).eq('id', newExpectedId);
        if (error) throw error;
      }

      // Expenses
      for (const part of chunk(localExpenses, 500)) {
        // Only include columns that exist in Supabase schema.
        const rows = part.map((e) => ({
          user_id: userId,
          clientId: e.clientId ? clientIdMap.get(e.clientId) : null,
          amount: e.amount ?? null,
          currency: e.currency ?? null,
          category: e.category ?? null,
          description: e.description ?? null,
          date: e.date ?? null,
          isRecurring: e.isRecurring ?? null,
          notes: e.notes ?? null,
          taxCategory: e.taxCategory ?? null,
          isTaxDeductible: e.isTaxDeductible ?? null,
          taxRate: e.taxRate ?? null,
          createdAt: e.createdAt ?? null,
        }));
        const { error } = await supabase.from('expenses').insert(rows);
        if (error) throw error;
      }

      // Debts
      for (const part of chunk(localDebts, 500)) {
        // Only include columns that exist in Supabase schema (debts notes/paidAmount are backup-only unless added to schema).
        const rows = part.map((d) => ({
          user_id: userId,
          type: d.type ?? null,
          partyName: d.partyName ?? null,
          amount: d.amount ?? null,
          currency: d.currency ?? null,
          dueDate: d.dueDate ?? null,
          status: d.status ?? null,
          notes: d.notes ?? null,
          paidAmount: d.paidAmount ?? null,
          createdAt: d.createdAt ?? null,
        }));
        const { error } = await supabase.from('debts').insert(rows);
        if (error) throw error;
      }

      // Goals
      for (const part of chunk(localGoals, 500)) {
        // Goals periodValue is not compatible in all schemas (some use int, some use json).
        // To avoid failing migration, we omit it here.
        const rows = part.map((g) => ({
          user_id: userId,
          type: g.type ?? null,
          targetAmount: g.targetAmount ?? null,
          currentAmount: g.currentAmount ?? null,
          period: g.period ?? null,
          category: g.category ?? null,
          notes: g.notes ?? null,
          createdAt: g.createdAt ?? null,
          updatedAt: g.updatedAt ?? null,
        }));
        const { error } = await supabase.from('goals').insert(rows);
        if (error) throw error;
      }

      // Invoices
      for (const part of chunk(localInvoices, 200)) {
        const rows = part.map((inv) => ({
          ...stripId(inv),
          user_id: userId,
          clientId: inv.clientId ? clientIdMap.get(inv.clientId) : null,
        }));
        const { error } = await supabase.from('invoices').insert(rows);
        if (error) throw error;
      }

      // Todos
      for (const part of chunk(localTodos, 500)) {
        const rows = part.map((t) => ({
          ...stripId(t),
          user_id: userId,
          listId: t.listId ? listIdMap.get(t.listId) : null,
        }));
        const { error } = await supabase.from('todos').insert(rows);
        if (error) throw error;
      }

      // Savings transactions
      for (const part of chunk(localSavingTx, 500)) {
        const rows = part.map((tx) => ({
          ...stripId(tx),
          user_id: userId,
          savingsId: tx.savingsId ? savingsIdMap.get(tx.savingsId) : null,
        }));
        const { error } = await supabase.from('savingsTransactions').insert(rows);
        if (error) throw error;
      }

      // Optional: ask to clear local data
      const clearConfirmed = window.confirm('Migration finished. Clear LOCAL browser data now?');
      if (clearConfirmed) {
        await localDb.transaction(
          'rw',
          localDb.clients,
          localDb.income,
          localDb.expenses,
          localDb.debts,
          localDb.goals,
          localDb.invoices,
          localDb.todos,
          localDb.lists,
          localDb.savings,
          localDb.savingsTransactions,
          localDb.expectedIncome,
          localDb.openingBalances,
          async () => {
            await localDb.clients.clear();
            await localDb.income.clear();
            await localDb.expenses.clear();
            await localDb.debts.clear();
            await localDb.goals.clear();
            await localDb.invoices.clear();
            await localDb.todos.clear();
            await localDb.lists.clear();
            await localDb.savings.clear();
            await localDb.savingsTransactions.clear();
            await localDb.expectedIncome.clear();
            await localDb.openingBalances.clear();
          }
        );
      }

      setMigrateStatus('done');
      setTimeout(() => window.location.reload(), 800);
    } catch (e) {
      console.error('Migration failed:', e);
      setMigrateError(e?.message || String(e));
      setMigrateStatus(null);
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

            <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
              <p className="text-xs text-slate-400">
                Your app screens use <span className="text-slate-200">Cloud (Supabase)</span>. To actually see the restored data in the app,
                restore it to the cloud.
              </p>
              {cloudRestoreError && <div className="text-xs text-red-400">{cloudRestoreError}</div>}
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  onClick={() => restoreBackupToCloud('merge')}
                  disabled={!canImport || cloudRestoreStatus === 'cloud_replace' || cloudRestoreStatus === 'cloud_merge'}
                >
                  Restore to Cloud (Merge)
                </Button>
                <Button
                  onClick={() => restoreBackupToCloud('replace')}
                  disabled={!canImport || cloudRestoreStatus === 'cloud_replace' || cloudRestoreStatus === 'cloud_merge'}
                >
                  Restore to Cloud (Replace)
                </Button>
              </div>
              {cloudRestoreStatus === 'cloud_replace' || cloudRestoreStatus === 'cloud_merge' ? (
                <p className="text-xs text-slate-500">Restoring to cloud… please wait (this may take a minute).</p>
              ) : null}
            </div>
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

      <Card>
        <h3 className="text-lg font-semibold mb-2">Migrate local data to cloud</h3>
        <p className="text-sm text-slate-400 mb-4">
          If you used YUR Finance locally before, you can upload that browser data to your online account.
        </p>
        {migrateError && <div className="text-sm text-red-400 mb-3">{migrateError}</div>}
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={migrateLocalToCloud}
            icon={CloudUpload}
            loading={migrateStatus === 'running'}
          >
            Migrate Local → Cloud
          </Button>
        </div>
        <p className="text-xs text-slate-500 mt-3">
          This will create new cloud records and remap relationships (clients, lists, expected income links).
        </p>
      </Card>
    </div>
  );
}

