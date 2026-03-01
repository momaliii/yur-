import Dexie from 'dexie';

export const db = new Dexie('MediaBuyerDashboard');

db.version(1).stores({
  clients: '++id, name, email, paymentModel, currency, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
});

// Migration to add rating and riskLevel to existing clients
// Note: Dexie requires all stores to be defined in each version
db.version(2).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
}).upgrade(async (tx) => {
  // Add default rating and riskLevel to existing clients
  await tx.clients.toCollection().modify((client) => {
    if (client.rating === undefined) client.rating = 3;
    if (!client.riskLevel) client.riskLevel = 'medium';
  });
});

// Migration to add deposit field to income
db.version(3).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
}).upgrade(async (tx) => {
  // Add default isDeposit = false to existing income entries
  await tx.income.toCollection().modify((income) => {
    if (income.isDeposit === undefined) income.isDeposit = false;
  });
});

// Migration to add isFixedPortionOnly field
db.version(4).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
}).upgrade(async (tx) => {
  // Add default isFixedPortionOnly = false to existing income entries
  await tx.income.toCollection().modify((income) => {
    if (income.isFixedPortionOnly === undefined) income.isFixedPortionOnly = false;
  });
});

// Migration to add status field to clients
db.version(5).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
}).upgrade(async (tx) => {
  // Add default status = 'active' to existing clients
  await tx.clients.toCollection().modify((client) => {
    if (!client.status) client.status = 'active';
  });
});

// Migration to add goals table
db.version(6).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
}).upgrade(async () => {
  // No data migration needed for new table
});

// Migration to add tax fields to income and expenses
db.version(7).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, taxCategory, isTaxable, taxRate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, taxCategory, isTaxDeductible, taxRate, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
}).upgrade(async (tx) => {
  // Add default tax fields to existing income entries
  await tx.income.toCollection().modify((income) => {
    if (!income.taxCategory) income.taxCategory = null;
    if (income.isTaxable === undefined) income.isTaxable = true;
    if (!income.taxRate) income.taxRate = null;
  });
  // Add default tax fields to existing expense entries
  await tx.expenses.toCollection().modify((expense) => {
    if (!expense.taxCategory) expense.taxCategory = null;
    if (expense.isTaxDeductible === undefined) expense.isTaxDeductible = false;
    if (!expense.taxRate) expense.taxRate = null;
  });
});

// Migration to add invoices table
db.version(8).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, taxCategory, isTaxable, taxRate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, taxCategory, isTaxDeductible, taxRate, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
  invoices: '++id, clientId, invoiceNumber, amount, currency, issueDate, dueDate, status, items, notes, createdAt, updatedAt',
}).upgrade(async () => {
  // No data migration needed for new table
  // Invoices table will be created automatically
});

// Migration to add todos table
db.version(9).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, taxCategory, isTaxable, taxRate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, taxCategory, isTaxDeductible, taxRate, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
  invoices: '++id, clientId, invoiceNumber, amount, currency, issueDate, dueDate, status, items, notes, createdAt, updatedAt',
  todos: '++id, title, description, priority, category, dueDate, completed, isRecurring, recurrencePattern, createdAt, updatedAt',
}).upgrade(async () => {
  // No data migration needed for new table
  // Todos table will be created automatically
});

// Migration to add lists table and listId to todos
db.version(10).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, taxCategory, isTaxable, taxRate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, taxCategory, isTaxDeductible, taxRate, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
  invoices: '++id, clientId, invoiceNumber, amount, currency, issueDate, dueDate, status, items, notes, createdAt, updatedAt',
  todos: '++id, listId, title, description, priority, category, dueDate, completed, isRecurring, recurrencePattern, createdAt, updatedAt',
  lists: '++id, name, color, createdAt, updatedAt',
}).upgrade(async (tx) => {
  // Create default list and assign existing todos to it
  const defaultListId = await tx.lists.add({
    name: 'Default',
    color: 'indigo',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  
  // Assign all existing todos to the default list
  await tx.todos.toCollection().modify((todo) => {
    todo.listId = defaultListId;
  });
});

// Migration to add savings and savingsTransactions tables
db.version(11).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, taxCategory, isTaxable, taxRate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, taxCategory, isTaxDeductible, taxRate, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
  invoices: '++id, clientId, invoiceNumber, amount, currency, issueDate, dueDate, status, items, notes, createdAt, updatedAt',
  todos: '++id, listId, title, description, priority, category, dueDate, completed, isRecurring, recurrencePattern, createdAt, updatedAt',
  lists: '++id, name, color, createdAt, updatedAt',
  savings: '++id, name, type, currency, initialAmount, currentAmount, targetAmount, targetDate, interestRate, maturityDate, quantity, pricePerUnit, notes, createdAt, updatedAt',
  savingsTransactions: '++id, savingsId, type, amount, currency, date, pricePerUnit, quantity, notes, createdAt',
}).upgrade(async () => {
  // No data migration needed for new tables
  // Savings tables will be created automatically
});

