import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  clientsDB,
  incomeDB,
  expensesDB,
  debtsDB,
  goalsDB,
  invoicesDB,
  expectedIncomeDB,
  openingBalancesDB,
  todosDB,
  listsDB,
  savingsDB,
  savingsTransactionsDB,
  auditLogDB,
  clientContractsDB,
  clientReportsDB,
  clientReportLayoutDB,
  clientReportMetricsDB,
  clientReportSharesDB,
  adsConnectionsDB,
} from '../services/db/cloudDatabase';
import currencyService from '../services/currency/currencyService';
import { assertInvoiceNumberUnique, assertNonNegativeAmount, assertNotFutureDate } from '../utils/validation';

function toIsoDate(value) {
  if (!value) return null;
  try {
    return new Date(value).toISOString().split('T')[0];
  } catch {
    return null;
  }
}

function daysBetween(aIso, bIso) {
  const a = new Date(aIso);
  const b = new Date(bIso);
  return Math.round((a - b) / (1000 * 60 * 60 * 24));
}

async function safeAudit(entry) {
  try {
    await auditLogDB.add({
      source: 'ui',
      ...entry,
    });
  } catch {
    // ignore audit failures
  }
}

function findExpectedIncomeMatch({ expectedIncome, income }) {
  if (!income?.clientId || !income?.receivedDate) return null;
  const receivedIso = toIsoDate(income.receivedDate);
  if (!receivedIso) return null;

  const incomeCurrency = income.currency || null;
  const incomeAmount = income.netAmount || income.amount || 0;
  if (!incomeAmount || incomeAmount <= 0) return null;

  const windowDays = 30;
  const percentTol = 0.02;
  const absTol = 1;

  const candidates = (expectedIncome || [])
    .filter((e) => {
      if (!e || !e.expectedDate) return false;
      if (e.clientId !== income.clientId) return false;
      if (e.status === 'cancelled' || e.status === 'received') return false;
      if (e.linkedIncomeId) return false;
      if (incomeCurrency && e.currency && e.currency !== incomeCurrency) return false;
      const expectedIso = toIsoDate(e.expectedDate);
      if (!expectedIso) return false;
      const diff = Math.abs(daysBetween(expectedIso, receivedIso));
      if (diff > windowDays) return false;
      const expectedAmount = e.amount || 0;
      const tol = Math.max(absTol, expectedAmount * percentTol);
      return Math.abs(expectedAmount - incomeAmount) <= tol;
    })
    .map((e) => {
      const expectedIso = toIsoDate(e.expectedDate);
      const dateDiff = Math.abs(daysBetween(expectedIso, receivedIso));
      const expectedAmount = e.amount || 0;
      const amountDiff = Math.abs(expectedAmount - incomeAmount);
      // Lower is better; weight date slightly higher
      const score = dateDiff * 2 + amountDiff / Math.max(1, incomeAmount);
      return { e, score };
    })
    .sort((a, b) => a.score - b.score);

  if (candidates.length === 0) return null;
  if (candidates.length >= 2) {
    const delta = Math.abs(candidates[0].score - candidates[1].score);
    if (delta < 0.01) return null; // too ambiguous
  }
  return candidates[0].e;
}

// Settings store with persistence
export const useSettingsStore = create(
  persist(
    (set) => ({
      openaiApiKey: '',
      baseCurrency: 'EGP',
      vfFeePercentage: 1.5,
      theme: 'dark',
      currencies: ['EGP', 'USD', 'EUR', 'SAR', 'AED'],
      exchangeRates: {},
      lastRateUpdate: null,
      privacyMode: false, // When true, blur/hide sensitive data
      notificationsEnabled: true, // Enable/disable notifications
      notificationPermission: 'default', // 'default', 'granted', 'denied'
      vatRate: 0, // VAT/GST rate percentage
      taxYear: new Date().getFullYear(), // Current tax year
      
      setOpenaiApiKey: (key) => set({ openaiApiKey: key }),
      setBaseCurrency: (currency) => set({ baseCurrency: currency }),
      setVfFeePercentage: (percentage) => set({ vfFeePercentage: percentage }),
      setTheme: (theme) => set({ theme }),
      setExchangeRates: (rates) => set({ 
        exchangeRates: rates, 
        lastRateUpdate: new Date().toISOString() 
      }),
      setPrivacyMode: (enabled) => set({ privacyMode: enabled }),
      setNotificationsEnabled: (enabled) => set({ notificationsEnabled: enabled }),
      setNotificationPermission: (permission) => set({ notificationPermission: permission }),
      setVatRate: (rate) => set({ vatRate: rate }),
      setTaxYear: (year) => set({ taxYear: year }),
    }),
    {
      name: 'media-buyer-settings',
    }
  )
);

