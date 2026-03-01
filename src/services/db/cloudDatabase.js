import { supabase } from '../supabase/client';

// -----------------------------------------------------------------------------
// PostgREST casing compatibility
//
// Our schema.sql historically created identifiers without quoting, so Postgres
// folds them to lowercase (e.g. createdAt -> createdat, expectedIncome -> expectedincome).
// Some environments also apply fix scripts that rename to quoted camelCase.
//
// This file supports BOTH shapes by:
// - trying camelCase first
// - retrying with lowercase table/columns on schema mismatch errors
// - mapping returned row keys back to the camelCase names used in the app
// -----------------------------------------------------------------------------

const __tableModeCache = new Map(); // table -> 'camel' | 'lower'

const LOWER_TO_CAMEL_KEY = {
  // common timestamps
  createdat: 'createdAt',
  updatedat: 'updatedAt',

  // shared ids
  clientid: 'clientId',
  listid: 'listId',
  savingsid: 'savingsId',
  expectedincomeid: 'expectedIncomeId',
  linkedincomeid: 'linkedIncomeId',
  recordid: 'recordId',

  // dates
  receiveddate: 'receivedDate',
  duedate: 'dueDate',
  issuedate: 'issueDate',
  targetdate: 'targetDate',
  maturitydate: 'maturityDate',
  startdate: 'startDate',
  asofdate: 'asOfDate',
  expecteddate: 'expectedDate',

  // finance / settings
  netamount: 'netAmount',
  paymentmethod: 'paymentMethod',
  feepercentage: 'feePercentage',
  paymentmodel: 'paymentModel',
  risklevel: 'riskLevel',
  isrecurring: 'isRecurring',
  istaxdeductible: 'isTaxDeductible',
  taxcategory: 'taxCategory',
  istaxable: 'isTaxable',
  taxrate: 'taxRate',
  isdeposit: 'isDeposit',
  isfixedportiononly: 'isFixedPortionOnly',
  adspend: 'adSpend',
  projectname: 'projectName',

  // savings
  initialamount: 'initialAmount',
  currentamount: 'currentAmount',
  targetamount: 'targetAmount',
  interestrate: 'interestRate',
  priceperunit: 'pricePerUnit',

  // todos
  recurrencepattern: 'recurrencePattern',

  // invoices
  invoicenumber: 'invoiceNumber',
  periodvalue: 'periodValue',
  targetuserid: 'targetUserId',
  reportid: 'reportId',
  tokenhash: 'tokenHash',
  expiresat: 'expiresAt',
  revokedat: 'revokedAt',
  viewcount: 'viewCount',
  lastviewedat: 'lastViewedAt',
  periodstart: 'periodStart',
  periodend: 'periodEnd',
  contractnumber: 'contractNumber',
  contractvalue: 'contractValue',
  // client reports v2
  defaultlocale: 'defaultLocale',
  availablelocales: 'availableLocales',
  basecurrency: 'baseCurrency',
  currencyrates: 'currencyRates',
  defaultcurrencyview: 'defaultCurrencyView',
  dimensionservice: 'dimensionService',
  dimensionproduct: 'dimensionProduct',
  dimensionoffer: 'dimensionOffer',
  metrickey: 'metricKey',
  metrictype: 'metricType',
  labeltranslations: 'labelTranslations',
  formatrules: 'formatRules',
};

function __looksLikeSchemaMismatch(error) {
  const code = String(error?.code || '');
  const msg = String(error?.message || '');
  // PGRST205: missing table in schema cache
  // PGRST204: missing column in schema cache
  // 42P01: relation does not exist
  // 42703: column does not exist
  return (
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    code === '42703' ||
    msg.includes('schema cache') ||
    msg.includes('Could not find') ||
    msg.includes('does not exist')
  );
}

function __modeFor(table) {
  return __tableModeCache.get(table) || 'camel';
}

function __resolvedTableName(table, mode) {
  return mode === 'lower' ? String(table).toLowerCase() : String(table);
}

function __dbKey(key, mode) {
  const k = String(key);
  if (mode !== 'lower') return k;
  // Keep snake_case columns (e.g. user_id) stable.
  if (k.includes('_')) return k;
  return k.toLowerCase();
}

function __appKey(key, mode) {
  const k = String(key);
  if (mode !== 'lower') return k;
  return LOWER_TO_CAMEL_KEY[k] || k;
}