// Migration to add startDate to savings
db.version(12).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, taxCategory, isTaxable, taxRate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, taxCategory, isTaxDeductible, taxRate, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
  invoices: '++id, clientId, invoiceNumber, amount, currency, issueDate, dueDate, status, items, notes, createdAt, updatedAt',
  todos: '++id, listId, title, description, priority, category, dueDate, completed, isRecurring, recurrencePattern, createdAt, updatedAt',
  lists: '++id, name, color, createdAt, updatedAt',
  savings: '++id, name, type, currency, initialAmount, currentAmount, targetAmount, targetDate, interestRate, maturityDate, startDate, quantity, pricePerUnit, notes, createdAt, updatedAt',
  savingsTransactions: '++id, savingsId, type, amount, currency, date, pricePerUnit, quantity, notes, createdAt',
}).upgrade(async (tx) => {
  // Add default startDate to existing savings (use createdAt if available)
  await tx.savings.toCollection().modify((saving) => {
    if (!saving.startDate && saving.createdAt) {
      saving.startDate = saving.createdAt.split('T')[0];
    }
  });
});

// Migration to add expectedIncome and openingBalances tables
db.version(13).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, isDeposit, isFixedPortionOnly, taxCategory, isTaxable, taxRate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, taxCategory, isTaxDeductible, taxRate, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
  invoices: '++id, clientId, invoiceNumber, amount, currency, issueDate, dueDate, status, items, notes, createdAt, updatedAt',
  todos: '++id, listId, title, description, priority, category, dueDate, completed, isRecurring, recurrencePattern, createdAt, updatedAt',
  lists: '++id, name, color, createdAt, updatedAt',
  savings: '++id, name, type, currency, initialAmount, currentAmount, targetAmount, targetDate, interestRate, maturityDate, startDate, quantity, pricePerUnit, notes, createdAt, updatedAt',
  savingsTransactions: '++id, savingsId, type, amount, currency, date, pricePerUnit, quantity, notes, createdAt',
  expectedIncome: '++id, clientId, amount, currency, expectedDate, status, probability, notes, createdAt, updatedAt',
  openingBalances: '++id,&currency, amount, asOfDate, createdAt, updatedAt',
}).upgrade(async () => {
  // No data migration needed for new tables
});

// Migration to link expected income with actual income
db.version(14).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, expectedIncomeId, isDeposit, isFixedPortionOnly, taxCategory, isTaxable, taxRate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, taxCategory, isTaxDeductible, taxRate, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
  invoices: '++id, clientId, invoiceNumber, amount, currency, issueDate, dueDate, status, items, notes, createdAt, updatedAt',
  todos: '++id, listId, title, description, priority, category, dueDate, completed, isRecurring, recurrencePattern, createdAt, updatedAt',
  lists: '++id, name, color, createdAt, updatedAt',
  savings: '++id, name, type, currency, initialAmount, currentAmount, targetAmount, targetDate, interestRate, maturityDate, startDate, quantity, pricePerUnit, notes, createdAt, updatedAt',
  savingsTransactions: '++id, savingsId, type, amount, currency, date, pricePerUnit, quantity, notes, createdAt',
  expectedIncome: '++id, clientId, amount, currency, expectedDate, status, probability, notes, linkedIncomeId, receivedDate, createdAt, updatedAt',
  openingBalances: '++id,&currency, amount, asOfDate, createdAt, updatedAt',
}).upgrade(async (tx) => {
  // Default new link fields on existing records
  await tx.income.toCollection().modify((income) => {
    if (income.expectedIncomeId === undefined) income.expectedIncomeId = null;
  });

  await tx.expectedIncome.toCollection().modify((exp) => {
    if (exp.linkedIncomeId === undefined) exp.linkedIncomeId = null;
    if (exp.receivedDate === undefined) exp.receivedDate = null;
  });
});

