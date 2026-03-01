import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Calendar,
  FileText,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input, { Select, Textarea } from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import { PrivacyValue } from '../components/ui/PrivacyBlur';
import { useDataStore, useSettingsStore } from '../stores/useStore';
import currencyService from '../services/currency/currencyService';

const EXPECTED_STATUSES = [
  { value: 'planned', label: 'Planned', color: 'slate' },
  { value: 'confirmed', label: 'Confirmed', color: 'emerald' },
  { value: 'received', label: 'Received', color: 'cyan' },
  { value: 'cancelled', label: 'Cancelled', color: 'red' },
];

const STATUS_CLASS = {
  slate: 'bg-slate-500/20 text-slate-300 border border-slate-500/30',
  emerald: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
  cyan: 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30',
  red: 'bg-red-500/20 text-red-300 border border-red-500/30',
};

const initialFormState = {
  clientId: '',
  expectedDate: new Date().toISOString().split('T')[0],
  amount: '',
  currency: 'EGP',
  status: 'planned',
  probability: '',
  notes: '',
};

export default function ExpectedIncome() {
  const { clients, income, invoices, expectedIncome, addExpectedIncome, updateExpectedIncome, deleteExpectedIncome } = useDataStore();
  const { baseCurrency, currencies, exchangeRates, privacyMode, setPrivacyMode } = useSettingsStore();

  const [activeTab, setActiveTab] = useState('manual'); // 'manual' | 'invoices'
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClient, setFilterClient] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [showReceived, setShowReceived] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({ ...initialFormState, currency: baseCurrency });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const getClientName = (clientId) => {
    const client = clients.find((c) => c.id === clientId);
    return client?.name || 'Unknown Client';
  };

  const formatCurrency = (amount, currency) =>
    currencyService.formatCurrency(amount, currency || baseCurrency);

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      ...initialFormState,
      currency: baseCurrency,
      expectedDate: new Date().toISOString().split('T')[0],
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setFormData({
      clientId: item.clientId ? item.clientId.toString() : '',
      expectedDate: item.expectedDate || new Date().toISOString().split('T')[0],
      amount: item.amount?.toString() || '',
      currency: item.currency || baseCurrency,
      status: item.status || 'planned',
      probability: item.probability !== null && item.probability !== undefined ? item.probability.toString() : '',
      notes: item.notes || '',
    });
    setIsModalOpen(true);
  };

  const filteredManual = useMemo(() => {
    return expectedIncome.filter((e) => {
      if (filterClient && e.clientId !== parseInt(filterClient)) return false;
      if (!showReceived && e.status === 'received') return false;

      if (filterMonth) {
        const d = new Date(e.expectedDate);
        const [year, month] = filterMonth.split('-');
        if (d.getFullYear() !== parseInt(year) || d.getMonth() !== parseInt(month) - 1) return false;
      }

      if (searchQuery) {
        const searchLower = searchQuery.toLowerCase();
        const client = e.clientId ? clients.find((c) => c.id === e.clientId) : null;
        return (
          client?.name?.toLowerCase().includes(searchLower) ||
          e.notes?.toLowerCase().includes(searchLower) ||
          e.status?.toLowerCase().includes(searchLower)
        );
      }

      return true;
    });
  }, [expectedIncome, clients, filterClient, filterMonth, searchQuery, showReceived]);

  const invoiceCandidates = useMemo(() => {
    return invoices.filter((inv) => inv.status !== 'paid' && inv.status !== 'cancelled');
  }, [invoices]);

  const invoicesMissingDueDate = useMemo(() => {
    return invoiceCandidates.filter((inv) => !inv.dueDate);
  }, [invoiceCandidates]);

  const filteredInvoices = useMemo(() => {
    return invoiceCandidates.filter((inv) => {
      if (!inv.dueDate) return false;
      if (filterClient && inv.clientId !== parseInt(filterClient)) return false;

      if (filterMonth) {
        const d = new Date(inv.dueDate);
        const [year, month] = filterMonth.split('-');
        if (d.getFullYear() !== parseInt(year) || d.getMonth() !== parseInt(month) - 1) return false;
      }

      if (searchQuery) {
        const searchLower = searchQuery.toLowerCase();
        const client = clients.find((c) => c.id === inv.clientId);
        return (
          inv.invoiceNumber?.toLowerCase().includes(searchLower) ||
          client?.name?.toLowerCase().includes(searchLower) ||
          inv.status?.toLowerCase().includes(searchLower)
        );
      }

      return true;
    });
  }, [invoiceCandidates, clients, filterClient, filterMonth, searchQuery]);

  const totals = useMemo(() => {
    const manual = filteredManual
      .filter((e) => e.status !== 'cancelled' && (showReceived ? true : e.status !== 'received'))
      .reduce((sum, e) => {
        const converted = currencyService.convert(e.amount || 0, e.currency || baseCurrency, baseCurrency, exchangeRates);
        return sum + converted;
      }, 0);

    const fromInvoices = filteredInvoices.reduce((sum, inv) => {
      const converted = currencyService.convert(inv.amount || 0, inv.currency || baseCurrency, baseCurrency, exchangeRates);
      return sum + converted;
    }, 0);

    return { manual, fromInvoices, total: manual + fromInvoices };
  }, [filteredManual, filteredInvoices, baseCurrency, exchangeRates, showReceived]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const payload = {
        clientId: formData.clientId ? parseInt(formData.clientId) : null,
        expectedDate: formData.expectedDate,
        amount: parseFloat(formData.amount),
        currency: formData.currency,
        status: formData.status,
        probability: formData.probability === '' ? null : Math.max(0, Math.min(100, parseFloat(formData.probability))),
        notes: formData.notes ? formData.notes : null,
      };

      if (editingItem) {
        await updateExpectedIncome(editingItem.id, payload);
      } else {
        await addExpectedIncome(payload);
      }

      setIsModalOpen(false);
      setEditingItem(null);
      setFormData({ ...initialFormState, currency: baseCurrency });
    } catch (error) {
      console.error('Failed to save expected income:', error);
    }

    setIsSubmitting(false);
  };

  const handleDelete = async (item) => {
    if (window.confirm('Are you sure you want to delete this expected income entry?')) {
      await deleteExpectedIncome(item.id);
    }
  };

  const statusInfo = (status) => EXPECTED_STATUSES.find((s) => s.value === status) || EXPECTED_STATUSES[0];
  const getLinkedIncome = (expectedItem) => {
    if (!expectedItem?.linkedIncomeId) return null;
    return (income || []).find((i) => i.id === expectedItem.linkedIncomeId) || null;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Expected Income</h1>
          <p className="text-slate-400 mt-1">Forecast upcoming income (manual + invoices)</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setPrivacyMode(!privacyMode)}
            className="p-2 rounded-lg glass hover:bg-white/10 transition-colors"
            title={privacyMode ? 'Show data' : 'Hide data'}
            aria-label={privacyMode ? 'Show data' : 'Hide data'}
          >
            {privacyMode ? (
              <EyeOff size={20} className="text-slate-400" />
            ) : (
              <Eye size={20} className="text-slate-400" />
            )}
          </button>
          <Button onClick={openAddModal} icon={Plus}>
            Add Expected Income
          </Button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-l-4 border-indigo-500">
          <p className="text-slate-400 text-sm">Manual Expected (Filtered)</p>
          <p className="text-2xl font-bold text-indigo-400">
            <PrivacyValue value={formatCurrency(totals.manual, baseCurrency)} />
          </p>
        </Card>
        <Card className="border-l-4 border-emerald-500">
          <p className="text-slate-400 text-sm">From Invoices (Filtered)</p>
          <p className="text-2xl font-bold text-emerald-400">
            <PrivacyValue value={formatCurrency(totals.fromInvoices, baseCurrency)} />
          </p>
        </Card>
        <Card className="border-l-4 border-cyan-500">
          <p className="text-slate-400 text-sm">Total Expected (Filtered)</p>
          <p className="text-2xl font-bold text-cyan-400">
            <PrivacyValue value={formatCurrency(totals.total, baseCurrency)} />
          </p>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
        <div className="flex-1 min-w-0">
          <Input
            icon={Search}
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full"
          />
        </div>
        <Select
          value={filterClient}
          onChange={(e) => setFilterClient(e.target.value)}
          className="w-full sm:w-auto sm:min-w-[150px]"
        >
          <option value="">All Clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Input
          type="month"
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="w-full sm:w-auto sm:min-w-[150px]"
        />
        <label className="flex items-center gap-2 cursor-pointer px-2 py-2 sm:py-0">
          <input
            type="checkbox"
            checked={showReceived}
            onChange={(e) => setShowReceived(e.target.checked)}
            className="w-4 h-4 rounded"
          />
          <span className="text-sm text-slate-300 whitespace-nowrap">Show received</span>
        </label>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setActiveTab('manual')}
          className={`px-4 py-2 rounded-lg text-sm transition-colors ${
            activeTab === 'manual'
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
              : 'bg-white/5 text-slate-400 hover:bg-white/10'
          }`}
        >
          Manual Expected Income
        </button>
        <button
          onClick={() => setActiveTab('invoices')}
          className={`px-4 py-2 rounded-lg text-sm transition-colors ${
            activeTab === 'invoices'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              : 'bg-white/5 text-slate-400 hover:bg-white/10'
          }`}
        >
          From Invoices
        </button>
      </div>

      {/* Manual Table */}
      {activeTab === 'manual' && (
        <Card padding={false}>
          <div className="overflow-x-auto -mx-6 lg:mx-0">
            <table className="w-full min-w-[700px]">
              <thead className="bg-white/5">
                <tr>
                  <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Date</th>
                  <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Client</th>
                  <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Status</th>
                  <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Probability</th>
                  <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Amount</th>
                  <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Notes</th>
                  <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredManual.length > 0 ? (
                  filteredManual
                    .slice()
                    .sort((a, b) => new Date(b.expectedDate) - new Date(a.expectedDate))
                    .map((item) => {
                      const s = statusInfo(item.status);
                      const linked = getLinkedIncome(item);
                      return (
                        <tr key={item.id} className="hover:bg-white/5 transition-colors">
                          <td className="p-3 md:p-4">
                            <div className="flex items-center gap-2">
                              <Calendar size={14} className="text-slate-500 md:hidden" />
                              <span className="text-xs md:text-sm">{new Date(item.expectedDate).toLocaleDateString()}</span>
                            </div>
                          </td>
                          <td className="p-3 md:p-4">
                            {item.clientId ? (
                              <span className="text-xs md:text-sm font-medium">{getClientName(item.clientId)}</span>
                            ) : (
                              <span className="text-slate-500 text-xs md:text-sm">No client</span>
                            )}
                          </td>
                          <td className="p-3 md:p-4">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs ${STATUS_CLASS[s.color]}`}>
                              {s.label}
                            </span>
                            {item.status === 'received' && (
                              <div className="text-xs text-slate-500 mt-1">
                                Received: {item.receivedDate ? new Date(item.receivedDate).toLocaleDateString() : '—'}
                                {linked && (
                                  <span className="text-slate-400">
                                    {' '}• Income: {currencyService.formatCurrency(linked.netAmount || linked.amount || 0, linked.currency || baseCurrency)}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="p-3 md:p-4 text-right text-xs md:text-sm text-slate-300">
                            {item.probability !== null && item.probability !== undefined ? `${item.probability}%` : '—'}
                          </td>
                          <td className="p-3 md:p-4 text-right">
                            <span className="text-xs md:text-sm font-medium text-white">
                              <PrivacyValue value={formatCurrency(item.amount, item.currency)} />
                            </span>
                          </td>
                          <td className="p-3 md:p-4">
                            <span className="text-xs md:text-sm text-slate-400 line-clamp-1">
                              {item.notes || '—'}
                            </span>
                          </td>
                          <td className="p-3 md:p-4">
                            <div className="flex justify-end gap-1 md:gap-2">
                              <button
                                onClick={() => openEditModal(item)}
                                className="p-1.5 md:p-2 rounded-lg hover:bg-white/10 transition-colors"
                                aria-label="Edit"
                              >
                                <Edit2 size={14} className="md:w-4 md:h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(item)}
                                className="p-1.5 md:p-2 rounded-lg hover:bg-red-500/20 text-red-400 transition-colors"
                                aria-label="Delete"
                              >
                                <Trash2 size={14} className="md:w-4 md:h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                ) : (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      <FileText size={40} className="mx-auto mb-2 opacity-50" />
                      <p>No expected income entries found</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Invoice-derived Table */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          {invoicesMissingDueDate.length > 0 && (
            <Card className="border border-amber-500/30 bg-amber-500/5">
              <div className="flex items-start gap-3">
                <AlertCircle size={18} className="text-amber-400 mt-0.5" />
                <div className="text-sm text-slate-300">
                  <p className="font-semibold text-amber-300">Some invoices are missing a due date</p>
                  <p className="text-slate-400">
                    They won’t be included in “From Invoices” expected income until you set a due date.
                  </p>
                  <p className="text-slate-400 mt-2">
                    Count: <span className="font-semibold text-white">{invoicesMissingDueDate.length}</span>
                  </p>
                </div>
              </div>
            </Card>
          )}

          <Card padding={false}>
            <div className="overflow-x-auto -mx-6 lg:mx-0">
              <table className="w-full min-w-[750px]">
                <thead className="bg-white/5">
                  <tr>
                    <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Due Date</th>
                    <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Invoice</th>
                    <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Client</th>
                    <th className="text-left p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Status</th>
                    <th className="text-right p-3 md:p-4 text-xs md:text-sm font-medium text-slate-400">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredInvoices.length > 0 ? (
                    filteredInvoices
                      .slice()
                      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
                      .map((inv) => (
                        <tr key={inv.id} className="hover:bg-white/5 transition-colors">
                          <td className="p-3 md:p-4 text-xs md:text-sm text-slate-300">
                            {new Date(inv.dueDate).toLocaleDateString()}
                          </td>
                          <td className="p-3 md:p-4 text-xs md:text-sm text-white font-medium">
                            {inv.invoiceNumber || '—'}
                          </td>
                          <td className="p-3 md:p-4 text-xs md:text-sm text-slate-300">
                            {inv.clientId ? getClientName(inv.clientId) : 'No client'}
                          </td>
                          <td className="p-3 md:p-4 text-xs md:text-sm text-slate-400 capitalize">
                            {inv.status}
                          </td>
                          <td className="p-3 md:p-4 text-right text-xs md:text-sm font-medium text-white">
                            <PrivacyValue value={formatCurrency(inv.amount, inv.currency)} />
                          </td>
                        </tr>
                      ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500">
                        <FileText size={40} className="mx-auto mb-2 opacity-50" />
                        <p>No invoice-derived expected income found</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? 'Edit Expected Income' : 'Add Expected Income'}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select
            label="Client (optional)"
            value={formData.clientId}
            onChange={(e) => setFormData((prev) => ({ ...prev, clientId: e.target.value }))}
          >
            <option value="">No client</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Expected Date *"
              type="date"
              value={formData.expectedDate}
              onChange={(e) => setFormData((prev) => ({ ...prev, expectedDate: e.target.value }))}
              required
            />
            <Select
              label="Status *"
              value={formData.status}
              onChange={(e) => setFormData((prev) => ({ ...prev, status: e.target.value }))}
              required
            >
              {EXPECTED_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Amount *"
              type="number"
              step="0.01"
              min="0"
              value={formData.amount}
              onChange={(e) => setFormData((prev) => ({ ...prev, amount: e.target.value }))}
              required
            />
            <Select
              label="Currency *"
              value={formData.currency}
              onChange={(e) => setFormData((prev) => ({ ...prev, currency: e.target.value }))}
              required
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>

          <Input
            label="Probability % (optional)"
            type="number"
            step="1"
            min="0"
            max="100"
            value={formData.probability}
            onChange={(e) => setFormData((prev) => ({ ...prev, probability: e.target.value }))}
            placeholder="e.g., 80"
          />

          <Textarea
            label="Notes"
            value={formData.notes}
            onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
          />

          <div className="flex gap-3 pt-4">
            <Button type="submit" loading={isSubmitting} className="flex-1">
              {editingItem ? 'Update Expected Income' : 'Add Expected Income'}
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