function __toDbRow(row, mode) {
  if (!row || typeof row !== 'object') return row;
  if (Array.isArray(row)) return row.map((r) => __toDbRow(r, mode));
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[__dbKey(k, mode)] = v;
  }
  return out;
}

function __fromDbRow(row, mode) {
  if (!row || typeof row !== 'object') return row;
  if (Array.isArray(row)) return row.map((r) => __fromDbRow(r, mode));
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[__appKey(k, mode)] = v;
  }
  return out;
}

function __extractMissingColumn(error) {
  const msg = String(error?.message || '');
  // PostgREST schema cache error format:
  // "Could not find the 'adspendpercentage' column of 'clients' in the schema cache"
  const pgrstMatch = msg.match(/Could not find the '([^']+)' column/i);
  if (pgrstMatch?.[1]) return pgrstMatch[1];

  // Postgres error format:
  // 'column "adspendpercentage" does not exist'
  const pgMatch = msg.match(/column\s+"([^"]+)"\s+does not exist/i);
  if (pgMatch?.[1]) return pgMatch[1];

  return null;
}

function __stripUnknownColumn({ table, mode, payload, error }) {
  const missing = __extractMissingColumn(error);
  if (!missing) return { changed: false, payload };

  const next = { ...(payload || {}) };
  let changed = false;

  // Remove as-is key
  if (Object.prototype.hasOwnProperty.call(next, missing)) {
    delete next[missing];
    changed = true;
  }

  // Remove common variants (camelCase / lowercase)
  const asLower = String(missing).toLowerCase();
  if (Object.prototype.hasOwnProperty.call(next, asLower)) {
    delete next[asLower];
    changed = true;
  }

  const asCamel = __appKey(asLower, mode);
  if (asCamel && Object.prototype.hasOwnProperty.call(next, asCamel)) {
    delete next[asCamel];
    changed = true;
  }

  if (changed) {
    if (!window.__schemaWarnings) window.__schemaWarnings = new Set();
    const key = `missingcol:${table}:${missing}`;
    if (!window.__schemaWarnings.has(key)) {
      console.warn(
        `Dropping unknown column "${missing}" for table "${table}" (schema mismatch). ` +
          `If you need this field in Supabase, add it to supabase/schema.sql.`
      );
      window.__schemaWarnings.add(key);
    }
  }

  return { changed, payload: next };
}

async function __withTable(table, run) {
  const primaryMode = __modeFor(table);
  try {
    return await run({ tableName: __resolvedTableName(table, primaryMode), mode: primaryMode });
  } catch (e) {
    if (!__looksLikeSchemaMismatch(e)) throw e;
    const altMode = primaryMode === 'camel' ? 'lower' : 'camel';
    const res = await run({ tableName: __resolvedTableName(table, altMode), mode: altMode });
    __tableModeCache.set(table, altMode);
    return res;
  }
}

async function requireUserId() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const userId = data?.session?.user?.id;
  if (!userId) throw new Error('Not authenticated');
  return userId;
}

async function selectAll(table, orderBy = null, descending = false) {
  return await __withTable(table, async ({ tableName, mode }) => {
    let q = supabase.from(tableName).select('*');
    if (orderBy) {
      q = q.order(__dbKey(orderBy, mode), { ascending: !descending });
    }
    const { data, error } = await q;
    if (error) {
      // Helpful message for schema/cache issues (don't swallow all 400s)
      const msg = error?.message || '';
      const code = error?.code || '';
      const looksLikeSchemaCache =
        String(code).startsWith('PGRST') &&
        (msg.includes('schema cache') || msg.includes('Could not find'));

      const looksLikeMissingRelation =
        code === '42P01' || msg.includes('relation') || msg.includes('does not exist');

      if (looksLikeSchemaCache || looksLikeMissingRelation) {
        if (!window.__schemaWarnings) window.__schemaWarnings = new Set();
        const key = `${table}:${orderBy || ''}:${code}`;
        if (!window.__schemaWarnings.has(key)) {
          console.warn(
            `Supabase schema issue for table "${table}". ` +
              `Make sure you ran supabase/schema.sql in Supabase SQL Editor, then reload PostgREST schema cache.\n` +
              `Error: ${code} ${msg}`
          );
          window.__schemaWarnings.add(key);
        }
        return [];
      }
      throw error;
    }
    return __fromDbRow(data || [], mode);
  });
}

