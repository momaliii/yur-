import { useMemo, useState } from 'react';
import { Calendar, Eye, EyeOff, Search, Wallet } from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input, { Select, Textarea } from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import { PrivacyValue } from '../components/ui/PrivacyBlur';
import { useDataStore, useSettingsStore } from '../stores/useStore';
import currencyService from '../services/currency/currencyService';

const PAYMENT_METHODS = [
  { value: 'bank', label: 'Bank Transfer' },
  { value: 'instapay', label: 'InstaPay' },
  { value: 'cash', label: 'Cash' },
  { value: 'vodafone_cash', label: 'Vodafone Cash' },
  { value: 'other', label: 'Other' },
];

const initialPaymentState = {
  clientId: null,
  amount: '',
  currency: '',
  receivedDate: new Date().toISOString().split('T')[0],
  paymentMethod: 'bank',
  expectedIncomeId: '',
  invoiceId: '',
  notes: '',
};

export default function Receivables() {
  const { clients, expectedIncome, invoices, addIncome, updateInvoice } = useDataStore();
  const { baseCurrency, currencies, exchangeRates, privacyMode, setPrivacyMode, vfFeePercentage } = useSettingsStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentData, setPaymentData] = useState({ ...initialPaymentState, currency: baseCurrency });

  const activeClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (clients || [])
      .filter((c) => (c.status || 'active') === 'active')
      .filter((c) => (q ? c.name?.toLowerCase().includes(q) : true));
  }, [clients, searchQuery]);

  const monthBounds = useMemo(() => {
    if (!filterMonth) return null;
    const [y, m] = filterMonth.split('-').map((v) => parseInt(v, 10));
    if (!y || !m) return null;
    const start = new Date(y, m - 1, 1).toISOString().split('T')[0];
    const end = new Date(y, m, 0).toISOString().split('T')[0];
    return { start, end };
  }, [filterMonth]);

  const eligibleExpectedByClient = useMemo(() => {
    const map = new Map();
    (expectedIncome || []).forEach((e) => {
      if (!e?.clientId) return;
      if (e.status === 'cancelled' || e.status === 'received') return;
      if (e.linkedIncomeId) return;
      if (monthBounds && e.expectedDate) {
        if (e.expectedDate < monthBounds.start || e.expectedDate > monthBounds.end) return;
      }
      const list = map.get(e.clientId) || [];
      list.push(e);
      map.set(e.clientId, list);
    });
    return map;
  }, [expectedIncome, monthBounds]);

  const eligibleInvoicesByClient = useMemo(() => {
    const map = new Map();
    (invoices || []).forEach((inv) => {
      if (!inv?.clientId) return;
      if (inv.status === 'paid' || inv.status === 'cancelled') return;
      if (monthBounds && inv.dueDate) {
        if (inv.dueDate < monthBounds.start || inv.dueDate > monthBounds.end) return;
      }
      const list = map.get(inv.clientId) || [];
      list.push(inv);
      map.set(inv.clientId, list);
    });
    return map;
  }, [invoices, monthBounds]);

  const rows = useMemo(() => {
    return activeClients
      .map((c) => {
        const expectedList = eligibleExpectedByClient.get(c.id) || [];
        const invoiceList = eligibleInvoicesByClient.get(c.id) || [];

        const expectedDueBase = expectedList.reduce((sum, e) => {
          const converted = currencyService.convert(e.amount || 0, e.currency || baseCurrency, baseCurrency, exchangeRates);
          return sum + converted;
        }, 0);

        const invoiceDueBase = invoiceList.reduce((sum, inv) => {
          const converted = currencyService.convert(inv.amount || 0, inv.currency || baseCurrency, baseCurrency, exchangeRates);
          return sum + converted;
        }, 0);

        const totalDueBase = expectedDueBase + invoiceDueBase;
        return { client: c, expectedDueBase, invoiceDueBase, totalDueBase, expectedList, invoiceList };
      })
      .filter((r) => r.totalDueBase > 0)
      .sort((a, b) => b.totalDueBase - a.totalDueBase);
  }, [activeClients, eligibleExpectedByClient, eligibleInvoicesByClient, baseCurrency, exchangeRates]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        expected: acc.expected + r.expectedDueBase,
        invoices: acc.invoices + r.invoiceDueBase,
        total: acc.total + r.totalDueBase,
      }),
      { expected: 0, invoices: 0, total: 0 }
    );
  }, [rows]);

  const openPaymentModal = (clientRow) => {
    setPaymentData({
      ...initialPaymentState,
      clientId: clientRow.client.id,
      currency: clientRow.client.currency || baseCurrency,
      receivedDate: new Date().toISOString().split('T')[0],
      expectedIncomeId: '',
      invoiceId: '',
      notes: '',
    });
    setIsModalOpen(true);
  };

  const calculateNetAmount = (amount, paymentMethod) => {
    if (paymentMethod === 'vodafone_cash') {
      const fee = vfFeePercentage || 0;
      return amount - (amount * fee) / 100;
    }
    return amount;
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!paymentData.clientId) return;
    setIsSubmitting(true);
    try {
      const amount = parseFloat(paymentData.amount);
      if (!isFinite(amount) || amount <= 0) return;

      const netAmount = calculateNetAmount(amount, paymentData.paymentMethod, paymentData.currency);

      const noteParts = [];
      if (paymentData.notes) noteParts.push(paymentData.notes);
      if (paymentData.invoiceId) {
        const inv = (invoices || []).find((x) => x.id === parseInt(paymentData.invoiceId));
        if (inv?.invoiceNumber) noteParts.push(`Invoice: ${inv.invoiceNumber}`);
      }

      await addIncome({
        clientId: paymentData.clientId,
        amount,
        netAmount,
        currency: paymentData.currency,
        paymentMethod: paymentData.paymentMethod,
        feePercentage: paymentData.paymentMethod === 'vodafone_cash' ? vfFeePercentage : 0,
        receivedDate: paymentData.receivedDate,
        notes: noteParts.length ? noteParts.join(' | ') : null,
        adSpend: null,
        projectName: null,
        isDeposit: false,
        isFixedPortionOnly: false,
        taxCategory: null,
        isTaxable: true,
        taxRate: null,
        expectedIncomeId: paymentData.expectedIncomeId ? parseInt(paymentData.expectedIncomeId) : null,
      });

      if (paymentData.invoiceId) {
        // Optional behavior: mark selected invoice as paid
        await updateInvoice(parseInt(paymentData.invoiceId), { status: 'paid' });
      }

      setIsModalOpen(false);
      setPaymentData({ ...initialPaymentState, currency: baseCurrency });
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatCurrency = (amount) => currencyService.formatCurrency(amount, baseCurrency);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Receivables</h1>
          <p className="text-slate-400 mt-1">Active clients and what they should pay (Expected + Invoices)</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setPrivacyMode(!privacyMode)}
            className="p-2 rounded-lg glass hover:bg-white/10 transition-colors"
            title={privacyMode ? 'Show data' : 'Hide data'}
            aria-label={privacyMode ? 'Show data' : 'Hide data'}
          >
            {privacyMode ? <EyeOff size={20} className="text-slate-400" /> : <Eye size={20} className="text-slate-400" />}
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-l-4 border-indigo-500">
          <p className="text-slate-400 text-sm">Expected Due</p>
          <p className="text-2xl font-bold text-indigo-400">
            <PrivacyValue value={formatCurrency(totals.expected)} />
          </p>
        </Card>
        <Card className="border-l-4 border-amber-500">
          <p className="text-slate-400 text-sm">Invoice Due</p>
          <p className="text-2xl font-bold text-amber-400">
            <PrivacyValue value={formatCurrency(totals.invoices)} />
          </p>
        </Card>
        <Card className="border-l-4 border-emerald-500">
          <p className="text-slate-400 text-sm">Total Due</p>
          <p className="text-2xl font-bold text-emerald-400">
            <PrivacyValue value={formatCurrency(totals.total)} />
          </p>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
        <div className="flex-1 min-w-0">
          <Input
            icon={Search}
            placeholder="Search client..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full"
          />
        </div>
        <Input
          type="month"
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="w-full sm:w-auto sm:min-w-[160px]"
        />
      </div>

      {/* Table */}
      <Card padding={false}>
        <div className="overflow-x-auto -mx-6 lg:mx-0">
          <table className="w-full min-w-[780px]">
            <thead className="bg-white/5">
              <tr>
                <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Client</th>
                <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Expected Due</th>
                <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Invoice Due</th>
                <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Total Due</th>
                <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.length > 0 ? (
                rows.map((r) => (
                  <tr key={r.client.id} className="hover:bg-white/5 transition-colors">
                    <td className="p-3 md:p-4">
                      <div className="font-medium text-xs md:text-sm text-white">{r.client.name}</div>
                      <div className="text-xs text-slate-500">
                        {r.expectedList.length} expected • {r.invoiceList.length} invoices
                      </div>
                    </td>
                    <td className="p-3 md:p-4 text-right text-xs md:text-sm text-indigo-300">
                      <PrivacyValue value={formatCurrency(r.expectedDueBase)} />
                    </td>
                    <td className="p-3 md:p-4 text-right text-xs md:text-sm text-amber-300">
                      <PrivacyValue value={formatCurrency(r.invoiceDueBase)} />
                    </td>
                    <td className="p-3 md:p-4 text-right text-xs md:text-sm font-semibold text-emerald-300">
                      <PrivacyValue value={formatCurrency(r.totalDueBase)} />
                    </td>
                    <td className="p-3 md:p-4 text-right">
                      <Button size="sm" onClick={() => openPaymentModal(r)} icon={Wallet}>
                        Add payment
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    No receivables found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add payment modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add Payment"
        size="md"
      >
        <form onSubmit={handleSubmitPayment} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Amount paid *"
              type="number"
              step="0.01"
              min="0"
              value={paymentData.amount}
              onChange={(e) => setPaymentData((p) => ({ ...p, amount: e.target.value }))}
              required
            />
            <Select
              label="Currency *"
              value={paymentData.currency}
              onChange={(e) => setPaymentData((p) => ({ ...p, currency: e.target.value }))}
              required
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Payment method *"
              value={paymentData.paymentMethod}
              onChange={(e) => setPaymentData((p) => ({ ...p, paymentMethod: e.target.value }))}
              required
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Input
              label="Date *"
              type="date"
              value={paymentData.receivedDate}
              onChange={(e) => setPaymentData((p) => ({ ...p, receivedDate: e.target.value }))}
              required
            />
          </div>

          {/* Optional links */}
          <Select
            label="Link to Expected Income (optional)"
            value={paymentData.expectedIncomeId}
            onChange={(e) => setPaymentData((p) => ({ ...p, expectedIncomeId: e.target.value }))}
          >
            <option value="">Auto / none</option>
            {(eligibleExpectedByClient.get(paymentData.clientId) || []).map((e) => (
              <option key={e.id} value={e.id}>
                {new Date(e.expectedDate).toLocaleDateString()} • {currencyService.formatCurrency(e.amount || 0, e.currency || baseCurrency)}
              </option>
            ))}
          </Select>

          <Select
            label="Invoice (optional)"
            value={paymentData.invoiceId}
            onChange={(e) => setPaymentData((p) => ({ ...p, invoiceId: e.target.value }))}
          >
            <option value="">None</option>
            {(eligibleInvoicesByClient.get(paymentData.clientId) || []).map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoiceNumber || 'Invoice'} • {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : 'No due date'} • {currencyService.formatCurrency(inv.amount || 0, inv.currency || baseCurrency)}
              </option>
            ))}
          </Select>

          <Textarea
            label="Notes"
            value={paymentData.notes}
            onChange={(e) => setPaymentData((p) => ({ ...p, notes: e.target.value }))}
          />

          <div className="flex gap-3 pt-4">
            <Button type="submit" loading={isSubmitting} className="flex-1">
              Add payment
            </Button>
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

