import { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  FileText,
  Edit2,
  Trash2,
  Download,
  Mail,
  CheckCircle,
  Clock,
  XCircle,
  Eye,
  EyeOff,
  Search,
  Filter,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input, { Select, Textarea } from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import { useDataStore, useSettingsStore } from '../stores/useStore';
import { PrivacyValue } from '../components/ui/PrivacyBlur';
import currencyService from '../services/currency/currencyService';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { supabase } from '../services/supabase/client';
import { useAuthStore } from '../stores/useAuthStore';

const INVOICE_STATUSES = [
  { value: 'draft', label: 'Draft', color: 'slate', icon: FileText },
  { value: 'sent', label: 'Sent', color: 'blue', icon: Mail },
  { value: 'paid', label: 'Paid', color: 'emerald', icon: CheckCircle },
  { value: 'overdue', label: 'Overdue', color: 'red', icon: XCircle },
  { value: 'cancelled', label: 'Cancelled', color: 'gray', icon: XCircle },
];

const initialFormState = {
  clientId: '',
  invoiceNumber: '',
  issueDate: new Date().toISOString().split('T')[0],
  dueDate: '',
  currency: 'EGP',
  status: 'draft',
  items: [{ description: '', quantity: 1, rate: '', amount: '' }],
  notes: '',
};

export default function Invoices() {
  const { clients, invoices, addInvoice, updateInvoice, deleteInvoice } = useDataStore();
  const { baseCurrency, currencies, privacyMode, setPrivacyMode } = useSettingsStore();
  const { user } = useAuthStore();
  const normalizeLogoPath = (p) => (p && p.startsWith('invoice-logos/') ? p.slice('invoice-logos/'.length) : p);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(null);
  const [formData, setFormData] = useState(initialFormState);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toolLocked, setToolLocked] = useState(false);
  const [toolLockInfo, setToolLockInfo] = useState(null);
  
  // Invoice branding
  const [branding, setBranding] = useState({
    brandName: 'YUR Finance',
    label: 'INVOICE',
    primaryColor: '#6366f1',
    accentColor: '#8b5cf6',
    textColor: '#ffffff',
    logoUrl: null,
    footerMode: 'powered_by',
  });

  // Load invoice branding
  useEffect(() => {
    const loadBranding = async () => {
      if (!user) return;
      
      try {
        const { data } = await supabase
          .from('user_profiles')
          .select('invoice_brand_name, invoice_label, invoice_primary_color, invoice_accent_color, invoice_text_color, invoice_logo_path, invoice_footer_mode')
          .eq('user_id', user.id)
          .maybeSingle();

        if (data) {
          const brandName = data.invoice_brand_name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'YUR Finance';
          const logoPath = normalizeLogoPath(data.invoice_logo_path);
          const logoUrl = logoPath
            ? supabase.storage.from('invoice-logos').getPublicUrl(logoPath).data?.publicUrl
            : null;

          setBranding({
            brandName,
            label: data.invoice_label || 'INVOICE',
            primaryColor: data.invoice_primary_color || '#6366f1',
            accentColor: data.invoice_accent_color || '#8b5cf6',
            textColor: data.invoice_text_color || '#ffffff',
            logoUrl,
            footerMode: data.invoice_footer_mode || 'powered_by',
          });
        } else {
          // Default branding
          const defaultBrandName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'YUR Finance';
          setBranding((prev) => ({ ...prev, brandName: defaultBrandName }));
        }
      } catch (error) {
        console.error('Failed to load branding:', error);
      }
    };

    loadBranding();
  }, [user]);

  // Check tool lock on mount
  useEffect(() => {
    const checkLock = async () => {
      const { isToolLocked, getToolLockInfo } = await import('../utils/toolLocks');
      const locked = await isToolLocked('invoices');
      setToolLocked(locked);
      if (locked) {
        const info = await getToolLockInfo('invoices');
        setToolLockInfo(info);
      }
    };
    checkLock();
  }, []);

  // Get next invoice number on mount
  useEffect(() => {
    const getNextNumber = async () => {
      if (!editingInvoice && !formData.invoiceNumber && isModalOpen) {
        try {
          const { invoicesDB } = await import('../services/db/database');
          const nextNumber = await invoicesDB.getNextInvoiceNumber();
          setFormData((prev) => ({ ...prev, invoiceNumber: nextNumber }));
        } catch (error) {
          console.error('Failed to get next invoice number:', error);
          // Set a default if it fails
          setFormData((prev) => ({ ...prev, invoiceNumber: 'INV-001' }));
        }
      }
    };
    if (isModalOpen) {
      getNextNumber();
    }
  }, [isModalOpen, editingInvoice, formData.invoiceNumber]);

  // Filter invoices
  const filteredInvoices = useMemo(() => {
    let filtered = invoices;

    if (statusFilter !== 'all') {
      filtered = filtered.filter((inv) => inv.status === statusFilter);
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (inv) =>
          inv.invoiceNumber.toLowerCase().includes(query) ||
          clients.find((c) => c.id === inv.clientId)?.name.toLowerCase().includes(query)
      );
    }

    return filtered.sort((a, b) => new Date(b.issueDate) - new Date(a.issueDate));
  }, [invoices, statusFilter, searchQuery, clients]);

  // Calculate totals
  const totals = useMemo(() => {
    const total = filteredInvoices.reduce((sum, inv) => {
      return sum + currencyService.convert(inv.amount, inv.currency || baseCurrency, baseCurrency, {});
    }, 0);
    const paid = filteredInvoices
      .filter((inv) => inv.status === 'paid')
      .reduce((sum, inv) => {
        return sum + currencyService.convert(inv.amount, inv.currency || baseCurrency, baseCurrency, {});
      }, 0);
    const pending = filteredInvoices
      .filter((inv) => inv.status === 'sent' || inv.status === 'draft')
      .reduce((sum, inv) => {
        return sum + currencyService.convert(inv.amount, inv.currency || baseCurrency, baseCurrency, {});
      }, 0);
    const overdue = filteredInvoices
      .filter((inv) => {
        if (inv.status === 'paid' || !inv.dueDate) return false;
        return new Date(inv.dueDate) < new Date();
      })
      .reduce((sum, inv) => {
        return sum + currencyService.convert(inv.amount, inv.currency || baseCurrency, baseCurrency, {});
      }, 0);

    return { total, paid, pending, overdue };
  }, [filteredInvoices, baseCurrency]);

  const openAddModal = () => {
    setEditingInvoice(null);
    setFormData({
      ...initialFormState,
      issueDate: new Date().toISOString().split('T')[0],
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days from now
    });
    setIsModalOpen(true);
  };

  const openEditModal = (invoice) => {
    setEditingInvoice(invoice);
    setFormData({
      clientId: invoice.clientId?.toString() || '',
      invoiceNumber: invoice.invoiceNumber || '',
      issueDate: invoice.issueDate || new Date().toISOString().split('T')[0],
      dueDate: invoice.dueDate || '',
      currency: invoice.currency || 'EGP',
      status: invoice.status || 'draft',
      items: invoice.items && invoice.items.length > 0 ? invoice.items : [{ description: '', quantity: 1, rate: '', amount: '' }],
      notes: invoice.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleItemChange = (index, field, value) => {
    setFormData((prev) => {
      const newItems = [...prev.items];
      newItems[index] = { ...newItems[index], [field]: value };

      // Auto-calculate amount
      if (field === 'quantity' || field === 'rate') {
        const quantity = parseFloat(newItems[index].quantity) || 0;
        const rate = parseFloat(newItems[index].rate) || 0;
        newItems[index].amount = (quantity * rate).toFixed(2);
      }

      return { ...prev, items: newItems };
    });
  };

  const addItem = () => {
    setFormData((prev) => ({
      ...prev,
      items: [...prev.items, { description: '', quantity: 1, rate: '', amount: '' }],
    }));
  };

  const removeItem = (index) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Calculate total amount from items
      const totalAmount = formData.items.reduce((sum, item) => {
        return sum + (parseFloat(item.amount) || 0);
      }, 0);

      const invoiceData = {
        clientId: formData.clientId ? parseInt(formData.clientId) : null,
        invoiceNumber: formData.invoiceNumber,
        issueDate: formData.issueDate,
        dueDate: formData.dueDate || null,
        currency: formData.currency,
        amount: totalAmount,
        status: formData.status,
        items: formData.items.map((item) => ({
          description: item.description,
          quantity: parseFloat(item.quantity) || 0,
          rate: parseFloat(item.rate) || 0,
          amount: parseFloat(item.amount) || 0,
        })),
        notes: formData.notes || null,
      };

      if (editingInvoice) {
        await updateInvoice(editingInvoice.id, invoiceData);
      } else {
        await addInvoice(invoiceData);
      }

      setIsModalOpen(false);
      setFormData(initialFormState);
    } catch (error) {
      console.error('Failed to save invoice:', error);
    }

    setIsSubmitting(false);
  };

  const handleDelete = async (invoice) => {
    if (window.confirm(`Are you sure you want to delete invoice ${invoice.invoiceNumber}?`)) {
      await deleteInvoice(invoice.id);
    }
  };

  const handleSendEmail = async (invoice) => {
    if (toolLocked) {
      alert('Invoice feature is temporarily disabled');
      return;
    }

    const client = clients.find((c) => c.id === invoice.clientId);
    if (!client || !client.email) {
      alert('Client email is required to send invoice');
      return;
    }

    try {
      // Ensure we have a fresh JWT before calling an authenticated Edge Function
      const { data: sessionRes } = await supabase.auth.getSession();
      let session = sessionRes?.session || null;
      const nowSec = Math.floor(Date.now() / 1000);
      if (!session) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        session = refreshed?.session || null;
      } else if (session.expires_at && session.expires_at <= nowSec + 60) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        session = refreshed?.session || session;
      }
      if (!session?.access_token) throw new Error('Not authenticated');

      // Validate session is for THIS Supabase project (persistent 401s are usually a stale session from another project)
      const expectedIss = `${import.meta.env.VITE_SUPABASE_URL}/auth/v1`;
      let tokenIss = null;
      try {
        const base64Url = session.access_token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const payload = JSON.parse(atob(base64));
        tokenIss = payload?.iss || null;
      } catch {
        // ignore decode errors
      }
      if (tokenIss && tokenIss !== expectedIss) {
        await supabase.auth.signOut();
        throw new Error(
          `Your session belongs to a different Supabase project.\n\nExpected: ${expectedIss}\nGot: ${tokenIss}\n\nFix: refresh the page, sign in again, then retry.`
        );
      }

      // Double-check the token is valid in this project
      const { data: userRes, error: userErr } = await supabase.auth.getUser();
      if (userErr || !userRes?.user) {
        await supabase.auth.signOut();
        throw new Error('Your session is invalid/expired. Please sign in again, then retry.');
      }

      // Use Supabase invoke so headers/auth are handled consistently
      const { data, error } = await supabase.functions.invoke('send-invoice-email', {
        body: {
          invoiceId: invoice.id,
          recipientEmail: client.email,
        },
      });
      if (error) {
        // Supabase returns a FunctionsHttpError with a context/status
        const status = error?.context?.status;
        const msg =
          (error?.context?.body && (error.context.body.error || error.context.body.message)) ||
          error.message ||
          'Failed to send email';
        throw new Error(status ? `${msg} (HTTP ${status})` : msg);
      }
      // data is { success: true, message: ... }

      alert('Invoice email sent successfully!');
      // Update invoice status to 'sent' if it was draft
      if (invoice.status === 'draft') {
        await updateInvoice(invoice.id, { status: 'sent' });
      }
    } catch (error) {
      console.error('Failed to send invoice email:', error);
      alert(`Failed to send email: ${error.message}`);
    }
  };

  const handleGeneratePDF = (invoice) => {
    // Arabic-safe PDF export:
    // Render HTML using browser fonts (Arabic shaping works), then capture to PDF.
    const client = clients.find((c) => c.id === invoice.clientId);
    const currency = invoice.currency || baseCurrency;
    const safeText = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const items = Array.isArray(invoice.items) ? invoice.items : [];

    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-10000px';
    container.style.top = '0';
    container.style.width = '794px'; // ~A4 width at 96dpi
    container.style.background = '#ffffff';
    container.style.color = '#0f172a';
    container.style.fontFamily =
      "system-ui, -apple-system, 'Segoe UI', Arial, 'Noto Naskh Arabic', 'Amiri', sans-serif";

    // Convert hex to RGB for CSS
    const hexToRgb = (hex) => {
      const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
      return result
        ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`
        : '99, 102, 241';
    };
    const primaryRgb = hexToRgb(branding.primaryColor);
    const footerText =
      branding.footerMode === 'powered_by'
        ? `Created by ${branding.brandName} • Powered by YUR Finance`
        : branding.footerMode === 'created_by_user'
        ? `Created by ${branding.brandName}`
        : 'Created by YUR Finance';

    container.innerHTML = `
      <div style="padding: 32px;">
        <div style="background: ${branding.primaryColor}; color: ${branding.textColor}; padding: 28px; border-radius: 12px;">
          <div style="display:flex; justify-content: space-between; gap: 16px; align-items: flex-start;">
            <div>
              ${branding.logoUrl ? `<img src="${branding.logoUrl}" alt="${safeText(branding.brandName)}" style="max-height: 60px; margin-bottom: 8px;" />` : ''}
              <div style="font-size: 28px; font-weight: 800;">${safeText(branding.brandName)}</div>
              <div style="font-size: 18px; opacity: 0.95; margin-top: 6px;" dir="auto">${safeText(branding.label)}</div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 16px;"><strong>Invoice #:</strong> ${safeText(invoice.invoiceNumber)}</div>
              <div style="font-size: 14px; margin-top: 6px;"><strong>Issue Date:</strong> ${safeText(new Date(invoice.issueDate).toLocaleDateString())}</div>
              <div style="font-size: 14px; margin-top: 6px;"><strong>Due Date:</strong> ${invoice.dueDate ? safeText(new Date(invoice.dueDate).toLocaleDateString()) : '—'}</div>
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content: space-between; gap: 24px; margin-top: 24px;">
          <div style="flex: 1;">
            <div style="font-size: 14px; font-weight: 700; color: #334155;">Bill To</div>
            <div style="margin-top: 8px; font-size: 16px; font-weight: 700;" dir="auto">${safeText(client?.name || '')}</div>
            ${client?.email ? `<div style="margin-top: 4px; font-size: 13px; color: #475569;" dir="auto">${safeText(client.email)}</div>` : ''}
          </div>
          <div style="min-width: 220px; text-align: right;">
            <div style="font-size: 14px; font-weight: 700; color: #334155;">Total</div>
            <div style="margin-top: 8px; font-size: 20px; font-weight: 800; color: #111827;">
              ${safeText(currencyService.formatCurrency(invoice.amount || 0, currency))}
            </div>
          </div>
        </div>

        <div style="margin-top: 22px;">
          <div style="font-size: 14px; font-weight: 800; color: #334155; margin-bottom: 10px;">Items</div>
          <div style="border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
            <table style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background: rgba(${primaryRgb}, 0.1);">
                  <th style="padding: 12px; text-align:left; font-size: 12px; color:#475569;">#</th>
                  <th style="padding: 12px; text-align:left; font-size: 12px; color:#475569;">Description</th>
                  <th style="padding: 12px; text-align:right; font-size: 12px; color:#475569;">Qty</th>
                  <th style="padding: 12px; text-align:right; font-size: 12px; color:#475569;">Rate</th>
                  <th style="padding: 12px; text-align:right; font-size: 12px; color:#475569;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${items
                  .map((it, idx) => {
                    const qty = Number.isFinite(Number(it?.quantity)) ? Number(it.quantity) : 1;
                    const rate = Number.isFinite(Number(it?.rate)) ? Number(it.rate) : 0;
                    const amt = Number.isFinite(Number(it?.amount)) ? Number(it.amount) : qty * rate;
                    return `
                      <tr style="border-top: 1px solid #eef2f7;">
                        <td style="padding: 12px; font-size: 12px; color:#334155;">${idx + 1}</td>
                        <td style="padding: 12px; font-size: 13px; color:#0f172a;" dir="auto">${safeText(it?.description || '')}</td>
                        <td style="padding: 12px; font-size: 12px; color:#334155; text-align:right;">${safeText(qty)}</td>
                        <td style="padding: 12px; font-size: 12px; color:#334155; text-align:right;">${safeText(currencyService.formatCurrency(rate, currency))}</td>
                        <td style="padding: 12px; font-size: 12px; color:#0f172a; font-weight:700; text-align:right;">${safeText(currencyService.formatCurrency(amt, currency))}</td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        ${
          invoice.notes
            ? `
          <div style="margin-top: 18px;">
            <div style="font-size: 14px; font-weight: 800; color: #334155; margin-bottom: 8px;">Notes</div>
            <div style="border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px; font-size: 13px; color:#0f172a; white-space: pre-wrap;" dir="auto">${safeText(invoice.notes)}</div>
          </div>
        `
            : ''
        }

        <div style="margin-top: 26px; text-align:center; font-size: 12px; color:#64748b;">
          Thank you for your business!
        </div>
        <div style="margin-top: 12px; text-align:center; font-size: 11px; color:#94a3b8; border-top: 1px solid #e5e7eb; padding-top: 12px;">
          ${safeText(footerText)}
        </div>
      </div>
    `;

    document.body.appendChild(container);

    const filename = `invoice-${invoice.invoiceNumber || invoice.id}.pdf`;
    html2canvas(container, { scale: 2, backgroundColor: '#ffffff', useCORS: true })
      .then((canvas) => {
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const imgWidth = pdfWidth;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;

        let heightLeft = imgHeight;
        let position = 0;

        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;

        while (heightLeft > 0) {
          position = heightLeft - imgHeight;
          pdf.addPage();
          pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
          heightLeft -= pdfHeight;
        }

        pdf.save(filename);
      })
      .finally(() => {
        document.body.removeChild(container);
      });
  };

  const formatCurrency = (amount, currency) => currencyService.formatCurrency(amount, currency || baseCurrency);

  const getStatusInfo = (status) => INVOICE_STATUSES.find((s) => s.value === status) || INVOICE_STATUSES[0];

  const isOverdue = (invoice) => {
    if (invoice.status === 'paid' || invoice.status === 'cancelled') return false;
    if (!invoice.dueDate) return false;
    return new Date(invoice.dueDate) < new Date();
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold gradient-text">Invoices</h1>
          <p className="text-slate-400 mt-1">Create and manage client invoices</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setPrivacyMode(!privacyMode)}
            className="p-2 rounded-lg glass hover:bg-white/10 transition-colors"
            title={privacyMode ? 'Show data' : 'Hide data'}
          >
            {privacyMode ? (
              <EyeOff size={20} className="text-slate-400" />
            ) : (
              <Eye size={20} className="text-slate-400" />
            )}
          </button>
          <Button onClick={openAddModal} icon={Plus} disabled={toolLocked}>
            Create Invoice
          </Button>
        </div>
      </div>

      {/* Tool Lock Warning */}
      {toolLocked && toolLockInfo && (
        <Card className="border border-amber-500/30 bg-amber-500/10">
          <div className="flex items-center gap-3">
            <XCircle className="text-amber-400" size={20} />
            <div>
              <p className="text-sm font-medium text-amber-300">
                Invoice feature is temporarily disabled
              </p>
              <p className="text-xs text-amber-400/70 mt-1">
                {toolLockInfo.reason || 'This feature has been disabled by an administrator.'}
                {toolLockInfo.locked_until && (
                  <> Available again: {new Date(toolLockInfo.locked_until).toLocaleString()}</>
                )}
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-500/20 rounded-lg">
              <FileText className="text-indigo-400" size={24} />
            </div>
            <div>
              <p className="text-sm text-slate-400">Total Invoices</p>
              <p className="text-xl font-bold text-white">{filteredInvoices.length}</p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-500/20 rounded-lg">
              <CheckCircle className="text-emerald-400" size={24} />
            </div>
            <div>
              <p className="text-sm text-slate-400">Paid</p>
              <p className="text-xl font-bold text-emerald-400">
                <PrivacyValue value={formatCurrency(totals.paid)} />
              </p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-500/20 rounded-lg">
              <Clock className="text-blue-400" size={24} />
            </div>
            <div>
              <p className="text-sm text-slate-400">Pending</p>
              <p className="text-xl font-bold text-blue-400">
                <PrivacyValue value={formatCurrency(totals.pending)} />
              </p>
            </div>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-red-500/20 rounded-lg">
              <XCircle className="text-red-400" size={24} />
            </div>
            <div>
              <p className="text-sm text-slate-400">Overdue</p>
              <p className="text-xl font-bold text-red-400">
                <PrivacyValue value={formatCurrency(totals.overdue)} />
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="max-w-md flex-1">
          <Input
            icon={Search}
            placeholder="Search invoices..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-48">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Status</option>
            {INVOICE_STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Invoices Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/10">
                <th className="text-left p-3 text-sm font-semibold text-slate-400">Invoice</th>
                <th className="text-left p-3 text-sm font-semibold text-slate-400">Client</th>
                <th className="text-left p-3 text-sm font-semibold text-slate-400">Due</th>
                <th className="text-right p-3 text-sm font-semibold text-slate-400">Amount</th>
                <th className="text-left p-3 text-sm font-semibold text-slate-400">Status</th>
                <th className="text-right p-3 text-sm font-semibold text-slate-400">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length > 0 ? (
                filteredInvoices.map((invoice) => {
                  const client = clients.find((c) => c.id === invoice.clientId);
                  const statusInfo = getStatusInfo(invoice.status);
                  const StatusIcon = statusInfo.icon;
                  const overdue = isOverdue(invoice);
                  const hasClientEmail = !!client?.email;
                  const dueText = invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : '—';
                  const issueText = invoice.issueDate ? new Date(invoice.issueDate).toLocaleDateString() : '—';
                  let dueMeta = '';
                  if (invoice.dueDate) {
                    const due = new Date(invoice.dueDate);
                    const now = new Date();
                    const diffMs = due.getTime() - now.getTime();
                    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
                    if (diffDays === 0) dueMeta = 'Due today';
                    else if (diffDays > 0) dueMeta = `${diffDays} day${diffDays > 1 ? 's' : ''} left`;
                    else dueMeta = `${Math.abs(diffDays)} day${Math.abs(diffDays) > 1 ? 's' : ''} overdue`;
                  }

                  return (
                    <tr key={invoice.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                      <td className="p-3">
                        <div className="space-y-0.5">
                          <div className="text-sm font-semibold text-white">{invoice.invoiceNumber}</div>
                          <div className="text-xs text-slate-500">Issued: {issueText}</div>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="space-y-0.5">
                          <div className="text-sm text-white font-medium" dir="auto">{client?.name || 'No client'}</div>
                          {hasClientEmail ? (
                            <div className="text-xs text-slate-500" dir="auto">{client.email}</div>
                          ) : (
                            <div className="text-xs text-amber-300/80">No email on client</div>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="space-y-0.5">
                          <div className="text-sm text-slate-300">{dueText}</div>
                          {dueMeta ? (
                            <div className={`text-xs ${overdue ? 'text-red-300' : 'text-slate-500'}`}>{dueMeta}</div>
                          ) : (
                            <div className="text-xs text-slate-500">—</div>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        <div className="text-sm font-bold text-white">
                          <PrivacyValue value={formatCurrency(invoice.amount, invoice.currency)} />
                        </div>
                        <div className="text-xs text-slate-500">{invoice.currency || baseCurrency}</div>
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                            overdue
                              ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                              : statusInfo.value === 'paid'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : statusInfo.value === 'sent'
                              ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                              : 'bg-slate-500/20 text-slate-400 border border-slate-500/30'
                          }`}
                        >
                          <StatusIcon size={12} />
                          {overdue ? 'Overdue' : statusInfo.label}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => handleGeneratePDF(invoice)}
                            className="p-2 rounded-lg hover:bg-indigo-500/20 text-indigo-400 transition-colors"
                            title="Download PDF"
                          >
                            <Download size={16} />
                          </button>
                          <button
                            onClick={() => handleSendEmail(invoice)}
                            className={`p-2 rounded-lg transition-colors ${
                              toolLocked || !hasClientEmail
                                ? 'text-slate-600 cursor-not-allowed'
                                : 'hover:bg-blue-500/20 text-blue-400'
                            }`}
                            title={
                              toolLocked
                                ? 'Invoices are temporarily disabled'
                                : hasClientEmail
                                ? 'Send invoice email'
                                : 'Client email required'
                            }
                            disabled={toolLocked || !hasClientEmail}
                          >
                            <Mail size={16} />
                          </button>
                          <button
                            onClick={() => openEditModal(invoice)}
                            className="p-2 rounded-lg hover:bg-white/10 transition-colors"
                            title="Edit"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            onClick={() => handleDelete(invoice)}
                            className="p-2 rounded-lg hover:bg-red-500/20 text-red-400 transition-colors"
                            title="Delete"
                          >
                            <Trash2 size={16} />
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
                    <p>No invoices found</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add/Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingInvoice ? 'Edit Invoice' : 'Add New Invoice'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Client *"
              value={formData.clientId}
              onChange={(e) => setFormData((prev) => ({ ...prev, clientId: e.target.value }))}
              required
            >
              <option value="">Select client</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </Select>
            <Input
              label="Invoice Number *"
              value={formData.invoiceNumber}
              onChange={(e) => setFormData((prev) => ({ ...prev, invoiceNumber: e.target.value }))}
              required
              placeholder="INV-001"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Issue Date *"
              type="date"
              value={formData.issueDate}
              onChange={(e) => setFormData((prev) => ({ ...prev, issueDate: e.target.value }))}
              required
            />
            <Input
              label="Due Date"
              type="date"
              value={formData.dueDate}
              onChange={(e) => setFormData((prev) => ({ ...prev, dueDate: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Currency"
              value={formData.currency}
              onChange={(e) => setFormData((prev) => ({ ...prev, currency: e.target.value }))}
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Select
              label="Status"
              value={formData.status}
              onChange={(e) => setFormData((prev) => ({ ...prev, status: e.target.value }))}
            >
              {INVOICE_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </Select>
          </div>

          {/* Invoice Items */}
          <div className="pt-2 border-t border-white/10">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">Invoice Items</h3>
              <Button type="button" variant="secondary" size="sm" onClick={addItem}>
                Add Item
              </Button>
            </div>
            <div className="space-y-2">
              {formData.items.map((item, index) => (
                <div key={index} className="p-2 rounded-lg bg-white/5 border border-white/10">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-slate-400">Item {index + 1}</span>
                    {formData.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        className="text-xs text-red-400 hover:text-red-300 transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <Input
                    label="Description"
                    value={item.description}
                    onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                    placeholder="Item description"
                    className="mb-2"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      label="Quantity"
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.quantity}
                      onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                    />
                    <Input
                      label="Rate"
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.rate}
                      onChange={(e) => handleItemChange(index, 'rate', e.target.value)}
                    />
                    <Input
                      label="Amount"
                      type="number"
                      step="0.01"
                      value={item.amount}
                      onChange={(e) => handleItemChange(index, 'amount', e.target.value)}
                      disabled
                      className="opacity-75"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-300">Total Amount:</span>
                <span className="text-base font-bold text-indigo-400">
                  {formatCurrency(
                    formData.items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0),
                    formData.currency
                  )}
                </span>
              </div>
            </div>
          </div>

          <Textarea
            label="Notes"
            value={formData.notes}
            onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
            placeholder="Additional notes or terms..."
          />

          <div className="flex gap-3 pt-4">
            <Button type="submit" loading={isSubmitting} className="flex-1">
              {editingInvoice ? 'Update Invoice' : 'Add Invoice'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsModalOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

