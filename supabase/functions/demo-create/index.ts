// Supabase Edge Function: demo-create
// Creates a demo user account with comprehensive seed data across all modules
//
// Required secrets:
// - SUPABASE_URL
// - SUPABASE_ANON_KEY
// - SUPABASE_SERVICE_ROLE_KEY

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async (req) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceKey) {
      console.error('Missing environment variables:', {
        hasUrl: !!supabaseUrl,
        hasServiceKey: !!serviceKey,
      });
      return new Response(
        JSON.stringify({ error: 'Server configuration error: Missing required environment variables' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    // Generate random demo credentials
    const demoId = crypto.randomUUID().slice(0, 8);
    const demoEmail = `demo-${demoId}@yur-finance.demo`;
    const demoPassword = crypto.randomUUID().slice(0, 16) + 'A1!';

    // Create demo user
    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email: demoEmail,
      password: demoPassword,
      email_confirm: true,
      user_metadata: {
        is_demo: true,
        created_at: new Date().toISOString(),
      },
    });

    if (authError || !authData?.user) {
      throw new Error(`Failed to create demo user: ${authError?.message || 'Unknown error'}`);
    }

    const userId = authData.user.id;
    const now = new Date().toISOString();

    // Create user profile with onboarding completed
    const { error: profileError } = await adminClient.from('user_profiles').upsert({
      user_id: userId,
      phone: '+1234567890',
      job_title: 'Demo User',
      primary_role: 'media_buyer',
      referral_source: 'demo',
      onboarding_completed_at: now,
    }, { onConflict: 'user_id' });

    if (profileError) {
      console.error('Error creating user profile:', profileError);
      throw new Error(`Failed to create user profile: ${profileError.message}`);
    }

    // Helper: random element from array
    const random = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
    const randomFloat = (min: number, max: number) => Math.random() * (max - min) + min;
    const randomDate = (start: Date, end: Date) => {
      const time = start.getTime() + Math.random() * (end.getTime() - start.getTime());
      return new Date(time).toISOString().split('T')[0];
    };

    // Time range: 5 years back to now
    const endDate = new Date();
    const startDate = new Date();
    startDate.setFullYear(startDate.getFullYear() - 5);

    const currencies = ['USD', 'EGP', 'EUR', 'SAR', 'AED'];
    const paymentModels = ['fixed', 'percentage', 'hybrid'];
    const clientStatuses = ['active', 'inactive', 'on_hold'];
    const services = ['Facebook Ads', 'Google Ads', 'TikTok Ads', 'Content Creation', 'SEO', 'Email Marketing'];

    // ===== CLIENTS =====
    const numClients = randomInt(12, 18);
    const clients: any[] = [];
    for (let i = 0; i < numClients; i++) {
      const { data: clientData, error: clientError } = await adminClient.from('clients').insert({
        user_id: userId,
        name: `Demo Client ${i + 1}`,
        email: `client${i + 1}@demo.com`,
        phone: `+1${randomInt(2000000000, 9999999999)}`,
        paymentModel: random(paymentModels),
        fixedAmount: random(paymentModels) === 'fixed' ? randomFloat(500, 5000) : null,
        adSpendPercentage: random(paymentModels) === 'percentage' ? randomFloat(10, 30) : null,
        subcontractorCost: randomFloat(0, 1000),
        currency: random(currencies),
        services: [random(services), random(services)].filter((v, i, a) => a.indexOf(v) === i),
        rating: randomInt(1, 5),
        riskLevel: random(['low', 'medium', 'high']),
        status: random(clientStatuses),
        notes: i % 3 === 0 ? 'Demo client notes' : null,
        createdAt: randomDate(startDate, endDate),
      }).select('id').single();

      if (clientError) {
        console.error('Error creating client:', clientError);
        throw new Error(`Failed to create client: ${clientError.message}`);
      }

      if (clientData?.id) {
        clients.push({ id: clientData.id, ...clientData });
      }
    }

    if (clients.length === 0) {
      throw new Error('Failed to create any clients. Cannot proceed with seeding.');
    }

    // ===== CLIENT CONTRACTS =====
    for (const client of clients.slice(0, Math.floor(clients.length * 0.7))) {
      await adminClient.from('client_contracts').insert({
        user_id: userId,
        clientId: client.id,
        contractNumber: `CNT-${randomInt(1000, 9999)}`,
        contractValue: randomFloat(5000, 50000),
        currency: client.currency || 'USD',
        startDate: randomDate(startDate, endDate),
        endDate: randomDate(new Date(), new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)),
        status: random(['active', 'expired', 'cancelled']),
        notes: 'Demo contract',
        createdAt: randomDate(startDate, endDate),
        updatedAt: now,
      });
    }

    // ===== LISTS =====
    const listIds: number[] = [];
    const listNames = ['Default', 'Work', 'Personal', 'Urgent'];
    for (const name of listNames) {
      const { data: listData, error: listError } = await adminClient.from('lists').insert({
        user_id: userId,
        name,
        color: random(['indigo', 'blue', 'green', 'yellow', 'red', 'purple']),
        createdAt: now,
        updatedAt: now,
      }).select('id').single();
      if (listError) {
        console.error('Error creating list:', listError);
        throw new Error(`Failed to create list: ${listError.message}`);
      }
      if (listData?.id) listIds.push(listData.id);
    }

    // ===== TODOS =====
    if (listIds.length > 0) {
      const todoPriorities = ['low', 'medium', 'high'];
      const todoCategories = ['work', 'personal', 'finance', 'client'];
      for (let i = 0; i < randomInt(15, 30); i++) {
        await adminClient.from('todos').insert({
          user_id: userId,
          listId: random(listIds),
          title: `Demo Todo ${i + 1}`,
          description: i % 2 === 0 ? 'Demo todo description' : null,
          priority: random(todoPriorities),
          category: random(todoCategories),
          dueDate: randomDate(new Date(), new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
          completed: Math.random() > 0.6,
          isRecurring: Math.random() > 0.8,
          recurrencePattern: Math.random() > 0.8 ? 'weekly' : null,
          createdAt: randomDate(startDate, endDate),
          updatedAt: now,
        });
      }
    }

    // ===== INCOME =====
    const incomeIds: number[] = [];
    const numIncome = randomInt(200, 400);
    for (let i = 0; i < numIncome; i++) {
      const client = random(clients);
      const amount = randomFloat(500, 10000);
      const fee = randomFloat(5, 20);
      const { data: incomeData, error: incomeError } = await adminClient.from('income').insert({
        user_id: userId,
        clientId: client.id,
        amount,
        netAmount: amount * (1 - fee / 100),
        currency: client.currency || 'USD',
        paymentMethod: random(['bank', 'instapay', 'cash', 'vodafone_cash', 'other']),
        receivedDate: randomDate(startDate, endDate),
        feePercentage: fee,
        isDeposit: Math.random() > 0.9,
        isFixedPortionOnly: Math.random() > 0.85,
        taxCategory: random(['services', 'consulting', 'advertising', null]),
        isTaxable: Math.random() > 0.2,
        taxRate: Math.random() > 0.2 ? randomFloat(10, 25) : null,
        notes: i % 5 === 0 ? 'Demo income notes' : null,
        adSpend: Math.random() > 0.7 ? randomFloat(1000, 50000) : null,
        projectName: Math.random() > 0.6 ? `Project ${randomInt(1, 20)}` : null,
        createdAt: randomDate(startDate, endDate),
      }).select('id').single();
      if (incomeError) {
        console.error('Error creating income:', incomeError);
        // Continue instead of throwing to allow partial data
        continue;
      }
      if (incomeData?.id) incomeIds.push(incomeData.id);
    }

    // ===== EXPECTED INCOME =====
    const expectedIncomeIds: number[] = [];
    const numExpected = randomInt(80, 150);
    for (let i = 0; i < numExpected; i++) {
      const client = random(clients);
      const expectedDateStr = randomDate(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), new Date(Date.now() + 180 * 24 * 60 * 60 * 1000));
      const expectedDate = new Date(expectedDateStr);
      const status = random(['planned', 'overdue', 'received', 'cancelled']);
      const linkedIncomeId = status === 'received' && incomeIds.length > 0 && Math.random() > 0.5 ? random(incomeIds) : null;
      const { data: expData, error: expError } = await adminClient.from('expectedIncome').insert({
        user_id: userId,
        clientId: client.id,
        amount: randomFloat(1000, 15000),
        currency: client.currency || 'USD',
        expectedDate: expectedDateStr,
        status,
        probability: randomFloat(50, 100),
        notes: i % 4 === 0 ? 'Demo expected income notes' : null,
        linkedIncomeId,
        receivedDate: status === 'received' ? randomDate(new Date(expectedDate.getTime() - 30 * 24 * 60 * 60 * 1000), new Date(expectedDate.getTime() + 30 * 24 * 60 * 60 * 1000)) : null,
        createdAt: randomDate(startDate, endDate),
        updatedAt: now,
      }).select('id').single();
      if (expError) {
        console.error('Error creating expected income:', expError);
        continue;
      }
      if (expData?.id) expectedIncomeIds.push(expData.id);
    }

    // ===== EXPENSES =====
    const expenseCategories = ['office', 'marketing', 'software', 'travel', 'utilities', 'equipment', 'other'];
    const numExpenses = randomInt(150, 300);
    for (let i = 0; i < numExpenses; i++) {
      const client = Math.random() > 0.3 ? random(clients) : null;
      await adminClient.from('expenses').insert({
        user_id: userId,
        clientId: client?.id || null,
        amount: randomFloat(50, 2000),
        currency: client?.currency || random(currencies),
        category: random(expenseCategories),
        description: `Demo expense ${i + 1}`,
        date: randomDate(startDate, endDate),
        isRecurring: Math.random() > 0.85,
        notes: i % 6 === 0 ? 'Demo expense notes' : null,
        taxCategory: random(['office', 'travel', 'equipment', null]),
        isTaxDeductible: Math.random() > 0.3,
        taxRate: Math.random() > 0.3 ? randomFloat(5, 20) : null,
        createdAt: randomDate(startDate, endDate),
      });
    }

    // ===== DEBTS =====
    const debtTypes = ['i_owe', 'owed_to_me'];
    const debtStatuses = ['pending', 'paid', 'overdue', 'cancelled'];
    const numDebts = randomInt(10, 25);
    for (let i = 0; i < numDebts; i++) {
      await adminClient.from('debts').insert({
        user_id: userId,
        type: random(debtTypes),
        partyName: `Demo Party ${i + 1}`,
        amount: randomFloat(500, 10000),
        currency: random(currencies),
        dueDate: randomDate(startDate, new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)),
        status: random(debtStatuses),
        notes: i % 3 === 0 ? 'Demo debt notes' : null,
        paidAmount: Math.random() > 0.5 ? randomFloat(0, 5000) : null,
        createdAt: randomDate(startDate, endDate),
      });
    }

    // ===== GOALS =====
    const goalTypes = ['income', 'savings', 'expense_reduction', 'client_acquisition'];
    const goalPeriods = ['monthly', 'quarterly', 'yearly'];
    const numGoals = randomInt(6, 12);
    for (let i = 0; i < numGoals; i++) {
      const targetAmount = randomFloat(10000, 100000);
      const currentAmount = randomFloat(0, targetAmount * 0.9);
      await adminClient.from('goals').insert({
        user_id: userId,
        type: random(goalTypes),
        targetAmount,
        currentAmount,
        period: random(goalPeriods),
        periodValue: randomInt(2020, 2025),
        category: random(['work', 'personal', 'financial']),
        notes: i % 2 === 0 ? 'Demo goal notes' : null,
        createdAt: randomDate(startDate, endDate),
        updatedAt: now,
      });
    }

    // ===== SAVINGS =====
    const savingsTypes = ['savings_account', 'investment', 'crypto', 'stocks', 'bonds'];
    const numSavings = randomInt(4, 7);
    const savingsIds: number[] = [];
    for (let i = 0; i < numSavings; i++) {
      const initialAmount = randomFloat(1000, 50000);
      const currentAmount = initialAmount + randomFloat(-5000, 20000);
      const { data: savingsData, error: savingsError } = await adminClient.from('savings').insert({
        user_id: userId,
        name: `Demo Savings ${i + 1}`,
        type: random(savingsTypes),
        currency: random(currencies),
        initialAmount,
        currentAmount,
        targetAmount: Math.random() > 0.5 ? randomFloat(currentAmount, currentAmount * 2) : null,
        targetDate: Math.random() > 0.5 ? randomDate(new Date(), new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)) : null,
        interestRate: Math.random() > 0.5 ? randomFloat(2, 8) : null,
        maturityDate: Math.random() > 0.6 ? randomDate(new Date(), new Date(Date.now() + 730 * 24 * 60 * 60 * 1000)) : null,
        startDate: randomDate(startDate, endDate),
        quantity: Math.random() > 0.7 ? randomFloat(1, 1000) : null,
        pricePerUnit: Math.random() > 0.7 ? randomFloat(10, 500) : null,
        notes: i % 2 === 0 ? 'Demo savings notes' : null,
        createdAt: randomDate(startDate, endDate),
        updatedAt: now,
      }).select('id').single();
      if (savingsError) {
        console.error('Error creating savings:', savingsError);
        continue;
      }
      if (savingsData?.id) savingsIds.push(savingsData.id);
    }

    // ===== SAVINGS TRANSACTIONS =====
    const transactionTypes = ['deposit', 'withdrawal', 'interest', 'dividend'];
    const numTransactions = randomInt(120, 250);
    for (let i = 0; i < numTransactions; i++) {
      const savingsId = random(savingsIds);
      await adminClient.from('savingsTransactions').insert({
        user_id: userId,
        savingsId,
        type: random(transactionTypes),
        amount: randomFloat(100, 5000),
        currency: random(currencies),
        date: randomDate(startDate, endDate),
        pricePerUnit: Math.random() > 0.7 ? randomFloat(10, 500) : null,
        quantity: Math.random() > 0.7 ? randomFloat(1, 100) : null,
        notes: i % 5 === 0 ? 'Demo transaction notes' : null,
        createdAt: randomDate(startDate, endDate),
      });
    }

    // ===== OPENING BALANCES =====
    for (const currency of currencies.slice(0, 3)) {
      await adminClient.from('openingBalances').upsert({
        user_id: userId,
        currency,
        amount: randomFloat(1000, 50000),
        asOfDate: randomDate(startDate, endDate),
        notes: `Demo opening balance for ${currency}`,
        createdAt: randomDate(startDate, endDate),
        updatedAt: now,
      }, { onConflict: 'user_id,currency' });
    }

    // ===== INVOICES =====
    const invoiceStatuses = ['draft', 'sent', 'paid', 'overdue', 'cancelled'];
    const numInvoices = randomInt(60, 140);
    for (let i = 0; i < numInvoices; i++) {
      const client = random(clients);
      const amount = randomFloat(1000, 15000);
      const issueDate = randomDate(startDate, endDate);
      const dueDate = new Date(issueDate);
      dueDate.setDate(dueDate.getDate() + randomInt(15, 45));
      const status = random(invoiceStatuses);
      await adminClient.from('invoices').insert({
        user_id: userId,
        clientId: client.id,
        invoiceNumber: `INV-${String(i + 1).padStart(3, '0')}`,
        amount,
        currency: client.currency || 'USD',
        issueDate,
        dueDate: dueDate.toISOString().split('T')[0],
        status,
        items: [
          { description: 'Demo service 1', quantity: randomInt(1, 10), unitPrice: amount / 2 },
          { description: 'Demo service 2', quantity: randomInt(1, 5), unitPrice: amount / 3 },
        ],
        notes: i % 4 === 0 ? 'Demo invoice notes' : null,
        createdAt: randomDate(startDate, endDate),
        updatedAt: now,
      });
    }

    // ===== CLIENT REPORTS =====
    const numReports = randomInt(3, 6);
    const reportIds: number[] = [];
    for (let i = 0; i < numReports; i++) {
      const client = random(clients);
      const periodStart = randomDate(startDate, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
      const periodEnd = new Date(periodStart);
      periodEnd.setDate(periodEnd.getDate() + randomInt(30, 180));
      const { data: reportData, error: reportError } = await adminClient.from('client_reports').insert({
        user_id: userId,
        clientId: client.id,
        title: `Demo Report ${i + 1} - ${client.name}`,
        periodStart,
        periodEnd: periodEnd.toISOString().split('T')[0],
        platforms: [random(['meta', 'google', 'tiktok']), random(['meta', 'google', 'tiktok'])].filter((v, i, a) => a.indexOf(v) === i),
        status: random(['draft', 'published', 'archived']),
        defaultLocale: 'en',
        availableLocales: ['en', 'ar-EG'],
        baseCurrency: client.currency || 'USD',
        currencyRates: { USD: 1, EGP: 50, EUR: 0.85, SAR: 3.75, AED: 3.67 },
        defaultCurrencyView: client.currency || 'USD',
        createdAt: randomDate(startDate, endDate),
        updatedAt: now,
      }).select('id').single();
      if (reportError) {
        console.error('Error creating report:', reportError);
        continue;
      }
      if (reportData?.id) reportIds.push(reportData.id);
    }

    // ===== CLIENT REPORT LAYOUTS =====
    for (const reportId of reportIds) {
      await adminClient.from('client_report_layout').upsert({
        reportId,
        layout: [
          { type: 'kpi', config: { metrics: ['spend', 'revenue', 'roas'] } },
          { type: 'chart', config: { chartType: 'line', metrics: ['spend', 'revenue'] } },
          { type: 'table', config: { columns: ['date', 'campaign', 'spend', 'revenue'] } },
        ],
        createdAt: now,
        updatedAt: now,
      }, { onConflict: 'reportId' });
    }

    // ===== CLIENT REPORT METRICS =====
    for (const reportId of reportIds) {
      const { data: reportData, error: reportFetchError } = await adminClient.from('client_reports').select('periodStart, periodEnd').eq('id', reportId).single();
      if (reportFetchError || !reportData?.periodStart || !reportData?.periodEnd) {
        console.error('Error fetching report for metrics:', reportFetchError);
        continue;
      }
      if (reportData.periodStart && reportData.periodEnd) {
        const start = new Date(reportData.periodStart);
        const end = new Date(reportData.periodEnd);
        const daysDiff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
        const numMetrics = Math.min(daysDiff, 180);
        const platforms = ['meta', 'google', 'tiktok'];
        const metrics: any[] = [];
        for (let d = 0; d < numMetrics; d++) {
          const date = new Date(start);
          date.setDate(date.getDate() + d);
          for (const platform of platforms.slice(0, randomInt(1, 3))) {
            const spend = randomFloat(100, 5000);
            metrics.push({
              reportId,
              date: date.toISOString().split('T')[0],
              platform,
              campaignName: `Campaign ${randomInt(1, 20)}`,
              adsetName: `Adset ${randomInt(1, 50)}`,
              adName: `Ad ${randomInt(1, 100)}`,
              spend,
              impressions: randomInt(1000, 100000),
              clicks: randomInt(50, 5000),
              conversions: randomInt(0, 500),
              revenue: spend * randomFloat(1.5, 5),
              extraMetrics: { cpm: randomFloat(5, 50), cpc: randomFloat(0.5, 5) },
              dimensionService: random(['Facebook Ads', 'Google Ads', 'TikTok Ads']),
              dimensionProduct: random(['Product A', 'Product B', 'Product C']),
              dimensionOffer: random(['Offer 1', 'Offer 2', null]),
              source: 'manual',
              createdAt: now,
              updatedAt: now,
            });
          }
        }
        // Insert in batches
        for (let i = 0; i < metrics.length; i += 100) {
          const { error: metricsError } = await adminClient.from('client_report_metrics').insert(metrics.slice(i, i + 100));
          if (metricsError) {
            console.error('Error inserting metrics batch:', metricsError);
            // Continue with next batch
          }
        }
      }
    }

    // ===== ADS CONNECTIONS =====
    for (const client of clients.slice(0, Math.floor(clients.length * 0.4))) {
      await adminClient.from('ads_connections').insert({
        user_id: userId,
        clientId: client.id,
        platform: random(['meta', 'google', 'tiktok']),
        accountId: `acc_${randomInt(100000, 999999)}`,
        accountName: `${client.name} - ${random(['Meta', 'Google', 'TikTok'])} Account`,
        authState: random(['connected', 'disconnected', 'error']),
        scopes: ['ads_read', 'ads_management'],
        lastSyncAt: Math.random() > 0.5 ? now : null,
        lastSyncError: Math.random() > 0.8 ? 'Demo sync error' : null,
        createdAt: randomDate(startDate, endDate),
        updatedAt: now,
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        email: demoEmail,
        password: demoPassword,
        userId,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    console.error('Demo creation error:', e);
    const errorMessage = e instanceof Error ? e.message : String(e);
    return new Response(
      JSON.stringify({ 
        error: errorMessage,
        details: e instanceof Error ? e.stack : undefined,
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
