import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FileText, Download, Calendar, DollarSign } from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import currencyService from '../services/currency/currencyService';

export default function InvoiceShare() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [invoice, setInvoice] = useState(null);
  const [client, setClient] = useState(null);
  const [branding, setBranding] = useState({
    brandName: 'YUR Finance',
    label: 'INVOICE',
    primaryColor: '#6366f1',
    accentColor: '#8b5cf6',
    logoUrl: null,
    footerMode: 'powered_by',
  });

  useEffect(() => {
    const fetchInvoice = async () => {
      try {
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const response = await fetch(
          `${supabaseUrl}/functions/v1/invoice-public?token=${token}`,
          {
            headers: {
              'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
            },
          }
        );

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Failed to load invoice');
        }

        setInvoice(data.invoice);
        setClient(data.client);
        
        // Set branding from API response
        if (data.branding) {
          setBranding({
            brandName: data.branding.brandName || 'YUR Finance',
            label: data.branding.label || 'INVOICE',
            primaryColor: data.branding.primaryColor || '#6366f1',
            accentColor: data.branding.accentColor || '#8b5cf6',
            logoUrl: data.branding.logoUrl || null,
            footerMode: data.branding.footerMode || 'powered_by',
          });
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      fetchInvoice();
    }
  }, [token]);

  const handleGeneratePDF = () => {
    if (!invoice) return;
    // Arabic-safe PDF export: capture HTML as image into PDF
    const currency = invoice.currency || 'USD';
    const safeText = (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const items = Array.isArray(invoice.items) ? invoice.items : [];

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

    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-10000px';
    container.style.top = '0';
    container.style.width = '794px';
    container.style.background = '#ffffff';
    container.style.color = '#0f172a';
    container.style.fontFamily =
      "system-ui, -apple-system, 'Segoe UI', Arial, 'Noto Naskh Arabic', 'Amiri', sans-serif";

    container.innerHTML = `
      <div style="padding: 32px;">
        <div style="background: ${branding.primaryColor}; color: #fff; padding: 28px; border-radius: 12px;">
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500 mx-auto"></div>
          <p className="text-slate-400 mt-4">Loading invoice...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
        <Card className="max-w-md">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-red-400 mb-4">Error</h1>
            <p className="text-slate-300 mb-6">{error}</p>
            <Button onClick={() => navigate('/')}>Go Home</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!invoice) {
    return null;
  }

  const items = invoice.items || [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <Card className="p-8">
          {/* Header */}
          <div className="flex items-center justify-between mb-8 pb-6 border-b border-white/10">
            <div>
              {branding.logoUrl && (
                <img
                  src={branding.logoUrl}
                  alt={branding.brandName}
                  className="h-12 mb-2"
                />
              )}
              <h1 className="text-3xl font-bold gradient-text" style={{ color: branding.primaryColor }}>
                {branding.brandName}
              </h1>
              <p className="text-slate-400 mt-1" dir="auto">{branding.label}</p>
            </div>
            <Button onClick={handleGeneratePDF} icon={Download}>
              Download PDF
            </Button>
          </div>

          {/* Invoice Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div>
              <h2 className="text-lg font-semibold text-white mb-4">Invoice Details</h2>
              <div className="space-y-2 text-slate-300">
                <div className="flex items-center gap-2">
                  <FileText size={16} className="text-slate-400" />
                  <span>Invoice #: <strong>{invoice.invoiceNumber}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-slate-400" />
                  <span>Issue Date: {new Date(invoice.issueDate).toLocaleDateString()}</span>
                </div>
                {invoice.dueDate && (
                  <div className="flex items-center gap-2">
                    <Calendar size={16} className="text-slate-400" />
                    <span>Due Date: {new Date(invoice.dueDate).toLocaleDateString()}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <DollarSign size={16} className="text-slate-400" />
                  <span>Status: <strong className="text-indigo-400">{invoice.status}</strong></span>
                </div>
              </div>
            </div>

            {client && (
              <div>
                <h2 className="text-lg font-semibold text-white mb-4">Bill To</h2>
                <div className="space-y-2 text-slate-300">
                  <p dir="auto"><strong>{client.name}</strong></p>
                  {client.email && <p className="text-slate-400" dir="auto">{client.email}</p>}
                </div>
              </div>
            )}
          </div>

          {/* Total */}
          <div className="mb-8">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 flex items-center justify-between">
              <div className="text-slate-400 text-sm">Total</div>
              <div className="text-2xl font-extrabold text-white">
                {currencyService.formatCurrency(invoice.amount || 0, invoice.currency)}
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="mb-8">
            <h2 className="text-lg font-semibold text-white mb-4">Items</h2>
            <div className="overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/10 bg-white/5">
                    <th className="text-left p-3 text-sm font-semibold text-slate-400">#</th>
                    <th className="text-left p-3 text-sm font-semibold text-slate-400">Description</th>
                    <th className="text-left p-3 text-sm font-semibold text-slate-400">Quantity</th>
                    <th className="text-left p-3 text-sm font-semibold text-slate-400">Rate</th>
                    <th className="text-right p-3 text-sm font-semibold text-slate-400">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={index} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                      <td className="p-3 text-sm text-slate-300">{index + 1}</td>
                      <td className="p-3 text-sm text-white" dir="auto">{item.description || 'Item'}</td>
                      <td className="p-3 text-sm text-slate-300">{item.quantity || 1}</td>
                      <td className="p-3 text-sm text-slate-300">
                        {currencyService.formatCurrency(item.rate || 0, invoice.currency)}
                      </td>
                      <td className="p-3 text-sm font-semibold text-white text-right">
                        {currencyService.formatCurrency(item.amount || 0, invoice.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className="p-3 text-right text-sm font-semibold text-slate-400">
                      Total:
                    </td>
                    <td className="p-3 text-right text-lg font-bold text-white">
                      {currencyService.formatCurrency(invoice.amount, invoice.currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Notes */}
          {invoice.notes && (
            <div className="mb-8">
              <h2 className="text-lg font-semibold text-white mb-4">Notes</h2>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-slate-300 whitespace-pre-wrap" dir="auto">{invoice.notes}</p>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="pt-6 border-t border-white/10 text-center text-slate-400 text-sm space-y-2">
            <p>Thank you for your business!</p>
            <p className="text-xs text-slate-500">
              {branding.footerMode === 'powered_by'
                ? `Created by ${branding.brandName} • Powered by YUR Finance`
                : branding.footerMode === 'created_by_user'
                ? `Created by ${branding.brandName}`
                : 'Created by YUR Finance'}
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