async function insertOne(table, row) {
  return await __withTable(table, async ({ tableName, mode }) => {
    const userId = await requireUserId();
    let payload = __toDbRow({ ...row, user_id: userId }, mode);

    const maxAttempts = Math.min(25, Object.keys(payload || {}).length + 5);
    let lastError = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const { data, error } = await supabase.from(tableName).insert(payload).select('*').single();
      if (!error) return __fromDbRow(data, mode);
      lastError = error;

      if (__looksLikeSchemaMismatch(error)) {
        const stripped = __stripUnknownColumn({ table, mode, payload, error });
        if (stripped.changed) {
          payload = stripped.payload;
          continue;
        }
      }
      throw error;
    }

    const msg = lastError?.message || 'Unknown error';
    const code = lastError?.code || '';
    throw new Error(
      `Failed to insert into "${table}" due to schema mismatch.\n` +
        `Last error: ${code} ${msg}\n` +
        `Remaining keys: ${Object.keys(payload || {}).join(', ')}`
    );
  });
}

async function updateOne(table, id, changes) {
  return await __withTable(table, async ({ tableName, mode }) => {
    let payload = __toDbRow(changes, mode);

    const maxAttempts = Math.min(25, Object.keys(payload || {}).length + 5);
    let lastError = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const { data, error } = await supabase
        .from(tableName)
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();
      if (!error) return __fromDbRow(data, mode);
      lastError = error;

      if (__looksLikeSchemaMismatch(error)) {
        const stripped = __stripUnknownColumn({ table, mode, payload, error });
        if (stripped.changed) {
          payload = stripped.payload;
          continue;
        }
      }
      throw error;
    }

    const msg = lastError?.message || 'Unknown error';
    const code = lastError?.code || '';
    throw new Error(
      `Failed to update "${table}" due to schema mismatch.\n` +
        `Last error: ${code} ${msg}\n` +
        `Remaining keys: ${Object.keys(payload || {}).join(', ')}`
    );
  });
}

async function deleteOne(table, id) {
  await __withTable(table, async ({ tableName }) => {
    const { error } = await supabase.from(tableName).delete().eq('id', id);
    if (error) throw error;
  });
}

// Delete all rows for the current user (RLS-scoped)
export async function deleteAllRows(table) {
  await __withTable(table, async ({ tableName }) => {
    const { error } = await supabase.from(tableName).delete().neq('id', 0);
    if (error) throw error;
  });
}

