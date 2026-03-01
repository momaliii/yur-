-- Fix PostgREST 400/404 caused by identifier casing.
--
-- Problem:
-- - If you created tables/columns without quoting (e.g. expectedIncome, createdAt),
--   Postgres folds names to lowercase (expectedincome, createdat).
-- - The app queries camelCase names (expectedIncome, createdAt), so PostgREST can't find them.
--
-- Run this once in Supabase SQL Editor to rename tables/columns safely.

-- 1) Rename tables that contain capital letters in the app
do $$ begin
  if to_regclass('public.savingstransactions') is not null and to_regclass('public."savingsTransactions"') is null then
    execute 'alter table public.savingstransactions rename to "savingsTransactions"';
  end if;
  if to_regclass('public.expectedincome') is not null and to_regclass('public."expectedIncome"') is null then
    execute 'alter table public.expectedincome rename to "expectedIncome"';
  end if;
  if to_regclass('public.openingbalances') is not null and to_regclass('public."openingBalances"') is null then
    execute 'alter table public.openingbalances rename to "openingBalances"';
  end if;
  if to_regclass('public.auditlog') is not null and to_regclass('public."auditLog"') is null then
    execute 'alter table public.auditlog rename to "auditLog"';
  end if;
end $$;

-- 2) Rename columns (lowercase -> quoted camelCase) where needed
do $$ begin
  -- clients
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='clients' and column_name='paymentmodel')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='clients' and column_name='paymentModel') then
    execute 'alter table public.clients rename column paymentmodel to "paymentModel"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='clients' and column_name='risklevel')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='clients' and column_name='riskLevel') then
    execute 'alter table public.clients rename column risklevel to "riskLevel"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='clients' and column_name='createdat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='clients' and column_name='createdAt') then
    execute 'alter table public.clients rename column createdat to "createdAt"';
  end if;

  -- income
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='clientid')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='clientId') then
    execute 'alter table public.income rename column clientid to "clientId"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='netamount')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='netAmount') then
    execute 'alter table public.income rename column netamount to "netAmount"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='paymentmethod')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='paymentMethod') then
    execute 'alter table public.income rename column paymentmethod to "paymentMethod"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='feepercentage')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='feePercentage') then
    execute 'alter table public.income rename column feepercentage to "feePercentage"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='receiveddate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='receivedDate') then
    execute 'alter table public.income rename column receiveddate to "receivedDate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='expectedincomeid')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='expectedIncomeId') then
    execute 'alter table public.income rename column expectedincomeid to "expectedIncomeId"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='isdeposit')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='isDeposit') then
    execute 'alter table public.income rename column isdeposit to "isDeposit"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='isfixedportiononly')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='isFixedPortionOnly') then
    execute 'alter table public.income rename column isfixedportiononly to "isFixedPortionOnly"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='taxcategory')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='taxCategory') then
    execute 'alter table public.income rename column taxcategory to "taxCategory"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='istaxable')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='isTaxable') then
    execute 'alter table public.income rename column istaxable to "isTaxable"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='taxrate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='taxRate') then
    execute 'alter table public.income rename column taxrate to "taxRate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='projectname')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='projectName') then
    execute 'alter table public.income rename column projectname to "projectName"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='adspend')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='adSpend') then
    execute 'alter table public.income rename column adspend to "adSpend"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='createdat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='income' and column_name='createdAt') then
    execute 'alter table public.income rename column createdat to "createdAt"';
  end if;

  -- expenses
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='clientid')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='clientId') then
    execute 'alter table public.expenses rename column clientid to "clientId"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='isrecurring')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='isRecurring') then
    execute 'alter table public.expenses rename column isrecurring to "isRecurring"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='taxcategory')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='taxCategory') then
    execute 'alter table public.expenses rename column taxcategory to "taxCategory"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='istaxdeductible')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='isTaxDeductible') then
    execute 'alter table public.expenses rename column istaxdeductible to "isTaxDeductible"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='taxrate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='taxRate') then
    execute 'alter table public.expenses rename column taxrate to "taxRate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='createdat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expenses' and column_name='createdAt') then
    execute 'alter table public.expenses rename column createdat to "createdAt"';
  end if;

  -- debts
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='debts' and column_name='partyname')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='debts' and column_name='partyName') then
    execute 'alter table public.debts rename column partyname to "partyName"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='debts' and column_name='duedate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='debts' and column_name='dueDate') then
    execute 'alter table public.debts rename column duedate to "dueDate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='debts' and column_name='createdat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='debts' and column_name='createdAt') then
    execute 'alter table public.debts rename column createdat to "createdAt"';
  end if;

  -- goals
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='targetamount')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='targetAmount') then
    execute 'alter table public.goals rename column targetamount to "targetAmount"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='currentamount')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='currentAmount') then
    execute 'alter table public.goals rename column currentamount to "currentAmount"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='periodvalue')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='periodValue') then
    execute 'alter table public.goals rename column periodvalue to "periodValue"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='createdat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='createdAt') then
    execute 'alter table public.goals rename column createdat to "createdAt"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='updatedat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='goals' and column_name='updatedAt') then
    execute 'alter table public.goals rename column updatedat to "updatedAt"';
  end if;

  -- invoices
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='clientid')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='clientId') then
    execute 'alter table public.invoices rename column clientid to "clientId"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='invoicenumber')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='invoiceNumber') then
    execute 'alter table public.invoices rename column invoicenumber to "invoiceNumber"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='issuedate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='issueDate') then
    execute 'alter table public.invoices rename column issuedate to "issueDate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='duedate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='dueDate') then
    execute 'alter table public.invoices rename column duedate to "dueDate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='createdat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='createdAt') then
    execute 'alter table public.invoices rename column createdat to "createdAt"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='updatedat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='invoices' and column_name='updatedAt') then
    execute 'alter table public.invoices rename column updatedat to "updatedAt"';
  end if;

  -- todos
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='listid')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='listId') then
    execute 'alter table public.todos rename column listid to "listId"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='duedate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='dueDate') then
    execute 'alter table public.todos rename column duedate to "dueDate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='isrecurring')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='isRecurring') then
    execute 'alter table public.todos rename column isrecurring to "isRecurring"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='recurrencepattern')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='recurrencePattern') then
    execute 'alter table public.todos rename column recurrencepattern to "recurrencePattern"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='createdat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='createdAt') then
    execute 'alter table public.todos rename column createdat to "createdAt"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='updatedat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='todos' and column_name='updatedAt') then
    execute 'alter table public.todos rename column updatedat to "updatedAt"';
  end if;

  -- lists
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='lists' and column_name='createdat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='lists' and column_name='createdAt') then
    execute 'alter table public.lists rename column createdat to "createdAt"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='lists' and column_name='updatedat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='lists' and column_name='updatedAt') then
    execute 'alter table public.lists rename column updatedat to "updatedAt"';
  end if;

  -- savings
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='initialamount')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='initialAmount') then
    execute 'alter table public.savings rename column initialamount to "initialAmount"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='currentamount')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='currentAmount') then
    execute 'alter table public.savings rename column currentamount to "currentAmount"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='targetamount')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='targetAmount') then
    execute 'alter table public.savings rename column targetamount to "targetAmount"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='targetdate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='targetDate') then
    execute 'alter table public.savings rename column targetdate to "targetDate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='interestrate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='interestRate') then
    execute 'alter table public.savings rename column interestrate to "interestRate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='maturitydate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='maturityDate') then
    execute 'alter table public.savings rename column maturitydate to "maturityDate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='startdate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='startDate') then
    execute 'alter table public.savings rename column startdate to "startDate"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='priceperunit')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='pricePerUnit') then
    execute 'alter table public.savings rename column priceperunit to "pricePerUnit"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='createdat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='createdAt') then
    execute 'alter table public.savings rename column createdat to "createdAt"';
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='updatedat')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savings' and column_name='updatedAt') then
    execute 'alter table public.savings rename column updatedat to "updatedAt"';
  end if;

  -- savingsTransactions (quoted table name)
  if to_regclass('public."savingsTransactions"') is not null then
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savingsTransactions' and column_name='savingsid')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savingsTransactions' and column_name='savingsId') then
      execute 'alter table public."savingsTransactions" rename column savingsid to "savingsId"';
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savingsTransactions' and column_name='priceperunit')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savingsTransactions' and column_name='pricePerUnit') then
      execute 'alter table public."savingsTransactions" rename column priceperunit to "pricePerUnit"';
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='savingsTransactions' and column_name='createdat')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='savingsTransactions' and column_name='createdAt') then
      execute 'alter table public."savingsTransactions" rename column createdat to "createdAt"';
    end if;
  end if;

  -- expectedIncome (quoted table name)
  if to_regclass('public."expectedIncome"') is not null then
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='clientid')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='clientId') then
      execute 'alter table public."expectedIncome" rename column clientid to "clientId"';
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='expecteddate')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='expectedDate') then
      execute 'alter table public."expectedIncome" rename column expecteddate to "expectedDate"';
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='linkedincomeid')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='linkedIncomeId') then
      execute 'alter table public."expectedIncome" rename column linkedincomeid to "linkedIncomeId"';
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='receiveddate')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='receivedDate') then
      execute 'alter table public."expectedIncome" rename column receiveddate to "receivedDate"';
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='createdat')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='createdAt') then
      execute 'alter table public."expectedIncome" rename column createdat to "createdAt"';
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='updatedat')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='expectedIncome' and column_name='updatedAt') then
      execute 'alter table public."expectedIncome" rename column updatedat to "updatedAt"';
    end if;
  end if;

  -- openingBalances (quoted table name)
  if to_regclass('public."openingBalances"') is not null then
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='openingBalances' and column_name='asofdate')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='openingBalances' and column_name='asOfDate') then
      execute 'alter table public."openingBalances" rename column asofdate to "asOfDate"';
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='openingBalances' and column_name='createdat')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='openingBalances' and column_name='createdAt') then
      execute 'alter table public."openingBalances" rename column createdat to "createdAt"';
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='openingBalances' and column_name='updatedat')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='openingBalances' and column_name='updatedAt') then
      execute 'alter table public."openingBalances" rename column updatedat to "updatedAt"';
    end if;
  end if;

  -- auditLog (quoted table name)
  if to_regclass('public."auditLog"') is not null then
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='auditLog' and column_name='recordid')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='auditLog' and column_name='recordId') then
      execute 'alter table public."auditLog" rename column recordid to "recordId"';
    end if;
  end if;
end $$;

-- 3) Ask PostgREST to reload schema cache (optional but helps immediately)
select pg_notify('pgrst', 'reload schema');