// Migration to add audit log table
db.version(15).stores({
  clients: '++id, name, email, paymentModel, currency, rating, riskLevel, status, createdAt',
  income: '++id, clientId, amount, currency, paymentMethod, receivedDate, expectedIncomeId, isDeposit, isFixedPortionOnly, taxCategory, isTaxable, taxRate, createdAt',
  expenses: '++id, clientId, amount, currency, category, date, isRecurring, taxCategory, isTaxDeductible, taxRate, createdAt',
  debts: '++id, type, partyName, amount, currency, dueDate, status, createdAt',
  goals: '++id, type, targetAmount, currentAmount, period, periodValue, category, createdAt, updatedAt',
  invoices: '++id, clientId, invoiceNumber, amount, currency, issueDate, dueDate, status, items, notes, createdAt, updatedAt',
  todos: '++id, listId, title, description, priority, category, dueDate, completed, isRecurring, recurrencePattern, createdAt, updatedAt',
  lists: '++id, name, color, createdAt, updatedAt',
  savings: '++id, name, type, currency, initialAmount, currentAmount, targetAmount, targetDate, interestRate, maturityDate, startDate, quantity, pricePerUnit, notes, createdAt, updatedAt',
  savingsTransactions: '++id, savingsId, type, amount, currency, date, pricePerUnit, quantity, notes, createdAt',
  expectedIncome: '++id, clientId, amount, currency, expectedDate, status, probability, notes, linkedIncomeId, receivedDate, createdAt, updatedAt',
  openingBalances: '++id,&currency, amount, asOfDate, createdAt, updatedAt',
  auditLog: '++id, ts, table, action, recordId, source',
}).upgrade(async () => {
  // No data migration needed for new table
});