export const clientsDB = {
  async getAll() {
    return await selectAll('clients', 'createdAt', true);
  },
  async getById(id) {
    return await __withTable('clients', async ({ tableName, mode }) => {
      const { data, error } = await supabase.from(tableName).select('*').eq('id', id).single();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
  async add(client) {
    const row = await insertOne('clients', { ...client, createdAt: client?.createdAt || new Date().toISOString() });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('clients', id, changes);
  },
  async delete(id) {
    await deleteOne('clients', id);
  },
};

export const incomeDB = {
  async getAll() {
    return await selectAll('income', 'receivedDate', true);
  },
  async getByClient(clientId) {
    return await __withTable('income', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('clientId', mode), clientId);
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async getByDateRange(startDate, endDate) {
    return await __withTable('income', async ({ tableName, mode }) => {
      const c = __dbKey('receivedDate', mode);
      const { data, error } = await supabase.from(tableName).select('*').gte(c, startDate).lte(c, endDate);
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async add(income) {
    const row = await insertOne('income', { ...income, createdAt: income?.createdAt || new Date().toISOString() });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('income', id, changes);
  },
  async delete(id) {
    await deleteOne('income', id);
  },
};

export const expensesDB = {
  async getAll() {
    return await selectAll('expenses', 'date', true);
  },
  async getByClient(clientId) {
    return await __withTable('expenses', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('clientId', mode), clientId);
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async add(expense) {
    const row = await insertOne('expenses', { ...expense, createdAt: expense?.createdAt || new Date().toISOString() });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('expenses', id, changes);
  },
  async delete(id) {
    await deleteOne('expenses', id);
  },
};

export const debtsDB = {
  async getAll() {
    return await selectAll('debts', 'dueDate', true);
  },
  async add(debt) {
    const row = await insertOne('debts', { ...debt, createdAt: debt?.createdAt || new Date().toISOString() });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('debts', id, changes);
  },
  async delete(id) {
    await deleteOne('debts', id);
  },
};

export const goalsDB = {
  async getAll() {
    return await selectAll('goals', 'createdAt', true);
  },
  async add(goal) {
    const now = new Date().toISOString();
    const row = await insertOne('goals', {
      ...goal,
      createdAt: goal?.createdAt || now,
      updatedAt: goal?.updatedAt || now,
    });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('goals', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('goals', id);
  },
};

export const invoicesDB = {
  async getAll() {
    return await selectAll('invoices', 'issueDate', true);
  },
  async getById(id) {
    return await __withTable('invoices', async ({ tableName, mode }) => {
      const { data, error } = await supabase.from(tableName).select('*').eq('id', id).single();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
  async getByClient(clientId) {
    return await __withTable('invoices', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('clientId', mode), clientId)
        .order(__dbKey('issueDate', mode), { ascending: false });
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async getByStatus(status) {
    return await __withTable('invoices', async ({ tableName, mode }) => {
      const { data, error } = await supabase.from(tableName).select('*').eq('status', status);
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async getNextInvoiceNumber() {
    const data = await __withTable('invoices', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select(__dbKey('invoiceNumber', mode))
        .order(__dbKey('invoiceNumber', mode), { ascending: false })
        .limit(1);
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
    const last = data?.[0]?.invoiceNumber || null;
    if (!last) return 'INV-001';
    const match = String(last).match(/INV-(\d+)/i);
    if (!match) return 'INV-001';
    const num = parseInt(match[1], 10) || 0;
    const next = String(num + 1).padStart(3, '0');
    return `INV-${next}`;
  },
  async add(invoice) {
    const now = new Date().toISOString();
    const row = await insertOne('invoices', {
      ...invoice,
      createdAt: invoice?.createdAt || now,
      updatedAt: invoice?.updatedAt || now,
    });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('invoices', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('invoices', id);
  },
};

export const todosDB = {
  async getAll() {
    return await selectAll('todos', 'createdAt', true);
  },
  async add(todo) {
    const now = new Date().toISOString();
    const row = await insertOne('todos', { ...todo, createdAt: todo?.createdAt || now, updatedAt: todo?.updatedAt || now });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('todos', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('todos', id);
  },
};

export const listsDB = {
  async getAll() {
    return await selectAll('lists', 'createdAt', true);
  },
  async add(list) {
    const now = new Date().toISOString();
    const row = await insertOne('lists', { ...list, createdAt: list?.createdAt || now, updatedAt: list?.updatedAt || now });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('lists', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('lists', id);
  },
};

export const savingsDB = {
  async getAll() {
    return await selectAll('savings', 'createdAt', true);
  },
  async getById(id) {
    return await __withTable('savings', async ({ tableName, mode }) => {
      const { data, error } = await supabase.from(tableName).select('*').eq('id', id).single();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
  async add(saving) {
    const now = new Date().toISOString();
    const row = await insertOne('savings', { ...saving, createdAt: saving?.createdAt || now, updatedAt: saving?.updatedAt || now });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('savings', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('savings', id);
  },
};

export const savingsTransactionsDB = {
  async getAll() {
    return await selectAll('savingsTransactions', 'date', true);
  },
  async getById(id) {
    return await __withTable('savingsTransactions', async ({ tableName, mode }) => {
      const { data, error } = await supabase.from(tableName).select('*').eq('id', id).single();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
  async getBySavingsId(savingsId) {
    return await __withTable('savingsTransactions', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('savingsId', mode), savingsId)
        .order('date', { ascending: false });
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async getByType(type) {
    return await __withTable('savingsTransactions', async ({ tableName, mode }) => {
      const { data, error } = await supabase.from(tableName).select('*').eq('type', type);
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async add(transaction) {
    const row = await insertOne('savingsTransactions', { ...transaction, createdAt: transaction?.createdAt || new Date().toISOString() });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('savingsTransactions', id, changes);
  },
  async delete(id) {
    await deleteOne('savingsTransactions', id);
  },
};

export const expectedIncomeDB = {
  async getAll() {
    return await selectAll('expectedIncome', 'expectedDate', true);
  },
  async add(item) {
    const now = new Date().toISOString();
    const row = await insertOne('expectedIncome', { ...item, createdAt: item?.createdAt || now, updatedAt: item?.updatedAt || now });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('expectedIncome', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('expectedIncome', id);
  },
  async getByDateRange(startDate, endDate) {
    return await __withTable('expectedIncome', async ({ tableName, mode }) => {
      const c = __dbKey('expectedDate', mode);
      const { data, error } = await supabase.from(tableName).select('*').gte(c, startDate).lte(c, endDate);
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
};

export const openingBalancesDB = {
  async getAll() {
    return await selectAll('openingBalances', 'currency', false);
  },
  async setByCurrency(currency, { amount, asOfDate }) {
    return await __withTable('openingBalances', async ({ tableName, mode }) => {
      const userId = await requireUserId();
      const payload = __toDbRow(
        {
          user_id: userId,
          currency,
          amount,
          asOfDate,
          updatedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
        },
        mode
      );
      const { data, error } = await supabase
        .from(tableName)
        .upsert(payload, { onConflict: 'user_id,currency' })
        .select('*')
        .single();
      if (error) throw error;
      const row = __fromDbRow(data, mode);
      return row?.id;
    });
  },
  async deleteByCurrency(currency) {
    await __withTable('openingBalances', async ({ tableName }) => {
      const { error } = await supabase.from(tableName).delete().eq('currency', currency);
      if (error) throw error;
    });
  },
};

export const auditLogDB = {
  async add(entry) {
    return await __withTable('auditLog', async ({ tableName, mode }) => {
      const userId = await requireUserId();
      const payload = __toDbRow(
        {
          ...entry,
          user_id: userId,
          ts: entry?.ts || new Date().toISOString(),
        },
        mode
      );
      const { data, error } = await supabase.from(tableName).insert(payload).select('*').single();
      if (error) throw error;
      const row = __fromDbRow(data, mode);
      return row?.id;
    });
  },
  async getRecent(limit = 50) {
    return await __withTable('auditLog', async ({ tableName, mode }) => {
      const { data, error } = await supabase.from(tableName).select('*').order('ts', { ascending: false }).limit(limit);
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async clear() {
    await __withTable('auditLog', async ({ tableName }) => {
      const { error } = await supabase.from(tableName).delete().neq('id', 0);
      if (error) throw error;
    });
  },
  async exportAll() {
    return await selectAll('auditLog', 'ts', true);
  },
};

// Client Contracts
export const clientContractsDB = {
  async getAll() {
    return await selectAll('client_contracts', 'createdAt', true);
  },
  async getByClient(clientId) {
    return await __withTable('client_contracts', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('clientId', mode), clientId)
        .order(__dbKey('createdAt', mode), { ascending: false });
      if (error) {
        if (error.code === 'PGRST116' || error.message?.includes('does not exist')) {
          return [];
        }
        throw error;
      }
      return __fromDbRow(data || [], mode);
    });
  },
  async add(contract) {
    const row = await insertOne('client_contracts', { ...contract, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('client_contracts', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('client_contracts', id);
  },
};

// Client Reports
export const clientReportsDB = {
  async getAll() {
    return await selectAll('client_reports', 'createdAt', true);
  },
  async getById(id) {
    return await __withTable('client_reports', async ({ tableName, mode }) => {
      const { data, error } = await supabase.from(tableName).select('*').eq('id', id).single();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
  async getByClient(clientId) {
    return await __withTable('client_reports', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('clientId', mode), clientId)
        .order(__dbKey('createdAt', mode), { ascending: false });
      if (error) {
        if (error.code === 'PGRST116' || error.message?.includes('does not exist')) {
          return [];
        }
        throw error;
      }
      return __fromDbRow(data || [], mode);
    });
  },
  async add(report) {
    const row = await insertOne('client_reports', { ...report, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('client_reports', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('client_reports', id);
  },
};

// Report Layout
export const clientReportLayoutDB = {
  async getByReport(reportId) {
    return await __withTable('client_report_layout', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('reportId', mode), reportId)
        .maybeSingle();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
  async upsert(reportId, layout) {
    return await __withTable('client_report_layout', async ({ tableName, mode }) => {
      const payload = __toDbRow(
        {
          reportId,
          layout,
          updatedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
        },
        mode
      );
      const { data, error } = await supabase
        .from(tableName)
        .upsert(payload, { onConflict: __dbKey('reportId', mode) })
        .select('*')
        .single();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
};

// Report Metrics
export const clientReportMetricsDB = {
  async getByReport(reportId) {
    return await __withTable('client_report_metrics', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('reportId', mode), reportId)
        .order('date', { ascending: false });
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async add(metric) {
    const row = await insertOne('client_report_metrics', { ...metric, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    return row.id;
  },
  async addMany(metrics) {
    return await __withTable('client_report_metrics', async ({ tableName, mode }) => {
      const userId = await requireUserId();
      const rows = metrics.map((m) => ({
        ...m,
        user_id: userId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }));
      const payload = __toDbRow(rows, mode);
      const { data, error } = await supabase.from(tableName).insert(payload).select('*');
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async update(id, changes) {
    await updateOne('client_report_metrics', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('client_report_metrics', id);
  },
  async deleteByReport(reportId) {
    await __withTable('client_report_metrics', async ({ tableName, mode }) => {
      const { error } = await supabase.from(tableName).delete().eq(__dbKey('reportId', mode), reportId);
      if (error) throw error;
    });
  },
};

// Report Shares
export const clientReportSharesDB = {
  async getByReport(reportId) {
    return await __withTable('client_report_shares', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('reportId', mode), reportId)
        .order(__dbKey('createdAt', mode), { ascending: false });
      if (error) throw error;
      return __fromDbRow(data || [], mode);
    });
  },
  async create(reportId, tokenHash, expiresAt = null) {
    return await __withTable('client_report_shares', async ({ tableName, mode }) => {
      const payload = __toDbRow(
        {
          reportId,
          tokenHash,
          expiresAt,
          createdAt: new Date().toISOString(),
        },
        mode
      );
      const { data, error } = await supabase.from(tableName).insert(payload).select('*').single();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
  async revoke(id) {
    await updateOne('client_report_shares', id, { revokedAt: new Date().toISOString() });
  },
  async incrementView(id) {
    // Supabase JS doesn't support raw SQL here; do a best-effort increment.
    return await __withTable('client_report_shares', async ({ tableName, mode }) => {
      const viewCol = __dbKey('viewCount', mode);
      const lastViewedCol = __dbKey('lastViewedAt', mode);

      const { data: current, error: readErr } = await supabase
        .from(tableName)
        .select(viewCol)
        .eq('id', id)
        .maybeSingle();
      if (readErr) throw readErr;

      const currentRow = __fromDbRow(current, mode);
      const next = (currentRow?.viewCount || 0) + 1;
      const { data, error } = await supabase
        .from(tableName)
        .update({ [viewCol]: next, [lastViewedCol]: new Date().toISOString() })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
};

// Ads Connections
export const adsConnectionsDB = {
  async getAll() {
    return await selectAll('ads_connections', 'createdAt', true);
  },
  async getByClient(clientId) {
    return await __withTable('ads_connections', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('clientId', mode), clientId);
      if (error) {
        if (error.code === 'PGRST116' || error.message?.includes('does not exist')) {
          return [];
        }
        throw error;
      }
      return __fromDbRow(data || [], mode);
    });
  },
  async add(connection) {
    const row = await insertOne('ads_connections', { ...connection, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('ads_connections', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('ads_connections', id);
  },
};

// Custom Metric Definitions (v2)
export const clientReportMetricDefinitionsDB = {
  async getByReport(reportId) {
    return await __withTable('client_report_metric_definitions', async ({ tableName, mode }) => {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .eq(__dbKey('reportId', mode), reportId)
        .order(__dbKey('createdAt', mode), { ascending: false });
      if (error) {
        if (error.code === 'PGRST116' || error.message?.includes('does not exist')) {
          return [];
        }
        throw error;
      }
      return __fromDbRow(data || [], mode);
    });
  },
  async add(definition) {
    const row = await insertOne('client_report_metric_definitions', { ...definition, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    return row.id;
  },
  async update(id, changes) {
    await updateOne('client_report_metric_definitions', id, { ...changes, updatedAt: new Date().toISOString() });
  },
  async delete(id) {
    await deleteOne('client_report_metric_definitions', id);
  },
  async upsert(reportId, metricKey, definition) {
    return await __withTable('client_report_metric_definitions', async ({ tableName, mode }) => {
      const payload = __toDbRow(
        {
          reportId,
          metricKey,
          ...definition,
          updatedAt: new Date().toISOString(),
        },
        mode
      );
      const { data, error } = await supabase
        .from(tableName)
        .upsert(payload, { onConflict: __dbKey('reportId', mode) + ',' + __dbKey('metricKey', mode) })
        .select('*')
        .single();
      if (error) throw error;
      return __fromDbRow(data, mode);
    });
  },
};