// Main data store
export const useDataStore = create((set, get) => ({
  // Data
  clients: [],
  income: [],
  expenses: [],
  debts: [],
  goals: [],
  invoices: [],
  expectedIncome: [],
  openingBalances: [],
  todos: [],
  lists: [],
  savings: [],
  savingsTransactions: [],
  clientContracts: [],
  clientReports: [],
  adsConnections: [],
  
  // Loading states
  isLoading: false,
  error: null,
  
  // Initialize data from IndexedDB
  initializeData: async () => {
    set({ isLoading: true, error: null });
    try {
      const [clients, income, expenses, debts, goals, invoices, expectedIncome, openingBalances, todos, lists, savings, savingsTransactions, clientContracts, clientReports, adsConnections] = await Promise.all([
        clientsDB.getAll().catch(() => []),
        incomeDB.getAll().catch(() => []),
        expensesDB.getAll().catch(() => []),
        debtsDB.getAll().catch(() => []),
        goalsDB.getAll().catch(() => []),
        invoicesDB.getAll().catch(() => []),
        expectedIncomeDB.getAll().catch(() => []),
        openingBalancesDB.getAll().catch(() => []),
        todosDB.getAll().catch(() => []),
        listsDB.getAll().catch(() => []),
        savingsDB.getAll().catch(() => []),
        savingsTransactionsDB.getAll().catch(() => []),
        clientContractsDB.getAll().catch(() => []),
        clientReportsDB.getAll().catch(() => []),
        adsConnectionsDB.getAll().catch(() => []),
      ]);
      
      // If no lists exist, create a default list
      if (lists.length === 0) {
        const defaultListId = await listsDB.add({
          name: 'Default',
          color: 'indigo',
        });
        const defaultList = { id: defaultListId, name: 'Default', color: 'indigo' };
        lists.push(defaultList);
      }
      
      set({ clients, income, expenses, debts, goals, invoices, expectedIncome, openingBalances, todos, lists, savings, savingsTransactions, clientContracts, clientReports, adsConnections, isLoading: false });
    } catch (error) {
      console.error('Database initialization error:', error);
      set({ error: error.message, isLoading: false });
      // Set empty arrays as fallback
      set({ clients: [], income: [], expenses: [], debts: [], goals: [], invoices: [], expectedIncome: [], openingBalances: [], todos: [], lists: [], savings: [], savingsTransactions: [], clientContracts: [], clientReports: [], adsConnections: [], isLoading: false });
    }
  },
  
  // Client operations
  addClient: async (client) => {
    try {
      const id = await clientsDB.add(client);
      const newClient = { ...client, id };
      set((state) => ({ clients: [...state.clients, newClient] }));
      await safeAudit({
        table: 'clients',
        action: 'create',
        recordId: id,
        summary: `Client created${client?.name ? `: ${client.name}` : ''}`,
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateClient: async (id, changes) => {
    try {
      await clientsDB.update(id, changes);
      set((state) => ({
        clients: state.clients.map((c) => (c.id === id ? { ...c, ...changes } : c)),
      }));
      await safeAudit({
        table: 'clients',
        action: 'update',
        recordId: id,
        summary: 'Client updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteClient: async (id) => {
    try {
      const existing = get().clients.find((c) => c.id === id);
      await clientsDB.delete(id);
      set((state) => ({
        clients: state.clients.filter((c) => c.id !== id),
      }));
      await safeAudit({
        table: 'clients',
        action: 'delete',
        recordId: id,
        summary: `Client deleted${existing?.name ? `: ${existing.name}` : ''}`,
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  // Income operations
  addIncome: async (income) => {
    try {
      assertNonNegativeAmount(income?.amount, 'amount');
      assertNotFutureDate(income?.receivedDate, 'received date');
      const id = await incomeDB.add(income);
      let newIncome = { ...income, id };
      await safeAudit({
        table: 'income',
        action: 'create',
        recordId: id,
        summary: `Income added${income?.clientId ? ` (clientId=${income.clientId})` : ''}`,
      });

      // Manual link (if provided)
      if (income.expectedIncomeId) {
        await get().linkIncomeToExpected(id, income.expectedIncomeId);
        newIncome = { ...newIncome, expectedIncomeId: income.expectedIncomeId };
        set((state) => ({
          income: [newIncome, ...state.income],
        }));
        return id;
      }

      // Auto-match expected income (manual forecasts only)
      const match = findExpectedIncomeMatch({
        expectedIncome: get().expectedIncome,
        income: newIncome,
      });

      if (match) {
        await get().linkIncomeToExpected(id, match.id);
        newIncome = { ...newIncome, expectedIncomeId: match.id };
      }

      set((state) => ({ income: [newIncome, ...state.income] }));
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateIncome: async (id, changes) => {
    try {
      if (changes?.amount !== undefined) assertNonNegativeAmount(changes.amount, 'amount');
      if (changes?.receivedDate !== undefined) assertNotFutureDate(changes.receivedDate, 'received date');
      await incomeDB.update(id, changes);
      set((state) => ({
        income: state.income.map((i) => (i.id === id ? { ...i, ...changes } : i)),
      }));
      await safeAudit({
        table: 'income',
        action: 'update',
        recordId: id,
        summary: 'Income updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteIncome: async (id) => {
    try {
      const existing = get().income.find((i) => i.id === id);
      if (existing?.expectedIncomeId) {
        await get().unlinkIncomeFromExpected(id);
      }
      await incomeDB.delete(id);
      set((state) => ({
        income: state.income.filter((i) => i.id !== id),
      }));
      await safeAudit({
        table: 'income',
        action: 'delete',
        recordId: id,
        summary: 'Income deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  linkIncomeToExpected: async (incomeId, expectedId) => {
    try {
      const incomeItem = get().income.find((i) => i.id === incomeId) || (await incomeDB.getAll()).find((i) => i.id === incomeId);
      if (!incomeItem) return;

      const expectedItem = get().expectedIncome.find((e) => e.id === expectedId);
      if (!expectedItem) return;

      // If income was linked before, unlink first
      if (incomeItem.expectedIncomeId && incomeItem.expectedIncomeId !== expectedId) {
        await get().unlinkIncomeFromExpected(incomeId);
      }

      // If expected item was linked to another income, do not auto-overwrite (but allow manual overwrite by unlinking it first)
      if (expectedItem.linkedIncomeId && expectedItem.linkedIncomeId !== incomeId) {
        // Unlink the other income from this expected item
        await incomeDB.update(expectedItem.linkedIncomeId, { expectedIncomeId: null });
        set((state) => ({
          income: state.income.map((i) => (i.id === expectedItem.linkedIncomeId ? { ...i, expectedIncomeId: null } : i)),
        }));
      }

      await incomeDB.update(incomeId, { expectedIncomeId: expectedId });
      await expectedIncomeDB.update(expectedId, {
        status: 'received',
        linkedIncomeId: incomeId,
        receivedDate: incomeItem.receivedDate || new Date().toISOString().split('T')[0],
      });

      set((state) => ({
        income: state.income.map((i) => (i.id === incomeId ? { ...i, expectedIncomeId: expectedId } : i)),
        expectedIncome: state.expectedIncome.map((e) =>
          e.id === expectedId
            ? {
                ...e,
                status: 'received',
                linkedIncomeId: incomeId,
                receivedDate: incomeItem.receivedDate || new Date().toISOString().split('T')[0],
              }
            : e
        ),
      }));
      await safeAudit({
        table: 'expectedIncome',
        action: 'link',
        recordId: expectedId,
        summary: `Linked expectedIncome #${expectedId} to income #${incomeId}`,
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  unlinkIncomeFromExpected: async (incomeId) => {
    try {
      const incomeItem = get().income.find((i) => i.id === incomeId) || (await incomeDB.getAll()).find((i) => i.id === incomeId);
      if (!incomeItem?.expectedIncomeId) {
        await incomeDB.update(incomeId, { expectedIncomeId: null });
        set((state) => ({
          income: state.income.map((i) => (i.id === incomeId ? { ...i, expectedIncomeId: null } : i)),
        }));
        return;
      }

      const expectedId = incomeItem.expectedIncomeId;
      const expectedItem = get().expectedIncome.find((e) => e.id === expectedId);

      await incomeDB.update(incomeId, { expectedIncomeId: null });
      if (expectedItem) {
        await expectedIncomeDB.update(expectedId, {
          status: expectedItem.status === 'cancelled' ? 'cancelled' : 'planned',
          linkedIncomeId: null,
          receivedDate: null,
        });
      }

      set((state) => ({
        income: state.income.map((i) => (i.id === incomeId ? { ...i, expectedIncomeId: null } : i)),
        expectedIncome: state.expectedIncome.map((e) =>
          e.id === expectedId
            ? {
                ...e,
                status: e.status === 'cancelled' ? 'cancelled' : 'planned',
                linkedIncomeId: null,
                receivedDate: null,
              }
            : e
        ),
      }));
      await safeAudit({
        table: 'expectedIncome',
        action: 'unlink',
        recordId: expectedId,
        summary: `Unlinked expectedIncome #${expectedId} from income #${incomeId}`,
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  // Expense operations
  addExpense: async (expense) => {
    try {
      assertNonNegativeAmount(expense?.amount, 'amount');
      assertNotFutureDate(expense?.date, 'date');
      const id = await expensesDB.add(expense);
      const newExpense = { ...expense, id };
      set((state) => ({ expenses: [newExpense, ...state.expenses] }));
      await safeAudit({
        table: 'expenses',
        action: 'create',
        recordId: id,
        summary: 'Expense added',
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateExpense: async (id, changes) => {
    try {
      if (changes?.amount !== undefined) assertNonNegativeAmount(changes.amount, 'amount');
      if (changes?.date !== undefined) assertNotFutureDate(changes.date, 'date');
      await expensesDB.update(id, changes);
      set((state) => ({
        expenses: state.expenses.map((e) => (e.id === id ? { ...e, ...changes } : e)),
      }));
      await safeAudit({
        table: 'expenses',
        action: 'update',
        recordId: id,
        summary: 'Expense updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteExpense: async (id) => {
    try {
      await expensesDB.delete(id);
      set((state) => ({
        expenses: state.expenses.filter((e) => e.id !== id),
      }));
      await safeAudit({
        table: 'expenses',
        action: 'delete',
        recordId: id,
        summary: 'Expense deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  // Debt operations
  addDebt: async (debt) => {
    try {
      const id = await debtsDB.add(debt);
      const newDebt = { ...debt, id };
      set((state) => ({ debts: [...state.debts, newDebt] }));
      await safeAudit({
        table: 'debts',
        action: 'create',
        recordId: id,
        summary: 'Debt added',
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateDebt: async (id, changes) => {
    try {
      await debtsDB.update(id, changes);
      set((state) => ({
        debts: state.debts.map((d) => (d.id === id ? { ...d, ...changes } : d)),
      }));
      await safeAudit({
        table: 'debts',
        action: 'update',
        recordId: id,
        summary: 'Debt updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteDebt: async (id) => {
    try {
      await debtsDB.delete(id);
      set((state) => ({
        debts: state.debts.filter((d) => d.id !== id),
      }));
      await safeAudit({
        table: 'debts',
        action: 'delete',
        recordId: id,
        summary: 'Debt deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  // Goals operations
  addGoal: async (goal) => {
    try {
      const id = await goalsDB.add(goal);
      const newGoal = { ...goal, id, currentAmount: 0 };
      set((state) => ({ goals: [...state.goals, newGoal] }));
      await safeAudit({
        table: 'goals',
        action: 'create',
        recordId: id,
        summary: 'Goal created',
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateGoal: async (id, changes) => {
    try {
      await goalsDB.update(id, changes);
      set((state) => ({
        goals: state.goals.map((g) => (g.id === id ? { ...g, ...changes } : g)),
      }));
      await safeAudit({
        table: 'goals',
        action: 'update',
        recordId: id,
        summary: 'Goal updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteGoal: async (id) => {
    try {
      await goalsDB.delete(id);
      set((state) => ({
        goals: state.goals.filter((g) => g.id !== id),
      }));
      await safeAudit({
        table: 'goals',
        action: 'delete',
        recordId: id,
        summary: 'Goal deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateGoalProgress: async (id, currentAmount) => {
    try {
      await goalsDB.update(id, { currentAmount });
      set((state) => ({
        goals: state.goals.map((g) => (g.id === id ? { ...g, currentAmount } : g)),
      }));
      await safeAudit({
        table: 'goals',
        action: 'update',
        recordId: id,
        summary: 'Goal progress updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  // Invoice operations
  addInvoice: async (invoice) => {
    try {
      assertNonNegativeAmount(invoice?.amount, 'amount');

      // Generate invoice number if not provided
      if (!invoice.invoiceNumber) {
        invoice.invoiceNumber = await invoicesDB.getNextInvoiceNumber();
      }

      await assertInvoiceNumberUnique({
        invoicesDB,
        clientId: invoice.clientId,
        invoiceNumber: invoice.invoiceNumber,
      });

      const id = await invoicesDB.add(invoice);
      const newInvoice = { ...invoice, id };
      set((state) => ({ invoices: [newInvoice, ...state.invoices] }));
      await safeAudit({
        table: 'invoices',
        action: 'create',
        recordId: id,
        summary: `Invoice created${invoice?.invoiceNumber ? `: ${invoice.invoiceNumber}` : ''}`,
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateInvoice: async (id, changes) => {
    try {
      if (changes?.amount !== undefined) assertNonNegativeAmount(changes.amount, 'amount');
      const existing = get().invoices.find((inv) => inv.id === id);
      const nextClientId = changes?.clientId !== undefined ? changes.clientId : existing?.clientId;
      const nextInvoiceNumber = changes?.invoiceNumber !== undefined ? changes.invoiceNumber : existing?.invoiceNumber;
      if (nextClientId && nextInvoiceNumber) {
        await assertInvoiceNumberUnique({
          invoicesDB,
          clientId: nextClientId,
          invoiceNumber: nextInvoiceNumber,
          excludeId: id,
        });
      }
      await invoicesDB.update(id, changes);
      set((state) => ({
        invoices: state.invoices.map((inv) => (inv.id === id ? { ...inv, ...changes } : inv)),
      }));
      await safeAudit({
        table: 'invoices',
        action: 'update',
        recordId: id,
        summary: 'Invoice updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteInvoice: async (id) => {
    try {
      const existing = get().invoices.find((inv) => inv.id === id);
      await invoicesDB.delete(id);
      set((state) => ({
        invoices: state.invoices.filter((inv) => inv.id !== id),
      }));
      await safeAudit({
        table: 'invoices',
        action: 'delete',
        recordId: id,
        summary: `Invoice deleted${existing?.invoiceNumber ? `: ${existing.invoiceNumber}` : ''}`,
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  // Expected Income operations
  addExpectedIncome: async (expectedIncomeItem) => {
    try {
      const id = await expectedIncomeDB.add(expectedIncomeItem);
      const newItem = { ...expectedIncomeItem, id };
      set((state) => ({ expectedIncome: [newItem, ...state.expectedIncome] }));
      await safeAudit({
        table: 'expectedIncome',
        action: 'create',
        recordId: id,
        summary: 'Expected income created',
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  updateExpectedIncome: async (id, changes) => {
    try {
      await expectedIncomeDB.update(id, changes);
      set((state) => ({
        expectedIncome: state.expectedIncome.map((e) => (e.id === id ? { ...e, ...changes } : e)),
      }));
      await safeAudit({
        table: 'expectedIncome',
        action: 'update',
        recordId: id,
        summary: 'Expected income updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  deleteExpectedIncome: async (id) => {
    try {
      await expectedIncomeDB.delete(id);
      set((state) => ({
        expectedIncome: state.expectedIncome.filter((e) => e.id !== id),
      }));
      await safeAudit({
        table: 'expectedIncome',
        action: 'delete',
        recordId: id,
        summary: 'Expected income deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  // Opening Balances operations (per currency)
  setOpeningBalance: async (currency, { amount, asOfDate }) => {
    try {
      const id = await openingBalancesDB.setByCurrency(currency, { amount, asOfDate });
      const updated = await openingBalancesDB.getAll();
      set({ openingBalances: updated });
      await safeAudit({
        table: 'openingBalances',
        action: 'upsert',
        recordId: currency,
        summary: `Opening balance set (${currency})`,
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  deleteOpeningBalance: async (currency) => {
    try {
      await openingBalancesDB.deleteByCurrency(currency);
      const updated = await openingBalancesDB.getAll();
      set({ openingBalances: updated });
      await safeAudit({
        table: 'openingBalances',
        action: 'delete',
        recordId: currency,
        summary: `Opening balance deleted (${currency})`,
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  // Todo operations
  addTodo: async (todo) => {
    try {
      const id = await todosDB.add(todo);
      const newTodo = { ...todo, id };
      set((state) => ({ todos: [...state.todos, newTodo] }));
      await safeAudit({
        table: 'todos',
        action: 'create',
        recordId: id,
        summary: 'Todo created',
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateTodo: async (id, changes) => {
    try {
      await todosDB.update(id, changes);
      set((state) => ({
        todos: state.todos.map((t) => (t.id === id ? { ...t, ...changes } : t)),
      }));
      await safeAudit({
        table: 'todos',
        action: 'update',
        recordId: id,
        summary: 'Todo updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteTodo: async (id) => {
    try {
      await todosDB.delete(id);
      set((state) => ({
        todos: state.todos.filter((t) => t.id !== id),
      }));
      await safeAudit({
        table: 'todos',
        action: 'delete',
        recordId: id,
        summary: 'Todo deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  toggleTodoComplete: async (id) => {
    try {
      const todo = get().todos.find((t) => t.id === id);
      if (!todo) return;
      
      const newCompleted = !todo.completed;
      await todosDB.update(id, { completed: newCompleted });
      
      // If it's a recurring task and being completed, create next instance
      if (newCompleted && todo.isRecurring && todo.recurrencePattern) {
        const nextDueDate = calculateNextDueDate(todo.dueDate, todo.recurrencePattern);
        const nextTodo = {
          listId: todo.listId,
          title: todo.title,
          description: todo.description,
          priority: todo.priority,
          category: todo.category,
          dueDate: nextDueDate,
          completed: false,
          isRecurring: true,
          recurrencePattern: todo.recurrencePattern,
        };
        await get().addTodo(nextTodo);
      }
      
      set((state) => ({
        todos: state.todos.map((t) => (t.id === id ? { ...t, completed: newCompleted } : t)),
      }));
      await safeAudit({
        table: 'todos',
        action: 'update',
        recordId: id,
        summary: `Todo marked ${newCompleted ? 'completed' : 'incomplete'}`,
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  // List operations
  addList: async (list) => {
    try {
      const id = await listsDB.add(list);
      const newList = { ...list, id };
      set((state) => ({ lists: [...state.lists, newList] }));
      await safeAudit({
        table: 'lists',
        action: 'create',
        recordId: id,
        summary: 'List created',
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateList: async (id, changes) => {
    try {
      await listsDB.update(id, changes);
      set((state) => ({
        lists: state.lists.map((l) => (l.id === id ? { ...l, ...changes } : l)),
      }));
      await safeAudit({
        table: 'lists',
        action: 'update',
        recordId: id,
        summary: 'List updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteList: async (id) => {
    try {
      await listsDB.delete(id);
      set((state) => ({
        lists: state.lists.filter((l) => l.id !== id),
      }));
      await safeAudit({
        table: 'lists',
        action: 'delete',
        recordId: id,
        summary: 'List deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  // Savings operations
  addSavings: async (savings) => {
    try {
      const id = await savingsDB.add(savings);
      const newSavings = { ...savings, id };
      set((state) => ({ savings: [...state.savings, newSavings] }));
      await safeAudit({
        table: 'savings',
        action: 'create',
        recordId: id,
        summary: 'Savings created',
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateSavings: async (id, changes) => {
    try {
      await savingsDB.update(id, changes);
      set((state) => ({
        savings: state.savings.map((s) => (s.id === id ? { ...s, ...changes } : s)),
      }));
      await safeAudit({
        table: 'savings',
        action: 'update',
        recordId: id,
        summary: 'Savings updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteSavings: async (id) => {
    try {
      await savingsDB.delete(id);
      set((state) => ({
        savings: state.savings.filter((s) => s.id !== id),
        savingsTransactions: state.savingsTransactions.filter((t) => t.savingsId !== id),
      }));
      await safeAudit({
        table: 'savings',
        action: 'delete',
        recordId: id,
        summary: 'Savings deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  addSavingsTransaction: async (transaction) => {
    try {
      assertNonNegativeAmount(transaction?.amount, 'amount');
      assertNotFutureDate(transaction?.date, 'date');
      const id = await savingsTransactionsDB.add(transaction);
      const newTransaction = { ...transaction, id };
      set((state) => ({ savingsTransactions: [...state.savingsTransactions, newTransaction] }));
      await safeAudit({
        table: 'savingsTransactions',
        action: 'create',
        recordId: id,
        summary: 'Savings transaction added',
      });
      
      // Update savings current amount based on transaction
      const savings = get().savings.find((s) => s.id === transaction.savingsId);
      if (savings) {
        let newAmount = savings.currentAmount || savings.initialAmount || 0;
        if (transaction.type === 'deposit') {
          newAmount += transaction.amount;
        } else if (transaction.type === 'withdrawal') {
          newAmount -= transaction.amount;
        } else if (transaction.type === 'value_update') {
          // For gold/stocks, calculate from quantity and price
          if (transaction.quantity && transaction.pricePerUnit) {
            newAmount = transaction.quantity * transaction.pricePerUnit;
          } else {
            newAmount = transaction.amount;
          }
        }
        
        await get().updateSavings(transaction.savingsId, { 
          currentAmount: newAmount,
          pricePerUnit: transaction.pricePerUnit || savings.pricePerUnit,
          quantity: transaction.quantity || savings.quantity,
        });
      }
      
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateSavingsTransaction: async (id, changes) => {
    try {
      if (changes?.amount !== undefined) assertNonNegativeAmount(changes.amount, 'amount');
      if (changes?.date !== undefined) assertNotFutureDate(changes.date, 'date');
      await savingsTransactionsDB.update(id, changes);
      const transaction = get().savingsTransactions.find((t) => t.id === id);
      
      set((state) => ({
        savingsTransactions: state.savingsTransactions.map((t) => (t.id === id ? { ...t, ...changes } : t)),
      }));
      
      // Recalculate savings amount if transaction changed
      if (changes.amount || changes.type || changes.quantity || changes.pricePerUnit) {
        const savings = get().savings.find((s) => s.id === transaction.savingsId);
        if (savings) {
          // Recalculate from all transactions
          const allTransactions = get().savingsTransactions.filter((t) => t.savingsId === savings.id);
          let newAmount = savings.initialAmount || 0;
          
          allTransactions.forEach((t) => {
            if (t.type === 'deposit') {
              newAmount += t.amount;
            } else if (t.type === 'withdrawal') {
              newAmount -= t.amount;
            } else if (t.type === 'value_update') {
              if (t.quantity && t.pricePerUnit) {
                newAmount = t.quantity * t.pricePerUnit;
              } else {
                newAmount = t.amount;
              }
            }
          });
          
          await get().updateSavings(savings.id, { 
            currentAmount: newAmount,
            pricePerUnit: changes.pricePerUnit !== undefined ? changes.pricePerUnit : savings.pricePerUnit,
            quantity: changes.quantity !== undefined ? changes.quantity : savings.quantity,
          });
        }
      }
      await safeAudit({
        table: 'savingsTransactions',
        action: 'update',
        recordId: id,
        summary: 'Savings transaction updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  deleteSavingsTransaction: async (id) => {
    try {
      const transaction = get().savingsTransactions.find((t) => t.id === id);
      await savingsTransactionsDB.delete(id);
      set((state) => ({
        savingsTransactions: state.savingsTransactions.filter((t) => t.id !== id),
      }));
      await safeAudit({
        table: 'savingsTransactions',
        action: 'delete',
        recordId: id,
        summary: 'Savings transaction deleted',
      });
      
      // Recalculate savings amount
      if (transaction) {
        const savings = get().savings.find((s) => s.id === transaction.savingsId);
        if (savings) {
          const allTransactions = get().savingsTransactions.filter((t) => t.savingsId === savings.id && t.id !== id);
          let newAmount = savings.initialAmount || 0;
          
          allTransactions.forEach((t) => {
            if (t.type === 'deposit') {
              newAmount += t.amount;
            } else if (t.type === 'withdrawal') {
              newAmount -= t.amount;
            } else if (t.type === 'value_update') {
              if (t.quantity && t.pricePerUnit) {
                newAmount = t.quantity * t.pricePerUnit;
              } else {
                newAmount = t.amount;
              }
            }
          });
          
          await get().updateSavings(savings.id, { currentAmount: newAmount });
        }
      }
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  updateSavingsValue: async (id, currentAmount, pricePerUnit) => {
    try {
      const updates = { currentAmount };
      if (pricePerUnit !== undefined) {
        updates.pricePerUnit = pricePerUnit;
      }
      await get().updateSavings(id, updates);
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
  
  // Computed values
  getClientById: (id) => {
    return get().clients.find((c) => c.id === id);
  },
  
  getIncomeByClient: (clientId) => {
    return get().income.filter((i) => i.clientId === clientId);
  },
  
  getExpensesByClient: (clientId) => {
    return get().expenses.filter((e) => e.clientId === clientId);
  },
  
  getTotalIncomeByMonth: (year, month) => {
    const income = get().income;
    return income
      .filter((i) => {
        const date = new Date(i.receivedDate);
        return date.getFullYear() === year && date.getMonth() === month;
      })
      .reduce((sum, i) => sum + (i.netAmount || i.amount), 0);
  },
  
  getTotalExpensesByMonth: (year, month) => {
    const expenses = get().expenses;
    return expenses
      .filter((e) => {
        const date = new Date(e.date);
        return date.getFullYear() === year && date.getMonth() === month;
      })
      .reduce((sum, e) => sum + e.amount, 0);
  },

  // Expected Income helpers
  getExpectedIncomeInRange: (startDate, endDate, options = {}) => {
    const { clientId = null, includeCancelled = false, includeReceived = false } = options;
    const expectedIncome = get().expectedIncome;
    return expectedIncome.filter((e) => {
      if (!includeCancelled && e.status === 'cancelled') return false;
      if (!includeReceived && e.status === 'received') return false;
      if (clientId !== null && e.clientId !== clientId) return false;
      if (!e.expectedDate) return false;
      return e.expectedDate >= startDate && e.expectedDate <= endDate;
    });
  },

  getInvoiceExpectedIncomeInRange: (startDate, endDate, options = {}) => {
    const { clientId = null } = options;
    const invoices = get().invoices;
    return invoices.filter((inv) => {
      if (inv.status === 'paid' || inv.status === 'cancelled') return false;
      if (!inv.dueDate) return false;
      if (clientId !== null && inv.clientId !== clientId) return false;
      return inv.dueDate >= startDate && inv.dueDate <= endDate;
    });
  },

  // Client Reports operations
  addClientReport: async (report) => {
    try {
      // Set defaults for v2 features
      const reportWithDefaults = {
        ...report,
        defaultLocale: report.defaultLocale || 'en',
        availableLocales: report.availableLocales || ['en'],
        baseCurrency: report.baseCurrency || 'USD',
        defaultCurrencyView: report.defaultCurrencyView || report.baseCurrency || 'USD',
        // Fetch currency rates if not provided
        currencyRates: report.currencyRates || await (async () => {
          try {
            const { currencyService } = await import('../services/currency/currencyService');
            return await currencyService.getExchangeRates(report.baseCurrency || 'USD');
          } catch {
            return { USD: 1, EGP: 50, EUR: 0.92, SAR: 3.75, AED: 3.67 };
          }
        })(),
      };
      const id = await clientReportsDB.add(reportWithDefaults);
      const newReport = { ...reportWithDefaults, id };
      set((state) => ({ clientReports: [...state.clientReports, newReport] }));
      await safeAudit({
        table: 'client_reports',
        action: 'create',
        recordId: id,
        summary: `Report created: ${report.title}`,
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  updateClientReport: async (id, changes) => {
    try {
      await clientReportsDB.update(id, changes);
      set((state) => ({
        clientReports: state.clientReports.map((r) => (r.id === id ? { ...r, ...changes } : r)),
      }));
      await safeAudit({
        table: 'client_reports',
        action: 'update',
        recordId: id,
        summary: 'Report updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  deleteClientReport: async (id) => {
    try {
      await clientReportsDB.delete(id);
      set((state) => ({
        clientReports: state.clientReports.filter((r) => r.id !== id),
      }));
      await safeAudit({
        table: 'client_reports',
        action: 'delete',
        recordId: id,
        summary: 'Report deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  updateReportLayout: async (reportId, layout) => {
    try {
      await clientReportLayoutDB.upsert(reportId, layout);
      await safeAudit({
        table: 'client_report_layout',
        action: 'update',
        recordId: reportId,
        summary: 'Report layout updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  addReportMetric: async (metric) => {
    try {
      const id = await clientReportMetricsDB.add(metric);
      await safeAudit({
        table: 'client_report_metrics',
        action: 'create',
        recordId: id,
        summary: 'Metric added',
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  addReportMetrics: async (metrics) => {
    try {
      const ids = await clientReportMetricsDB.addMany(metrics);
      await safeAudit({
        table: 'client_report_metrics',
        action: 'create',
        recordId: 'bulk',
        summary: `${metrics.length} metrics added`,
      });
      return ids;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  createReportShare: async (reportId, expiresAt = null) => {
    try {
      // Import token utilities dynamically to avoid SSR issues
      const { generateSecureToken, hashToken } = await import('../utils/token');
      const token = await generateSecureToken();
      const tokenHash = await hashToken(token);

      await clientReportSharesDB.create(reportId, tokenHash, expiresAt);
      await safeAudit({
        table: 'client_report_shares',
        action: 'create',
        recordId: reportId,
        summary: 'Share link created',
      });
      return token;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  // Client Contracts operations
  addClientContract: async (contract) => {
    try {
      const id = await clientContractsDB.add(contract);
      const newContract = { ...contract, id };
      set((state) => ({ clientContracts: [...state.clientContracts, newContract] }));
      await safeAudit({
        table: 'client_contracts',
        action: 'create',
        recordId: id,
        summary: `Contract created: ${contract.contractNumber}`,
      });
      return id;
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  updateClientContract: async (id, changes) => {
    try {
      await clientContractsDB.update(id, changes);
      set((state) => ({
        clientContracts: state.clientContracts.map((c) => (c.id === id ? { ...c, ...changes } : c)),
      }));
      await safeAudit({
        table: 'client_contracts',
        action: 'update',
        recordId: id,
        summary: 'Contract updated',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  deleteClientContract: async (id) => {
    try {
      await clientContractsDB.delete(id);
      set((state) => ({
        clientContracts: state.clientContracts.filter((c) => c.id !== id),
      }));
      await safeAudit({
        table: 'client_contracts',
        action: 'delete',
        recordId: id,
        summary: 'Contract deleted',
      });
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  // Estimated cash balance (base currency): opening + income - expenses
  getEstimatedCashBalance: (baseCurrency, exchangeRates) => {
    const openingBalances = get().openingBalances || [];
    const income = get().income || [];
    const expenses = get().expenses || [];

    const openingByCurrency = new Map(openingBalances.map((b) => [b.currency, b]));
    const currencies = new Set([
      ...openingBalances.map((b) => b.currency),
      ...income.map((i) => i.currency),
      ...expenses.map((e) => e.currency),
    ]);

    let totalBase = 0;
    for (const currency of currencies) {
      const opening = openingByCurrency.get(currency);
      const asOfDate = opening?.asOfDate || null;
      const openingAmount = opening?.amount || 0;

      const incomeSum = income
        .filter((i) => {
          const cur = i.currency || baseCurrency;
          if (cur !== currency) return false;
          if (!i.receivedDate) return false;
          if (asOfDate && i.receivedDate < asOfDate) return false;
          return true;
        })
        .reduce((sum, i) => sum + (i.netAmount || i.amount || 0), 0);

      const expenseSum = expenses
        .filter((e) => {
          const cur = e.currency || baseCurrency;
          if (cur !== currency) return false;
          if (!e.date) return false;
          if (asOfDate && e.date < asOfDate) return false;
          return true;
        })
        .reduce((sum, e) => sum + (e.amount || 0), 0);

      const currencyBalance = openingAmount + incomeSum - expenseSum;
      totalBase += currencyService.convert(currencyBalance, currency, baseCurrency, exchangeRates);
    }

    return totalBase;
  },
}));

// Helper function to calculate next due date for recurring tasks
function calculateNextDueDate(currentDueDate, pattern) {
  const date = new Date(currentDueDate);
  switch (pattern) {
    case 'daily':
      date.setDate(date.getDate() + 1);
      break;
    case 'weekly':
      date.setDate(date.getDate() + 7);
      break;
    case 'monthly':
      date.setMonth(date.getMonth() + 1);
      break;
    case 'yearly':
      date.setFullYear(date.getFullYear() + 1);
      break;
    default:
      return currentDueDate;
  }
  return date.toISOString().split('T')[0];
}

// UI store for modals, sidebar, etc.
export const useUIStore = create((set) => ({
  sidebarOpen: true,
  sidebarMinimized: false, // Desktop minimized state
  activeModal: null,
  modalData: null,
  
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebarMinimized: () => set((state) => ({ sidebarMinimized: !state.sidebarMinimized })),
  setSidebarMinimized: (minimized) => set({ sidebarMinimized: minimized }),
  
  openModal: (modalName, data = null) => set({ activeModal: modalName, modalData: data }),
  closeModal: () => set({ activeModal: null, modalData: null }),
}));