// Client operations
export const clientsDB = {
  async getAll() {
    return await db.clients.toArray();
  },
  
  async getById(id) {
    return await db.clients.get(id);
  },
  
  async add(client) {
    return await db.clients.add({
      ...client,
      createdAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.clients.update(id, changes);
  },
  
  async delete(id) {
    return await db.clients.delete(id);
  },
};

// Income operations
export const incomeDB = {
  async getAll() {
    return await db.income.orderBy('receivedDate').reverse().toArray();
  },
  
  async getByClient(clientId) {
    return await db.income.where('clientId').equals(clientId).toArray();
  },
  
  async getByDateRange(startDate, endDate) {
    return await db.income
      .where('receivedDate')
      .between(startDate, endDate, true, true)
      .toArray();
  },
  
  async add(income) {
    return await db.income.add({
      ...income,
      createdAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.income.update(id, changes);
  },
  
  async delete(id) {
    return await db.income.delete(id);
  },
};

// Expense operations
export const expensesDB = {
  async getAll() {
    return await db.expenses.orderBy('date').reverse().toArray();
  },
  
  async getByClient(clientId) {
    return await db.expenses.where('clientId').equals(clientId).toArray();
  },
  
  async getByDateRange(startDate, endDate) {
    return await db.expenses
      .where('date')
      .between(startDate, endDate, true, true)
      .toArray();
  },
  
  async getRecurring() {
    return await db.expenses.where('isRecurring').equals(1).toArray();
  },
  
  async add(expense) {
    return await db.expenses.add({
      ...expense,
      createdAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.expenses.update(id, changes);
  },
  
  async delete(id) {
    return await db.expenses.delete(id);
  },
};

// Debt operations
export const debtsDB = {
  async getAll() {
    return await db.debts.orderBy('dueDate').toArray();
  },
  
  async getOwedToMe() {
    return await db.debts.where('type').equals('owed_to_me').toArray();
  },
  
  async getIOwe() {
    return await db.debts.where('type').equals('i_owe').toArray();
  },
  
  async add(debt) {
    return await db.debts.add({
      ...debt,
      createdAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.debts.update(id, changes);
  },
  
  async delete(id) {
    return await db.debts.delete(id);
  },
};

// Goals operations
export const goalsDB = {
  async getAll() {
    return await db.goals.toArray();
  },
  
  async getById(id) {
    return await db.goals.get(id);
  },
  
  async getByType(type) {
    return await db.goals.where('type').equals(type).toArray();
  },
  
  async add(goal) {
    return await db.goals.add({
      ...goal,
      currentAmount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.goals.update(id, {
      ...changes,
      updatedAt: new Date().toISOString(),
    });
  },
  
  async delete(id) {
    return await db.goals.delete(id);
  },
};

// Invoice operations
export const invoicesDB = {
  async getAll() {
    return await db.invoices.orderBy('issueDate').reverse().toArray();
  },
  
  async getById(id) {
    return await db.invoices.get(id);
  },
  
  async getByClient(clientId) {
    return await db.invoices.where('clientId').equals(clientId).orderBy('issueDate').reverse().toArray();
  },
  
  async getByStatus(status) {
    return await db.invoices.where('status').equals(status).toArray();
  },
  
  async getNextInvoiceNumber() {
    const invoices = await db.invoices.orderBy('invoiceNumber').reverse().toArray();
    if (invoices.length === 0) {
      return 'INV-001';
    }
    const lastNumber = invoices[0].invoiceNumber;
    const match = lastNumber.match(/INV-(\d+)/);
    if (match) {
      const nextNum = parseInt(match[1]) + 1;
      return `INV-${String(nextNum).padStart(3, '0')}`;
    }
    return 'INV-001';
  },
  
  async add(invoice) {
    return await db.invoices.add({
      ...invoice,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.invoices.update(id, {
      ...changes,
      updatedAt: new Date().toISOString(),
    });
  },
  
  async delete(id) {
    return await db.invoices.delete(id);
  },
};

// Expected Income operations
export const expectedIncomeDB = {
  async getAll() {
    return await db.expectedIncome.orderBy('expectedDate').reverse().toArray();
  },

  async getByDateRange(startDate, endDate) {
    return await db.expectedIncome
      .where('expectedDate')
      .between(startDate, endDate, true, true)
      .toArray();
  },

  async add(expectedIncome) {
    const now = new Date().toISOString();
    return await db.expectedIncome.add({
      ...expectedIncome,
      createdAt: now,
      updatedAt: now,
    });
  },

  async update(id, changes) {
    return await db.expectedIncome.update(id, {
      ...changes,
      updatedAt: new Date().toISOString(),
    });
  },

  async delete(id) {
    return await db.expectedIncome.delete(id);
  },
};

// Opening Balances operations (one row per currency)
export const openingBalancesDB = {
  async getAll() {
    return await db.openingBalances.toArray();
  },

  async getByCurrency(currency) {
    return await db.openingBalances.where('currency').equals(currency).first();
  },

  async setByCurrency(currency, { amount, asOfDate }) {
    const existing = await db.openingBalances.where('currency').equals(currency).first();
    const now = new Date().toISOString();
    if (existing) {
      await db.openingBalances.update(existing.id, { amount, asOfDate, updatedAt: now });
      return existing.id;
    }
    return await db.openingBalances.add({
      currency,
      amount,
      asOfDate,
      createdAt: now,
      updatedAt: now,
    });
  },

  async deleteByCurrency(currency) {
    const existing = await db.openingBalances.where('currency').equals(currency).first();
    if (!existing) return;
    await db.openingBalances.delete(existing.id);
  },
};

// Todo operations
export const todosDB = {
  async getAll() {
    return await db.todos.orderBy('dueDate').toArray();
  },
  
  async getById(id) {
    return await db.todos.get(id);
  },
  
  async getByListId(listId) {
    return await db.todos.where('listId').equals(listId).toArray();
  },
  
  async getByCategory(category) {
    return await db.todos.where('category').equals(category).toArray();
  },
  
  async getByPriority(priority) {
    return await db.todos.where('priority').equals(priority).toArray();
  },
  
  async getCompleted() {
    return await db.todos.where('completed').equals(1).toArray();
  },
  
  async getPending() {
    return await db.todos.where('completed').equals(0).toArray();
  },
  
  async add(todo) {
    return await db.todos.add({
      ...todo,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.todos.update(id, {
      ...changes,
      updatedAt: new Date().toISOString(),
    });
  },
  
  async delete(id) {
    return await db.todos.delete(id);
  },
};

// List operations
export const listsDB = {
  async getAll() {
    return await db.lists.orderBy('createdAt').toArray();
  },
  
  async getById(id) {
    return await db.lists.get(id);
  },
  
  async add(list) {
    return await db.lists.add({
      ...list,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.lists.update(id, {
      ...changes,
      updatedAt: new Date().toISOString(),
    });
  },
  
  async delete(id) {
    // First, delete all todos in this list or move them to default list
    const defaultList = await db.lists.where('name').equals('Default').first();
    if (defaultList) {
      await db.todos.where('listId').equals(id).modify({ listId: defaultList.id });
    } else {
      // If no default list, delete all todos in this list
      const todosInList = await db.todos.where('listId').equals(id).toArray();
      await Promise.all(todosInList.map(todo => db.todos.delete(todo.id)));
    }
    return await db.lists.delete(id);
  },
};

// Savings operations
export const savingsDB = {
  async getAll() {
    return await db.savings.orderBy('createdAt').reverse().toArray();
  },
  
  async getById(id) {
    return await db.savings.get(id);
  },
  
  async getByType(type) {
    return await db.savings.where('type').equals(type).toArray();
  },
  
  async add(savings) {
    return await db.savings.add({
      ...savings,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.savings.update(id, {
      ...changes,
      updatedAt: new Date().toISOString(),
    });
  },
  
  async delete(id) {
    // Delete all related transactions first
    await db.savingsTransactions.where('savingsId').equals(id).delete();
    return await db.savings.delete(id);
  },
};

// Savings Transactions operations
export const savingsTransactionsDB = {
  async getAll() {
    return await db.savingsTransactions.orderBy('date').reverse().toArray();
  },
  
  async getById(id) {
    return await db.savingsTransactions.get(id);
  },
  
  async getBySavingsId(savingsId) {
    return await db.savingsTransactions.where('savingsId').equals(savingsId).orderBy('date').reverse().toArray();
  },
  
  async getByType(type) {
    return await db.savingsTransactions.where('type').equals(type).toArray();
  },
  
  async add(transaction) {
    return await db.savingsTransactions.add({
      ...transaction,
      createdAt: new Date().toISOString(),
    });
  },
  
  async update(id, changes) {
    return await db.savingsTransactions.update(id, changes);
  },
  
  async delete(id) {
    return await db.savingsTransactions.delete(id);
  },
};

export const auditLogDB = {
  async add(entry) {
    return await db.auditLog.add({
      ...entry,
      ts: entry?.ts || new Date().toISOString(),
    });
  },

  async getRecent(limit = 50) {
    return await db.auditLog.orderBy('ts').reverse().limit(limit).toArray();
  },

  async clear() {
    return await db.auditLog.clear();
  },

  async exportAll() {
    return await db.auditLog.orderBy('ts').reverse().toArray();
  },
};

// -----------------------------------------------------------------------------
// Backup import normalization
// -----------------------------------------------------------------------------
// We keep backwards-compatibility with older backup shapes.
// This is important because some historical exports stored:
// - expectedIncome: { period, expectedAmount, isPaid } (legacy)
// - goals.periodValue: "YYYY-MM" / "YYYY" (legacy)
//
// Newer app code expects:
// - expectedIncome: { expectedDate, amount, status, ... }
// - goals.periodValue: object like { year, month } / { year } / { year, quarter }
// -----------------------------------------------------------------------------

function toMonthObject(value) {
  const s = String(value || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month1 = parseInt(m[2], 10);
  if (!Number.isFinite(year) || !Number.isFinite(month1) || month1 < 1 || month1 > 12) return null;
  return { year, month: month1 - 1 }; // 0-based month index (JS Date)
}

function toYearObject(value) {
  const s = String(value || '').trim();
  const m = s.match(/^(\d{4})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  if (!Number.isFinite(year)) return null;
  return { year };
}

function normalizeGoalsRow(row) {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };

  if (typeof out.periodValue === 'string') {
    const monthly = toMonthObject(out.periodValue);
    const yearly = toYearObject(out.periodValue);
    // Best-effort: infer from goal.period first, then fallback.
    if (out.period === 'monthly') out.periodValue = monthly || out.periodValue;
    else if (out.period === 'yearly') out.periodValue = yearly || out.periodValue;
    else out.periodValue = monthly || yearly || out.periodValue;
  }

  // Older backups sometimes stored a helper "periodValue" string on many tables.
  // For goals we keep it only if it is the structured object.
  if (typeof out.periodValue === 'string') {
    // If we couldn't parse it, prefer null rather than an invalid shape for UI.
    out.periodValue = null;
  }

  return out;
}

function normalizeExpectedIncomeRow(row) {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };

  // Legacy: expectedAmount -> amount
  if ((out.amount === undefined || out.amount === null) && out.expectedAmount !== undefined && out.expectedAmount !== null) {
    out.amount = out.expectedAmount;
  }

  // Legacy: period ("YYYY-MM") -> expectedDate ("YYYY-MM-01")
  if (!out.expectedDate && out.period) {
    const monthObj = toMonthObject(out.period);
    if (monthObj) {
      const mm = String(monthObj.month + 1).padStart(2, '0');
      out.expectedDate = `${monthObj.year}-${mm}-01`;
    }
  }

  // Legacy: isPaid -> status
  if (!out.status) {
    if (out.isPaid === true) out.status = 'received';
    else out.status = 'planned';
  }

  // Ensure optional fields exist in the new shape
  if (out.probability === undefined) out.probability = null;
  if (out.notes === undefined) out.notes = null;
  if (out.linkedIncomeId === undefined) out.linkedIncomeId = null;
  if (out.receivedDate === undefined) out.receivedDate = out.status === 'received' ? out.receivedDate || null : null;

  // Drop legacy-only keys to avoid breaking cloud migration (unknown columns).
  delete out.expectedAmount;
  delete out.period;
  delete out.isPaid;

  // Drop helper fields that aren't used by current UI and may not exist in cloud schema.
  delete out.periodValue;

  return out;
}

function stripCommonHelperFields(row) {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  // Backups sometimes include periodValue everywhere; it's not part of the app's current models.
  delete out.periodValue;
  return out;
}

export function normalizeBackupForImport(data) {
  const safe = data && typeof data === 'object' ? data : {};

  const out = {
    ...safe,
    clients: Array.isArray(safe.clients) ? safe.clients.map(stripCommonHelperFields) : [],
    income: Array.isArray(safe.income) ? safe.income.map(stripCommonHelperFields) : [],
    expenses: Array.isArray(safe.expenses) ? safe.expenses.map(stripCommonHelperFields) : [],
    debts: Array.isArray(safe.debts)
      ? safe.debts.map((d) => {
          const x = stripCommonHelperFields(d);
          if (x && typeof x === 'object') {
            // Legacy-only; not used by current UI and likely not in cloud schema.
            delete x.paidAmount;
          }
          return x;
        })
      : [],
    goals: Array.isArray(safe.goals) ? safe.goals.map(normalizeGoalsRow) : [],
    invoices: Array.isArray(safe.invoices) ? safe.invoices.map(stripCommonHelperFields) : [],
    todos: Array.isArray(safe.todos) ? safe.todos.map(stripCommonHelperFields) : [],
    lists: Array.isArray(safe.lists) ? safe.lists.map(stripCommonHelperFields) : [],
    savings: Array.isArray(safe.savings) ? safe.savings.map(stripCommonHelperFields) : [],
    savingsTransactions: Array.isArray(safe.savingsTransactions)
      ? safe.savingsTransactions.map(stripCommonHelperFields)
      : [],
    expectedIncome: Array.isArray(safe.expectedIncome) ? safe.expectedIncome.map(normalizeExpectedIncomeRow) : [],
    openingBalances: Array.isArray(safe.openingBalances) ? safe.openingBalances.map(stripCommonHelperFields) : [],
  };

  return out;
}

// Export/Import for backup
export const backupDB = {
  async exportAll() {
    const backupId = (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function')
      ? globalThis.crypto.randomUUID()
      : `backup_${Date.now()}`;
    const exportedAt = new Date().toISOString();

    const data = {
      meta: {
        backupId,
        exportedAt,
        schemaVersion: db.verno,
        appName: 'YUR Finance',
      },
      clients: await db.clients.toArray(),
      income: await db.income.toArray(),
      expenses: await db.expenses.toArray(),
      debts: await db.debts.toArray(),
      goals: await db.goals.toArray(),
      invoices: await db.invoices.toArray(),
      todos: await db.todos.toArray(),
      lists: await db.lists.toArray(),
      savings: await db.savings.toArray(),
      savingsTransactions: await db.savingsTransactions.toArray(),
      expectedIncome: await db.expectedIncome.toArray(),
      openingBalances: await db.openingBalances.toArray(),
      exportedAt,
    };
    return data;
  },
  
  async importAll(data, options = {}) {
    const mode = options?.mode || 'replace'; // replace | merge
    const normalized = normalizeBackupForImport(data);

    await db.transaction(
      'rw',
      db.clients,
      db.income,
      db.expenses,
      db.debts,
      db.goals,
      db.invoices,
      db.todos,
      db.lists,
      db.savings,
      db.savingsTransactions,
      db.expectedIncome,
      db.openingBalances,
      async () => {
        if (mode === 'replace') {
          await db.clients.clear();
          await db.income.clear();
          await db.expenses.clear();
          await db.debts.clear();
          await db.goals.clear();
          await db.invoices.clear();
          await db.todos.clear();
          await db.lists.clear();
          await db.savings.clear();
          await db.savingsTransactions.clear();
          await db.expectedIncome.clear();
          await db.openingBalances.clear();

          if (normalized.lists.length) await db.lists.bulkAdd(normalized.lists);
          if (normalized.clients.length) await db.clients.bulkAdd(normalized.clients);
          if (normalized.income.length) await db.income.bulkAdd(normalized.income);
          if (normalized.expenses.length) await db.expenses.bulkAdd(normalized.expenses);
          if (normalized.debts.length) await db.debts.bulkAdd(normalized.debts);
          if (normalized.goals.length) await db.goals.bulkAdd(normalized.goals);
          if (normalized.invoices.length) await db.invoices.bulkAdd(normalized.invoices);
          if (normalized.todos.length) await db.todos.bulkAdd(normalized.todos);
          if (normalized.savings.length) await db.savings.bulkAdd(normalized.savings);
          if (normalized.savingsTransactions.length) await db.savingsTransactions.bulkAdd(normalized.savingsTransactions);
          if (normalized.expectedIncome.length) await db.expectedIncome.bulkAdd(normalized.expectedIncome);
          if (normalized.openingBalances.length) await db.openingBalances.bulkAdd(normalized.openingBalances);
        } else {
          if (normalized.lists.length) await db.lists.bulkPut(normalized.lists);
          if (normalized.clients.length) await db.clients.bulkPut(normalized.clients);
          if (normalized.income.length) await db.income.bulkPut(normalized.income);
          if (normalized.expenses.length) await db.expenses.bulkPut(normalized.expenses);
          if (normalized.debts.length) await db.debts.bulkPut(normalized.debts);
          if (normalized.goals.length) await db.goals.bulkPut(normalized.goals);
          if (normalized.invoices.length) await db.invoices.bulkPut(normalized.invoices);
          if (normalized.todos.length) await db.todos.bulkPut(normalized.todos);
          if (normalized.savings.length) await db.savings.bulkPut(normalized.savings);
          if (normalized.savingsTransactions.length) await db.savingsTransactions.bulkPut(normalized.savingsTransactions);
          if (normalized.expectedIncome.length) await db.expectedIncome.bulkPut(normalized.expectedIncome);
          if (normalized.openingBalances.length) await db.openingBalances.bulkPut(normalized.openingBalances);
        }
      }
    );

    // Log import action (kept outside transaction so auditLog isn't impacted by replace/merge semantics)
    try {
      await auditLogDB.add({
        table: 'backup',
        action: mode === 'replace' ? 'import_replace' : 'import_merge',
        recordId: normalized?.meta?.backupId || null,
        source: 'import',
        summary: `Imported backup (${mode})`,
      });
    } catch {
      // ignore audit failures
    }
  },
};

export default db;

